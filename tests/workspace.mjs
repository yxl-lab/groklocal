import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  existsSync,
  writeFileSync,
  symlinkSync,
  mkdirSync,
  utimesSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { createWorkspace } from '../server/workspace.mjs'
import { nextOccurrence } from '../server/work-schedule.mjs'

function fixture(t, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'groklocal-test-'))
  const calls = []
  const engine = {
    async status() {
      return { models: ['local/test'] }
    },
    async *chat(request) {
      calls.push(request)
      yield 'hello '
      yield '你好'
    },
    ...overrides
  }
  const workspace = createWorkspace(dir, engine)
  t.after(() => {
    workspace.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return { ...workspace, calls, dir, engine }
}

test('streams actual chunks and persists chat state, skills and private bot instructions', async (t) => {
  const { action, snapshot, dir, engine, calls, subscribe, close } = fixture(t)
  const events = []
  await action('settings', { theme: 'dark', language: 'en' })
  await action('bot', { id: 'nova', memory: 'My name is Ada', instructions: 'Use bullet points' })
  const { id: skillId } = await action('skill', { name: 'Improve', prompt: 'Correct mistakes' })
  const unsubscribe = subscribe(() => events.push(snapshot().chats[0]?.messages.at(-1).content))
  const { id } = await action('send', {
    botIds: ['nova'],
    skillId,
    content: 'Check transcript',
    attachments: [{ name: 'hello.txt', text: 'test123' }]
  })
  await nextTurn()
  unsubscribe()
  assert.equal(calls[0].model, 'local/test')
  const [system, question] = calls[0].messages
  assert.match(system.content, /Reply in English/)
  assert.match(system.content, /My name is Ada/)
  assert.match(system.content, /Use bullet points/)
  assert.match(system.content, /Correct mistakes/)
  assert.match(question.content, /test123/)
  assert.deepEqual(events, ['', 'hello ', 'hello 你好'])
  await action('chat', { id, title: 'custom', pinned: true })
  await action('send', { id, content: 'One more', model: 'local/second' })
  await nextTurn()
  assert.equal(calls[1].model, 'local/second')
  assert.doesNotMatch(calls[1].messages[0].content, /Correct mistakes/)
  assert.equal(calls[1].messages[2].content, 'hello 你好')
  const previous = snapshot()
  close()
  await assert.rejects(action('deleteChat', { id }), /CLOSED/)
  const restored = createWorkspace(dir, engine)
  assert.deepEqual(restored.snapshot(), previous)
  restored.close()
  assert.deepEqual(readdirSync(dir), ['workspace.json'])
})

test('group replies use their own memory, address @mentions and build on previous answers', async (t) => {
  const { action, snapshot, calls } = fixture(t)
  await action('bot', { id: 'nova', memory: 'private' })
  const { id } = await action('chat', { botIds: ['nova', 'atlas'] })
  await action('send', { id, content: '写代码，@Atlas 帮我' })
  await nextTurn()
  assert.deepEqual(
    snapshot().chats[0].messages.map((m) => m.botId),
    [undefined, 'atlas']
  )
  assert.doesNotMatch(calls[0].messages[0].content, /private/)
  await action('send', { id, content: '大家怎么看？' })
  await nextTurn()
  assert.equal(calls.length, 3)
  assert.match(calls[2].messages.at(-1).content, /\[Nova\] hello 你好/)
  await assert.rejects(action('deleteBot', { id: 'atlas' }), /IN_USE/)
  await action('deleteChat', { id })
  await action('deleteBot', { id: 'atlas' })
  assert.equal(snapshot().bots.length, 3)
})

test('stop aborts generation, protects partial responses and allows immediate retry', async (t) => {
  let count = 0
  const { action, snapshot } = fixture(t, {
    async *chat({ signal }) {
      if (count++ === 0) {
        yield 'partial'
        await new Promise((resolve) => signal.addEventListener('abort', resolve))
        yield 'stale'
      } else yield 'new'
    }
  })
  const { id } = await action('send', { botIds: ['sage'], content: 'plan', createFile: true })
  await nextTurn()
  const messageId = snapshot().chats[0].messages[1].id
  await assert.rejects(action('propose', { id, messageId }), /BUSY/)
  await assert.rejects(action('send', { id, content: 'race' }), /BUSY/)
  await action('stop', { id })
  await action('send', { id, content: 'retry' })
  await nextTurn()
  const { messages, busy } = snapshot().chats[0]
  assert.equal(busy, false)
  assert.equal(messages[1].content, 'partial')
  assert.equal(messages[0].createFile, true)
  assert.equal(messages[1].error, 'STOPPED')
  assert.equal(messages[1].proposal, undefined)
  assert.equal(messages[3].content, 'new')
})

test('approvals write exactly one Markdown file in outputs, rejections write nothing', async (t) => {
  const { action, snapshot, dir } = fixture(t)
  const { id } = await action('send', { content: '../../escape.js', botIds: ['pixel'], createFile: true })
  await nextTurn()
  const msg = snapshot().chats[0].messages[1]
  assert.match(msg.proposal.name, /^escapejs-\w{8}\.md$/)
  const folder = join(dir, 'outputs')
  assert.equal(existsSync(folder), false)
  const request = { id, messageId: msg.id, approve: true, name: '../changed', content: 'changed' }
  await action('review', request)
  assert.equal(readFileSync(join(folder, msg.proposal.name), 'utf8'), 'hello 你好')
  await assert.rejects(action('review', request), /INVALID/)
  await action('send', { id, content: 'hello' })
  await nextTurn()
  const second = snapshot().chats[0].messages.at(-1)
  await action('propose', { id, messageId: second.id })
  await action('review', { id, messageId: second.id, approve: false })
  assert.equal(snapshot().chats[0].messages.at(-1).proposal.status, 'rejected')
  assert.deepEqual(readdirSync(folder), [msg.proposal.name])
})

test('refuses to follow a symlink or overwrite an existing file', async (t) => {
  const { action, snapshot, dir } = fixture(t)
  const { id } = await action('send', { content: 'report', botIds: ['pixel'], createFile: true })
  await nextTurn()
  const msg = snapshot().chats[0].messages[1]
  const folder = join(dir, 'outputs')
  const request = { id, messageId: msg.id, approve: true }
  symlinkSync(dir, folder, 'junction')
  await assert.rejects(action('review', request), /IO_ERROR/)
  rmSync(folder)
  mkdirSync(folder)
  const path = join(folder, msg.proposal.name)
  writeFileSync(path, 'existing')
  await assert.rejects(action('review', request), /IO_ERROR/)
  assert.equal(readFileSync(path, 'utf8'), 'existing')
  assert.equal(snapshot().chats[0].messages[1].proposal.status, 'pending')
})

test('validation and unavailable models do not leave chats stuck', async (t) => {
  const { action, snapshot } = fixture(t, {
    async status() {
      return { models: [] }
    }
  })
  await assert.rejects(action('chat', { botIds: ['missing'] }), /NOT_FOUND/)
  await assert.rejects(action('chat', { botIds: ['sage', 'sage'] }), /INVALID/)
  await assert.rejects(
    action('send', { botIds: ['nova'], attachments: [{ name: 'a', text: 'a'.repeat(64001) }] }),
    /TOO_LARGE/
  )
  await assert.rejects(action('settings', { theme: 'unknown' }), /INVALID/)
  assert.equal(snapshot().chats.length, 0)
  await action('send', { botIds: ['nova'], content: 'Hello' })
  await nextTurn()
  const chat = snapshot().chats[0]
  assert.equal(chat.messages[1].error, 'NO_MODEL')
  assert.equal(chat.busy, false)
})

test('calendar calculations handle weekends, stale dates and malformed input', () => {
  const start = '2026-12-11T08:15' // Friday
  const now = +new Date(start)
  assert.equal(nextOccurrence({ start, frequency: 'weekdays' }, now), +new Date('2026-12-14T08:15'))
  assert.equal(nextOccurrence({ start, frequency: 'daily' }, now), +new Date('2026-12-12T08:15'))
  assert.equal(nextOccurrence({ start, frequency: 'weekly' }, now), +new Date('2026-12-18T08:15'))
  assert.equal(nextOccurrence({ start, frequency: 'once' }, now), null)
  assert.equal(nextOccurrence({ start, frequency: 'once' }, now - 1), now)
  assert.throws(() => nextOccurrence({ frequency: 'daily', start: '2025-02-29T08:00' }), /INVALID/)
})

test('schedules run once after sleep, respect pause, allow manual invocation and detach deleted chats', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: +new Date('2026-12-13T09:59:59') })
  const { action, snapshot, calls } = fixture(t)
  const routine = {
    botId: 'nova',
    name: 'Plan',
    prompt: 'Plan tomorrow',
    frequency: 'once',
    start: '2026-12-13T10:00'
  }
  const { id } = await action('routine', routine)
  const second = await action('routine', { ...routine, frequency: 'daily', enabled: false })
  t.mock.timers.tick(10000)
  await nextTurn()
  assert.equal(calls.length, 1)
  const [one, paused] = snapshot().routines
  assert.equal(one.enabled, false)
  assert.equal(one.nextRun, null)
  assert.equal(paused.lastRun, undefined)
  await assert.rejects(action('routine', { id, enabled: true }), /START_IN_PAST/)
  const { id: chatId } = await action('run', second)
  await nextTurn()
  assert.equal(snapshot().routines[1].chatId, chatId)
  await action('deleteChat', { id: chatId })
  assert.equal(snapshot().routines[1].chatId, undefined)
  await action('routine', { ...second, enabled: true })
  t.mock.timers.setTime(+new Date('2026-12-19T14:00'))
  t.mock.timers.tick(5000)
  await nextTurn()
  assert.equal(calls.length, 3)
  assert.equal(snapshot().routines[1].nextRun, +new Date('2026-12-20T10:00'))
})

test('custom bot validation and hiding preserve one visible teammate', async (t) => {
  const { action, snapshot } = fixture(t)
  const { id } = await action('bot', { name: '小明', avatar: 6 })
  for (const item of snapshot().bots.filter((b) => b.id !== id))
    await action('bot', { id: item.id, hidden: true })
  await assert.rejects(action('bot', { id, hidden: true }), /LAST_BOT/)
  await assert.rejects(action('deleteBot', { id }), /LAST_BOT/)
  await assert.rejects(action('bot', { name: 'NOVA' }), /INVALID/)
  await assert.rejects(action('bot', { name: 'custom', avatar: -1 }), /INVALID/)
  await action('bot', { id: 'nova', hidden: false })
  await action('deleteBot', { id })
  assert.deepEqual(
    snapshot()
      .bots.filter((bot) => !bot.hidden)
      .map((bot) => bot.name),
    ['Nova']
  )
})

test('reopening a crashed workspace marks incomplete answers and allows another message', async (t) => {
  const { action, snapshot, dir, engine, close } = fixture(t)
  const { id } = await action('send', { botIds: ['nova'], content: 'test' })
  await nextTurn()
  const prior = snapshot()
  close()
  prior.chats[0].busy = true
  writeFileSync(join(dir, 'workspace.json'), JSON.stringify(prior))
  const restored = createWorkspace(dir, engine)
  assert.equal(restored.snapshot().chats[0].messages.at(-1).error, 'INTERRUPTED')
  await restored.action('send', { id, content: 'try again' })
  await nextTurn()
  assert.equal(restored.snapshot().chats[0].busy, false)
  restored.close()
})

test('long attachments get a bounded excerpt for the model and persist in full locally', async (t) => {
  const { action, snapshot, calls } = fixture(t)
  const text = 'START' + '🧑'.repeat(5000) + 'x'.repeat(35000) + '资料'.repeat(9000) + 'END'
  const { id } = await action('send', { botIds: ['nova'], attachments: [{ name: 'text', text }] })
  await nextTurn()
  const excerpt = calls[0].messages.at(-1).content
  assert.match(excerpt, /START.*\[…\].*END/s)
  assert.equal(excerpt.includes('\uFFFD'), false)
  assert.ok(excerpt.length < 26000)
  assert.equal(snapshot().chats[0].messages[0].attachments[0].text, text)
  await action('send', { id, content: 'what file?' })
  await nextTurn()
  assert.match(calls[1].messages[1].content, /START.*END/s)
})

async function waitForIdle(workspace, id) {
  const chat = () => workspace.snapshot().chats.find((item) => item.id === id)
  if (chat().busy) {
    await new Promise((resolve) => {
      const off = workspace.subscribe(() => {
        if (chat().busy) return
        off()
        resolve()
      })
    })
  }
  return chat().messages.at(-1)
}

test('connected folders only supply safe top-level text files to their bot', async (t) => {
  const ws = fixture(t)
  const folder = join(ws.dir, 'source')
  mkdirSync(folder)
  const sample = join(folder, 'notes.md')
  writeFileSync(sample, 'filtered-context')
  for (const name of [
    '.env.txt',
    '.hidden.md',
    'user-credentials.json',
    'private_key.txt',
    'id_rsa.txt',
    'script.js'
  ]) {
    writeFileSync(join(folder, name), 'exclude')
  }
  mkdirSync(join(folder, 'nested'))
  writeFileSync(join(folder, 'nested/other.md'), 'exclude')
  writeFileSync(join(folder, 'nul.txt'), 'exclude\0')
  writeFileSync(join(folder, 'bad.txt'), Buffer.from([255]))
  writeFileSync(join(folder, 'test.json'), '{"api_key":"exclude"}')
  writeFileSync(join(folder, 'large.txt'), 'exclude'.repeat(10000))
  if (process.platform !== 'win32') symlinkSync(sample, join(folder, 'link.txt'))
  const before = readdirSync(folder)
  await ws.action('bot', { id: 'nova', folder })
  assert.equal(ws.snapshot().bots[0].folder, undefined)
  await assert.rejects(ws.action('connectFolder', { id: 'nova', path: '..' }), /INVALID/)
  await ws.action('connectFolder', { id: 'nova', path: folder })
  const { id } = await ws.action('send', { botIds: ['nova', 'sage'], content: 'summarize' })
  await waitForIdle(ws, id)
  const { messages } = ws.snapshot().chats[0]
  assert.deepEqual(messages[1].sources, ['notes.md'])
  assert.equal(messages[2].sources, undefined)
  assert.match(ws.calls[0].messages.at(-1).content, /filtered-context/)
  assert.doesNotMatch(ws.calls[0].messages.at(-1).content, /exclude|credentials|hidden|link.txt|large.txt/)
  assert.doesNotMatch(ws.calls[1].messages.at(-1).content, /filtered-context/)
  assert.doesNotMatch(readFileSync(join(ws.dir, 'workspace.json'), 'utf8'), /filtered-context/)
  assert.deepEqual(readdirSync(folder), before)
  assert.equal(readFileSync(sample, 'utf8'), 'filtered-context')

  writeFileSync(sample, 'refreshed-context')
  const routine = await ws.action('routine', {
    botId: 'nova',
    name: 'Refresh',
    prompt: 'Read notes',
    frequency: 'daily',
    start: '2030-01-01T09:00'
  })
  const run = await ws.action('run', routine)
  await waitForIdle(ws, run.id)
  assert.match(ws.calls[2].messages.at(-1).content, /refreshed-context/)
  rmSync(folder, { recursive: true })
  await ws.action('run', routine)
  assert.equal((await waitForIdle(ws, run.id)).error, 'FOLDER_UNAVAILABLE')
  assert.equal(ws.calls.length, 3)
  await ws.action('connectFolder', { id: 'nova', path: '' })
  await ws.action('run', routine)
  assert.equal((await waitForIdle(ws, run.id)).sources, undefined)
  assert.equal(ws.calls.length, 4)
})

test('folder metadata is capped at sixty names and only five newest contents', async (t) => {
  const ws = fixture(t)
  const folder = join(ws.dir, 'data')
  mkdirSync(folder)
  for (let i = 1; i <= 61; i++) {
    const path = join(folder, 'sample-' + i + '.csv')
    writeFileSync(path, 'value-' + i)
    utimesSync(path, 10000 + i, 10000 + i)
  }
  await ws.action('connectFolder', { id: 'pixel', path: folder })
  const { id } = await ws.action('send', { botIds: ['pixel'], content: 'compare' })
  const answer = await waitForIdle(ws, id)
  assert.deepEqual(
    answer.sources,
    [61, 60, 59, 58, 57].map((i) => 'sample-' + i + '.csv')
  )
  const text = ws.calls[0].messages.at(-1).content
  assert.match(text, /sample-2\.csv/)
  assert.doesNotMatch(text, /sample-1\.csv|value-56/)
  assert.match(text, /value-61/)
})

test('mentions target only the longest exact name, including spaces and full-width @', async (t) => {
  const { action, calls } = fixture(t)
  const { id } = await action('bot', { name: 'Nova Two (+)' })
  const { id: chat } = await action('chat', { botIds: ['nova', id, 'pixel'] })
  await action('send', { id: chat, content: '请 ＠NOVA Two (+) 检查记录' })
  await nextTurn()
  assert.equal(calls.length, 1)
  assert.match(calls[0].messages[0].content, /Nova Two \(\+\)/)
  await action('send', { id: chat, content: '@Nova 和 @Pixel 请处理 novatwo@nova.com 的材料' })
  await nextTurn()
  assert.equal(calls.length, 3)
  assert.match(calls[1].messages[0].content, /Nova，/)
  assert.match(calls[2].messages[0].content, /Pixel，/)
})

test('strict alternating chat templates get complete turns after group replies and failed runs', async (t) => {
  const { action, calls, snapshot } = fixture(t)
  const { id } = await action('send', { botIds: ['nova', 'sage'], content: 'group prompt' })
  await nextTurn()
  await action('send', { id, content: '@Sage next' })
  await nextTurn()
  const followup = calls.at(-1).messages
  assert.deepEqual(
    followup.map((m) => m.role),
    ['system', 'user', 'assistant', 'user']
  )
  assert.match(followup[2].content, /\[Nova\] hello 你好\n\nhello 你好/)
  const failing = fixture(t, {
    async status() {
      return { models: [] }
    }
  })
  const { id: newId } = await failing.action('send', { botIds: ['nova'], content: 'failed question' })
  await nextTurn()
  assert.equal(failing.snapshot().chats[0].messages[1].error, 'NO_MODEL')
  await failing.action('send', { id: newId, content: 'a clean request', model: 'local/test' })
  await nextTurn()
  assert.deepEqual(
    failing.calls[0].messages.map((m) => m.role),
    ['system', 'user']
  )
  assert.equal(failing.calls[0].messages[1].content, 'a clean request')
  assert.equal(snapshot().chats[0].messages.length, 5)
})

test('a length-limited response remains available for continuation, never for automatic file approval', async (t) => {
  let followup
  const { action, snapshot } = fixture(t, {
    async *chat({ messages }) {
      if (messages.length === 2) {
        yield 'First section'
        throw new Error('GENERATION_LIMIT')
      }
      followup = messages
      yield 'Second section'
    }
  })
  const { id } = await action('send', { botIds: ['nova'], content: 'draft', createFile: true })
  await nextTurn()
  const message = snapshot().chats[0].messages.at(-1)
  assert.equal(message.content, 'First section')
  assert.equal(message.error, 'GENERATION_LIMIT')
  assert.equal(message.proposal, undefined)
  await assert.rejects(action('propose', { id, messageId: message.id }), /INVALID/)
  await action('send', { id, content: 'continue' })
  await nextTurn()
  assert.equal(followup.at(-2).content, 'First section')
  assert.equal(snapshot().chats[0].messages.at(-1).content, 'Second section')
})

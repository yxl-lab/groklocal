import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, writeFile, rm, readdir, stat, mkdir, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as next } from 'node:timers/promises'
import { createByok } from '../server/byok.mjs'
import { createEngine } from '../server/engine.mjs'
import { createWorkspace } from '../server/workspace.mjs'
import { serve } from '../server/http.mjs'

const provider = 'openai',
  model = 'example-model',
  id = 'byok/' + provider + '/' + model
const key = 'test-' + randomUUID()
const config = { provider, model, key, persist: false }
const send = { botIds: ['nova'], model: id, content: 'Only this message', consent: { model: id } }
async function directory(t) {
  const dir = await mkdtemp(join(tmpdir(), 'groklocal-byok-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}
function mockStorage() {
  const vault = new Map()
  return {
    async encryptStringAsync(text) {
      const token = randomBytes(32)
      vault.set(token.toString('hex'), text)
      return token
    },
    async decryptStringAsync(token) {
      const result = vault.get(token.toString('hex'))
      if (!result) throw Error('Locked')
      return { result }
    }
  }
}
function recorder(calls) {
  return async function* (req) {
    calls.push(req)
    yield 'OK'
  }
}
test('browser profiles are ephemeral, write-only, and excluded from local auto selection', async (t) => {
  const dir = await directory(t),
    calls = []
  const api = createByok(dir, { remoteChat: recorder(calls) })
  assert.equal(api.status().persistent, false)
  await assert.rejects(api.configure('save', { ...config, persist: true }), /BYOK_STORAGE/)
  await api.configure('save', config)
  assert.equal(calls.length, 0)
  assert.deepEqual(api.status().profiles, [{ provider, model, id, persist: false }])
  assert.ok(!JSON.stringify(api.status()).includes(key))
  await api.configure('test', {
    provider,
    model,
    messages: [{ content: 'private' }],
    url: 'https://example.org/'
  })
  assert.equal(calls[0].key, key)
  assert.deepEqual(calls[0].messages, [{ role: 'user', content: 'Reply only with OK.' }])
  assert.deepEqual(await readdir(dir), [])
  api.close()
  assert.deepEqual(createByok(dir).status().profiles, [])
})
test('persistent envelope binds model and provider, supports rotation, restart, session downgrade and removal', async (t) => {
  const dir = await directory(t),
    calls = [],
    storage = mockStorage()
  const open = () => createByok(dir, { storage, remoteChat: recorder(calls) })
  let api = open()
  const path = join(dir, 'api-key-openai.json')
  await api.configure('save', { ...config, persist: true })
  assert.ok(!(await readFile(path, 'utf8')).includes(key))
  if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o777, 0o600)
  api.close()
  api = open()
  assert.equal(api.status().profiles[0].persist, true)
  await api.configure('test', { provider, model })
  assert.equal(calls.at(-1).key, key)
  await api.configure('save', { provider, model: 'second', persist: true })
  assert.throws(() => api.assertConfigured(id), /BYOK_MISSING/)
  const rotated = 'new-' + randomUUID()
  await api.configure('save', { provider, model, key: rotated, persist: true })
  const other = join(dir, 'api-key-xai.json')
  await copyFile(path, other)
  api.close()
  api = open()
  await assert.rejects(api.configure('test', { provider: 'xai', model }), /BYOK_STORAGE/)
  assert.equal(calls.length, 1)
  await api.configure('delete', { provider: 'xai' })
  await api.configure('save', { provider, model, persist: false })
  await api.configure('test', { provider, model })
  assert.equal(calls.at(-1).key, rotated)
  assert.deepEqual(await readdir(dir), [])
  await api.configure('save', { provider, model, persist: true })
  await api.configure('delete', { provider })
  await assert.rejects(api.configure('test', { provider, model }), /BYOK_MISSING/)
  assert.deepEqual(open().status().profiles, [])
  assert.deepEqual(await readdir(dir), [])
})
test('bad or unavailable OS storage does not replace a working profile or fall back to plaintext', async (t) => {
  const dir = await directory(t),
    storage = mockStorage()
  const api = createByok(dir, { storage })
  await api.configure('save', { ...config, persist: true })
  const path = join(dir, 'api-key-openai.json')
  const original = await readFile(path)
  storage.encryptStringAsync = async () => {
    throw Error(key)
  }
  await assert.rejects(
    api.configure('save', { ...config, key: 'replacement', persist: true }),
    /^Error: BYOK_STORAGE$/
  )
  assert.deepEqual(await readFile(path), original)
  await writeFile(path, '{bad json')
  const reload = createByok(dir, { storage })
  assert.ok(reload.status().storageWarning)
  assert.equal(reload.status().profiles.length, 0)
  await reload.configure('save', config)
  assert.equal(reload.status().storageWarning, false)
  assert.deepEqual(await readdir(dir), [])
})
test('rejects unknown vendors, invalid model paths, accidental keys in model fields and malformed keys', async (t) => {
  const calls = [],
    api = createByok(await directory(t), { remoteChat: recorder(calls) })
  for (const bad of [
    { provider: 'https://example.org' },
    { provider: '__proto__' },
    { model: key },
    { model: '../bad' },
    { model: 'https://example.org/test' },
    { model: 'sk-invalid' },
    { key: 'a b' },
    { key: 'a\r\nb' },
    { key: ' ' },
    { model: 42 }
  ]) {
    await assert.rejects(api.configure('test', { ...config, ...bad }), /INVALID|BYOK_/)
  }
  assert.equal(calls.length, 0)
})
async function fixture(t, remoteChat) {
  const dir = await mkdtemp(join(tmpdir(), 'groklocal-byok-service-')),
    calls = []
  const engine = createEngine(dir, { remoteChat: remoteChat || recorder(calls) })
  const workspace = createWorkspace(dir, engine)
  const server = await serve({ dataDir: dir, workspace, engine })
  t.after(async () => {
    try {
      await server.close()
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + new URL(server.url).hash.slice(1)
  }
  async function post(path, body, auth = headers) {
    const r = await fetch(server.origin + '/api/' + path, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify(body)
    })
    const result = await r.json()
    assert.ok(!JSON.stringify(result).includes(key))
    return { status: r.status, result }
  }
  return { engine, dir, calls, workspace, post, headers, server }
}
test('localhost protects key management with the session token and origin checks, never returns secrets', async (t) => {
  const { post, headers, server, dir, calls } = await fixture(t)
  assert.equal((await post('byok/save', config, {})).status, 401)
  assert.equal((await post('byok/test', config, { ...headers, origin: 'https://example.com' })).status, 403)
  assert.equal((await post('byok/delete', { provider }, {})).status, 401)
  assert.equal((await post('byok/read', { provider })).status, 404)
  assert.deepEqual((await post('byok/save', config)).result, { ok: true })
  const state = await (await fetch(server.origin + '/api/status', { headers })).json()
  assert.equal(state.byok.profiles[0].id, id)
  assert.ok(!JSON.stringify(state).includes(key))
  assert.ok(!state.models.includes(id))
  assert.equal(calls.length, 0)
  assert.equal((await post('byok/test', { provider, model })).status, 200)
  assert.equal((await post('command', { op: 'send', args: send })).status, 200)
  await next()
  assert.equal(calls.length, 2)
  assert.ok(!(await readFile(join(dir, 'workspace.json'), 'utf8')).includes(key))
  assert.equal((await post('byok/delete', { provider })).status, 200)
  assert.equal((await post('command', { op: 'send', args: send })).result.error, 'BYOK_MISSING')
})
test('consent is model-bound and per turn, routines and automatic defaults cannot use remote models', async (t) => {
  const { engine, workspace, calls } = await fixture(t)
  const { action, snapshot } = workspace
  await engine.byok.configure('save', config)
  await assert.rejects(action('settings', { model: id }), /BYOK_CONSENT/)
  for (const consent of [undefined, true, { model: 'byok/xai/example' }]) {
    await assert.rejects(action('send', { ...send, consent }), /BYOK_CONSENT/)
  }
  await assert.rejects(engine.chat({ model: id, messages: [] }).next(), /BYOK_CONSENT/)
  const routine = await action('routine', {
    botId: 'nova',
    name: 'Scheduled',
    prompt: 'Private',
    frequency: 'daily',
    start: '2099-01-02T15:00'
  })
  await assert.rejects(action('run', { id: routine.id, model: id }), /BYOK_CONSENT/)
  assert.equal(calls.length, 0)
  assert.deepEqual(snapshot().chats, [])
  const chat = await action('send', send)
  await next()
  await assert.rejects(action('send', { id: chat.id, model: id, content: 'again' }), /BYOK_CONSENT/)
  assert.equal(calls.length, 1)
  assert.equal(snapshot().chats[0].messages.at(-1).externalModel, id)
})
test('outbound context excludes history, memory, and folder until each option is selected', async (t) => {
  const { dir, engine, workspace, calls } = await fixture(t)
  const { action } = workspace
  await engine.byok.configure('save', config)
  const path = join(dir, 'materials')
  await mkdir(path)
  await writeFile(join(path, 'brief.md'), 'FOLDER-PRIVATE')
  await action('connectFolder', { id: 'nova', path })
  await action('bot', { id: 'nova', memory: 'MEMORY-PRIVATE', instructions: 'ROLE-CONTENT' })
  const { id: skillId } = await action('skill', { name: 'Edit', prompt: 'SKILL-CONTENT' })
  const { id: chatId } = await action('send', {
    ...send,
    content: 'HISTORY-PRIVATE',
    attachments: [{ name: 'first.md', text: 'OLD-ATTACHMENT' }]
  })
  await next()
  await action('send', {
    ...send,
    id: chatId,
    skillId,
    attachments: [{ name: 'current.md', text: 'CURRENT-ATTACHMENT' }]
  })
  await next()
  const outbound = () => JSON.stringify(calls.at(-1).messages)
  assert.doesNotMatch(outbound(), /PRIVATE|OLD-ATTACHMENT|brief.md|在用户本机上运行/)
  for (const text of ['Only this message', 'CURRENT-ATTACHMENT', 'SKILL-CONTENT', 'ROLE-CONTENT'])
    assert.ok(outbound().includes(text))
  for (const which of ['history', 'memory', 'folder']) {
    await action('send', { ...send, id: chatId, consent: { model: id, [which]: true } })
    for (let tries = 0; tries < 200 && workspace.snapshot().chats[0].busy; tries++)
      await new Promise((r) => setTimeout(r, 5))
    assert.equal(outbound().includes('FOLDER-PRIVATE'), which === 'folder')
    assert.equal(outbound().includes('MEMORY-PRIVATE'), which === 'memory')
    assert.equal(outbound().includes('HISTORY-PRIVATE'), which === 'history')
    assert.equal(outbound().includes('OLD-ATTACHMENT'), which === 'history')
  }
})
test('provider failures are sanitized and never create a file proposal or silently fall back', async (t) => {
  const { engine, workspace } = await fixture(t, async function* () {
    yield 'partial'
    throw Error('API error ' + key)
  })
  await engine.byok.configure('save', config)
  await workspace.action('send', { ...send, createFile: true })
  await next()
  const last = workspace.snapshot().chats[0].messages.at(-1)
  assert.equal(last.error, 'BYOK_FAILED')
  assert.equal(last.content, 'partial')
  assert.equal(last.proposal, undefined)
  assert.ok(!JSON.stringify(workspace.snapshot()).includes(key))
})

test('changing bot memory, skills or credentials during a group turn blocks subsequent requests', async (t) => {
  for (const change of ['bot', 'skill', 'key']) {
    let resume
    const hold = new Promise((resolve) => {
      resume = resolve
    })
    let calls = 0
    const { engine, workspace } = await fixture(t, async function* () {
      calls++
      await hold
      yield 'First reply'
    })
    await engine.byok.configure('save', config)
    const { id: skillId } = await workspace.action('skill', { name: 'Demo', prompt: 'Original' })
    await workspace.action('send', {
      ...send,
      consent: { model: id, memory: true },
      botIds: ['nova', 'sage'],
      skillId
    })
    await next()
    assert.equal(calls, 1)
    if (change === 'bot') await workspace.action('bot', { id: 'sage', memory: 'New private memory' })
    if (change === 'skill') await workspace.action('skill', { id: skillId, prompt: 'New skill' })
    if (change === 'key') await engine.byok.configure('save', { ...config, key: 'new-test-value' })
    resume()
    await next()
    assert.equal(calls, 1)
    assert.equal(workspace.snapshot().chats[0].messages.at(-1).error, 'BYOK_CHANGED')
  }
})

test('an unavailable OS keystore still allows explicit desktop removal without resurrecting an older key', async (t) => {
  const dir = await directory(t),
    storage = mockStorage()
  const saved = createByok(dir, { storage, desktop: true })
  await saved.configure('save', { ...config, persist: true })
  saved.close()
  const browser = createByok(dir)
  assert.deepEqual(browser.status().profiles, [])
  await browser.configure('delete', { provider })
  const locked = createByok(dir, { desktop: true })
  assert.equal(locked.status().persistent, false)
  assert.equal(locked.status().profiles[0].persist, true)
  await assert.rejects(locked.configure('test', { provider, model }), /BYOK_STORAGE/)
  await locked.configure('delete', { provider })
  assert.deepEqual(createByok(dir, { storage }).status().profiles, [])
})

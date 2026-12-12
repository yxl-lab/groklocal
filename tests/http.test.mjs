import { test } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { createInterface } from 'node:readline'
import { serve } from '../server/http.mjs'
import { createWorkspace } from '../server/workspace.mjs'

async function fixture(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'groklocal-http-'))
  const dataDir = join(dir, 'data')
  const engine = {
    async status() {
      return { models: ['local/test'], supported: false }
    },
    async *chat() {
      yield '你好'
    },
    async close() {},
    ...options.engine
  }
  const workspace = createWorkspace(dataDir, engine)
  const service = await serve({ ...options, dataDir, engine, workspace })
  t.after(async () => {
    await service.close()
    await rm(dir, { recursive: true, force: true })
  })
  const { origin, url } = service
  const auth = 'Bearer ' + new URL(url).hash.slice(1)
  const headers = { authorization: auth, origin, 'content-type': 'application/json' }

  // Use node:http so the tests can set the exact Host and Origin the server sees.
  function call(path, body, overrides) {
    return new Promise((resolve, reject) => {
      const req = request(
        origin,
        {
          path: '/api/' + path,
          method: body === undefined ? 'GET' : 'POST',
          headers: { ...headers, ...overrides },
          signal: AbortSignal.timeout(5000)
        },
        (res) => {
          let text = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => {
            text += chunk
          })
          res.on('error', reject)
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(text) })
            } catch (err) {
              reject(err)
            }
          })
        }
      )
      req.on('error', reject)
      req.end(typeof body === 'string' ? body : JSON.stringify(body))
    })
  }
  return { dir, dataDir, origin, url, headers, call, workspace }
}

test('per-launch token protects APIs, requires loopback host and matching browser origin', async (t) => {
  const a = await fixture(t)
  const b = await fixture(t)
  assert.match(a.url, /^http:\/\/127\.0\.0\.1:\d+\/#\w{64}$/)
  assert.notEqual(a.headers.authorization, b.headers.authorization)
  const unauthenticated = await fetch(a.origin + '/api/status')
  assert.equal(unauthenticated.status, 401)
  await unauthenticated.body.cancel()
  assert.equal((await a.call('stream', undefined, { authorization: b.headers.authorization })).status, 401)
  assert.equal((await a.call('status', undefined, { host: 'invalid.test' })).status, 403)
  for (const origin of ['null', b.origin, 'https://invalid.test']) {
    const res = await a.call('command', { op: 'settings', args: { language: 'en' } }, { origin })
    assert.equal(res.status, 403)
    assert.equal(res.headers['access-control-allow-origin'], undefined)
  }
  assert.equal(a.workspace.snapshot().settings.language, 'zh')
  const status = await a.call('status')
  assert.equal(status.status, 200)
  assert.deepEqual(status.data.models, ['local/test'])
  assert.equal(status.headers['cache-control'], 'no-store')
  assert.equal(status.headers['cross-origin-resource-policy'], 'same-origin')
  assert.match(status.headers['content-security-policy'], /connect-src 'self'/)
})

test('commands require bounded JSON objects and validate their arguments', async (t) => {
  const { call, workspace } = await fixture(t)
  const valid = { op: 'settings', args: { language: 'en' } }
  assert.equal((await call('command', valid, { 'content-type': 'text/plain' })).status, 400)
  for (const body of ['{', '42', 'null', '[]', '""', '{}', { op: 'settings', args: [] }]) {
    const res = await call('command', body)
    assert.equal(res.status, 400)
    assert.equal(res.data.error, 'INVALID')
  }
  const oversized = await call('command', { ...valid, padding: 'x'.repeat(1024 * 1024) })
  assert.equal(oversized.status, 400)
  assert.equal(oversized.data.error, 'TOO_LARGE')
  assert.equal(workspace.snapshot().settings.language, 'zh')
  assert.equal((await call('unknown')).status, 404)
  assert.equal((await call('command')).status, 404)
  const accepted = await call('command', valid)
  assert.equal(accepted.status, 200)
  assert.equal(accepted.data.state.settings.language, 'en')
  assert.equal(accepted.data.revision, 1)
})

test(
  'authenticated NDJSON publishes initial state, partial text and completed answer',
  { timeout: 10000 },
  async (t) => {
    const first = Promise.withResolvers()
    const last = Promise.withResolvers()
    const { origin, headers, call } = await fixture(t, {
      engine: {
        async *chat() {
          await first.promise
          yield '你好'
          await last.promise
          yield ' world'
        }
      }
    })
    const response = await fetch(origin + '/api/stream', { headers })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /application\/x-ndjson/)
    const input = Readable.fromWeb(response.body)
    const lines = createInterface({ input })
    const it = lines[Symbol.asyncIterator]()
    async function packet() {
      const { done, value } = await it.next()
      assert.equal(done, false)
      return JSON.parse(value)
    }
    try {
      const initial = await packet()
      assert.equal(initial.revision, 0)
      assert.deepEqual(initial.state.chats, [])
      const send = await call('command', { op: 'send', args: { botIds: ['nova'], content: 'hi' } })
      assert.equal(send.status, 200)
      const pending = await packet()
      const chat = pending.state.chats[0]
      assert.equal(chat.id, send.data.result.id)
      assert.equal(chat.busy, true)
      assert.equal(chat.messages.at(-1).content, '')
      first.resolve()
      const partial = await packet()
      assert.ok(partial.revision > pending.revision)
      assert.equal(partial.state, undefined)
      assert.equal(partial.changes[0].id, chat.id)
      assert.equal(partial.changes[0].message.id, chat.messages.at(-1).id)
      assert.equal(partial.changes[0].message.content, '你好')
      last.resolve()
      const complete = await packet()
      assert.equal(complete.state.chats[0].busy, false)
      assert.ok(complete.revision > partial.revision)
      assert.equal(complete.state.chats[0].messages.at(-1).content, '你好 world')
    } finally {
      first.resolve()
      last.resolve()
      lines.close()
      input.destroy()
    }
  }
)

test('only native selection grants a folder, cancellation preserves it and disconnect is allowed', async (t) => {
  const choices = []
  let selected
  const { call, workspace, dir } = await fixture(t, {
    desktop: true,
    chooseFolder: async (name) => {
      choices.push(name)
      return selected
    }
  })
  const current = () => workspace.snapshot().bots.find((b) => b.id === 'nova').folder
  const id = 'nova'
  const connect = (path) => call('command', { op: 'connectFolder', args: { id, path } })
  assert.equal((await connect(dir)).status, 403)
  await call('command', { op: 'bot', args: { id, folder: dir } })
  assert.equal(current(), undefined)
  assert.equal((await call('folder', { id: 'missing' })).data.error, 'NOT_FOUND')
  assert.equal(choices.length, 0)
  selected = join(dir, 'allowed')
  await mkdir(selected)
  const response = await call('folder', { id, path: dir })
  assert.equal(response.status, 200)
  assert.equal(current(), selected)
  selected = undefined
  await call('folder', { id })
  assert.equal(current(), join(dir, 'allowed'))
  assert.deepEqual(choices, ['Nova', 'Nova'])
  assert.equal((await connect('')).status, 200)
  assert.equal(current(), '')
})

test('browser-only service exposes no desktop folder picker or OS folder opener', async (t) => {
  const { call } = await fixture(t)
  assert.equal((await call('folder', { id: 'nova' })).status, 404)
  assert.equal((await call('open', {})).status, 404)
})

test('file endpoint reads only small Markdown files in outputs and refuses traversal', async (t) => {
  const opened = []
  const { dataDir, call } = await fixture(t, { openOutputs: async (path) => opened.push(path) })
  const folder = join(dataDir, 'outputs')
  await writeFile(join(dataDir, 'outside.md'), 'private')
  await writeFile(join(folder, '测试.md'), '本地文本')
  await writeFile(join(folder, 'other.txt'), 'not a report')
  await mkdir(join(folder, 'dir.md'))
  assert.equal((await call('open', { path: dataDir })).status, 200)
  assert.deepEqual(opened, [folder])
  const list = await call('files')
  assert.deepEqual(
    list.data.map((file) => file.name),
    ['测试.md']
  )
  const report = await call('file', { name: '测试.md' })
  assert.deepEqual(report.data, { name: '测试.md', text: '本地文本' })
  await writeFile(join(folder, 'large.md'), Buffer.alloc(1024 * 1024 + 1))
  for (const name of [
    '../outside.md',
    '..\\outside.md',
    'c:outside.md',
    '/outside.md',
    'x\0.md',
    'other.txt',
    'dir.md',
    'large.md',
    42
  ]) {
    const res = await call('file', { name })
    assert.equal(res.status, 400)
    assert.equal(res.data.text, undefined)
  }
  const missing = await call('file', { name: 'missing.md' })
  assert.equal(missing.status, 404)
  assert.equal(JSON.stringify(missing.data).includes(dataDir), false)
})

test('file links and a replaced output directory never redirect reads or open requests', async (t) => {
  const opened = []
  const { dir, dataDir, call } = await fixture(t, { openOutputs: async (path) => opened.push(path) })
  const folder = join(dataDir, 'outputs')
  const target = join(dir, 'private.md')
  await writeFile(target, 'private')
  if (process.platform !== 'win32') {
    await symlink(target, join(folder, 'link.md'))
    assert.deepEqual((await call('files')).data, [])
    assert.ok((await call('file', { name: 'link.md' })).status >= 400)
  }
  await rm(folder, { recursive: true })
  await symlink(dir, folder, 'junction')
  const list = await call('files')
  const file = await call('file', { name: 'private.md' })
  const open = await call('open', {})
  assert.ok(list.status >= 400 && file.status >= 400 && open.status >= 400)
  assert.deepEqual(opened, [])
})

test('starting and cancelling an install is authenticated and never accepts arbitrary model URLs', async (t) => {
  const actions = []
  const { call } = await fixture(t, {
    engine: {
      async install(...args) {
        actions.push(['start', ...args])
      },
      async cancelInstall(...args) {
        actions.push(['cancel', ...args])
      }
    }
  })
  assert.equal((await call('install', { url: 'https://invalid.test' })).status, 202)
  assert.equal((await call('cancel-install', {}, { authorization: 'wrong' })).status, 401)
  assert.equal((await call('cancel-install', {})).status, 200)
  assert.deepEqual(actions, [['start'], ['cancel']])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { createEngine } from '../server/engine.mjs'

// Intercept HTTP before any socket opens so tests never touch a user's local services.
async function fixture(t, reply) {
  const dataDir = await mkdtemp(join(tmpdir(), 'groklocal-test-'))
  const engine = createEngine(dataDir)
  t.after(async () => {
    await engine.close()
    await rm(dataDir, { recursive: true, force: true })
  })
  const calls = []
  t.mock.method(http, 'request', (options, receive) => {
    const req = new EventEmitter()
    req.end = (body) => {
      const payload = body && JSON.parse(body)
      calls.push({ ...options, payload })
      let result
      if (options.path === '/api/tags') {
        result = {
          models: [
            { name: 'qwen:3b' },
            { name: 'mistral:cloud' },
            { name: 'qwen3-32b-cloud' },
            { name: 'local-alias', remote_host: 'https://example.invalid' },
            { name: 'second-alias', remote_model: 'some-model' }
          ]
        }
      } else if (options.path === '/v1/models') {
        result = { data: [{ id: 'org/model' }, { id: 'text-embedding-small' }, { id: 'x-cloud' }] }
      } else {
        result = reply(options, payload)
      }
      const bytes = Buffer.from(typeof result === 'string' ? result : JSON.stringify(result))
      // Deliberately split UTF-8 sequences and line delimiters.
      const response = Readable.from(
        Array.from(bytes, (byte) => Buffer.from([byte])),
        { objectMode: false }
      )
      response.statusCode = result.status ?? 200
      response.headers = result.headers ?? {}
      receive(response)
    }
    return req
  })
  return { engine, dataDir, calls }
}

const messages = [
  { role: 'system', content: 'Nova' },
  { role: 'user', content: '你好' }
]
async function generate(engine, model, signal) {
  const chunks = []
  for await (const chunk of engine.chat({ model, messages, signal })) chunks.push(chunk)
  return chunks
}

test('discover and use only models advertised as local, on fixed loopback addresses', async (t) => {
  const { engine, calls } = await fixture(t)
  const status = await engine.status()
  assert.deepEqual(status.models, ['ollama/qwen:3b', 'lmstudio/org/model'])
  assert.deepEqual(
    calls.map((c) => [c.hostname, c.port, c.path]),
    [
      ['127.0.0.1', 11434, '/api/tags'],
      ['127.0.0.1', 1234, '/v1/models']
    ]
  )
  for (const id of ['ollama/mistral:cloud', 'ollama/local-alias', 'lmstudio/x-cloud', 'ollama/unknown']) {
    await assert.rejects(generate(engine, id), /model_unavailable/)
  }
  await assert.rejects(generate(engine, 'https://invalid.example/api'), /invalid_model/)
  assert.ok(calls.every((c) => c.method === 'GET' && !c.payload))
})

test('Ollama NDJSON handles UTF-8 fragments, final tokens and default selection', async (t) => {
  const { engine, calls } = await fixture(
    t,
    () => '{"message":{"content":"世"},"done":false}\n{"message":{"content":"界"},"done":true}'
  )
  assert.deepEqual(await generate(engine, ''), ['世', '界'])
  const call = calls.at(-1)
  assert.equal(call.path, '/api/chat')
  assert.equal(call.port, 11434)
  assert.deepEqual(call.payload.messages, messages)
  assert.equal(call.payload.model, 'qwen:3b')
  assert.equal(call.payload.think, false)
})

test('LM Studio SSE preserves namespaced IDs and skips control events', async (t) => {
  const { engine, calls } = await fixture(t, () =>
    [
      ': keepalive',
      '',
      'data: {"choices":[{"delta":{"role":"assistant"}}]}',
      '',
      'data: {"choices":[{"delta":{"content":"你好！"}}]}',
      '',
      'data: [DONE]',
      ''
    ].join('\r\n')
  )
  assert.deepEqual(await generate(engine, 'lmstudio/org/model'), ['你好！'])
  const call = calls.at(-1)
  assert.equal(call.path, '/v1/chat/completions')
  assert.equal(call.port, 1234)
  assert.equal(call.payload.model, 'org/model')
})

test('redirects, malformed/truncated output, empty answers and context errors are not successes', async (t) => {
  const replies = [
    { status: 307, headers: { location: 'https://invalid.example' } },
    '{bad json}',
    '{"message":{"content":"incomplete"}}',
    '{"done":true}',
    { status: 400, error: 'Context length exceeded' }
  ]
  const { engine, calls } = await fixture(t, () => replies.shift())
  for (const code of [
    'inference_failed',
    'inference_failed',
    'inference_failed',
    'empty_response',
    'context_too_long'
  ]) {
    await assert.rejects(generate(engine, 'ollama/qwen:3b'), { message: code })
  }
  assert.equal(calls.length, 10)
  assert.ok(calls.every((c) => c.hostname === '127.0.0.1'))
  await assert.rejects(generate(engine, 'ollama/qwen:3b', AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(calls.length, 10)
})

test('invalid runtime download fails verification and leaves no executable behind', async (t) => {
  const { engine, dataDir } = await fixture(t)
  t.mock.method(globalThis, 'fetch', async (url) => {
    const response = new Response('not a release archive')
    Object.defineProperty(response, 'url', { value: url })
    return response
  })
  if (!(await engine.status()).supported) {
    await assert.rejects(engine.install(), /unsupported_platform/)
    return
  }
  await assert.rejects(engine.install(), (error) => error.cause?.message === 'checksum_mismatch')
  assert.deepEqual(await readdir(join(dataDir, 'runtime')), [])
  const status = await engine.status()
  assert.equal(status.error, 'install_failed')
  assert.equal(status.progress, undefined)
})

// Optional real inference check. Use an existing installation, never fetch test assets.
if (process.env.GROKLOCAL_TEST_DIR) {
  test(
    'installed model streams Chinese and English on a private socket',
    { timeout: 150_000 },
    async (t) => {
      const engine = createEngine(process.env.GROKLOCAL_TEST_DIR)
      t.after(() => engine.close())
      const model = (await engine.status()).models.find((id) => id.startsWith('managed/'))
      assert.ok(model, 'GROKLOCAL_TEST_DIR must point to app data containing an installed runtime')
      for (const [content, expected] of [
        ['请用中文写一句早安问候。', /[\p{Script=Han}]/u],
        ['Write a short greeting in English.', /[a-z]+/i]
      ]) {
        let result = ''
        for await (const chunk of engine.chat({ model, messages: [{ role: 'user', content }] }))
          result += chunk
        assert.match(result, expected)
      }
    }
  )
}

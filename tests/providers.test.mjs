import { test } from 'node:test'
import assert from 'node:assert/strict'
import { providerChat, providers, validModel } from '../server/providers.mjs'

const key = 'sk-not-a-real-key-123456'
const messages = [
  { role: 'system', content: '本机助手' },
  { role: 'user', content: '第一问' },
  { role: 'assistant', content: 'first reply' },
  { role: 'user', content: '继续' }
]
const requests = {
  openai: 'api.openai.com/v1/chat/completions',
  anthropic: 'api.anthropic.com/v1/messages',
  gemini:
    'generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:streamGenerateContent?alt=sse',
  xai: 'api.x.ai/v1/chat/completions',
  deepseek: 'api.deepseek.com/chat/completions',
  'qwen-cn': 'dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  'qwen-intl': 'dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
  moonshot: 'api.moonshot.cn/v1/chat/completions',
  zhipu: 'open.bigmodel.cn/api/paas/v4/chat/completions',
  mistral: 'api.mistral.ai/v1/chat/completions',
  openrouter: 'openrouter.ai/api/v1/chat/completions',
  groq: 'api.groq.com/openai/v1/chat/completions'
}

const event = (value) => 'data: ' + JSON.stringify(value) + '\n\n'
const delta = (content, reason = null) =>
  event({ choices: [{ delta: { content }, finish_reason: reason }] })
const end = 'data: [DONE]\n\n'
const stream = (body) =>
  new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } })

function input(provider = 'openai') {
  return { provider, model: providers.find((p) => p.id === provider).models[0], messages, key }
}

// Always inject the transport. A missing fixture must never make a real request.
async function collect(fetchImpl, options = {}, output = []) {
  assert.equal(typeof fetchImpl, 'function')
  for await (const token of providerChat({ ...input(), ...options }, fetchImpl)) output.push(token)
  return output.join('')
}

test('every catalog entry has an immutable HTTPS destination and a streaming request with one auth header', async () => {
  assert.deepEqual(providers.map((p) => p.id).sort(), Object.keys(requests).sort())
  assert.ok(Object.isFrozen(providers))
  for (const p of providers) {
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.models))
    assert.ok(p.models.length && p.models.every((model) => validModel(p.id, model)))
    const options = input(p.id)
    const response =
      {
        anthropic:
          event({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } }) +
          event({ type: 'message_stop' }),
        gemini: event({ candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }] })
      }[p.id] ?? delta('ok', 'stop') + end
    let request
    const text = await collect(async (url, init) => {
      request = { url, ...init }
      return stream(response)
    }, options)
    assert.equal(text, 'ok')
    assert.equal(request.url, 'https://' + requests[p.id])
    assert.equal(new URL(request.url).hostname, p.host)
    assert.equal(request.method, 'POST')
    assert.equal(request.redirect, 'error')
    assert.equal(request.credentials, 'omit')
    assert.equal(request.cache, 'no-store')
    assert.ok(request.signal instanceof AbortSignal)
    assert.equal(request.body.includes(key), false)
    const headers = new Headers(request.headers)
    assert.equal(headers.get('content-type'), 'application/json')
    assert.equal(headers.get('accept'), 'text/event-stream')
    assert.equal([...headers.values()].filter((value) => value.includes(key)).length, 1)
    const body = JSON.parse(request.body)
    if (p.id === 'gemini') {
      assert.equal(headers.get('x-goog-api-key'), key)
      assert.deepEqual(body.systemInstruction, { parts: [{ text: messages[0].content }] })
      assert.deepEqual(
        body.contents,
        messages
          .slice(1)
          .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }))
      )
      assert.ok(body.generationConfig.maxOutputTokens > 0)
    } else {
      assert.equal(body.model, options.model)
      assert.equal(body.stream, true)
      if (p.id === 'anthropic') {
        assert.equal(headers.get('x-api-key'), key)
        assert.ok(headers.has('anthropic-version'))
        assert.equal(body.system, messages[0].content)
        assert.deepEqual(body.messages, messages.slice(1))
      } else {
        assert.equal(headers.get('authorization'), 'Bearer ' + key)
        if (p.id === 'moonshot') {
          assert.equal(body.reasoning_effort, 'low')
          assert.equal(body.messages.length, 2)
          assert.deepEqual(body.messages[0], messages[0])
          assert.equal(body.messages[1].role, 'user')
          assert.ok(body.messages[1].content.includes(JSON.stringify(messages.slice(1, -1))))
          assert.ok(body.messages[1].content.endsWith(messages.at(-1).content))
        } else assert.deepEqual(body.messages, messages)
      }
      const limit = ['openai', 'xai', 'groq'].includes(p.id) ? 'max_completion_tokens' : 'max_tokens'
      assert.ok(body[limit] > 0)
    }
  }
})

test('connection checks send only the requested greeting, without other fields or synthetic history', async () => {
  for (const { id } of providers) {
    let body
    const greeting = { role: 'user', content: 'Reply only with OK.' }
    const options = {
      ...input(id),
      messages: [{ ...greeting, reasoning_content: 'private', file: 'attachment.md' }]
    }
    await assert.rejects(
      collect((url, init) => {
        body = JSON.parse(init.body)
        return new Response(null, { status: 401 })
      }, options),
      /BYOK_AUTH/
    )
    if (id === 'gemini') {
      assert.equal(body.systemInstruction, undefined)
      assert.deepEqual(body.contents, [{ role: 'user', parts: [{ text: greeting.content }] }])
    } else {
      assert.equal(body.system, undefined)
      assert.deepEqual(body.messages, [greeting])
    }
  }
})

test('rejects URLs, key-shaped model names, unknown providers and unsafe Gemini paths before transport', async () => {
  assert.equal(validModel('openrouter', 'vendor/chat-v1:free'), true)
  assert.equal(validModel('openai', 'ft:gpt-4o-mini:org::id'), true)
  let calls = 0
  const transport = () => {
    calls++
  }
  for (const model of [
    '',
    'x\n',
    '../other',
    'x?key=y',
    'x#y',
    'a\\b',
    'https://elsewhere.test',
    'a/'.repeat(150),
    key,
    'AIzaSecret'
  ]) {
    assert.equal(validModel('openai', model), false)
    await assert.rejects(collect(transport, { model }), /BYOK_MODEL/)
  }
  for (const model of ['vendor/model', 'model:method', '%2f', 'a\\b', '..']) {
    await assert.rejects(collect(transport, { provider: 'gemini', model }), /BYOK_MODEL/)
  }
  for (const provider of ['constructor', '__proto__', 'unknown']) {
    await assert.rejects(collect(transport, { provider }), /BYOK_MODEL/)
  }
  for (const badKey of ['', 'abc\r\nx-secret: injected', 'key space', '密钥']) {
    await assert.rejects(collect(transport, { key: badKey }), /BYOK_AUTH/)
  }
  assert.equal(calls, 0)
})

test('split UTF-8, SSE comments, CRLF, multiline data and usage events preserve only visible text', async () => {
  const payload =
    ': keep-alive\r\n\r\n' +
    'event: message\r\ndata: {"choices":\r\ndata: [{"delta":{"content":"你好🙂"}}]}\r\n\r\n' +
    event({ choices: [{ delta: { reasoning_content: 'private' } }] }) +
    delta([
      { type: 'thinking', thinking: 'private' },
      { type: 'text', text: ' world' }
    ]) +
    event({ choices: [], usage: { total_tokens: 20 } }) +
    end
  const bytes = new TextEncoder().encode(payload)
  const chunks = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    }
  })
  assert.equal(await collect(() => stream(chunks)), '你好🙂 world')
  assert.equal(await collect(() => stream(delta('CR', 'stop').replaceAll('\n', '\r'))), 'CR')
})

test('Anthropic ignores thinking deltas and requires message_stop, Gemini skips thought parts', async () => {
  const anthropic =
    event({ type: 'message_start' }) +
    event({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'private' } }) +
    event({ type: 'content_block_delta', delta: { type: 'text_delta', text: '明白' } }) +
    event({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })
  await assert.rejects(
    collect(() => stream(anthropic), input('anthropic')),
    /BYOK_FAILED/
  )
  assert.equal(
    await collect(() => stream(anthropic + event({ type: 'message_stop' })), input('anthropic')),
    '明白'
  )
  const gemini =
    event({
      candidates: [
        { content: { parts: [{ thought: true, text: 'private' }, { text: '可见' }, { text: '内容' }] } }
      ]
    }) + event({ candidates: [{ finishReason: 'STOP' }] })
  assert.equal(await collect(() => stream(gemini), input('gemini')), '可见内容')
})

test('HTTP and transport failures give safe machine codes without reflected keys or raw server errors', async () => {
  const sensitive = 'hidden request details ' + key
  const errors = [
    [307, 'BYOK_NETWORK'],
    [400, 'BYOK_AUTH', 'API_KEY_INVALID'],
    [401, 'BYOK_AUTH'],
    [403, 'BYOK_AUTH'],
    [402, 'BYOK_LIMIT'],
    [429, 'BYOK_LIMIT'],
    [404, 'BYOK_MODEL'],
    [400, 'BYOK_MODEL', 'model_not_found'],
    [400, 'context_too_long', 'context_length_exceeded'],
    [413, 'context_too_long'],
    [422, 'BYOK_BLOCKED', 'content_filter'],
    [504, 'BYOK_TIMEOUT'],
    [500, 'BYOK_FAILED']
  ]
  for (const [status, expected, code] of errors) {
    let calls = 0
    await assert.rejects(
      collect(() => {
        calls++
        return Response.json(
          { error: { message: sensitive, code } },
          { status, headers: { Location: 'https://example.invalid' } }
        )
      }),
      (error) => error.message === expected && !error.cause && !error.stack.includes(sensitive)
    )
    assert.equal(calls, 1)
  }
  await assert.rejects(
    collect(() => {
      throw new Error(sensitive)
    }),
    (error) => error.message === 'BYOK_NETWORK' && !error.cause
  )
  await assert.rejects(
    collect(() => {
      throw new DOMException(sensitive, 'TimeoutError')
    }),
    /BYOK_TIMEOUT/
  )
})

test('truncation, safety filters, and in-stream errors never look like a complete reply', async () => {
  for (const [provider, body, expected] of [
    ['openai', delta('partial', 'length'), 'GENERATION_LIMIT'],
    [
      'anthropic',
      event({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }),
      'GENERATION_LIMIT'
    ],
    ['gemini', event({ candidates: [{ finishReason: 'MAX_TOKENS' }] }), 'GENERATION_LIMIT'],
    ['zhipu', delta('blocked', 'sensitive'), 'BYOK_BLOCKED'],
    ['anthropic', event({ type: 'message_delta', delta: { stop_reason: 'refusal' } }), 'BYOK_BLOCKED'],
    ['gemini', event({ promptFeedback: { blockReason: 'SAFETY' } }), 'BYOK_BLOCKED'],
    ['openrouter', event({ error: { code: 429, message: key } }), 'BYOK_LIMIT'],
    ['openai', 'event: error\ndata: ' + key + '\n\n', 'BYOK_FAILED'],
    ['openai', 'data: invalid ' + key + '\n\n', 'BYOK_FAILED'],
    ['openai', delta('interrupted'), 'BYOK_FAILED'],
    ['openai', delta('   ') + end, 'BYOK_FAILED'],
    ['openai', 'data: ' + 'x'.repeat(1_048_577), 'BYOK_FAILED']
  ]) {
    const out = []
    await assert.rejects(
      collect(() => stream(body), input(provider), out),
      (error) => error.message === expected && !error.cause
    )
    if (provider === 'openai' && expected === 'GENERATION_LIMIT') assert.equal(out.join(''), 'partial')
    if (expected === 'BYOK_BLOCKED') assert.equal(out.length, 0)
  }
  await assert.rejects(
    collect(() => new Response(delta('wrong content type') + end)),
    /BYOK_FAILED/
  )
})

test('even a key echoed inside successful deltas is withheld across SSE boundaries', async () => {
  for (const split of [0, 1, 5, key.length - 1]) {
    const out = []
    const reflected = delta('prefix ' + key.slice(0, split)) + delta(key.slice(split), 'stop')
    await assert.rejects(
      collect(() => stream(reflected), {}, out),
      /BYOK_FAILED/
    )
    assert.ok(!out.join('').includes('sk-'))
  }
  assert.equal(await collect(() => stream(delta('tasks') + delta('ketches') + end)), 'tasksketches')
})

test('cancellation before fetch and while reading a pending SSE stream stops transport', async () => {
  const controller = new AbortController()
  controller.abort(new Error(key))
  let calls = 0
  await assert.rejects(
    collect(
      () => {
        calls++
      },
      { signal: controller.signal }
    ),
    { name: 'AbortError', message: 'BYOK_NETWORK' }
  )
  assert.equal(calls, 0)
  for (const timeout of [false, true]) {
    const mid = new AbortController()
    let cancelled = false
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(delta('hello')))
      },
      cancel() {
        cancelled = true
      }
    })
    const iterator = providerChat({ ...input(), signal: mid.signal }, () => stream(body))
    assert.equal((await iterator.next()).value, 'hello')
    const pending = iterator.next()
    mid.abort(timeout ? new DOMException(key, 'TimeoutError') : new Error(key))
    await assert.rejects(pending, timeout ? /BYOK_TIMEOUT/ : /BYOK_NETWORK/)
    assert.equal(cancelled, true)
  }
})

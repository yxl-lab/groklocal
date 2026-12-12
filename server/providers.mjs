// The catalog is public. Only these hosts and paths can receive credentials.
// Model suggestions can change independently of protocol and URL validation.
function entry(id, name, host, models) {
  return Object.freeze({ id, name, host, models: Object.freeze(models) })
}

export const providers = Object.freeze([
  entry('openai', 'OpenAI', 'api.openai.com', ['gpt-5.4-mini', 'gpt-5.4', 'gpt-5.4-nano']),
  entry('anthropic', 'Anthropic', 'api.anthropic.com', [
    'claude-haiku-5-5',
    'claude-sonnet-5-5',
    'claude-opus-5-5'
  ]),
  entry('gemini', 'Google Gemini', 'generativelanguage.googleapis.com', [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash'
  ]),
  entry('xai', 'xAI', 'api.x.ai', ['grok-4.3', 'grok-4.7']),
  entry('deepseek', 'DeepSeek', 'api.deepseek.com', ['deepseek-flash', 'deepseek-v4-pro']),
  entry('qwen-cn', 'Qwen (China)', 'dashscope.aliyuncs.com', ['qwen-plus', 'qwen-flash', 'qwen-max']),
  entry('qwen-intl', 'Qwen (Singapore)', 'dashscope-intl.aliyuncs.com', [
    'qwen-plus',
    'qwen-flash',
    'qwen-max'
  ]),
  entry('moonshot', 'Moonshot Kimi', 'api.moonshot.cn', ['kimi-k3.1-pro', 'kimi-k3']),
  entry('zhipu', 'Zhipu GLM', 'open.bigmodel.cn', ['glm-5.3-flash', 'glm-5.4']),
  entry('mistral', 'Mistral', 'api.mistral.ai', ['mistral-small-latest', 'mistral-large-latest']),
  entry('openrouter', 'OpenRouter', 'openrouter.ai', [
    'openai/gpt-5.4-mini',
    'google/gemini-3.1-flash-lite'
  ]),
  entry('groq', 'Groq', 'api.groq.com', ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'])
])

const catalog = new Map(providers.map((item) => [item.id, item]))
const chatPaths = {
  deepseek: '/chat/completions',
  'qwen-cn': '/compatible-mode/v1/chat/completions',
  'qwen-intl': '/compatible-mode/v1/chat/completions',
  zhipu: '/api/paas/v4/chat/completions',
  openrouter: '/api/v1/chat/completions',
  groq: '/openai/v1/chat/completions'
}

export function validModel(provider, model) {
  if (!catalog.has(provider) || typeof model !== 'string' || !model || model.length > 200) return false
  if (/\.\.|^(sk-|AIza|xai-|gsk_)/.test(model)) return false
  // Only Gemini interpolates a model into a path. Require a single safe segment.
  if (provider === 'gemini') return /^[a-z0-9][a-z0-9._-]*$/i.test(model)
  return model.split('/').every((part) => /^[a-z0-9][a-z0-9_.:@+-]*$/i.test(part))
}

class ProviderError extends Error {}
function fail(code = 'BYOK_FAILED') {
  throw new ProviderError(code)
}

function request(provider, model, key, messages) {
  if (!validModel(provider, model) || model === key) fail('BYOK_MODEL')
  if (typeof key !== 'string' || !/^[!-~]{1,4096}$/.test(key)) fail('BYOK_AUTH')
  const base = 'https://' + catalog.get(provider).host
  const headers = { 'Content-Type': 'application/json', Accept: 'text/event-stream' }
  const turns = messages.map(({ role, content }) => {
    if (!['system', 'user', 'assistant'].includes(role) || typeof content !== 'string') fail()
    return { role, content }
  })
  const max = 4096
  if (provider === 'anthropic' || provider === 'gemini') {
    const system = turns[0]?.role === 'system' ? turns.shift().content : undefined
    if (provider === 'anthropic') {
      headers['x-api-key'] = key
      headers['anthropic-version'] = '2023-06-01'
      const body = { model, system, messages: turns, stream: true, max_tokens: max }
      return { url: base + '/v1/messages', headers, body }
    }
    headers['x-goog-api-key'] = key
    const url = base + '/v1beta/models/' + model + ':streamGenerateContent?alt=sse'
    const body = {
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents: turns.map(({ role, content }) => ({
        role: role === 'assistant' ? 'model' : 'user',
        parts: [{ text: content }]
      })),
      generationConfig: { maxOutputTokens: max }
    }
    return { url, headers, body }
  }
  headers.Authorization = 'Bearer ' + key
  const budget = ['openai', 'xai', 'groq'].includes(provider) ? 'max_completion_tokens' : 'max_tokens'
  const body = { model, messages: turns, stream: true, [budget]: max }
  if (provider === 'moonshot' && /^kimi-k3(?:[.-]|$)/i.test(model)) {
    body.reasoning_effort = 'low'
    // K3 requires the original reasoning for native assistant turns. We store
    // visible text only, so supply the earlier exchange as quoted user context.
    const offset = turns[0]?.role === 'system' ? 1 : 0
    const history = turns.slice(offset, -1)
    if (history.length) {
      const quote = JSON.stringify(history)
      const content =
        'Prior transcript / 先前对话\n' + quote + '\n\nCurrent request / 当前请求\n' + turns.at(-1).content
      body.messages = [...turns.slice(0, offset), { role: 'user', content }]
    }
  }
  if (provider === 'zhipu' && model === 'glm-5.4') body.thinking = { type: 'enabled', clear_thinking: true }
  return { url: base + (chatPaths[provider] || '/v1/chat/completions'), headers, body }
}

// Some APIs use HTTP 400 for every failure, including invalid keys. Inspect only
// a bounded payload and never return remote descriptions or exception causes.
function remoteError(status, error) {
  const detail = typeof error === 'string' ? error : JSON.stringify(error ?? {})
  if (
    [401, 403].includes(status) ||
    /invalid.api.key|api.key.invalid|authentication_error|unauthenticated/i.test(detail)
  )
    fail('BYOK_AUTH')
  if (
    [402, 429].includes(status) ||
    /rate.limit|quota|resource_exhausted|insufficient.balance|billing_error/i.test(detail)
  )
    fail('BYOK_LIMIT')
  if ([408, 504].includes(status)) fail('BYOK_TIMEOUT')
  if (
    status === 413 ||
    /context.length|context.window|too many tokens|prompt is too long|input too long/i.test(detail)
  )
    fail('context_too_long')
  if (
    status === 404 ||
    /model.not.found|invalid.model|unknown.model|model.*(unavailable|does not exist|not supported)|not_found_error/i.test(
      detail
    )
  )
    fail('BYOK_MODEL')
  if (
    /content.filter|safety|moderation|data[_ ]inspection|sensitive.content|prohibited.content/i.test(detail)
  )
    fail('BYOK_BLOCKED')
  fail()
}

async function* chunks(body, signal) {
  if (!body) fail()
  const decoder = new TextDecoderStream('utf-8', { fatal: true })
  yield* body.pipeThrough(decoder, { signal })
}

async function* events(response, signal) {
  if (response.redirected || (response.status >= 300 && response.status < 400)) fail('BYOK_NETWORK')
  if (!response.ok || !/^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
    let detail = ''
    if (response.status === 400 || response.status === 422 || response.ok) {
      for await (const chunk of chunks(response.body, signal)) {
        detail += chunk.slice(0, 16384 - detail.length)
        if (detail.length >= 16384) break
      }
    }
    remoteError(response.status, detail)
  }
  // SSE allows CR, LF and CRLF, multi-line data, comments and named events.
  let pending = '',
    data = '',
    name = '',
    total = 0
  for await (const chunk of chunks(response.body, signal)) {
    if ((total += chunk.length) > 8 * 1024 * 1024) fail()
    pending += chunk
    const end = pending.endsWith('\r') ? pending.length - 1 : pending.length
    const lines = pending.slice(0, end).split(/\r\n|[\r\n]/)
    pending = lines.pop() + pending.slice(end)
    if (pending.length > 1_048_576) fail()
    for (const line of lines) {
      if (line === '') {
        if (data) yield { name, data: data.slice(0, -1) }
        name = data = ''
      } else if (line.startsWith('data:')) {
        data += line.slice(5).replace(/^ /, '') + '\n'
        if (data.length > 1_048_576) fail()
      } else if (line.startsWith('event:')) name = line.slice(6).trim()
    }
  }
  if (pending === '\r' && data) yield { name, data: data.slice(0, -1) }
}

function parse(provider, { name, data }) {
  if (name === 'error') remoteError(0, data)
  if (data.trim() === '[DONE]' && !['anthropic', 'gemini'].includes(provider)) return { done: true }
  const packet = JSON.parse(data)
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) fail()
  if (packet.error || packet.type === 'error')
    remoteError(Number(packet.error?.code), packet.error ?? packet)
  if (provider === 'anthropic') {
    const delta = packet.delta
    const text = packet.type === 'content_block_delta' && delta?.type === 'text_delta' ? delta.text : ''
    return { text, reason: delta?.stop_reason, done: packet.type === 'message_stop' }
  }
  if (provider === 'gemini') {
    const block = packet.promptFeedback?.blockReason
    if (block && block !== 'BLOCK_REASON_UNSPECIFIED') fail('BYOK_BLOCKED')
    const candidate = packet.candidates?.[0]
    const text = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought && typeof part.text === 'string')
      .map((part) => part.text)
      .join('')
    return { text, reason: candidate?.finishReason, done: candidate?.finishReason === 'STOP' }
  }
  const choice = packet.choices?.[0]
  if (choice?.error) remoteError(0, choice.error)
  if (choice?.delta?.refusal) fail('BYOK_BLOCKED')
  let text = choice?.delta?.content
  if (Array.isArray(text))
    text = text
      .filter((part) => part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('')
  return { text, reason: choice?.finish_reason, done: choice?.finish_reason === 'stop' }
}

// Delay only a possible key prefix. Even a response that reflects a credential
// across multiple SSE events cannot copy it into local chat history.
function safeChunk(text, key, final) {
  if (text.includes(key)) fail()
  if (final) return [text, '']
  let start = text.indexOf(key[0], Math.max(0, text.length - key.length + 1))
  while (start !== -1 && !key.startsWith(text.slice(start))) start = text.indexOf(key[0], start + 1)
  return start === -1 ? [text, ''] : [text.slice(0, start), text.slice(start)]
}

export async function* providerChat(
  { provider, model, key, messages, signal },
  fetchImpl = globalThis.fetch
) {
  const deadline = AbortSignal.timeout(180_000)
  const abort = AbortSignal.any(signal ? [deadline, signal] : [deadline])
  let response
  try {
    abort.throwIfAborted()
    const { url, headers, body } = request(provider, model, key, messages)
    response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: abort,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store'
    })
    let visible = false,
      tail = ''
    for await (const event of events(response, abort)) {
      abort.throwIfAborted()
      const { text, reason, done } = parse(provider, event)
      if (text != null && typeof text !== 'string') fail()
      const truncated = ['length', 'max_tokens', 'MAX_TOKENS', 'model_context_window_exceeded'].includes(
        reason
      )
      if (
        reason &&
        !truncated &&
        !['stop', 'STOP', 'end_turn', 'stop_sequence', 'FINISH_REASON_UNSPECIFIED'].includes(reason)
      ) {
        if (
          [
            'content_filter',
            'sensitive',
            'refusal',
            'SAFETY',
            'RECITATION',
            'BLOCKLIST',
            'PROHIBITED_CONTENT',
            'SPII'
          ].includes(reason)
        )
          fail('BYOK_BLOCKED')
        fail()
      }
      const [output, pending] = safeChunk(tail + (text ?? ''), key, done || truncated)
      tail = pending
      if (output) {
        if (output.trim()) visible = true
        yield output
      }
      if (truncated) fail('GENERATION_LIMIT')
      if (done) {
        if (!visible) fail()
        return
      }
    }
    fail() // A disconnected stream is never a completed answer.
  } catch (error) {
    if (
      abort.reason?.name === 'TimeoutError' ||
      error?.name === 'TimeoutError' ||
      /TIMEOUT|TIMEDOUT/.test(error?.cause?.code)
    )
      fail('BYOK_TIMEOUT')
    if (signal?.aborted) throw new DOMException('BYOK_NETWORK', 'AbortError')
    if (error instanceof ProviderError) throw error
    if (!response || error instanceof TypeError) fail('BYOK_NETWORK')
    fail()
  } finally {
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {})
  }
}

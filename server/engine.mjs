import http from 'node:http'
import { createByok } from './byok.mjs'
import { createInterface } from 'node:readline'
import { managedEngine, managedId } from './llm-managed.mjs'

const ollama = { hostname: '127.0.0.1', port: 11434 }
const studio = { hostname: '127.0.0.1', port: 1234 }

// Explicit transport, no redirects, no proxy, no user-supplied destination.
function localRequest(endpoint, path, signal, payload) {
  return new Promise((resolve, reject) => {
    const body = payload && JSON.stringify(payload)
    const headers = body
      ? {
          ...endpoint.headers,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        }
      : endpoint.headers
    const req = http.request(
      {
        ...endpoint,
        agent: false,
        signal,
        path,
        headers,
        method: body ? 'POST' : 'GET'
      },
      resolve
    )
    req.on('error', reject)
    req.end(body)
  })
}

function localModel(row) {
  // Ollama can list remote models under locally created aliases.
  return (
    row &&
    typeof row === 'object' &&
    !row.remote_host &&
    !row.remote_model &&
    !row.remote &&
    !row.cloud &&
    ![row.id, row.name, row.model, row.type].some((value) => /cloud|remote|embed/i.test(value))
  )
}

async function discover(endpoint, path) {
  try {
    const response = await localRequest(endpoint, path, AbortSignal.timeout(1500))
    if (response.statusCode !== 200) {
      response.destroy()
      return []
    }
    let body = ''
    response.setEncoding('utf8')
    for await (const chunk of response) {
      body += chunk
      if (body.length > 2_000_000) return []
    }
    const result = JSON.parse(body)
    const rows = endpoint === ollama ? result.models : result.data
    return Array.from(
      new Set(
        rows
          .filter(localModel)
          .map((row) => (endpoint === ollama ? row.name : row.id))
          .filter((name) => typeof name === 'string' && name.trim() && name.length <= 256)
      )
    )
  } catch {
    // Optional services are often offline.
    return []
  }
}

function responseError(message) {
  return new Error(
    /context|token limit|too (large|long)/i.test(message) ? 'context_too_long' : 'inference_failed'
  )
}

// Ollama sends NDJSON. LM Studio and llama.cpp send OpenAI-style SSE.
async function* stream(response, native) {
  if (response.statusCode !== 200) {
    let message = ''
    for await (const chunk of response) {
      message += chunk
      if (message.length > 4096) break
    }
    throw responseError(message)
  }

  let complete = false,
    content = false
  const lines = createInterface({ input: response, crlfDelay: Infinity })
  try {
    for await (const line of lines) {
      if (!line.trim() || (!native && !line.startsWith('data:'))) continue
      const data = native ? line : line.slice(5).trim()
      if (data === '[DONE]') {
        complete = true
        break
      }
      const item = JSON.parse(data)
      if (item.error) throw responseError(item.error.message || item.error)
      const choice = item.choices?.[0]
      const token = native ? item.message?.content : choice?.delta?.content
      if (typeof token === 'string' && token) {
        if (token.trim()) content = true
        yield token
      }
      if (native ? item.done : choice?.finish_reason) {
        if ((native ? item.done_reason : choice.finish_reason) === 'length')
          throw new Error('GENERATION_LIMIT')
        complete = true
        break
      }
    }
  } finally {
    lines.close()
    response.destroy()
  }
  if (!complete) throw new Error('inference_failed')
  if (!content) throw new Error('empty_response')
}

export function createEngine(dataDir, options) {
  const byok = createByok(dataDir, options)
  const managed = managedEngine(dataDir, localRequest)
  const controller = new AbortController()
  async function status() {
    const [ready, tags, ids] = await Promise.all([
      managed.ready(),
      discover(ollama, '/api/tags'),
      discover(studio, '/v1/models')
    ])
    const models = [
      ...(ready ? [managedId] : []),
      ...tags.map((id) => 'ollama/' + id),
      ...ids.map((id) => 'lmstudio/' + id)
    ]
    return { ...managed.status(), models, byok: byok.status() }
  }

  async function* chat({ model, messages, signal, consent }) {
    const abort = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(900_000)].filter(Boolean))
    abort.throwIfAborted()
    if (!model) model = (await status()).models[0]
    if (!model) throw new Error('model_unavailable')
    if (model.startsWith('byok/')) {
      if (consent?.model !== model) throw new Error('BYOK_CONSENT')
      yield* byok.chat({ model, messages, signal: abort, verify: consent.verify })
      return
    }
    const id = model.slice(model.indexOf('/') + 1)
    let endpoint
    if (model === managedId) {
      endpoint = await managed.start()
    } else if (model.startsWith('ollama/') || model.startsWith('lmstudio/')) {
      endpoint = model.startsWith('ollama/') ? ollama : studio
      // Recheck the selected model, including saved choices, just before sending any data.
      const names = await discover(endpoint, endpoint === ollama ? '/api/tags' : '/v1/models')
      if (!names.includes(id)) throw new Error('model_unavailable')
    } else {
      throw new Error('invalid_model')
    }
    abort.throwIfAborted()
    const native = endpoint === ollama
    const options = native
      ? { think: false, options: { num_ctx: 16384, num_predict: 2048 } }
      : { max_tokens: 2048, temperature: 0.65 }
    try {
      const response = await localRequest(endpoint, native ? '/api/chat' : '/v1/chat/completions', abort, {
        model: id,
        messages,
        stream: true,
        ...options
      })
      yield* stream(response, native)
    } catch (cause) {
      abort.throwIfAborted()
      if (
        ['context_too_long', 'empty_response', 'inference_failed', 'GENERATION_LIMIT'].includes(
          cause.message
        )
      )
        throw cause
      throw new Error('inference_failed', { cause })
    }
  }

  async function close() {
    controller.abort()
    byok.close()
    await managed.close()
  }

  return { status, byok, install: managed.install, cancelInstall: managed.cancelInstall, chat, close }
}

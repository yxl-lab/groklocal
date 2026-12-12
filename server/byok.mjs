import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { providers, providerChat, validModel } from './providers.mjs'

const allowedErrors = new Set([
  'BYOK_AUTH',
  'BYOK_LIMIT',
  'BYOK_MODEL',
  'BYOK_NETWORK',
  'BYOK_FAILED',
  'BYOK_BLOCKED',
  'BYOK_TIMEOUT',
  'BYOK_STORAGE',
  'BYOK_MISSING',
  'GENERATION_LIMIT',
  'context_too_long'
])
function fail(code) {
  throw new Error(code)
}
function validateProvider(id) {
  if (!providers.some((p) => p.id === id)) fail('INVALID')
}
function modelName(provider, value) {
  if (typeof value !== 'string' || !validModel(provider, value.trim())) fail('BYOK_MODEL')
  return value.trim()
}
function keyValue(value) {
  if (typeof value !== 'string' || !/^[\x21-\x7e]{1,4096}$/.test(value.trim())) fail('BYOK_KEY')
  return value.trim()
}
const idOf = (provider, model) => 'byok/' + provider + '/' + model

// Keys never enter workspace snapshots, responses or model discovery. Persistent
// profiles contain public metadata and an OS-encrypted envelope bound to that
// provider and model. This prevents moving a ciphertext to a different vendor.
export function createByok(dataDir, { storage, desktop = false, remoteChat = providerChat } = {}) {
  const profiles = new Map()
  const damaged = new Set()
  const changing = new Set()
  const shutdown = new AbortController()
  const file = (provider) => join(dataDir, 'api-key-' + provider + '.json')
  // Even if the OS keystore is temporarily unavailable, show desktop profiles
  // so their encrypted files can be explicitly replaced or removed.
  const managesFiles = desktop || !!storage
  if (managesFiles)
    for (const { id: provider } of providers) {
      try {
        const path = file(provider)
        const stat = lstatSync(path)
        if (!stat.isFile() || stat.size > 65536) fail('BYOK_STORAGE')
        const { model, encrypted } = JSON.parse(readFileSync(path, 'utf8'))
        if (modelName(provider, model) !== model || typeof encrypted !== 'string' || !encrypted)
          fail('BYOK_STORAGE')
        profiles.set(provider, { model, encrypted })
      } catch (error) {
        if (error.code !== 'ENOENT') damaged.add(provider)
      }
    }
  const status = () => ({
    persistent: !!storage,
    storageWarning: damaged.size > 0,
    providers: providers.map(({ id, name, host, models }) => ({ id, name, host, models })),
    profiles: [...profiles].map(([provider, { model, encrypted }]) => ({
      id: idOf(provider, model),
      provider,
      model,
      persist: !!encrypted
    }))
  })
  async function reveal(provider, profile) {
    if (!profile) fail('BYOK_MISSING')
    if (!profile.encrypted) return profile.key
    if (!storage) fail('BYOK_STORAGE')
    try {
      const { result } = await storage.decryptStringAsync(Buffer.from(profile.encrypted, 'base64'))
      const decoded = JSON.parse(result)
      if (decoded.provider !== provider || decoded.model !== profile.model) fail('BYOK_STORAGE')
      return keyValue(decoded.key)
    } catch {
      fail('BYOK_STORAGE')
    }
  }
  async function credentials({ provider, model, key }) {
    validateProvider(provider)
    const chosen = modelName(provider, model)
    const secret =
      key === undefined || key === '' ? await reveal(provider, profiles.get(provider)) : keyValue(key)
    if (secret === chosen) fail('BYOK_MODEL')
    return { provider, model: chosen, key: secret }
  }
  // Stage writes in the same directory to preserve a working key on failure.
  async function persist(record) {
    if (!storage) fail('BYOK_STORAGE')
    const target = file(record.provider)
    const tmp = target + '.' + randomUUID() + '.tmp'
    try {
      const bytes = await storage.encryptStringAsync(JSON.stringify(record))
      const saved = { model: record.model, encrypted: bytes.toString('base64') }
      if (!saved.encrypted) fail('BYOK_STORAGE')
      writeFileSync(tmp, JSON.stringify(saved), { flag: 'wx', mode: 0o600, flush: true })
      renameSync(tmp, target)
      return saved
    } catch {
      try {
        rmSync(tmp, { force: true })
      } catch {}
      fail('BYOK_STORAGE')
    }
  }
  async function modify(op, body) {
    const { provider } = body
    validateProvider(provider)
    if (changing.has(provider)) fail('BUSY')
    changing.add(provider)
    try {
      let next
      if (op === 'save') {
        if (typeof body.persist !== 'boolean') fail('INVALID')
        const record = await credentials(body)
        next = body.persist ? await persist(record) : { model: record.model, key: record.key }
      } else if (op !== 'delete') fail('INVALID')
      if (managesFiles && !next?.encrypted) {
        try {
          rmSync(file(provider), { force: true })
        } catch {
          fail('BYOK_STORAGE')
        }
      }
      if (next) profiles.set(provider, next)
      else profiles.delete(provider)
      damaged.delete(provider)
    } finally {
      changing.delete(provider)
    }
  }
  function configured(id) {
    const provider = id.split('/')[1]
    const profile = profiles.get(provider)
    if (!profile || idOf(provider, profile.model) !== id) fail('BYOK_MISSING')
    return { provider, profile }
  }
  async function* stream(record, messages, signal) {
    const combined = AbortSignal.any([signal, shutdown.signal])
    combined.throwIfAborted()
    try {
      yield* remoteChat({ ...record, messages, signal: combined })
    } catch (e) {
      if (combined.aborted) fail('BYOK_TIMEOUT')
      fail(allowedErrors.has(e?.message) ? e.message : 'BYOK_FAILED')
    }
  }
  async function* chat({ model: id, messages, signal, verify }) {
    const { provider, profile } = configured(id)
    const key = await reveal(provider, profile)
    if (profiles.get(provider) !== profile) fail('BYOK_MISSING')
    verify?.()
    yield* stream({ provider, model: profile.model, key }, messages, signal)
  }
  async function configure(op, body) {
    if (op === 'test') {
      const record = await credentials(body)
      const messages = [{ role: 'user', content: 'Reply only with OK.' }]
      let output = false
      for await (const text of stream(record, messages, AbortSignal.timeout(45000))) {
        if (text.trim()) output = true
      }
      if (!output) fail('BYOK_FAILED')
    } else await modify(op, body)
    return { ok: true }
  }
  function close() {
    shutdown.abort()
    profiles.clear()
  }
  return {
    status,
    configure,
    chat,
    close,
    assertConfigured(id) {
      const { provider, profile } = configured(id)
      return () => {
        if (profiles.get(provider) !== profile) fail('BYOK_CHANGED')
      }
    }
  }
}

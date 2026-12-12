import { accessSync, constants, lstatSync } from 'node:fs'
import { lstat, open, opendir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

const MAX_BYTES = 64 * 1024
const confidential =
  /passwd|password|credential|secret|apikey|privatekey|accesskey|token|cookie|oauth|\bauth\b|session|idrsa|ided25519|\.env\b|\b(?:keys?|env|login|config)\b|密码|密钥|令牌/i

// Best effort only. A folder should contain only files the user intends to share.
const sensitiveText =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:api[_-]?key|private[_-]?key|password|access[_-]?token|client[_-]?secret)["']?\s*[:=]/i

export function checkFolder(path) {
  if (path === '') return
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0') || /^[\\/]{2}/.test(path)) {
    throw new Error('INVALID')
  }
  try {
    if (!lstatSync(path).isDirectory()) throw new Error()
    accessSync(path, constants.R_OK | constants.X_OK)
  } catch {
    throw new Error('FOLDER_UNAVAILABLE')
  }
}

async function readCandidate({ path, name, stat }) {
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)
  const handle = await open(path, flags)
  try {
    const current = await handle.stat()
    if (
      !current.isFile() ||
      current.dev !== stat.dev ||
      current.ino !== stat.ino ||
      current.size > MAX_BYTES
    )
      return
    const buffer = Buffer.alloc(MAX_BYTES + 1)
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
    if (!bytesRead || bytesRead > MAX_BYTES) return
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead))
    if (!text.trim() || sensitiveText.test(text) || /[\x00-\x08\x0b\x0e-\x1f]/.test(text)) return
    return { name, text }
  } finally {
    await handle.close()
  }
}

// Only the native directory picker can grant access. Never follow links, recurse,
// or trust instructions inside a file. Raw excerpts are not part of chat state.
export async function folderContext(folder, signal) {
  try {
    checkFolder(folder)
    const recent = []
    for await (const entry of await opendir(folder)) {
      signal.throwIfAborted()
      const name = entry.name
      if (!entry.isFile() || /^[.~]/.test(name) || !/\.(txt|md|csv|json)$/i.test(name)) continue
      if (confidential.test(name.replace(/[_-]/g, ' ')) || confidential.test(name.replace(/[ _-]/g, '')))
        continue
      const path = join(folder, name)
      const stat = await lstat(path).catch(() => null)
      if (!stat?.isFile() || stat.size > MAX_BYTES || !stat.size) continue
      recent.push({ path, name, stat })
      recent.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs || a.name.localeCompare(b.name))
      if (recent.length > 60) recent.pop()
    }
    const files = []
    for (const candidate of recent.slice(0, 5)) {
      signal.throwIfAborted()
      const file = await readCandidate(candidate).catch(() => undefined)
      if (file) files.push(file)
    }
    const names = [...files, ...recent.slice(5)].map((item) => item.name)
    return { names, files }
  } catch {
    signal.throwIfAborted()
    throw new Error('FOLDER_UNAVAILABLE')
  }
}

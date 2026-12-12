import { randomUUID } from 'node:crypto'
import { lstat, mkdir, mkdtemp, readdir, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createEngine } from './engine.mjs'
import { createWorkspace } from './workspace.mjs'
import { serve } from './http.mjs'

function inUse() {
  return new Error(
    '工作区正在使用中，请先退出其他实例。 / This workspace is in use. Quit the other instance first.'
  )
}

async function release(lock, owner) {
  // Clean up only the exact marker we saw. Another process may have acquired
  // the directory between these calls. Never recursively remove a shared lock.
  try {
    await unlink(join(lock, owner))
    await rmdir(lock)
  } catch (e) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(e.code)) throw e
  }
}

// Electron's single-instance lock does not cover a separate CLI server.
// Atomically publish a populated directory so a contender never sees a
// partially written owner record. The OS refuses to replace a nonempty dir.
async function reserve(dataDir) {
  const lock = join(dataDir, '.workspace-lock')
  const pending = await mkdtemp(join(dataDir, '.lock-'))
  const owner = process.pid + '-' + randomUUID()
  try {
    await writeFile(join(pending, owner), '', { flag: 'wx', mode: 0o600 })
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await rename(pending, lock)
        return () => release(lock, owner)
      } catch (e) {
        if (!['ENOTEMPTY', 'EEXIST', 'EPERM'].includes(e.code)) throw e
      }
      let markers
      try {
        if (!(await lstat(lock)).isDirectory()) throw inUse()
        markers = await readdir(lock)
      } catch (e) {
        if (e.code === 'ENOENT') continue
        throw e
      }
      if (!markers.length) {
        // An unclean exit during release can leave an empty directory.
        await rmdir(lock).catch(() => {})
        continue
      }
      const pid = markers[0].match(/^([1-9]\d{0,8})-[0-9a-f-]{36}$/)?.[1]
      if (!pid || markers.length !== 1) throw inUse()
      try {
        process.kill(Number(pid), 0)
      } catch (e) {
        if (e.code !== 'ESRCH') throw inUse()
        await release(lock, markers[0])
        continue
      }
      throw inUse()
    }
    throw inUse()
  } catch (e) {
    await rm(pending, { recursive: true, force: true })
    throw e
  }
}

export async function start(dataDir, options = {}) {
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  const unlock = await reserve(dataDir)
  let workspace, engine, closing
  try {
    engine = createEngine(dataDir, { storage: options.storage, desktop: options.desktop })
    workspace = createWorkspace(dataDir, engine)
    const service = await serve({ ...options, dataDir, engine, workspace })
    return {
      ...service,
      close() {
        return (closing ??= service.close().finally(unlock))
      }
    }
  } catch (e) {
    try {
      workspace?.close()
    } finally {
      try {
        await engine?.close()
      } finally {
        await unlock()
      }
    }
    throw e
  }
}

import { mkdir } from 'node:fs/promises'
import { createEngine } from './engine.mjs'
import { createWorkspace } from './workspace.mjs'
import { serve } from './http.mjs'

export async function start(dataDir, options = {}) {
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  const engine = createEngine(dataDir)
  const workspace = createWorkspace(dataDir, engine)
  return serve({ dataDir, engine, workspace, ...options })
}

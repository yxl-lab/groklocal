import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { start } from '../server/start.mjs'

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'groklocal-lock-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

async function setEnglish(service) {
  const response = await fetch(service.origin + '/api/command', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + new URL(service.url).hash.slice(1),
      'content-type': 'application/json'
    },
    body: JSON.stringify({ op: 'settings', args: { language: 'en' } })
  })
  assert.equal(response.status, 200)
  await response.json()
}

test('simultaneous starts elect a single writer, preserving state after either entrypoint exits', async (t) => {
  const dir = await temporary(t)
  const attempts = await Promise.allSettled([start(dir), start(dir), start(dir, { desktop: true })])
  const writers = attempts.filter((x) => x.status === 'fulfilled').map((x) => x.value)
  try {
    assert.equal(writers.length, 1)
    for (const a of attempts.filter((x) => x.status === 'rejected'))
      assert.match(a.reason.message, /in use/)
    await setEnglish(writers[0])
    await assert.rejects(start(dir), /in use/)
  } finally {
    for (const service of writers) await service.close()
  }
  await writers[0].close()
  const next = await start(dir)
  await next.close()
  assert.equal(JSON.parse(await readFile(join(dir, 'workspace.json'), 'utf8')).settings.language, 'en')
  assert.deepEqual((await readdir(dir)).sort(), ['outputs', 'workspace.json'])
})

test('an abandoned workspace recovers from a child process stopping without cleanup', async (t) => {
  const dir = await temporary(t)
  const entry = new URL('../server/start.mjs', import.meta.url)
  const script = "import {start} from '" + entry + "'; await start(process.argv[1]); process.exit(0)"
  await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, dir])
  const service = await start(dir)
  try {
    await setEnglish(service)
  } finally {
    await service.close()
  }
  assert.equal(JSON.parse(await readFile(join(dir, 'workspace.json'), 'utf8')).settings.language, 'en')
})

test('a startup failure releases the lock and preserves the original data', async (t) => {
  const dir = await temporary(t)
  const file = join(dir, 'workspace.json')
  await writeFile(file, '{truncated')
  await assert.rejects(start(dir), SyntaxError)
  assert.deepEqual(await readdir(dir), ['workspace.json'])
  assert.equal(await readFile(file, 'utf8'), '{truncated')
})

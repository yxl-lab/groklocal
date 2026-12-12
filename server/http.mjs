import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { open, readFile, mkdir, readdir, lstat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, extname } from 'node:path'
import { platform, arch, totalmem } from 'node:os'

const web = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
}
const failure = (code) => {
  throw new Error(code)
}
async function readJSON(req) {
  if (req.headers['content-type'] !== 'application/json') failure('INVALID')
  let size = 0
  const data = []
  for await (const chunk of req) {
    if ((size += chunk.length) > 1048576) failure('TOO_LARGE')
    data.push(chunk)
  }
  const body = JSON.parse(Buffer.concat(data))
  if (body === null || typeof body !== 'object' || Array.isArray(body)) failure('INVALID')
  return body
}

// Pass a fresh per-launch capability in the fragment. It never enters an HTTP URL.
export async function serve({ dataDir, engine, workspace, openOutputs, chooseFolder, desktop = false }) {
  const token = randomBytes(32).toString('hex')
  const outputs = join(dataDir, 'outputs')
  await mkdir(outputs, { recursive: true, mode: 0o700 })
  const devices = { platform: platform(), arch: arch(), memory: Math.round(totalmem() / 2 ** 30), desktop }
  const streams = new Set()
  let origin,
    timer,
    revision = 0
  function snapshot() {
    return { revision, state: workspace.snapshot() }
  }
  // Batch token updates without resending every past conversation and attachment.
  const changes = new Map()
  let full = false
  function publish(change) {
    revision++
    if (change) changes.set(change.id, change)
    else full = true
    timer ??= setTimeout(() => {
      timer = undefined
      const packet = JSON.stringify(full ? snapshot() : { revision, changes: [...changes.values()] }) + '\n'
      full = false
      changes.clear()
      for (const stream of streams) {
        if (stream.writableLength > 8 * 1024 * 1024) stream.destroy()
        else stream.write(packet)
      }
    }, 65)
  }
  const unsubscribe = workspace.subscribe(publish)
  const server = createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    )
    if ('http://' + req.headers.host !== origin || (req.headers.origin && req.headers.origin !== origin))
      return json({ error: 'DENIED' }, 403)
    try {
      const path = req.url
      if (!path.startsWith('/api/')) {
        const file = path === '/' ? 'index.html' : path.slice(1)
        if (
          req.method !== 'GET' ||
          !/^(?:(?:assets|bots)\/)?[\w-]+\.[\w]+$/.test(file) ||
          !mime[extname(file)]
        )
          return json({}, 404)
        const data = await readFile(join(web, file))
        res.writeHead(200, { 'Content-Type': mime[extname(file)] })
        return res.end(data)
      }
      if (req.headers.authorization !== 'Bearer ' + token) return json({ error: 'DENIED' }, 401)
      if (req.method === 'GET') {
        if (path === '/api/stream') {
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
          streams.add(res)
          res.on('close', () => streams.delete(res))
          return void res.write(JSON.stringify(snapshot()) + '\n')
        }
        if (path === '/api/status') return json({ ...(await engine.status()), devices })
        if (path === '/api/files') {
          if (!(await lstat(outputs)).isDirectory()) failure('INVALID')
          const files = (await readdir(outputs, { withFileTypes: true })).filter(
            (f) => f.isFile() && f.name.endsWith('.md')
          )
          return json(
            await Promise.all(
              files.map(async (f) => ({ name: f.name, time: (await lstat(join(outputs, f.name))).mtimeMs }))
            )
          )
        }
      }
      if (req.method === 'POST') {
        const body = await readJSON(req)
        if (['/api/file', '/api/open'].includes(path) && !(await lstat(outputs)).isDirectory())
          failure('INVALID')
        if (path === '/api/folder' && chooseFolder) {
          const bot = workspace.snapshot().bots.find((b) => b.id === body.id)
          if (!bot) failure('NOT_FOUND')
          const path = await chooseFolder(bot.name)
          if (path) await workspace.action('connectFolder', { id: bot.id, path })
          return json({ ...snapshot(), result: {} })
        }
        if (['/api/byok/save', '/api/byok/delete', '/api/byok/test'].includes(path) && engine.byok) {
          return json(await engine.byok.configure(path.slice('/api/byok/'.length), body))
        }
        if (path === '/api/command') {
          if (body.op === 'connectFolder' && body.args?.path !== '') return json({ error: 'DENIED' }, 403)
          const result = await workspace.action(body.op, body.args ?? {})
          return json({ ...snapshot(), result: result ?? {} })
        }
        if (path === '/api/install') {
          Promise.resolve(engine.install()).catch(() => {}) // progress and errors are exposed by status()
          return json({ ok: true }, 202)
        }
        if (path === '/api/cancel-install') {
          await engine.cancelInstall()
          return json({ ok: true })
        }
        if (path === '/api/open' && openOutputs) {
          await openOutputs(outputs)
          return json({})
        }
        if (path === '/api/file') {
          const { name } = body
          if (typeof name !== 'string' || /[\\/\0:]/.test(name) || !name.endsWith('.md')) failure('INVALID')
          const file = join(outputs, name)
          const stat = await lstat(file)
          if (!stat.isFile() || stat.size > 1048576) failure('INVALID')
          const handle = await open(
            file,
            constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)
          )
          try {
            const current = await handle.stat()
            if (
              !current.isFile() ||
              current.ino !== stat.ino ||
              current.dev !== stat.dev ||
              current.size > 1048576
            )
              failure('INVALID')
            const buf = Buffer.alloc(current.size)
            const { bytesRead } = await handle.read(buf, 0, current.size, 0)
            return json({ name, text: buf.toString('utf8', 0, bytesRead) })
          } finally {
            await handle.close()
          }
        }
      }
      return json({}, 404)
    } catch (e) {
      const error = /^[A-Z_]{2,40}$/.test(e.message) ? e.message : 'INVALID'
      if (!res.headersSent) json({ error }, e.code === 'ENOENT' ? 404 : 400)
      else res.destroy()
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  origin = 'http://127.0.0.1:' + server.address().port
  return {
    url: origin + '/#' + token,
    origin,
    async close() {
      unsubscribe()
      clearTimeout(timer)
      server.close()
      for (const res of streams) res.end()
      server.closeAllConnections()
      try {
        await workspace.close()
      } finally {
        await engine.close()
      }
    }
  }
}

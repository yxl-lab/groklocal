import { spawn, execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'

// Pin both artifacts and verify the whole download before extracting or loading it.
const tag = 'b13171'
const binaries = {
  arm64: [17281988, '2aabc6be47f7287c30c734c6af2118a765b8e1db17bde84af3a34c134561d84b'],
  x64: [12864698, 'bae9cd399cb4d676a85c736edbc7c0ef4e186a5be615efd0b8d17bdaaff04b86']
}
const model = 'Qwen3-0.6B-Q8_0'
const weights = [639446688, '9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031']
const modelUrl =
  'https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/' +
  model +
  '.gguf'
const runtimeUrl = `https://github.com/ggml-org/llama.cpp/releases/download/${tag}/llama-${tag}-bin-macos-${process.arch}.tar.gz`

export const managedId = 'managed/' + model
const supported = process.platform === 'darwin' && !!binaries[process.arch]

function failureReason(cause) {
  if (['checksum_mismatch', 'size_mismatch'].includes(cause.message)) return 'checksum'
  const code = cause.code || cause.cause?.code
  if (['ENOSPC', 'EDQUOT'].includes(code)) return 'disk'
  if (['EACCES', 'EPERM', 'EROFS'].includes(code)) return 'permissions'
  if (cause.name === 'TimeoutError' || /TIMEOUT|TIMEDOUT/.test(code)) return 'timeout'
  if (
    cause instanceof TypeError ||
    cause.message === 'download_failed' ||
    /^(ECONN|ENOTFOUND|ENET|EHOST|EAI_|UND_ERR)/.test(code)
  )
    return 'network'
  return 'other'
}

async function download(url, file, [size, sha256], cancelled, report) {
  report(0)
  // Limit idle time, not total time: a slow but moving download can still finish.
  const idle = new AbortController()
  const timer = setTimeout(
    () => idle.abort(new DOMException('No download progress', 'TimeoutError')),
    45_000
  )
  const signal = AbortSignal.any([cancelled, idle.signal])
  try {
    const response = await fetch(url, { signal })
    if (!response.ok || !response.url.startsWith('https:')) {
      await response.body?.cancel()
      throw new Error('download_failed')
    }
    const hash = createHash('sha256')
    let bytes = 0
    await pipeline(
      response.body,
      async function* (source) {
        for await (const chunk of source) {
          timer.refresh()
          bytes += chunk.byteLength
          if (bytes > size) throw new Error('size_mismatch')
          hash.update(chunk)
          report(Math.min(99, Math.floor((100 * bytes) / size)))
          yield chunk
        }
      },
      createWriteStream(file, { flags: 'wx', mode: 0o600 }),
      { signal }
    )
    if (bytes !== size || hash.digest('hex') !== sha256) throw new Error('checksum_mismatch')
    report(100)
  } catch (cause) {
    signal.throwIfAborted()
    throw cause
  } finally {
    clearTimeout(timer)
  }
}

export function managedEngine(dataDir, request) {
  const root = join(dataDir, 'runtime')
  const binaryDir = join(root, `llama-${tag}-${process.arch}`)
  const executable = join(binaryDir, 'llama-server')
  const gguf = join(root, model + '.gguf')
  const controller = new AbortController()
  const { signal } = controller
  let progress, error, installIssue, installer, installing, starting, child, socketDir

  async function hasRuntime() {
    return (await stat(executable).catch(() => null))?.isFile()
  }

  async function hasModel() {
    return (await stat(gguf).catch(() => null))?.size === weights[0]
  }

  async function ready() {
    return supported && (await hasRuntime()) && (await hasModel())
  }

  async function setup(signal) {
    await mkdir(root, { recursive: true, mode: 0o700 })
    const staging = await mkdtemp(join(root, 'install-'))
    try {
      if (!(await hasRuntime())) {
        const archive = join(staging, 'llama.tar.gz')
        await download(runtimeUrl, archive, binaries[process.arch], signal, (percent) => {
          progress = { label: 'runtime', percent }
        })
        signal.throwIfAborted()
        await promisify(execFile)('/usr/bin/tar', ['-xzf', archive, '-C', staging], { signal })
        await rename(join(staging, 'llama-' + tag), binaryDir)
      }
      if (!(await hasModel())) {
        const temp = join(staging, 'weights.gguf')
        await download(modelUrl, temp, weights, signal, (percent) => {
          progress = { label: 'model', percent }
        })
        signal.throwIfAborted()
        await rename(temp, gguf)
      }
    } finally {
      await rm(staging, { recursive: true, force: true })
    }
  }

  async function install() {
    if (!supported) throw new Error('unsupported_platform')
    signal.throwIfAborted()
    if (!installing) {
      error = installIssue = undefined
      installer = new AbortController()
      const cancelled = AbortSignal.any([signal, installer.signal])
      progress = { label: 'runtime', percent: 0 }
      installing = setup(cancelled)
        .catch((cause) => {
          if (cancelled.aborted) return
          error = 'install_failed'
          installIssue = { stage: progress.label, reason: failureReason(cause) }
          throw new Error(error, { cause })
        })
        .finally(() => {
          installer = installing = progress = undefined
        })
    }
    return installing
  }

  async function cancelInstall() {
    installer?.abort()
    await installing
  }

  // A private Unix socket avoids listening on a LAN or competing for a TCP port.
  async function launch() {
    if (!(await ready())) throw new Error('model_unavailable')
    const dir = await mkdtemp('/tmp/groklocal-')
    socketDir = dir
    const socketPath = join(dir, 'engine.sock')
    const key = randomBytes(32).toString('hex')
    const endpoint = { socketPath, headers: { Authorization: 'Bearer ' + key } }
    signal.throwIfAborted()
    const proc = spawn(
      executable,
      [
        '--model',
        gguf,
        '--alias',
        model,
        '--host',
        socketPath,
        '--ctx-size',
        '16384',
        '--parallel',
        '1',
        '--reasoning',
        'off',
        '--offline',
        '--no-webui',
        '--sleep-idle-seconds',
        '600',
        '--log-disable'
      ],
      {
        cwd: binaryDir,
        stdio: 'ignore',
        env: { HOME: process.env.HOME, PATH: '/usr/bin:/bin', LLAMA_API_KEY: key }
      }
    )
    child = proc
    proc.on('error', () => {}) // Failed spawns are also reported via close.
    proc.once('close', () => {
      if (child === proc) child = starting = socketDir = undefined
      rm(dir, { recursive: true, force: true }).catch(() => {})
    })
    const deadline = Date.now() + 90_000
    while (Date.now() < deadline && child === proc) {
      await delay(150, undefined, { signal })
      try {
        const response = await request(endpoint, '/health', AbortSignal.timeout(1000))
        response.resume()
        if (response.statusCode === 200) return endpoint
      } catch {
        /* Socket not listening yet. */
      }
    }
    proc.kill()
    throw new Error('model_unavailable')
  }

  async function start() {
    if (!starting) {
      starting = launch()
      starting.catch(() => {
        if (!child) starting = undefined
      })
    }
    return starting
  }

  async function close() {
    controller.abort()
    child?.kill()
    await Promise.allSettled([installing, starting])
    if (socketDir) await rm(socketDir, { recursive: true, force: true })
  }

  return {
    install,
    cancelInstall,
    start,
    close,
    ready,
    status: () => ({ supported, progress, error, installIssue })
  }
}

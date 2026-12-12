import { packager } from '@electron/packager'
import { Resvg } from '@resvg/resvg-js'
import { mkdir, readFile, writeFile, cp, rm, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const dir = await mkdtemp(join(tmpdir(), 'groklocal-pack-'))
const stage = join(dir, 'app')
const out = resolve('release')
const mac = process.platform === 'darwin'
try {
  await mkdir(stage)
  for (const file of ['server', 'desktop', 'dist', 'package.json'])
    await cp(file, join(stage, file), { recursive: true })
  let icon
  if (mac) {
    const set = join(dir, 'groklocal.iconset')
    await mkdir(set)
    const mark = await readFile('public/logo.svg', 'utf8')
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
      '<rect x="10" y="10" width="108" height="108" rx="25" fill="#fcfcfc" stroke="#dedfe2"/>' +
      mark.replace('<svg ', '<svg x="27" y="27" width="74" height="74" ') +
      '</svg>'
    for (const size of [16, 32, 128, 256, 512])
      for (const scale of [1, 2]) {
        const png = new Resvg(svg, { fitTo: { mode: 'width', value: size * scale } }).render().asPng()
        await writeFile(join(set, 'icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png'), png)
      }
    icon = join(dir, 'groklocal.icns')
    execFileSync('iconutil', ['-c', 'icns', set, '-o', icon])
  }
  const electronVersion = JSON.parse(await readFile('node_modules/electron/package.json', 'utf8')).version
  const [base] = await packager({
    dir: stage,
    out,
    name: 'groklocal',
    icon,
    electronVersion,
    appBundleId: 'io.github.yxl-lab.groklocal',
    prune: false,
    overwrite: true,
    asar: true,
    extraResource: [resolve('LICENSE')],
    osxSign: false
  })
  if (mac) {
    const app = join(base, 'groklocal.app')
    const resources = join(app, 'Contents', 'Resources')
    await cp(join(base, 'LICENSE'), join(resources, 'LICENSE.electron.txt'))
    await cp(join(base, 'LICENSES.chromium.html'), join(resources, 'LICENSES.chromium.html'))
    await cp('dist/THIRD-PARTY.md', join(resources, 'THIRD-PARTY.md'))
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app])
    execFileSync('codesign', ['--verify', '--deep', '--strict', app])
    execFileSync('ditto', [
      '-c',
      '-k',
      '--sequesterRsrc',
      '--keepParent',
      app,
      join(out, 'groklocal-mac-' + process.arch + '.zip')
    ])
  }
  console.log(base)
} finally {
  await rm(dir, { recursive: true, force: true })
}

// Explicitly opt in to the network transfer. No model is bundled with the app.
import { _electron } from 'playwright'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises'

const executablePath = process.env.GROKLOCAL_EXECUTABLE
const install = process.env.GROKLOCAL_INSTALL_TEST === '1'
const data = process.env.GROKLOCAL_TEST_DIR
assert.ok(
  executablePath && (install || data),
  'Set GROKLOCAL_EXECUTABLE and either GROKLOCAL_INSTALL_TEST=1 (660 MB) or GROKLOCAL_TEST_DIR'
)
const home = await mkdtemp(join(tmpdir(), 'groklocal-journey-'))
let app, page
const errors = []
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).click()
const input = () => page.locator('.composer textarea')
const shot = async (name) => {
  if (!process.env.GROKLOCAL_SHOTS) return
  await mkdir('test-results', { recursive: true })
  await page.screenshot({ path: 'test-results/journey-' + name + '.png', scale: 'css' })
}
const elapsed = (start) => ((Date.now() - start) / 1000).toFixed(1) + 's'
async function launch() {
  app = await _electron.launch({ executablePath, args: [], env: { ...process.env, GROKLOCAL_DATA: home } })
  assert.equal(await app.evaluate(({ app }) => app.isPackaged), true)
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), home)
  page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ colorScheme: 'light' })
  await page.locator('main').waitFor()
}
try {
  if (!install) await symlink(join(resolve(data), 'runtime'), join(home, 'runtime'), 'dir')
  const opened = Date.now()
  await launch()
  if (install) {
    await btn('设置本地模型').waitFor()
    console.log('Fresh launch', elapsed(opened))
    await shot('first')
    await input().fill('请阅读附件，只回复项目代号。')
    await input().press('Enter')
    await btn('下载并安装').waitFor()
    await shot('setup')
    await click('下载并安装')
    await click('取消下载')
    await btn('下载并安装').waitFor()
    console.log('Cancellation passed')
    const start = Date.now()
    await click('下载并安装')
    await btn('取消下载').waitFor()
    await click('关闭')
    await page.locator('.setup progress').waitFor()
    await page.locator('.setup button').click()
    await shot('progress')
    const alert = page.locator('dialog .installer [role=alert]')
    const success = btn('开始对话')
    await success.or(alert).waitFor({ timeout: 900000 })
    if (await alert.isVisible()) throw Error(await alert.textContent())
    console.log('Verified model and runtime ready', elapsed(start))
    await shot('ready')
    await click('开始对话')
    assert.match(await input().inputValue(), /项目代号/)
  }
  await btn('本机运行').waitFor()
  await page.locator('.model').getByText('Qwen3-0.6B').waitFor()
  const picker = page.locator('input[type=file]')
  await picker.setInputFiles({
    name: 'binary.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from([0, 254, 255])
  })
  await page.getByText(/最多 5 个非空/).waitFor()
  assert.equal(await page.locator('.composer .chip').count(), 0)
  await picker.setInputFiles({
    name: '会议记录.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('项目代号是蓝湾。下周发布。')
  })
  await input().fill('请阅读附件，只回复项目代号。')
  await btn('移除附件 会议记录.md').waitFor()
  assert.equal(await page.locator('.toast').count(), 0, 'A valid file should clear the stale error')
  const first = Date.now()
  await input().press('Enter')
  const hint = page.locator('.thinking small')
  await hint.or(btn('保存为文件')).waitFor({ timeout: 120000 })
  if (await hint.isVisible()) {
    console.log('Cold start feedback visible', await hint.innerText())
    await shot('waiting')
  }
  await btn('保存为文件').waitFor({ timeout: 120000 })
  console.log('First completed response', elapsed(first), await page.locator('.rich').first().innerText())
  assert.match(await page.locator('.rich').first().innerText(), /蓝湾/)
  await click('保存为文件')
  await btn('批准保存').waitFor()
  await input().fill('待补充的草稿')
  await page.keyboard.press('Meta+n')
  await page.locator('.landing').waitFor()
  assert.equal(await input().inputValue(), '')
  await click('本机文件 · 待审批 1')
  await page.getByText('查看并审批').click()
  assert.equal(await input().inputValue(), '待补充的草稿')
  await shot('pending')
  await click('批准保存')
  await page.getByText('已保存到本机').waitFor()
  const files = await readdir(join(home, 'outputs'))
  assert.equal(files.length, 1)
  assert.match(await readFile(join(home, 'outputs', files[0]), 'utf8'), /蓝湾/)
  await click('切换到英语')
  await input().fill('Write a detailed 1000 word essay about the ocean.')
  await input().press('Enter')
  await click('Stop')
  await page.getByText('Generation stopped.').waitFor()
  console.log('Invalid and valid attachments, draft, file review and stop passed')
  await input().fill('What is two plus two? Respond with a single digit.')
  await input().press('Enter')
  await btn('Save as file').waitFor({ timeout: 120000 })
  assert.match(await page.locator('.rich').last().innerText(), /4/)
  await click('Save as file')
  await click('Decline')
  await page.getByText('Declined').waitFor()
  assert.deepEqual(await readdir(join(home, 'outputs')), files)
  await app.close()
  await launch()
  await btn('On device').waitFor()
  await page.keyboard.press('Meta+k')
  await page.getByRole('combobox').fill('项目代号')
  await page.getByRole('combobox').press('Enter')
  await page.locator('.located').waitFor()
  await click('Local files')
  await page.locator('dialog .dialog-entry').first().click()
  await page.locator('dialog').getByText(/蓝湾/).first().waitFor()
  await shot('preview')
  assert.deepEqual(errors, [])
  console.log('English, decline, relaunch, search and preview passed')
} catch (e) {
  await shot('error').catch(() => {})
  console.error(errors)
  throw e
} finally {
  await app?.close()
  await rm(home, { recursive: true, force: true })
}

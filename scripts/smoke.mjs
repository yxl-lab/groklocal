import { _electron } from 'playwright'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, symlink, readdir, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const home = await mkdtemp(join(tmpdir(), 'groklocal-test-'))
const data = process.env.GROKLOCAL_TEST_DIR
if (data) await symlink(join(data, 'runtime'), join(home, 'runtime'), 'dir')
const errors = []
let app, page
async function launch() {
  app = await _electron.launch({ args: ['.'], env: { ...process.env, GROKLOCAL_DATA: home } })
  page = await app.firstWindow()
  page.setDefaultTimeout(7000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.locator('main').waitFor()
}
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const shot = async (name) => {
  if (process.env.GROKLOCAL_SHOTS) {
    await mkdir('test-results', { recursive: true })
    await page.screenshot({ scale: 'css', path: 'test-results/' + name + '.png' })
  }
}
try {
  await launch()
  await page.getByText('你好，我是 Nova').waitFor()
  if (data) await page.locator('button.model').getByText('Qwen3-0.6B').waitFor()
  await shot('home')
  await click('切换到英语')
  await page.getByText('Hi, I’m Nova').waitFor()
  await shot('english')
  await click('Settings')
  await page.locator('dialog select').nth(1).selectOption('dark')
  await page.locator('html[data-theme=dark]').waitFor()
  await shot('dark')
  await click('Close')
  await click('Create bot')
  await page.locator('dialog input').first().fill('Nova Two')
  await page.locator('dialog textarea').last().fill('Short answers only.')
  await click('Save')
  await page.getByText('Hi, I’m Nova Two').waitFor()
  await click('Edit Nova Two')
  await click('Delete')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByText('Hi, I’m Nova').waitFor()
  await click('Group chat')
  await page.getByRole('button', { name: 'Sage', exact: true }).click()
  await click('Start chat')
  await page.getByText('Meet your team').waitFor()
  if (data) {
    await click('Generate Markdown file')
    await page
      .locator('.composer textarea')
      .fill('@Sage Reply only with the title "# Project" in Markdown.')
    await click('Send')
    await page.getByRole('button', { name: 'Approve save' }).waitFor({ timeout: 120000 })
    assert.equal(await page.locator('.message:not(.user)').count(), 1)
    await shot('approval')
    await click('Approve save')
    await page.getByText('Saved locally').waitFor()
    const files = await readdir(join(home, 'outputs'))
    assert.equal(files.length, 1)
    assert.ok((await readFile(join(home, 'outputs', files[0]), 'utf8')).trim())
  }
  await click('Skills')
  await click('New')
  await page.locator('dialog input').fill('Proofread')
  await page.locator('dialog textarea').fill('Check spelling.')
  await click('Save')
  await click('Use')
  await page.locator('.chip').getByText('Proofread').waitFor()
  await click('New routine')
  await page.locator('dialog input').first().fill('Daily notes')
  await page.locator('dialog textarea').fill('Plan the day.')
  await click('Save')
  await page.getByRole('dialog').getByText('Daily notes').waitFor()
  await click('Pause')
  await page
    .getByRole('dialog')
    .getByText(/Inactive/)
    .waitFor()
  await click('Close')
  await app.close()
  await launch()
  await page.getByText('Hi, I’m Nova').waitFor()
  await page.getByText('Nova, Sage', { exact: true }).waitFor()
  await click('Routines')
  await page.getByRole('dialog').getByText('Daily notes').waitFor()
  assert.deepEqual(errors, [])
  console.log('Desktop smoke test passed' + (data ? ' (real local inference)' : ''))
} catch (error) {
  console.error(errors)
  await shot('error').catch(() => {})
  throw error
} finally {
  await app?.close()
  await rm(home, { recursive: true, force: true })
}

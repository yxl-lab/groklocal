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
  const executablePath = process.env.GROKLOCAL_EXECUTABLE
  app = await _electron.launch({
    executablePath,
    args: executablePath ? [] : ['.'],
    env: { ...process.env, GROKLOCAL_DATA: home }
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(7500)
  await page.emulateMedia({ colorScheme: 'light' })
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
  await page.getByText('今天想做点什么？').waitFor()
  if (data) await page.locator('button.model').getByText('Qwen3-0.6B').waitFor()
  await shot('home')
  await page.locator('.sidebar').getByText('Atlas', { exact: true }).click()
  await click('编写测试')
  assert.match(await page.locator('.composer textarea').inputValue(), /单元测试/)
  await page.locator('.composer textarea').fill('')
  await page.locator('.sidebar').getByText('Nova', { exact: true }).click()
  await click('添加资料和工具')
  await page.locator('.popover').waitFor()
  await click('添加资料和工具')
  await page.locator('.popover').waitFor({ state: 'hidden' })
  await page.locator('.bot-picker').click()
  await page.keyboard.press('Escape')
  await page.locator('.popover').waitFor({ state: 'hidden' })
  await click('总结文档')
  const draft = await page.locator('.composer textarea').inputValue()
  assert.ok(draft.includes('文档'))
  await page.locator('.bot-picker').click()
  await page.locator('.popover').getByText('Sage').click()
  await page.locator('.bot-picker').getByText('Sage').waitFor()
  assert.equal(await page.locator('.composer textarea').inputValue(), draft)
  await page.locator('.sidebar').getByText('Nova', { exact: true }).click()
  await page.locator('.composer textarea').fill('')
  await click('收起侧边栏')
  await click('显示侧边栏')
  await click('切换到英语')
  await page.getByText('What’s on your mind?').waitFor()
  await page.mouse.move(370, 30)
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
  await page.locator('.bot-picker').getByText('Nova Two').waitFor()
  await click('Edit Nova Two')
  await click('Delete')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await page.getByText('What’s on your mind?').waitFor()
  await page.locator('.composer textarea').fill('Group draft')
  assert.equal(await page.locator('.composer textarea').inputValue(), 'Group draft')
  await click('Group chat')
  await page.locator('dialog').getByText('Sage', { exact: true }).click()
  await click('Start chat')
  await page.getByText('Meet your team').waitFor()
  assert.equal(await page.locator('.composer textarea').inputValue(), 'Group draft')
  await page.locator('.composer textarea').fill('')
  if (data) {
    await click('Add context and tools')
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
  await click('Routines')
  await click('New')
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
  await page.getByText('What’s on your mind?').waitFor()
  await page.getByText('Nova, Sage', { exact: true }).waitFor()
  await click('Routines')
  await page.getByRole('dialog').getByText('Daily notes').waitFor()
  await click('Close')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(820, 590))
  const editor = page.locator('.composer textarea')
  await editor.fill('Multi-line draft\n'.repeat(25))
  await page.locator('input[type=file]').setInputFiles(
    Array.from({ length: 5 }, (_, i) => ({
      name: 'Example ' + i + ' project notes'.repeat(4) + '.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('Draft')
    }))
  )
  await page.getByRole('button', { name: /Remove attachment Example 4/ }).waitFor()
  const visible = await page.evaluate(() => {
    const chips = document.querySelector('.chips')
    const send = document.querySelector('.send').getBoundingClientRect()
    return (
      chips.scrollHeight <= chips.clientHeight &&
      chips.scrollWidth <= chips.clientWidth &&
      send.bottom < document.querySelector('.privacy').getBoundingClientRect().top &&
      send.right <= innerWidth
    )
  })
  assert.ok(visible, 'All attachments and the send button must fit in a compact window')
  await shot('compact')
  await page.getByRole('button', { name: /Remove attachment Example 4/ }).click()
  assert.equal(await page.locator('.chips button').count(), 4)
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

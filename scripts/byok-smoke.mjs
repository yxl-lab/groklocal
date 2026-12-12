// No paid requests. Desktop tests never submit a remote request. The browser
// test injects a fake transport below the actual provider adapter on the server.
import { _electron, chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { createEngine } from '../server/engine.mjs'
import { createWorkspace } from '../server/workspace.mjs'
import { serve } from '../server/http.mjs'
import { providerChat, providers } from '../server/providers.mjs'

const secret = 'mock-' + randomUUID()
const exec = process.env.GROKLOCAL_EXECUTABLE
let page
const problems = []
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => button(name).click()
const field = () => page.locator('#provider-secret')
const model = () => page.locator('#provider-model')
const composer = () => page.locator('.composer textarea')
const shot = async (name, locator = page) => {
  if (!process.env.GROKLOCAL_SHOTS) return
  await mkdir('test-results', { recursive: true })
  await locator.screenshot({ path: 'test-results/byok-' + name + '.png', scale: 'css' })
}
async function watch(p) {
  page = p
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:')) problems.push('Unexpected external renderer request')
  })
  p.setDefaultTimeout(9000)
  await p.emulateMedia({ colorScheme: 'light' })
  await p.locator('main').waitFor()
}
async function desktop() {
  const home = await mkdtemp(join(tmpdir(), 'groklocal-keys-'))
  let app
  async function launch() {
    app = await _electron.launch({
      executablePath: exec,
      args: exec ? [] : ['.'],
      env: { ...process.env, GROKLOCAL_DATA: home }
    })
    assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), home)
    if (exec) assert.ok(await app.evaluate(({ app }) => app.isPackaged))
    await watch(await app.firstWindow())
  }
  try {
    await launch()
    await page.locator('.model').click()
    await click('API 密钥 (BYOK)')
    await field().waitFor()
    await page.mouse.move(100, 50)
    await shot('zh', page.locator('dialog'))
    assert.equal(await field().getAttribute('type'), 'password')
    assert.equal(await page.locator('#provider-vendor option').count(), providers.length)
    await click('关闭')
    await click('切换到英语')
    await page.locator('.model').click()
    await click('API keys (BYOK)')
    await field().waitFor()
    await page.mouse.move(100, 50)
    await shot('en', page.locator('dialog'))
    await field().fill(secret)
    const persist = page.locator('.provider-storage input')
    const canPersist = await persist.count()
    if (canPersist) {
      assert.equal(await persist.isChecked(), false)
      await persist.check()
    }
    await click('Save')
    await button('Use in this chat').waitFor()
    assert.equal(await field().inputValue(), '')
    assert.equal(await page.locator('.status.external').count(), 0)
    await click('Use in this chat')
    await page.locator('.status.external').waitFor()
    await composer().fill('Do not send this draft')
    await composer().press('Enter')
    await button('Confirm send').waitFor()
    await shot('consent-en')
    await click('Cancel')
    assert.equal(await composer().inputValue(), 'Do not send this draft')
    assert.equal(await page.locator('.message').count(), 0)
    await app.close()
    assert.ok(!(await readFile(join(home, 'workspace.json'), 'utf8')).includes(secret))
    if (canPersist) {
      const file = join(home, 'api-key-openai.json')
      assert.ok(!(await readFile(file, 'utf8')).includes(secret))
      await launch()
      await page.getByText('What’s on your mind?').waitFor()
      await page.locator('.model').click()
      await click('API keys (BYOK)')
      await button('Use in this chat').waitFor()
      assert.equal(await field().inputValue(), '')
      assert.ok(await page.locator('.provider-storage input').isChecked())
      await model().fill('example-new-model')
      await click('Update')
      await page.locator('.provider-current').getByText('example-new-model').waitFor()
      await click('Delete')
      await click('Confirm deletion')
      await page.locator('.provider-current').waitFor({ state: 'detached' })
      assert.ok(!(await readdir(home)).includes('api-key-openai.json'))
      console.log('Desktop OS-encrypted save, restart, decrypt, edit and delete passed')
    } else console.log('No OS-backed storage. Session-only desktop passed.')
  } catch (error) {
    await shot('desktop-error').catch(() => {})
    throw error
  } finally {
    await app?.close()
    await rm(home, { recursive: true, force: true })
  }
}
async function browser() {
  const dataDir = await mkdtemp(join(tmpdir(), 'groklocal-web-keys-'))
  const calls = []
  const engine = createEngine(dataDir, {
    remoteChat: (args) =>
      providerChat(args, async (url, init) => {
        assert.equal(url, 'https://api.openai.com/v1/chat/completions')
        assert.ok(init.headers.Authorization === 'Bearer ' + secret)
        const body = JSON.parse(init.body)
        calls.push(body)
        const events = [
          { choices: [{ delta: { content: 'Hello ' } }] },
          { choices: [{ delta: { content: 'world' }, finish_reason: 'stop' }] }
        ]
        return new Response(
          events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') + 'data: [DONE]\n\n',
          { headers: { 'Content-Type': 'text/event-stream' } }
        )
      })
  })
  engine.status = async () => ({ byok: engine.byok.status(), models: [], supported: false })
  const workspace = createWorkspace(dataDir, engine)
  const service = await serve({ engine, workspace, dataDir })
  const chrome = await chromium.launch({ channel: process.env.WEB_BROWSER || 'chrome' })
  try {
    const p = await chrome.newPage({ viewport: { width: 960, height: 660 } })
    await watchAfterNavigation(p, service.url)
    await click('设置模型')
    await click('API 密钥 (BYOK)')
    assert.equal(await p.locator('.provider-storage input').count(), 0)
    await field().fill(secret)
    await click('测试连接')
    await p.locator('.provider-success').waitFor()
    assert.deepEqual(calls[0].messages, [{ role: 'user', content: 'Reply only with OK.' }])
    await click('保存')
    await click('在此对话使用')
    await composer().fill('First confidential turn')
    await click('发送')
    await click('取消')
    assert.equal(calls.length, 1)
    await click('发送')
    await click('确认发送')
    await p.locator('.rich').getByText('Hello world').waitFor()
    assert.equal(calls.length, 2)
    await composer().fill('Second turn')
    await click('发送')
    const history = p.getByRole('checkbox', { name: '近期对话和历史附件' })
    assert.equal(await history.isChecked(), false)
    await shot('consent-zh')
    await click('确认发送')
    await p.locator('.rich').nth(1).waitFor()
    assert.doesNotMatch(JSON.stringify(calls[2]), /First confidential turn/)
    await composer().fill('Include context')
    await click('发送')
    await history.check()
    await click('确认发送')
    await p.locator('.rich').nth(2).waitFor()
    assert.match(JSON.stringify(calls[3]), /First confidential turn/)
    await click('新对话')
    await p.locator('.landing').waitFor()
    assert.equal(await p.locator('.status.external').count(), 0)
    await composer().fill('Retained group draft')
    await click('创建群聊')
    await p.locator('dialog').getByText('Sage', { exact: true }).click()
    await p.locator('dialog').getByRole('button', { name: '创建群聊', exact: true }).click()
    await p.getByText('和助手们一起工作').waitFor()
    assert.equal(await composer().inputValue(), 'Retained group draft')
    await p.locator('.model').click()
    await p.locator('.popover').getByText(providers[0].models[0], { exact: false }).first().click()
    for (const [mention, summary] of [
      ['@Sage', '本轮回复者为 Sage，最多调用 1 次'],
      ['@Saga', '本轮回复者为 Nova、Sage，最多调用 2 次']
    ]) {
      await composer().fill(mention + ' please review')
      await click('发送')
      await p.locator('dialog').getByText(summary, { exact: false }).waitFor()
      await click('取消')
    }
    assert.equal(calls.length, 4)
    await p.locator('.status.external').click()
    await click('删除')
    await click('确认删除')
    await p.locator('.provider-current').waitFor({ state: 'detached' })
    await click('关闭')
    await p.locator('.setup button').waitFor()
    assert.equal(calls.length, 4)
    assert.ok(!JSON.stringify(workspace.snapshot()).includes(secret))
    assert.ok(
      !JSON.stringify(
        await p.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)])
      ).includes(secret)
    )
    console.log(
      'Browser BYOK passed: connection probe, cancellation, SSE, per-turn history, group cost preview, local reset and deletion'
    )
  } catch (error) {
    await shot('browser-error').catch(() => {})
    throw error
  } finally {
    await chrome.close()
    await service.close()
    await rm(dataDir, { recursive: true, force: true })
  }
}
async function watchAfterNavigation(p, url) {
  await p.goto(url)
  await watch(p)
}
await desktop()
await browser()
assert.deepEqual(problems, [])

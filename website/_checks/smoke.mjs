// Run from the repository root after npm ci. The website itself has no runtime dependencies.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const { version } = JSON.parse(await readFile(new URL('../package.json', root), 'utf8'))
const providers = [
  'OpenAI',
  'Anthropic',
  'Google Gemini',
  'xAI',
  'DeepSeek',
  'Qwen',
  'Moonshot Kimi',
  'GLM',
  'Mistral',
  'OpenRouter',
  'Groq'
]
const mime = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  png: 'image/png',
  svg: 'image/svg+xml'
}
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  const asset = /^\/groklocal\/((?:assets\/)?[\w.-]+\.(\w+))$/.exec(path)
  try {
    if (!asset || !Object.hasOwn(mime, asset[2])) throw Error('Missing asset')
    const content = await readFile(new URL(asset[1], root))
    res.writeHead(200, { 'Content-Type': mime[asset[2]] })
    res.end(content)
  } catch {
    res.writeHead(404).end()
  }
})
const browser = await chromium.launch({ channel: process.env.WEB_BROWSER || 'chrome' })
try {
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port + '/groklocal/'
  const results = []
  for (const [width, file, scheme] of [
    [320, 'index.html', 'file'],
    [390, 'en.html', 'http'],
    [768, 'index.html', 'http'],
    [1024, 'en.html', 'file'],
    [1440, 'index.html', 'http']
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
    const errors = []
    page.setDefaultTimeout(3500)
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('requestfailed', (req) => errors.push(req.url()))
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.url())
    })
    page.on('request', (req) => {
      if (!req.url().startsWith(base) && !req.url().startsWith(root.href)) errors.push(req.url())
    })
    // Keep the user's clipboard untouched during copy-button coverage.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.sample = text
          }
        }
      })
    })
    await page.goto(scheme === 'file' ? new URL(file, root).href : base + file)
    const initialLanguage = await page.locator('html').getAttribute('lang')
    assert.equal(initialLanguage, file === 'index.html' ? 'zh-CN' : 'en')
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    assert.equal(await overflow(), false)
    assert.ok(
      await page.evaluate(() => [...document.images].every((img) => img.complete && img.naturalWidth))
    )
    assert.ok(
      await page.evaluate(() =>
        [...document.querySelectorAll('a[href^="#"]')].every((a) => document.querySelector(a.hash))
      )
    )
    const release = await page.locator('[data-release]').getAttribute('href')
    assert.equal(release, 'https://github.com/yxl-lab/groklocal/releases/tag/v' + version)
    assert.ok((await page.locator('.meta').innerText()).includes('v' + version))
    assert.ok((await page.locator('#install .lead').innerText()).includes('v' + version))
    assert.equal(await page.locator('#install code').innerText(), 'groklocal-mac-arm64.zip')
    const source = await page.locator('#install a[href*="/blob/"]').getAttribute('href')
    const guide = file === 'index.html' ? 'README.md#从源码运行' : 'README.en.md#from-source'
    assert.equal(source, 'https://github.com/yxl-lab/groklocal/blob/main/' + guide)
    assert.match(await page.locator('.meta').innerText(), /MIT/)
    assert.doesNotMatch(
      await page.locator('body').innerText(),
      /私有仓库|repository is private|access required/i
    )
    const preview = async (section) => {
      const screenshot = page.locator(section + ' .screen')
      const path = await screenshot.getAttribute('href')
      await screenshot.click()
      const image = page.locator('dialog[open] .viewer img')
      await image.waitFor()
      assert.equal(await image.getAttribute('src'), path)
      assert.equal(await image.evaluate((img) => img.complete && img.naturalWidth > 0), true)
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('dialog').isVisible(), false)
    }
    await preview('.hero')
    await page.locator('.hero .inline').click()
    assert.match(page.url(), /#byok$/)
    const listed = (await page.locator('.providers').innerText()).replace(/\s+/g, ' ')
    for (const provider of providers) assert.ok(listed.includes(provider), provider)
    assert.equal(await page.locator('#byok input').count(), 0)
    await preview('#byok')
    await page.locator('.language').click()
    assert.match(page.url(), /#byok$/)
    assert.notEqual(await page.locator('html').getAttribute('lang'), initialLanguage)
    await page.locator('#byok a[href="#faq"]').click()
    assert.match(page.url(), /#faq$/)
    await page.locator('.language').click()
    assert.equal(await page.locator('html').getAttribute('lang'), initialLanguage)
    if (width <= 880) {
      await page.locator('.toggle').click()
      assert.equal(await page.locator('nav a:focus').count(), 1)
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.toggle:focus').count(), 1)
      await page.keyboard.press('Enter')
    }
    await page.locator('nav a[href="#assistants"]').click()
    assert.match(page.url(), /#assistants$/)
    if (width <= 880) assert.equal(await page.locator('.toggle').getAttribute('aria-expanded'), 'false')
    const tabs = page.getByRole('tab')
    assert.equal(await tabs.count(), 4)
    await tabs.first().click()
    await page.keyboard.press(width <= 640 ? 'ArrowRight' : 'ArrowDown')
    assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
    for (let i = 0; i < 4; i++) {
      await tabs.nth(i).click()
      assert.equal(await page.getByRole('tabpanel').count(), 1)
      await page.locator('.copy').click()
      const expected = (await page.getByRole('tabpanel').locator('blockquote').innerText()).trim()
      assert.equal(await page.evaluate(() => window.sample), expected)
      assert.doesNotMatch(expected, /\n/)
      assert.equal(await overflow(), false)
    }
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(Error('Blocked'))
    })
    await page.locator('.copy').click()
    assert.equal(await page.evaluate(() => window.getSelection().toString().trim() === window.sample), true)
    await page.locator('.language').click()
    assert.notEqual(await page.locator('html').getAttribute('lang'), initialLanguage)
    assert.match(page.url(), /assistant=atlas#assistants$/)
    assert.equal(await tabs.last().getAttribute('aria-selected'), 'true')
    await page.locator('.cta .button').click()
    assert.match(page.url(), /#install$/)
    await page.locator('#install a[href="#byok"]').click()
    assert.match(page.url(), /#byok$/)
    for (const summary of await page.locator('summary').all()) await summary.click()
    assert.equal(await page.locator('details[open]').count(), 8)
    assert.equal(await overflow(), false)
    assert.deepEqual(errors, [])
    results.push([width, scheme, initialLanguage])
    await page.close()
  }
  const staticPage = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 760 }
  })
  for (const file of ['index.html', 'en.html']) {
    await staticPage.goto(new URL(file, root).href)
    assert.equal(await staticPage.getByRole('article').count(), 4)
    await staticPage.locator('nav a[href="#byok"]').click()
    assert.match(staticPage.url(), /#byok$/)
    assert.equal(await staticPage.locator('.providers').isVisible(), true)
    await staticPage.locator('nav a[href="#install"]').click()
    assert.equal(await staticPage.locator('[data-release]').isVisible(), true)
  }
  await staticPage.close()
  console.log('Website smoke checks passed', results, 'plus both pages with JavaScript disabled')
} finally {
  await browser.close()
  server.close()
}

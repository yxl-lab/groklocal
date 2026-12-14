// Run from the repository root after npm ci. The website itself has no runtime dependencies.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { resolve, sep } from 'node:path'
import { readFile } from 'node:fs/promises'

const root = process.env.GROKLOCAL_WEBSITE_DIR
  ? pathToFileURL(resolve(process.env.GROKLOCAL_WEBSITE_DIR) + sep)
  : new URL('../', import.meta.url)
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'))
const repository = 'https://github.com/yxl-lab/groklocal'
const downloadBase = repository + '/releases/download/v' + version + '/'
const appZip = downloadBase + 'groklocal-mac-arm64.zip'
const tour = ['group', 'create', 'desktop', 'approval', 'routine', 'local', 'byok', 'consent']
const highlights = ['groups', 'assistants', 'approval', 'routines']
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
async function checkStickySource(page) {
  const link = page.locator('header .github')
  assert.equal(await link.getAttribute('href'), repository)
  assert.match(await link.getAttribute('aria-label'), /GitHub/)
  // Check the actual hit target before Playwright can scroll it into view.
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
  const hit = await link.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return window.scrollY > 0 && el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  })
  assert.ok(hit, 'GitHub link remains clickable at the bottom of the page')
  const icon = await link.boundingBox()
  const download = await page.locator('header [data-download]').boundingBox()
  const brand = await page.locator('header .brand').boundingBox()
  assert.ok(icon.width >= 40 && icon.height >= 40)
  assert.ok(icon.x + icon.width <= download.x)
  for (const other of [brand, download]) {
    assert.ok(Math.abs(icon.y + icon.height / 2 - other.y - other.height / 2) < 1)
  }
}

const browser = await chromium.launch({ channel: process.env.WEB_BROWSER || 'chrome' })
try {
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port + '/groklocal/'
  const results = []
  for (const [width, file, scheme] of [
    [320, 'index.html', 'file'],
    [320, 'en.html', 'http'],
    [390, 'en.html', 'http'],
    [390, 'index.html', 'file'],
    [768, 'index.html', 'http'],
    [881, 'en.html', 'http'],
    [1024, 'en.html', 'file'],
    [1440, 'index.html', 'http']
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
    const errors = []
    page.setDefaultTimeout(7000)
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
    const zh = initialLanguage === 'zh-CN'
    const headings = await page
      .locator(
        'h1,title,meta[name="description"],meta[property="og:description"],meta[property="og:title"]'
      )
      .evaluateAll((els) => els.map((el) => el.content || el.textContent))
    assert.equal(headings.length, 5)
    for (const line of headings) {
      assert.doesNotMatch(line, /四[位个]|four (?:ai )?assistants|one mac|一台 Mac/i)
      assert.match(line, zh ? /定制|创建/ : /creat|custom/i)
    }
    assert.match(await page.locator('#assistants').innerText(), zh ? /我的助手/ : /My bots/)
    assert.match(await page.locator('#groups').innerText(), /2–8/)
    assert.match(await page.locator('.hero .eyebrow').innerText(), zh ? /中英文双语/ : /English & Chinese/)
    assert.match(
      await page.locator('.hero').innerText(),
      zh ? /离线.*API 密钥.*云端/s : /offline.*API key.*cloud/s
    )
    assert.deepEqual(
      await page.locator('.highlights a').evaluateAll((links) => links.map((link) => link.hash)),
      highlights.map((id) => '#' + id)
    )
    assert.match(await page.locator('#examples .lead').innerText(), zh ? /添加/ : /add more/i)
    assert.match(
      await page.locator('#faq details:first-child p').textContent(),
      zh ? /没有设置助手总数上限/ : /no fixed cap/i
    )
    for (const element of ['header', '.hero', '#install']) {
      const direct = page.locator(element + ' [data-download]')
      assert.equal(await direct.getAttribute('href'), appZip)
      assert.ok(await direct.isVisible())
    }
    const repoLink = page.locator('.hero .cta .source')
    assert.equal(await repoLink.getAttribute('href'), repository)
    assert.match(await repoLink.innerText(), zh ? /GitHub 源码/ : /View on GitHub/)
    const downloadBox = await page.locator('.hero [data-download]').boundingBox()
    const repoBox = await repoLink.boundingBox()
    assert.ok(repoBox.height >= 44 && repoBox.y + repoBox.height <= page.viewportSize().height)
    assert.equal(repoBox.y, downloadBox.y)
    assert.equal(repoBox.height, downloadBox.height)
    assert.ok(repoBox.x > downloadBox.x + downloadBox.width)
    await repoLink.click({ trial: true })
    assert.equal(await page.locator('[data-sums]').getAttribute('href'), downloadBase + 'SHA256SUMS')
    assert.equal(await page.locator('.language').getAttribute('translate'), 'no')
    // The offline ZIP and the GitHub README should tell the same story in each language.
    const readme = await readFile(
      new URL(zh ? '../../README.md' : '../../README.en.md', import.meta.url),
      'utf8'
    )
    assert.ok(readme.includes(appZip))
    assert.ok(readme.includes(downloadBase + 'groklocal-website.zip'))
    const images = await page
      .locator('.screen > img')
      .evaluateAll((imgs) => imgs.map((img) => [img.getAttribute('src'), img.alt]))
    const paths = tour.map((name) => 'assets/' + name + (zh ? '-zh.png' : '-en.png'))
    assert.deepEqual(
      images.map(([src]) => src),
      paths
    )
    const embedded = Array.from(
      readme.matchAll(/(?:!\[[^\]]*\]\(|<img src=")website\/(assets\/[\w-]+\.png)/g),
      (m) => m[1]
    )
    assert.deepEqual(embedded, paths)
    for (const [src, alt] of images) assert.ok(alt && readme.includes(alt), src)
    const steps = await page.locator('#install li').allInnerTexts()
    assert.equal(steps.length, 3)
    assert.match(steps[0], /Nova/)
    assert.match(steps[1], zh ? /在此对话使用/ : /Use in this chat/)
    assert.match(steps[2], /Enter/)
    assert.doesNotMatch(steps[2], /Nova/)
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
    for (const id of [...highlights, 'local', 'byok']) {
      await page.locator('.hero a[href="#' + id + '"]').click()
      assert.equal(new URL(page.url()).hash, '#' + id)
      await preview('#' + id)
    }
    const listed = (await page.locator('.providers').innerText()).replace(/\s+/g, ' ')
    for (const provider of providers) assert.ok(listed.includes(provider), provider)
    assert.equal(await page.locator('#byok input').count(), 0)
    await preview('#privacy')
    await page.locator('.language').click()
    assert.match(page.url(), /#byok$/)
    assert.notEqual(await page.locator('html').getAttribute('lang'), initialLanguage)
    await page.locator('#byok a[href="#cost"]').click()
    assert.match(page.url(), /#cost$/)
    await page.locator('#cost[open]').waitFor()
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
    if (width <= 880) await page.locator('.toggle').click()
    await page.locator('nav a[href="#examples"]').click()
    assert.match(page.url(), /#examples$/)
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
      assert.ok(readme.includes(expected), expected)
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
    assert.match(page.url(), /assistant=atlas#examples$/)
    assert.equal(await tabs.last().getAttribute('aria-selected'), 'true')
    await page.locator('.hero .jump').click()
    assert.match(page.url(), /#install$/)
    await page.locator('#install a[href="#byok"]').click()
    assert.match(page.url(), /#byok$/)
    const items = await page.locator('details').all()
    for (const item of items) {
      if (!(await item.evaluate((el) => el.open))) await item.locator('summary').click()
    }
    assert.equal(await page.locator('details[open]').count(), 9)
    await checkStickySource(page)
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
    assert.equal(await staticPage.locator('.hero [data-download]').getAttribute('href'), appZip)
    assert.equal(await staticPage.locator('.hero .source').getAttribute('href'), repository)
    assert.equal(await staticPage.locator('#assistants .screen').isVisible(), true)
    assert.equal(await staticPage.locator('.screen > img').count(), tour.length)
    await staticPage.locator('.hero a[href="#byok"]').click()
    assert.match(staticPage.url(), /#byok$/)
    assert.equal(await staticPage.locator('.providers').isVisible(), true)
    await staticPage.locator('nav a[href="#install"]').click()
    assert.equal(await staticPage.locator('[data-release]').isVisible(), true)
    await checkStickySource(staticPage)
  }
  await staticPage.close()
  console.log('Website smoke checks passed', results, 'plus both pages with JavaScript disabled')
} finally {
  await browser.close()
  server.close()
}

// The bilingual pages, installation steps, prompts, FAQ and links also work without JavaScript.
const language = document.querySelector('.language')
const currentTab = new URL(location.href).searchParams.get('assistant')
const sections = [
  '#home',
  '#main',
  '#assistants',
  '#examples',
  '#privacy',
  '#byok',
  '#install',
  '#faq',
  '#cost'
]
function preserveSection() {
  language.hash = sections.includes(location.hash) ? location.hash : ''
  if (location.hash === '#cost') document.querySelector('#cost').open = true
}
preserveSection()
window.addEventListener('hashchange', preserveSection)

const header = document.querySelector('header')
const toggle = header.querySelector('.toggle')
const menu = header.querySelector('nav')
function showMenu(open) {
  menu.classList.toggle('expanded', open)
  toggle.setAttribute('aria-expanded', String(open))
  if (open) menu.querySelector('a').focus({ preventScroll: true })
}
toggle.hidden = false
header.classList.add('enhanced')
toggle.addEventListener('click', () => showMenu(!menu.classList.contains('expanded')))
document.addEventListener('click', (event) => {
  if (!toggle.contains(event.target)) showMenu(false)
})
document.addEventListener('focusin', (event) => {
  if (menu.classList.contains('expanded') && !menu.contains(event.target) && event.target !== toggle)
    showMenu(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.classList.contains('expanded')) {
    showMenu(false)
    toggle.focus()
  }
})

// Manual focus changes follow the visual orientation of the assistant picker.
const picker = document.querySelector('.picker')
const panels = [...document.querySelectorAll('.playbook article')]
const copyRow = document.querySelector('.copy-row')
const confirmation = copyRow.querySelector('[role="status"]')
let selected = 0
const buttons = panels.map((panel, index) => {
  const button = document.createElement('button')
  const image = document.createElement('img')
  const description = document.createElement('span')
  image.src = 'assets/' + panel.id + '.svg'
  image.alt = ''
  description.textContent = panel.dataset.role
  button.append(image, panel.getAttribute('aria-label'), description)
  button.id = 'tab-' + panel.id
  button.setAttribute('role', 'tab')
  button.setAttribute('aria-controls', panel.id)
  panel.tabIndex = 0
  panel.setAttribute('role', 'tabpanel')
  panel.setAttribute('aria-labelledby', button.id)
  panel.removeAttribute('aria-label')
  button.addEventListener('click', () => select(index))
  button.translate = false
  picker.append(button)
  return button
})
function select(index) {
  selected = index
  const alternate = new URL(language.href)
  if (index) alternate.searchParams.set('assistant', panels[index].id)
  else alternate.searchParams.delete('assistant')
  language.href = alternate.href
  confirmation.textContent = ''
  panels.forEach((panel, i) => {
    panel.hidden = i !== index
    buttons[i].tabIndex = i === index ? 0 : -1
    buttons[i].setAttribute('aria-selected', String(i === index))
  })
}
const narrow = matchMedia('(max-width:640px)')
function orientTabs() {
  picker.setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical')
}
narrow.addEventListener('change', orientTabs)
orientTabs()
picker.setAttribute('role', 'tablist')
picker.addEventListener('keydown', (event) => {
  const length = buttons.length
  const targets = {
    [narrow.matches ? 'ArrowRight' : 'ArrowDown']: (selected + 1) % length,
    [narrow.matches ? 'ArrowLeft' : 'ArrowUp']: (selected + length - 1) % length,
    Home: 0,
    End: length - 1
  }
  if (!Object.hasOwn(targets, event.key)) return
  event.preventDefault()
  select(targets[event.key])
  buttons[selected].focus()
})
select(
  Math.max(
    0,
    panels.findIndex((panel) => panel.id === currentTab)
  )
)
picker.hidden = false
copyRow.hidden = false
copyRow.querySelector('button').addEventListener('click', async () => {
  const quote = panels[selected].querySelector('blockquote')
  try {
    await navigator.clipboard.writeText(quote.innerText.trim())
    if (!quote.closest('article').hidden) confirmation.textContent = confirmation.dataset.success
  } catch {
    if (quote.closest('article').hidden) return
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(quote)
    selection.removeAllRanges()
    selection.addRange(range)
    confirmation.textContent = confirmation.dataset.fallback
  }
})

const dialog = document.querySelector('dialog')
const viewer = dialog.querySelector('.viewer')
if (dialog.showModal) {
  for (const preview of document.querySelectorAll('.screen')) {
    preview.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      event.preventDefault()
      const compact = preview.classList.contains('settings')
      dialog.classList.toggle('compact', compact)
      viewer.replaceChildren(preview.querySelector('img').cloneNode())
      dialog.showModal()
      viewer.scrollTo({
        left: compact ? 0 : (viewer.scrollWidth - viewer.clientWidth) * 0.62,
        top: 0,
        behavior: 'instant'
      })
    })
  }
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
}

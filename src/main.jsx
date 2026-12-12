import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api, explain, useServer, providerName } from './client'
import { Context } from './common'
import './style.css'
import { Sidebar, Header } from './frame'
import { Dialogs } from './dialogs'
import { ShareDialog } from './sharing'
import { Conversation } from './conversation'

function App() {
  const server = useServer()
  const { state, engine, command, online, listFiles } = server
  const [current, setCurrent] = useState({ ids: [], key: 0 })
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState('')
  const [left, setLeft] = useState(innerWidth > 700)
  const [skill, setSkill] = useState(null)
  const timer = useRef()
  const drafts = useRef(new Map())
  const lang = state?.settings.language || 'zh'
  const t = (zh, en) => (lang === 'zh' ? zh : en)
  const chat = state?.chats.find((c) => c.id === current.id)
  const visible = state?.bots.filter((b) => !b.hidden) || []
  const members = (chat?.botIds || current.ids)
    .map((id) => state?.bots.find((b) => b.id === id))
    .filter((b) => b && (!b.hidden || chat))
  const active = members.length ? members : visible.slice(0, 1)
  const model = state?.settings.model
    ? engine.models.find((m) => m === state.settings.model)
    : engine.models[0]
  const profile = engine.byok?.profiles.find((p) => p.id === current.cloudId)
  const provider = profile && engine.byok.providers.find((p) => p.id === profile.provider)
  const cloud = provider ? { ...profile, name: providerName(provider, t), host: provider.host } : undefined
  // External routing is scoped to the open conversation. It is never written
  // into user settings or restored when navigating to a different chat.
  const close = () => setModal(null)
  function chooseCloud(id) {
    setCurrent((prev) => ({ ...prev, cloudId: id || undefined }))
    close()
    requestAnimationFrame(() => document.querySelector('.composer textarea')?.focus())
  }
  useEffect(() => {
    if (current.cloudId && !profile && engine.byok) {
      setCurrent((prev) => ({ ...prev, cloudId: undefined }))
      notify(t('外部模型配置已变更，已退出外部模式', 'Provider settings changed. External mode is off.'))
    }
  }, [current.cloudId, profile?.id, !!engine.byok])
  const toggleLeft = () => setLeft((v) => !v)
  function show(kind, item) {
    if (kind === 'files') listFiles().catch(() => notify(explain('IO_ERROR', t)))
    setToast('')
    setModal({ kind, item })
  }
  function notify(text) {
    setToast(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3800)
  }
  async function save(op, args) {
    try {
      return await command(op, args)
    } catch (e) {
      notify(explain(e.message, t))
      return null
    }
  }
  const remove = (kind, item) =>
    show('confirm', {
      name: item.title || item.name,
      confirm: async () => {
        const r = await save('delete' + kind[0].toUpperCase() + kind.slice(1), { id: item.id })
        if (!r) return
        if (kind === 'chat') {
          drafts.current.delete(item.id)
          if (chat?.id === item.id) select(chat.botIds)
        }
        close()
      }
    })
  function select(ids, id, anchor) {
    setCurrent((prev) => ({ ids, id, anchor, key: prev.key + 1 }))
    setSkill(drafts.current.get(id || 'new')?.skillId)
    close()
    if (innerWidth < 760) setLeft(false)
  }
  function applySkill(x) {
    setSkill(x?.id)
    close()
    requestAnimationFrame(() => document.querySelector('.composer textarea')?.focus())
  }
  async function openFile(f) {
    try {
      show('file', await api('file', { name: f.name }))
    } catch {
      notify(explain('NOT_FOUND', t))
      listFiles().catch(() => {})
    }
  }
  async function openFolder() {
    try {
      await api('open', {})
    } catch {
      notify(explain('IO_ERROR', t))
    }
  }
  const mac = engine.devices?.desktop && engine.devices.platform === 'darwin'
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dataset.theme = state?.settings.theme || 'system'
  }, [lang, state?.settings.theme])
  useEffect(() => {
    const mq = matchMedia('(max-width:759px)')
    function resize() {
      setLeft(!mq.matches)
    }
    mq.addEventListener('change', resize)
    return () => mq.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    function handle(e) {
      if (modal || !state) return
      if (e.key === 'Escape' && innerWidth < 760) setLeft(false)
      if (!e.ctrlKey && !e.metaKey) return
      const key = e.key.toLowerCase()
      if (key === 'k') {
        e.preventDefault()
        show('search')
      }
      if (key === 'n') {
        e.preventDefault()
        select(active.map((b) => b.id))
      }
      if (key === ',') {
        e.preventDefault()
        show('settings')
      }
      if (key === 'b') {
        e.preventDefault()
        toggleLeft()
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  if (!state)
    return (
      <div className="loading">
        <img className="logo" src="/logo.svg" width={42} alt="" />
        {online ? 'groklocal' : '无法连接本机服务，请重新打开应用。 / Reopen groklocal to reconnect.'}
      </div>
    )
  const ctx = {
    ...server,
    save,
    notify,
    t,
    lang,
    model,
    cloud,
    cloudId: cloud?.id,
    chooseCloud,
    chat,
    active,
    current,
    select,
    show,
    close,
    modal,
    toast,
    remove,
    applySkill,
    skill: state.skills.find((s) => s.id === skill),
    drafts: drafts.current,
    openFile,
    openFolder,
    left,
    toggleLeft,
    attachChat: (id) => setCurrent((prev) => ({ ...prev, id, anchor: null }))
  }
  return (
    <Context.Provider value={ctx}>
      <main className={(mac ? 'mac ' : '') + (left ? 'has-left' : '')}>
        {left && <Sidebar />}
        <article>
          <Header />
          {!online && (
            <div role="alert" className="notice">
              {t('正在重新连接本机服务…', 'Reconnecting to the local server…')}
            </div>
          )}
          <Conversation key={current.key} />
        </article>
        {left && (
          <button className="scrim" aria-label={t('收起导航', 'Dismiss navigation')} onClick={toggleLeft} />
        )}
        {modal?.kind === 'share' ? <ShareDialog /> : <Dialogs key={modal?.kind} />}
        {toast && !modal && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </main>
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)

import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  PanelLeft,
  PanelRight,
  SquarePen,
  Plus,
  CalendarClock,
  Settings,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FileText,
  Monitor,
  UsersRound,
  Ellipsis,
  Pin,
  MessageCircle,
  Languages,
  Download,
  ShieldCheck,
  Layers3,
  Cpu,
  LoaderCircle,
  Brain
} from 'lucide-react'
import { api, explain, displayModel, role, saveText, timeString, useServer } from './client'
import { Avatar, Faces, Context, useApp, Icon } from './common'
import { Dialogs } from './dialogs'
import { Conversation } from './conversation'
import './style.css'

function Sidebar() {
  const { state, t, active, chat, select, show, toggleLeft, save, lang, engine } = useApp()
  const mod = engine.devices?.platform === 'darwin' ? '⌘' : 'Ctrl'
  const sorted = [...state.chats].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt
  )
  return (
    <aside className="sidebar">
      <div className="titlebar brand">
        <img src="/logo.svg" alt="" />
        <strong>groklocal</strong>
        <div className="grow" />
        <Icon icon={PanelLeft} label={t('收起侧边栏', 'Collapse sidebar')} onClick={toggleLeft} />
      </div>
      <div className="sidebar-inner">
        <nav>
          <button onClick={() => select(active.map((b) => b.id))}>
            <SquarePen />
            {t('新对话', 'New chat')}
            <kbd>{mod} N</kbd>
          </button>
          <button onClick={() => show('search')}>
            <Search />
            {t('搜索', 'Search')}
            <kbd>{mod} K</kbd>
          </button>
          <button onClick={() => show('routines')}>
            <CalendarClock />
            {t('定时任务', 'Routines')}
            {state.routines.length > 0 && <kbd>{state.routines.length}</kbd>}
          </button>
          <button onClick={() => show('skills')}>
            <Layers3 />
            {t('技能库', 'Skills')}
          </button>
        </nav>
        <div className="subhead">
          <button onClick={() => show('bots')}>
            {t('我的助手', 'My bots')}
            <ChevronRight />
          </button>
          <div className="grow" />
          <Icon label={t('创建群聊', 'Group chat')} icon={UsersRound} onClick={() => show('chat')} />
          <Icon label={t('创建助手', 'Create bot')} icon={Plus} onClick={() => show('bot')} />
        </div>
        {state.bots
          .filter((b) => !b.hidden)
          .map((b) => {
            const selected = active.length === 1 && active[0].id === b.id
            const live = state.chats.some((c) => c.busy && c.botIds.includes(b.id))
            return (
              <div key={b.id} className={'botline ' + (selected ? 'selected' : '')}>
                <button className="row grow" onClick={() => select([b.id])}>
                  <Avatar bot={b} size={37} />
                  <span className="grow text">
                    <b>{b.name}</b>
                    <small>{live ? t('正在工作…', 'Working…') : role(b, t)}</small>
                  </span>
                </button>
                {live ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <Icon
                    icon={Ellipsis}
                    label={t('编辑 ', 'Edit ') + b.name}
                    onClick={() => show('bot', b)}
                  />
                )}
              </div>
            )
          })}
        <div className="subhead">{t('最近对话', 'Recent chats')}</div>
        {!sorted.length && (
          <div className="note">{t('新对话将显示在这里', 'New chats will appear here.')}</div>
        )}
        {sorted.map((c) => (
          <div className={'chatline ' + (chat?.id === c.id ? 'selected' : '')} key={c.id}>
            <button className="row grow" onClick={() => select(c.botIds, c.id)}>
              {c.busy ? (
                <LoaderCircle className="spin" />
              ) : c.pinned ? (
                <Pin />
              ) : c.botIds.length > 1 ? (
                <UsersRound />
              ) : (
                <MessageCircle />
              )}
              <span className="text">{c.title}</span>
            </button>
            <Icon label={t('对话设置', 'Chat settings')} icon={Ellipsis} onClick={() => show('chat', c)} />
          </div>
        ))}
      </div>
      <div className="sidebar-base">
        <button onClick={() => show('settings')}>
          <Settings />
          {t('设置', 'Settings')}
        </button>
        <button
          aria-label={t('切换到英语', 'Switch to Chinese')}
          onClick={() => save('settings', { language: lang === 'zh' ? 'en' : 'zh' })}
        >
          <Languages />
          {lang === 'zh' ? 'EN' : '中文'}
        </button>
      </div>
    </aside>
  )
}

function Clock() {
  const { lang } = useApp()
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="landscape">
      <time>{timeString(now, lang, true)}</time>
      <span>
        {now.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
          month: 'long',
          day: 'numeric',
          weekday: 'long'
        })}
      </span>
    </div>
  )
}

function Bench() {
  const { t, show, state, files, openFile, model, engine, lang, active, toggleRight, select, online } =
    useApp()
  const runs = state.routines.filter((r) => r.enabled).sort((a, b) => a.nextRun - b.nextRun)
  const pending = state.chats.flatMap((c) =>
    c.messages.filter((m) => m.proposal?.status === 'pending').map((m) => ({ c, m }))
  )
  return (
    <aside className="bench">
      <div className="titlebar">
        <b>{t('本机工作台', 'Workspace')}</b>
        <div className="grow" />
        <Icon label={t('收起工作台', 'Hide workspace')} icon={PanelRight} onClick={toggleRight} />
      </div>
      <div className="bench-inner">
        <button className="machine" onClick={() => show('settings')}>
          <Clock />
          <div className="row">
            <Monitor />
            <b>{t('我的电脑', 'My computer')}</b>
            <div className="grow" />
            <span className={'light ' + (online ? '' : 'off')} />
            {online ? t('在线', 'Online') : t('断开', 'Offline')}
          </div>
          <div className="row">
            <Cpu />
            <span className="text">{displayModel(model) || t('设置本地模型', 'Set up local model')}</span>
            <div className="grow" />
            <ChevronRight />
          </div>
        </button>
        {pending.length > 0 && (
          <section>
            <h3>
              <ShieldCheck />
              {t('待审批', 'For review')}
              <span className="count">{pending.length}</span>
            </h3>
            {pending.map(({ c, m }) => (
              <button key={m.id} className="entry" onClick={() => select(c.botIds, c.id, m.id)}>
                <FileText />
                <span className="text">{m.proposal.name}</span>
              </button>
            ))}
          </section>
        )}
        <section>
          <h3>
            <CalendarClock />
            <button onClick={() => show('routines')}>{t('定时任务', 'Routines')}</button>
            <div className="grow" />
            <Icon label={t('新建定时任务', 'New routine')} icon={Plus} onClick={() => show('routine')} />
          </h3>
          {!runs.length && (
            <div className="placeholder">
              {t('暂无待执行任务', 'No upcoming tasks')}
              <button onClick={() => show('routine')}>
                {t('创建定时任务', 'Schedule a task')}
                <ChevronRight />
              </button>
            </div>
          )}
          {runs.slice(0, 4).map((r) => (
            <button className="entry" key={r.id} onClick={() => show('routine', r)}>
              <Avatar bot={state.bots.find((b) => b.id === r.botId)} size={27} />
              <span className="text">
                <b>{r.name}</b>
                <small>{timeString(r.nextRun, lang)}</small>
              </span>
            </button>
          ))}
        </section>
        <section>
          <h3>
            <Folder />
            <button onClick={() => show('files')}>{t('本机文件', 'Local files')}</button>
            <div className="grow" />
            <Icon icon={FolderOpen} label={t('查看文件', 'View files')} onClick={() => show('files')} />
          </h3>
          {!files.length && (
            <div className="placeholder">
              {t('批准保存的文件将显示在这里', 'Approved files will appear here.')}
            </div>
          )}
          {files.slice(0, 5).map((f) => (
            <button className="entry" key={f.name} onClick={() => openFile(f)}>
              <FileText />
              <span className="text">{f.name}</span>
            </button>
          ))}
        </section>
        <section>
          <h3>
            <Brain />
            {t('助手记忆', 'Bot memory')}
          </h3>
          {active.map((b) => (
            <button key={b.id} className="entry" onClick={() => show('bot', b)}>
              <Avatar bot={b} size={26} />
              <span className="text grow">
                {b.name}
                <small>{b.memory || t('添加偏好和背景', 'Add preferences and context')}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </section>
      </div>
    </aside>
  )
}
function Header() {
  const { t, chat, show, left, right, toggleRight, toggleLeft, active, model, state, select } = useApp()
  const names = active.map((b) => b.name).join(', ')
  return (
    <header className="titlebar conversation-head">
      {!left && <Icon icon={PanelLeft} onClick={toggleLeft} label={t('显示侧边栏', 'Show sidebar')} />}
      <button
        className="row heading"
        onClick={() =>
          chat ? show('chat', chat) : active.length > 1 ? show('chat') : show('bot', active[0])
        }
      >
        <Faces bots={active} size={32} />
        <b className="text">{chat?.title || names}</b>
        <ChevronDown />
      </button>
      <span className="grow" />
      {chat && (
        <Icon
          label={t('导出对话', 'Export chat')}
          icon={Download}
          onClick={() => {
            const transcript = chat.messages
              .map(
                (m) =>
                  '## ' +
                  (m.role === 'user' ? t('我', 'You') : state.bots.find((b) => b.id === m.botId)?.name) +
                  '\n\n' +
                  m.content
              )
              .join('\n\n')
            saveText(chat.title + '.md', '# ' + chat.title + '\n\n' + transcript)
          }}
        />
      )}
      <Icon label={t('群聊成员', 'Group members')} icon={UsersRound} onClick={() => show('chat', chat)} />
      <button className="status" onClick={() => show('settings')}>
        <span className={'light ' + (!model ? 'off' : '')} />
        {model ? t('本地模式', 'Local mode') : t('连接模型', 'Set up')}
      </button>
      {!right && <Icon icon={PanelRight} onClick={toggleRight} label={t('打开工作台', 'Show workspace')} />}
    </header>
  )
}
function App() {
  const server = useServer()
  const { state, engine, command, online, files, listFiles } = server
  const [current, setCurrent] = useState({ ids: [], key: 0 })
  const [modal, setModal] = useState()
  const [toast, setToast] = useState('')
  const timer = useRef()
  const [left, setLeft] = useState(innerWidth > 700)
  const [right, setRight] = useState(innerWidth >= 1100)
  const [skill, setSkill] = useState(null)
  const lang = state?.settings.language || 'zh'
  const t = (zh, en) => (lang === 'zh' ? zh : en)
  const chat = state?.chats.find((c) => c.id === current.id)
  const visible = state?.bots.filter((b) => !b.hidden) || []
  const meeting = (chat?.botIds || current.ids)
    .map((id) => state?.bots.find((b) => b.id === id))
    .filter((b) => b && (!b.hidden || chat))
  const active = meeting.length ? meeting : visible.slice(0, 1)
  const model = state?.settings.model
    ? engine.models.find((m) => m === state.settings.model)
    : engine.models[0]
  const close = () => setModal(null)
  function show(kind, item) {
    if (kind === 'files') listFiles().catch(() => {})
    setModal({ kind, item })
  }
  function notify(text) {
    setToast(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3600)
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
        if (r && kind === 'chat' && chat?.id === item.id) select(chat.botIds)
        if (r) close()
      }
    })
  const select = (ids, id, anchor) => {
    setCurrent((prev) => ({ ids, id, anchor, key: prev.key + 1 }))
    setSkill(null)
    close()
    if (innerWidth < 760) setLeft(false)
    if (innerWidth < 1060) setRight(false)
  }
  const toggleLeft = () => {
    if (!left && innerWidth < 1060) setRight(false)
    setLeft(!left)
  }
  const toggleRight = () => {
    if (!right && innerWidth < 1060) setLeft(false)
    setRight(!right)
  }
  const applySkill = (x) => {
    setSkill(x?.id)
    close()
  }
  const openFile = async (f) => {
    try {
      show('file', await api('file', { name: f.name }))
    } catch {
      notify(explain('NOT_FOUND', t))
      listFiles()
    }
  }
  const openFolder = async () => {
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
    function resize() {
      if (innerWidth < 1100) setRight(false)
      if (innerWidth < 760) setLeft(false)
    }
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  useEffect(() => {
    const handler = (e) => {
      if (!(e.ctrlKey || e.metaKey) || !state || modal) return
      if (e.key === 'k') {
        e.preventDefault()
        show('search')
      }
      if (e.key === 'n') {
        e.preventDefault()
        select(active.map((b) => b.id))
      }
      if (e.key === ',') {
        e.preventDefault()
        show('settings')
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  })
  if (!state)
    return (
      <div className="loading">
        <img src="/logo.svg" width={52} />
        {online ? 'groklocal' : t('无法连接本机服务，请重新打开应用。', 'Reopen the app to reconnect.')}
      </div>
    )
  const ctx = {
    ...server,
    save,
    notify,
    t,
    lang,
    model,
    chat,
    active,
    current,
    select,
    show,
    close,
    modal,
    remove,
    applySkill,
    skill: state.skills.find((s) => s.id === skill),
    openFile,
    openFolder,
    left,
    right,
    toggleLeft,
    toggleRight,
    attachChat: (id) => setCurrent((prev) => ({ ...prev, id, anchor: null }))
  }
  return (
    <Context.Provider value={ctx}>
      <main className={(mac ? 'mac ' : '') + (left ? 'has-left ' : '') + (right ? 'has-right' : '')}>
        {left && <Sidebar />}
        <article>
          <Header />
          {!online && (
            <div className="notice">{t('正在重新连接本机服务…', 'Reconnecting to the local server…')}</div>
          )}
          <Conversation key={current.key} />
        </article>
        {right && <Bench />}
        {innerWidth < 760 && (left || right) && (
          <button
            className="scrim"
            onClick={() => {
              setLeft(false)
              setRight(false)
            }}
          />
        )}
        <Dialogs key={modal?.kind} />
        {toast && !modal && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
        {modal && toast && <ToastPortal text={toast} />}
      </main>
    </Context.Provider>
  )
}
function ToastPortal({ text }) {
  useEffect(() => {
    const d = document.querySelector('dialog[open] .inside')
    if (!d) return
    const node = document.createElement('div')
    node.className = 'toast'
    node.textContent = text
    d.append(node)
    return () => node.remove()
  }, [text])
  return null
}
createRoot(document.getElementById('root')).render(<App />)

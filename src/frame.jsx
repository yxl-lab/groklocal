import React from 'react'
import {
  Search,
  PanelLeft,
  SquarePen,
  Plus,
  CalendarClock,
  Settings2,
  ChevronDown,
  FolderClosed,
  Cloud,
  UsersRound,
  Ellipsis,
  Pin,
  Download,
  Layers,
  LoaderCircle
} from 'lucide-react'
import { role, saveText } from './client'
import { Avatar, useApp, Icon } from './common'

function Language() {
  const { lang, t, save } = useApp()
  return (
    <button
      className="language"
      aria-label={t('切换到英语', 'Switch to Chinese')}
      onClick={() => save('settings', { language: lang === 'zh' ? 'en' : 'zh' })}
    >
      {lang === 'zh' ? 'EN' : '中文'}
    </button>
  )
}

function SidebarRow({ bot, thread }) {
  const { chat, active, select, show, t, state } = useApp()
  const picked = bot ? active.length === 1 && active[0].id === bot.id : thread.id === chat?.id
  const live = bot ? state.chats.some((c) => c.busy && c.botIds.includes(bot.id)) : thread.busy
  const label = bot ? bot.name : thread.title
  const edit = () => (bot ? show('bot', bot) : show('chat', thread))
  return (
    <div
      className={'sidebar-row ' + (bot ? 'person ' : 'thread ') + (picked ? 'picked' : '')}
      onContextMenu={(e) => {
        e.preventDefault()
        edit()
      }}
    >
      <button
        className="grow"
        title={bot ? label + ' · ' + role(bot, t) : label}
        aria-current={picked ? true : undefined}
        onClick={() => (bot ? select([bot.id]) : select(thread.botIds, thread.id))}
      >
        {bot ? (
          <Avatar bot={bot} />
        ) : thread.pinned ? (
          <Pin />
        ) : thread.botIds.length > 1 ? (
          <UsersRound />
        ) : null}
        <span className="text">{label}</span>
        {live && <LoaderCircle className="spin" aria-label={t('正在工作', 'Working')} />}
      </button>
      <Icon
        className="edit"
        label={bot ? t('编辑 ', 'Edit ') + label : t('对话设置 · ', 'Chat settings · ') + label}
        icon={Ellipsis}
        onClick={edit}
      />
    </div>
  )
}

export function Sidebar() {
  const { state, chat, active, select, show, toggleLeft, engine, t } = useApp()
  const mod = engine.devices?.platform === 'darwin' ? '⌘' : 'Ctrl'
  const sorted = [...state.chats].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt
  )
  return (
    <aside className="sidebar" aria-label={t('侧边栏', 'Sidebar')}>
      <div className="titlebar controls">
        <div className="grow" />
        <Icon icon={PanelLeft} label={t('收起侧边栏', 'Collapse sidebar')} onClick={toggleLeft} />
      </div>
      <div className="brand">
        <img className="logo" width="25" alt="" src="/logo.svg" />
        <strong>groklocal</strong>
      </div>
      <div className="sidebar-inner">
        <nav>
          <button onClick={() => select(active.map((b) => b.id))} className={!chat ? 'selected' : ''}>
            <SquarePen />
            {t('新对话', 'New chat')}
            <kbd aria-hidden="true">{mod} N</kbd>
          </button>
          <button onClick={() => show('search')}>
            <Search />
            {t('搜索', 'Search')}
            <kbd aria-hidden="true">{mod} K</kbd>
          </button>
          <button onClick={() => show('routines')}>
            <CalendarClock />
            {t('定时任务', 'Routines')}
          </button>
          <button onClick={() => show('skills')}>
            <Layers />
            {t('技能库', 'Skills')}
          </button>
        </nav>
        <div className="subhead">
          <button onClick={() => show('bots')}>
            {t('我的助手', 'My bots')}
            <ChevronDown />
          </button>
          <div className="grow" />
          <Icon label={t('创建群聊', 'Group chat')} icon={UsersRound} onClick={() => show('chat')} />
          <Icon label={t('创建助手', 'Create bot')} icon={Plus} onClick={() => show('bot')} />
        </div>
        {state.bots
          .filter((b) => !b.hidden)
          .map((b) => (
            <SidebarRow key={b.id} bot={b} />
          ))}
        <div className="subhead">{t('最近对话', 'Recent chats')}</div>
        {!sorted.length && <div className="note">{t('还没有对话', 'No chats yet')}</div>}
        {sorted.map((c) => (
          <SidebarRow key={c.id} thread={c} />
        ))}
      </div>
      <div className="sidebar-base">
        <Icon label={t('设置', 'Settings')} icon={Settings2} onClick={() => show('settings')} />
        <span className="grow" />
        <Language />
      </div>
    </aside>
  )
}

export function Header() {
  const { t, chat, show, left, toggleLeft, active, model, cloud, state, engine, online, select } = useApp()
  const pending = state.chats.reduce(
    (n, c) => n + c.messages.filter((m) => m.proposal?.status === 'pending').length,
    0
  )
  const setup = !model && !cloud && engine.devices
  const status = !online
    ? t('连接中断', 'Disconnected')
    : !engine.devices
      ? t('检测中', 'Checking')
      : cloud
        ? cloud.name + ' · API'
        : engine.progress
          ? t('正在安装', 'Installing')
          : setup
            ? t('连接模型', 'Set up model')
            : t('本机运行', 'On device')
  const fileLabel = t('本机文件', 'Local files')
  const exportChat = () => {
    const body = chat.messages
      .map(
        (m) =>
          '## ' +
          (m.role === 'user' ? t('我', 'You') : state.bots.find((b) => b.id === m.botId)?.name) +
          '\n\n' +
          m.content
      )
      .join('\n\n')
    saveText(chat.title + '.md', '# ' + chat.title + '\n\n' + body)
  }
  return (
    <header className="titlebar conversation-head">
      {!left && (
        <>
          <Icon icon={PanelLeft} onClick={toggleLeft} label={t('显示侧边栏', 'Show sidebar')} />
          <Icon
            icon={SquarePen}
            onClick={() => select(active.map((b) => b.id))}
            label={t('新对话', 'New chat')}
          />
        </>
      )}
      {chat ? (
        <button
          className="heading"
          title={chat.title}
          aria-label={t('对话设置', 'Chat settings')}
          onClick={() => show('chat', chat)}
        >
          <span className="text">{chat.title}</span>
          <ChevronDown />
        </button>
      ) : (
        <span className="plain-title">{t('新对话', 'New chat')}</span>
      )}
      <span className="grow" />
      {chat && <Icon label={t('导出对话', 'Export chat')} icon={Download} onClick={exportChat} />}
      <button
        className={'status' + (cloud ? ' external' : '')}
        title={cloud?.host}
        onClick={() => show(cloud ? 'providers' : setup ? 'setup' : 'settings')}
      >
        {cloud ? <Cloud /> : <span className={'light ' + (!online || !model ? 'off' : '')} />}
        <span className="text">{status}</span>
      </button>
      <div className="folder-switch">
        <Icon
          icon={FolderClosed}
          label={pending ? fileLabel + t(' · 待审批 ', ' · For review ') + pending : fileLabel}
          onClick={() => show('files')}
        />
        {pending > 0 && <i aria-hidden="true" />}
      </div>
    </header>
  )
}

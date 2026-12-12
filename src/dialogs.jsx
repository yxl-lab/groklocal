import React, { useState } from 'react'
import {
  Plus,
  Trash2,
  Pencil,
  Play,
  Pause,
  Check,
  Download,
  RotateCw,
  Clock3,
  FolderOpen,
  FileText,
  Sparkles,
  Pin,
  PinOff,
  EyeOff,
  Eye,
  ChevronRight,
  MessageCircle
} from 'lucide-react'
import { Avatar, Dialog, Icon, useApp, Progress, Rich } from './common'
import { displayModel, explain, role, saveText, timeString, api } from './client'

function Buttons({ onDelete, children }) {
  const { close, t } = useApp()
  return (
    <footer>
      {onDelete && (
        <button type="button" className="danger" onClick={onDelete}>
          <Trash2 />
          {t('删除', 'Delete')}
        </button>
      )}
      <span className="grow" />
      <button type="button" className="btn" onClick={close}>
        {t('取消', 'Cancel')}
      </button>
      <button type="submit" className="btn primary">
        {children || t('保存', 'Save')}
      </button>
    </footer>
  )
}
function Editor({ kind, item: source }) {
  const item = source?.id ? source : undefined
  const { state, t, save, remove, select, active, close, show, engine } = useApp()
  const now = new Date(Date.now() + 3600000)
  const [form, set] = useState(
    item || {
      ...({
        bot: { avatar: 4 },
        routine: {
          botId: active[0].id,
          frequency: 'daily',
          start: new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        },
        chat: { botIds: active.map((b) => b.id) }
      }[kind] || {}),
      ...source
    }
  )
  const change = (patch) => set({ ...form, ...patch })
  const text = (key, label, limit, rows = 0, placeholder = '', required = true) => {
    const attrs = {
      value: form[key] || '',
      required,
      maxLength: limit,
      placeholder,
      onChange: (e) => change({ [key]: e.target.value })
    }
    return (
      <label>
        {label}
        {rows ? <textarea {...attrs} rows={rows} /> : <input {...attrs} />}
      </label>
    )
  }
  const title = {
    bot: item ? t('助手设置', 'Bot settings') : t('创建助手', 'Create a bot'),
    skill: item ? t('编辑技能', 'Edit skill') : t('新建技能', 'New skill'),
    routine: item ? t('编辑定时任务', 'Edit routine') : t('新建定时任务', 'New routine'),
    chat: item ? t('对话设置', 'Chat settings') : t('创建群聊', 'New group chat')
  }[kind]
  const submit = async (e) => {
    e.preventDefault()
    if (kind === 'chat' && form.botIds.length < (item ? 1 : 2)) return
    const args = { ...form }
    if (kind === 'chat') {
      if (!args.title?.trim()) delete args.title
      delete args.messages
    }
    const result = await save(kind, args)
    if (!result) return
    if (kind === 'bot' && !form.hidden) select([result.id])
    else if (kind === 'chat') select(form.botIds, result.id)
    else if (kind === 'skill' || kind === 'routine') show(kind + 's')
    else close()
  }
  return (
    <Dialog title={title}>
      <form onSubmit={submit}>
        {kind === 'bot' && (
          <div className="avatars">
            {Array.from({ length: 8 }, (_, avatar) => (
              <button
                aria-label={t('头像 ', 'Avatar ') + (avatar + 1)}
                className={form.avatar === avatar ? 'chosen' : ''}
                key={avatar}
                type="button"
                onClick={() => change({ avatar })}
              >
                <Avatar bot={{ avatar }} size={40} />
              </button>
            ))}
          </div>
        )}
        {kind === 'chat'
          ? text(
              'title',
              t('对话标题', 'Chat title'),
              120,
              0,
              t('默认使用成员名称', 'Member names by default'),
              !!item
            )
          : text('name', t('名称', 'Name'), kind === 'bot' ? 40 : 80)}
        {kind === 'chat' && (
          <>
            <span className="hint">
              {t(
                '选择群聊成员，最多 8 位。发送 @名字 可指定回复人。',
                'Choose up to 8 members. Use @name to address a bot.'
              )}
            </span>
            <div className="choices">
              {state.bots.map((b) => {
                const marked = form.botIds.includes(b.id)
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={!marked && form.botIds.length === 8}
                    className={'choice ' + (marked ? 'chosen' : '')}
                    onClick={() =>
                      change({
                        botIds: marked ? form.botIds.filter((i) => i !== b.id) : [...form.botIds, b.id]
                      })
                    }
                  >
                    <Avatar bot={b} />
                    <b>{b.name}</b>
                    {marked && <Check />}
                  </button>
                )
              })}
            </div>
            {form.botIds.length < (item ? 1 : 2) && (
              <p className="warning">{t('请选择更多助手', 'Select another bot.')}</p>
            )}
            {item && (
              <button type="button" className="btn" onClick={() => change({ pinned: !form.pinned })}>
                {form.pinned ? <PinOff /> : <Pin />}
                {form.pinned ? t('取消置顶', 'Unpin chat') : t('置顶对话', 'Pin chat')}
              </button>
            )}
          </>
        )}
        {kind === 'bot' && (
          <>
            {text(
              'instructions',
              t('角色和指令', 'Role and instructions'),
              4000,
              3,
              t(
                '例如，专注产品设计，用简洁的语言回答',
                'For example, focus on product design and use plain language.'
              ),
              false
            )}
            {text(
              'memory',
              t('长期记忆', 'Memory'),
              4000,
              3,
              t(
                '在每次对话中提供给此助手的偏好和背景',
                'Preferences and context to include in every conversation with this bot.'
              ),
              false
            )}
            {item && engine.devices?.desktop && (
              <section className="box">
                <b>{t('只读资料文件夹', 'Read-only source folder')}</b>
                <p>
                  {t(
                    '仅选择专用目录。此助手每次回复和定时任务会读取顶层最近 5 个文本文件的节选（TXT、MD、CSV、JSON，每个最多 64 KiB）和最多 60 个文件名。授权即时生效。',
                    'Choose a dedicated folder. Each reply and routine will use excerpts from the 5 newest top-level files (TXT, MD, CSV, JSON, up to 64 KiB each) and up to 60 filenames. Access changes immediately.'
                  )}
                </p>
                <p className="wrap">{state.bots.find((b) => b.id === item.id)?.folder}</p>
                <div className="row">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => save('chooseFolder', { id: item.id })}
                  >
                    <FolderOpen />
                    {t('选择文件夹', 'Choose folder')}
                  </button>
                  {state.bots.find((b) => b.id === item.id)?.folder && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => save('connectFolder', { id: item.id, path: '' })}
                    >
                      {t('断开', 'Disconnect')}
                    </button>
                  )}
                </div>
              </section>
            )}
            {item && (
              <button className="btn" type="button" onClick={() => change({ hidden: !form.hidden })}>
                {form.hidden ? <Eye /> : <EyeOff />}
                {form.hidden
                  ? t('已隐藏，点击恢复', 'Hidden · click to show')
                  : t('从侧边栏隐藏', 'Hide from sidebar')}
              </button>
            )}
          </>
        )}
        {kind === 'routine' && (
          <>
            <label>
              {t('执行助手', 'Bot')}
              <select value={form.botId} onChange={(e) => change({ botId: e.target.value })}>
                {state.bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="pair">
              <label>
                {t('重复', 'Repeat')}
                <select value={form.frequency} onChange={(e) => change({ frequency: e.target.value })}>
                  {Object.entries(frequencies(t)).map(([id, name]) => (
                    <option value={id} key={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('开始时间（本机）', 'Starts (local time)')}
                <input
                  type="datetime-local"
                  value={form.start}
                  required
                  onChange={(e) => change({ start: e.target.value, enabled: true })}
                />
              </label>
            </div>
          </>
        )}
        {kind === 'routine' && state.skills.length > 0 && (
          <label>
            {t('从技能复制指令（可选）', 'Copy from a skill (optional)')}
            <select
              value=""
              onChange={(e) => {
                const s = state.skills.find((x) => x.id === e.target.value)
                if (s)
                  change({
                    prompt: [form.prompt, s.prompt].filter(Boolean).join('\n'),
                    name: form.name || s.name
                  })
              }}
            >
              <option value="">{t('选择技能', 'Choose skill')}</option>
              {state.skills.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {(kind === 'skill' || kind === 'routine') &&
          text(
            'prompt',
            t('执行指令', 'Instructions'),
            kind === 'skill' ? 4000 : 16000,
            5,
            t('描述具体步骤和期望的输出格式', 'Describe the steps and expected output format.')
          )}
        {kind === 'routine' && (
          <small>
            {t(
              '需要保持应用运行。电脑休眠后，唤醒时补跑一次。',
              'Keep the app running. One missed run is caught up after sleep.'
            )}
          </small>
        )}
        <Buttons onDelete={item ? () => remove(kind, item) : null}>
          {kind === 'chat' && !item ? t('创建群聊', 'Start chat') : null}
        </Buttons>
      </form>
    </Dialog>
  )
}
const frequencies = (t) => ({
  once: t('仅一次', 'Once'),
  daily: t('每天', 'Daily'),
  weekdays: t('工作日', 'Weekdays'),
  weekly: t('每周', 'Weekly')
})

function Settings() {
  const {
    state: { settings },
    t,
    save,
    engine,
    refresh,
    notify
  } = useApp()
  const { models, supported, progress, error, devices } = engine
  const [loading, setLoading] = useState(false)
  const install = async () => {
    setLoading(true)
    try {
      await api('install', {})
      await refresh()
    } catch {
      notify(explain('install_failed', t))
    } finally {
      setLoading(false)
    }
  }
  const picker = (k, label, options) => (
    <label className="pair">
      {label}
      <select value={settings[k]} onChange={(e) => save('settings', { [k]: e.target.value })}>
        {Object.entries(options).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <Dialog title={t('设置', 'Settings')}>
      <div className="form">
        {picker('language', t('语言', 'Language'), { zh: '简体中文', en: 'English' })}
        {picker('theme', t('外观', 'Appearance'), {
          system: t('跟随系统', 'System'),
          light: t('浅色', 'Light'),
          dark: t('深色', 'Dark')
        })}
        <hr />
        <div className="row">
          <h3>{t('本地推理', 'Local inference')}</h3>
          <span className="grow" />
          <Icon
            icon={RotateCw}
            label={t('重新检测', 'Refresh')}
            onClick={async () => {
              await refresh()
              notify(t('已重新检测', 'Refreshed'))
            }}
          />
        </div>
        {picker('model', t('默认模型', 'Default model'), {
          '': t('自动选择', 'Automatic'),
          ...Object.fromEntries(models.map((m) => [m, m])),
          ...(settings.model && !models.includes(settings.model)
            ? { [settings.model]: t('不可用 · ', 'Unavailable · ') + displayModel(settings.model) }
            : {})
        })}
        {supported && !models.some((m) => m.startsWith('managed/')) && (
          <section className="box">
            <b>Qwen3-0.6B · Q8</b>
            <p>
              {t(
                '从 GitHub 和 Hugging Face 下载 llama.cpp 与模型（约 660 MB），校验后可离线运行。',
                'Download llama.cpp and model weights (~660 MB) from GitHub and Hugging Face. Works offline after verification.'
              )}
            </p>
            {progress ? (
              <Progress />
            ) : (
              <button className="btn primary" disabled={loading} onClick={install}>
                <Download />
                {t('下载并安装', 'Download and install')}
              </button>
            )}
            {error && <p className="warning">{explain(error, t)}</p>}
          </section>
        )}
        <small>
          {t(
            '也可启动本机 Ollama（11434）或 LM Studio（1234），只使用可信的本地模型，关闭云端转发和 LM Link。',
            'You can also run Ollama (11434) or LM Studio (1234). Use trusted local models with cloud forwarding and LM Link disabled.'
          )}
        </small>
        <hr />
        <h3>{t('关于这台电脑', 'This computer')}</h3>
        <div className="row">
          <span>
            {devices?.platform === 'darwin' ? 'macOS' : devices?.platform} · {devices?.arch} ·{' '}
            {devices?.memory} GB
          </span>
          <span className="grow" />
          127.0.0.1
        </div>
        <small>
          {t(
            '对话、附件文本和记忆以明文保存在当前用户的应用数据目录。批准保存的文件独立保留。',
            'Chats, attachment text and memory are stored unencrypted in your local app data directory. Approved files are kept separately.'
          )}
        </small>
      </div>
    </Dialog>
  )
}

function Library({ kind }) {
  const { state, t, show, save, select, model, applySkill } = useApp()
  const isSkill = kind === 'skills'
  const isBot = kind === 'bots'
  const items = state[kind]
  const type = kind.slice(0, -1)
  const title = isSkill
    ? t('技能库', 'Skills')
    : isBot
      ? t('管理助手', 'Manage bots')
      : t('定时任务', 'Routines')
  return (
    <Dialog title={title} wide>
      <div className="row section-title">
        <small>
          {isSkill
            ? t(
                '为常用工作保存一组指令，可在对话中调用。',
                'Save instructions for repeatable work and use them in chat.'
              )
            : isBot
              ? t('编辑助手的角色、指令和记忆。', 'Edit roles, instructions and memory.')
              : t(
                  '按电脑本地时间运行，结果保存在对话中。',
                  'Runs in local time. Find results in chat history.'
                )}
        </small>
        <button className="btn primary" onClick={() => show(type)}>
          <Plus />
          {t('新建', 'New')}
        </button>
      </div>
      {items.map((x) => (
        <section className="library-item" key={x.id}>
          {isBot ? <Avatar bot={x} /> : isSkill ? <Sparkles /> : <Clock3 />}
          <button className="grow text" onClick={() => show(type, x)}>
            <b>{x.name}</b>
            <small>
              {isBot
                ? x.hidden
                  ? t('已隐藏', 'Hidden')
                  : role(x, t)
                : isSkill
                  ? x.prompt
                  : state.bots.find((b) => b.id === x.botId)?.name +
                    ' · ' +
                    frequencies(t)[x.frequency] +
                    ' · ' +
                    (x.nextRun ? timeString(x.nextRun, state.settings.language) : t('已停用', 'Inactive'))}
            </small>
          </button>
          {isSkill ? (
            <>
              <button className="btn" onClick={() => applySkill(x)}>
                {t('使用', 'Use')}
              </button>
              <Icon
                icon={Clock3}
                label={t('设为定时任务', 'Schedule skill')}
                onClick={() => show('routine', { name: x.name, prompt: x.prompt })}
              />
            </>
          ) : (
            !isBot && (
              <>
                {x.chatId && (
                  <Icon
                    icon={MessageCircle}
                    label={t('查看结果', 'Results')}
                    onClick={() => select([x.botId], x.chatId)}
                  />
                )}
                <Icon
                  icon={Play}
                  label={t('立即执行', 'Run now')}
                  onClick={async () => {
                    if (!model) return show('settings')
                    const r = await save('run', { id: x.id, model })
                    if (r) select([x.botId], r.id)
                  }}
                />
                <Icon
                  icon={x.enabled ? Pause : RotateCw}
                  label={x.enabled ? t('暂停', 'Pause') : t('恢复', 'Resume')}
                  onClick={() => save('routine', { id: x.id, enabled: !x.enabled })}
                />
              </>
            )
          )}
          <Icon icon={Pencil} label={t('编辑', 'Edit')} onClick={() => show(type, x)} />
        </section>
      ))}
      {!items.length && (
        <div className="empty">
          {isSkill ? <Sparkles /> : <Clock3 />}
          {isSkill ? t('还没有技能', 'No skills yet') : t('还没有定时任务', 'No routines yet')}
        </div>
      )}
    </Dialog>
  )
}
function Searcher() {
  const { state, select, t } = useApp()
  const [q, set] = useState('')
  const matches = (s) => s.toLowerCase().includes(q.toLowerCase().trim())
  const chats = state.chats.filter((c) => matches(c.title) || c.messages.some((m) => matches(m.content)))
  return (
    <Dialog title={t('搜索', 'Search')}>
      <input
        autoFocus
        type="search"
        value={q}
        onChange={(e) => set(e.target.value)}
        placeholder={t('搜索助手、对话标题和消息', 'Search bots, chat titles and messages')}
      />
      {state.bots
        .filter((b) => matches(b.name))
        .map((b) => (
          <button className="library-item" key={b.id} onClick={() => select([b.id])}>
            <Avatar bot={b} />
            {b.name}
          </button>
        ))}
      {chats.map((c) => (
        <button key={c.id} className="library-item" onClick={() => select(c.botIds, c.id)}>
          <MessageCircle />
          <div className="grow text">
            <b>{c.title}</b>
            <small>{c.messages.find((m) => matches(m.content))?.content}</small>
          </div>
          <ChevronRight />
        </button>
      ))}
      {!chats.length && <div className="empty">{t('没有匹配的对话', 'No matching chats')}</div>}
    </Dialog>
  )
}
export function Dialogs() {
  const { modal, t, close, engine, files, openFile, openFolder } = useApp()
  if (!modal) return null
  const { kind, item } = modal
  if (kind === 'settings') return <Settings />
  if (kind === 'search') return <Searcher />
  if (kind === 'confirm')
    return (
      <Dialog title={t('确认删除？', 'Delete this item?')}>
        <p className="wrap">{item.name}</p>
        <small>
          {t(
            '此操作无法撤销。已批准保存的文件会保留。',
            'This cannot be undone. Approved files will be kept.'
          )}
        </small>
        <footer>
          <button className="btn" onClick={close}>
            {t('取消', 'Cancel')}
          </button>
          <button className="btn destructive" onClick={item.confirm}>
            {t('删除', 'Delete')}
          </button>
        </footer>
      </Dialog>
    )
  if (kind === 'files')
    return (
      <Dialog title={t('本机文件', 'Local files')}>
        {engine.devices?.desktop && (
          <button className="btn" onClick={openFolder}>
            <FolderOpen />
            {t('打开输出文件夹', 'Open output folder')}
          </button>
        )}
        {files.map((f) => (
          <button className="library-item" key={f.name} onClick={() => openFile(f)}>
            <FileText />
            <span className="grow text">{f.name}</span>
            <ChevronRight />
          </button>
        ))}
        {!files.length && (
          <div className="empty">
            <FolderOpen />
            {t('批准保存的文件会显示在这里', 'Approved files will appear here.')}
          </div>
        )}
      </Dialog>
    )
  if (kind === 'file')
    return (
      <Dialog title={item.name} wide>
        <Rich text={item.text} />
        <footer>
          <button className="btn" onClick={() => saveText(item.name, item.text)}>
            <Download />
            {t('导出副本', 'Export copy')}
          </button>
        </footer>
      </Dialog>
    )
  if (['skills', 'bots', 'routines'].includes(kind)) return <Library kind={kind} />
  return <Editor kind={kind} item={item} />
}

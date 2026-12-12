import React, { useState, useRef } from 'react'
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
  Layers,
  Pin,
  PinOff,
  EyeOff,
  Eye,
  ChevronRight,
  MessageCircle,
  ShieldCheck,
  CalendarClock,
  Search,
  Cpu,
  SlidersHorizontal,
  Monitor,
  CircleCheck,
  Square,
  ArrowRight,
  Languages
} from 'lucide-react'
import { Avatar, Dialog, Icon, useApp, Progress, Rich } from './common'
import { displayModel, explain, role, saveText, timeString, api } from './client'
import { ModelTabs, ProviderPanel } from './providers'
import './dialogs.css'

const frequencies = (t) => ({
  once: t('仅一次', 'Once'),
  daily: t('每天', 'Daily'),
  weekdays: t('工作日', 'Weekdays'),
  weekly: t('每周', 'Weekly')
})

function Empty({ icon: Illustration, title, children }) {
  return (
    <div className="dialog-empty">
      <Illustration />
      <b>{title}</b>
      {children && <small>{children}</small>}
    </div>
  )
}

function LabeledSelect({ label, options, value, onChange, disabled = false, icon: I }) {
  return (
    <label className="dialog-select">
      <span>
        {I && <I />}
        {label}
      </span>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

function GroupMembers({ form, change, item }) {
  const { state, t } = useApp()
  const selected = form.botIds
  const fromRoutine = item && state.routines.some((r) => r.chatId === item.id)
  const busy = state.chats.find((c) => c.id === item?.id)?.busy
  return (
    <>
      <div className="dialog-field">
        <div className="row">
          {t('对话成员', 'Members')}
          <span className="grow" />
          <small>{selected.length} / 8</small>
        </div>
        <div className="dialog-members">
          {state.bots.map((b) => {
            const marked = selected.includes(b.id)
            return (
              <button
                key={b.id}
                type="button"
                disabled={fromRoutine || busy || (!marked && selected.length === 8)}
                aria-pressed={marked}
                aria-label={b.name}
                onClick={() =>
                  change({ botIds: marked ? selected.filter((id) => id !== b.id) : [...selected, b.id] })
                }
              >
                <Avatar bot={b} size={18} />
                <span className="grow text" title={b.name}>
                  {b.name}
                </span>
                {b.hidden && <EyeOff aria-label={t('已隐藏', 'Hidden')} />}
                {marked && <Check />}
              </button>
            )
          })}
        </div>
        <small>
          {fromRoutine
            ? t(
                '此对话用于定时任务，请在任务中更改执行助手。',
                'This chat belongs to a routine. Change its bot in the routine settings.'
              )
            : busy
              ? t(
                  '生成完成后可调整对话成员。',
                  'Wait for the current reply to finish before changing members.'
                )
              : !item && selected.length < 2
                ? t('至少选择两位助手才能创建群聊。', 'Select at least two bots to start a group chat.')
                : t(
                    '助手按选择顺序回复。输入 @名字，可指定回复人。',
                    'Bots respond in selection order. Use @name for a specific bot.'
                  )}
        </small>
      </div>
      {item && (
        <button
          type="button"
          className="dialog-inline"
          aria-pressed={!!form.pinned}
          onClick={() => change({ pinned: !form.pinned })}
        >
          {form.pinned ? <PinOff /> : <Pin />}
          {form.pinned ? t('取消置顶', 'Unpin chat') : t('置顶对话', 'Pin chat')}
        </button>
      )}
    </>
  )
}

function SourceFolder({ bot }) {
  const { state, t, save, engine } = useApp()
  const [pending, setPending] = useState(false)
  const path = state.bots.find((b) => b.id === bot.id)?.folder
  if (!engine.devices?.desktop && !path) return null
  const connect = async (allow) => {
    setPending(true)
    try {
      await save(allow ? 'chooseFolder' : 'connectFolder', { id: bot.id, path: '' })
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="folder-link">
      <div className="row">
        <b className="grow">{t('只读资料文件夹', 'Read-only source folder')}</b>
        {engine.devices?.desktop && (
          <button type="button" className="btn" disabled={pending} onClick={() => connect(true)}>
            <FolderOpen />
            {t('选择文件夹', 'Choose folder')}
          </button>
        )}
      </div>
      {path && (
        <div className="row">
          <span className="grow current-path">{path}</span>
          <button type="button" className="dialog-inline" disabled={pending} onClick={() => connect(false)}>
            {t('断开', 'Disconnect')}
          </button>
        </div>
      )}
      <small>
        {t(
          '授权立即生效。此助手回复和执行任务时可读取目录顶层最多 60 个文件名，以及最近 5 份 TXT、MD、CSV 或 JSON 文件的节选（每份 ≤ 64 KiB）。请仅选专用目录。',
          'Access changes immediately. Replies and routines can use up to 60 top-level filenames and excerpts of the 5 newest TXT, MD, CSV or JSON files (≤64 KiB each). Choose a dedicated folder.'
        )}
      </small>
    </section>
  )
}

function RoutineFields({ form, change, item }) {
  const { t, state } = useApp()
  const copySkill = (id) => {
    const skill = state.skills.find((s) => s.id === id)
    if (!skill) return
    change({
      prompt: [form.prompt, skill.prompt].filter(Boolean).join('\n'),
      name: form.name || skill.name
    })
  }
  return (
    <>
      <div className="dialog-pair">
        <LabeledSelect
          label={t('执行助手', 'Bot')}
          options={state.bots.map((b) => [b.id, b.name])}
          value={form.botId}
          onChange={(botId) => change({ botId })}
        />
        <LabeledSelect
          label={t('重复', 'Repeat')}
          options={Object.entries(frequencies(t))}
          value={form.frequency}
          onChange={(frequency) => change({ frequency })}
        />
      </div>
      <label>
        {t('开始时间（本机）', 'Starts (local time)')}
        <input
          type="datetime-local"
          required
          value={form.start}
          onChange={(e) => change({ start: e.target.value })}
        />
      </label>
      {item && (
        <label className="dialog-switch">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => change({ enabled: e.target.checked })}
          />
          {t('启用定时任务', 'Enable routine')}
        </label>
      )}
      {state.skills.length > 0 && (
        <LabeledSelect
          label={t('从技能追加指令（可选）', 'Append instructions from a skill (optional)')}
          options={[['', t('选择技能', 'Choose skill')], ...state.skills.map((s) => [s.id, s.name])]}
          value=""
          onChange={copySkill}
        />
      )}
    </>
  )
}

function Editor({ kind, item: source }) {
  const item = source?.id ? source : undefined
  const { state, t, save, remove, select, active, close, show, model, chat, drafts } = useApp()
  const [pending, setPending] = useState(false)
  const [form, set] = useState(() => {
    if (item) return item
    const now = new Date(Date.now() + 3600000)
    const defaults = {
      bot: { avatar: 4 },
      routine: {
        botId: active[0].id,
        frequency: 'daily',
        enabled: true,
        start: new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
      },
      chat: { botIds: active.map((b) => b.id) }
    }
    return { ...defaults[kind], ...source }
  })
  const change = (patch) => set((prev) => ({ ...prev, ...patch }))
  const title = {
    bot: item ? t('助手设置', 'Bot settings') : t('创建助手', 'Create a bot'),
    skill: item ? t('编辑技能', 'Edit skill') : t('新建技能', 'New skill'),
    routine: item ? t('编辑定时任务', 'Edit routine') : t('新建定时任务', 'New routine'),
    chat: item ? t('对话设置', 'Chat settings') : t('创建群聊', 'New group chat')
  }[kind]
  const promptMax = kind === 'skill' ? 4000 : 16000
  const duplicate =
    kind === 'bot' &&
    state.bots.some((b) => b.id !== item?.id && b.name.toLowerCase() === form.name?.trim().toLowerCase())
  const staleDate =
    kind === 'routine' && form.enabled && form.frequency === 'once' && Date.parse(form.start) <= Date.now()
  const noMember = kind === 'chat' && form.botIds.length < (item ? 1 : 2)
  const tooLong = (form.prompt?.length || 0) > promptMax
  const incomplete =
    kind === 'chat'
      ? item && !form.title?.trim()
      : !form.name?.trim() || (kind !== 'bot' && !form.prompt?.trim())
  const blocked = pending || noMember || staleDate || tooLong || duplicate || incomplete
  const submit = async (e) => {
    e.preventDefault()
    if (blocked) return
    setPending(true)
    const args = { ...form }
    if (kind === 'chat') {
      if (!args.title?.trim()) delete args.title
      delete args.messages
      // A rename or pin is independent of member changes, even while streaming.
      if (item && form.botIds === item.botIds) delete args.botIds
    }
    const result = await save(kind, args)
    setPending(false)
    if (!result) return
    if (kind === 'bot' && !item) select([result.id])
    else if (kind === 'chat' && (!item || form.botIds !== item.botIds)) {
      if (!chat && !item && drafts.has('new')) {
        drafts.set(result.id, drafts.get('new'))
        drafts.delete('new')
      }
      select(form.botIds, result.id)
    } else if (kind === 'skill' || kind === 'routine') show(kind + 's')
    else close()
  }
  const text = (key, label, limit, rows = 0, placeholder = '', required = true) => {
    const value = form[key] || ''
    const field = {
      value,
      required,
      maxLength: limit,
      placeholder,
      'data-autofocus': !rows ? true : undefined,
      'aria-label': label,
      onChange: (e) => change({ [key]: e.target.value })
    }
    return (
      <label>
        <span className="row">
          {label}
          {value.length >= limit * 0.9 && (
            <small className={'grow field-counter ' + (value.length > limit ? 'warning' : '')}>
              {value.length} / {limit}
            </small>
          )}
        </span>
        {rows ? <textarea {...field} rows={rows} /> : <input {...field} />}
      </label>
    )
  }
  return (
    <Dialog title={title}>
      <form
        className="dialog-editor"
        onSubmit={submit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            e.currentTarget.requestSubmit()
          }
        }}
      >
        {kind === 'chat'
          ? text(
              'title',
              t('对话标题', 'Chat title'),
              120,
              0,
              t('默认使用成员名称', 'Member names by default'),
              !!item
            )
          : text(
              'name',
              t('名称', 'Name'),
              kind === 'bot' ? 40 : 80,
              0,
              {
                routine: t('例如，每周项目回顾', 'For example, Weekly review'),
                skill: t('例如，整理会议纪要', 'For example, Meeting summary'),
                bot: t('为助手取一个独特的名字', 'Give your bot a unique name')
              }[kind]
            )}
        {duplicate && (
          <small className="warning" role="alert">
            {t('这个名字已有助手使用。', 'Another bot already uses that name.')}
          </small>
        )}
        {kind === 'chat' && <GroupMembers form={form} change={change} item={item} />}
        {kind === 'bot' && (
          <>
            <div className="dialog-avatars" role="group" aria-label={t('助手图标', 'Bot icon')}>
              {Array.from({ length: 8 }, (_, avatar) => (
                <button
                  type="button"
                  key={avatar}
                  aria-label={t('头像 ', 'Avatar ') + (avatar + 1)}
                  aria-pressed={form.avatar === avatar}
                  onClick={() => change({ avatar })}
                >
                  <Avatar bot={{ avatar }} size={20} />
                </button>
              ))}
            </div>
            {text(
              'instructions',
              t('角色和指令', 'Role and instructions'),
              4000,
              2,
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
                'Preferences and context for every conversation with this bot.'
              ),
              false
            )}
            {item && <SourceFolder bot={item} />}
            {item && (
              <button
                type="button"
                className="dialog-inline"
                aria-pressed={form.hidden}
                onClick={() => change({ hidden: !form.hidden })}
              >
                {form.hidden ? <Eye /> : <EyeOff />}
                {form.hidden
                  ? t('已隐藏，点击恢复', 'Hidden · click to show')
                  : t('从侧边栏隐藏', 'Hide from sidebar')}
              </button>
            )}
          </>
        )}
        {kind === 'routine' && <RoutineFields form={form} change={change} item={item} />}
        {staleDate && (
          <small role="alert" className="warning">
            {explain('START_IN_PAST', t)}
          </small>
        )}
        {(kind === 'skill' || kind === 'routine') &&
          text(
            'prompt',
            t('执行指令', 'Instructions'),
            promptMax,
            4,
            t('描述具体步骤和期望的输出格式', 'Describe the steps and expected output format.')
          )}
        {tooLong && (
          <small className="warning" role="alert">
            {explain('TOO_LARGE', t)}
          </small>
        )}
        {kind === 'routine' && (
          <small>
            {model
              ? t(
                  '保持应用运行。休眠期间错过的任务会在唤醒后补跑一次。',
                  'Keep the app running. Missed runs are combined into one after sleep.'
                )
              : t(
                  '可先保存任务。执行前请连接本地模型，并保持应用运行。',
                  'Save this routine now. Connect a local model before it runs and keep the app open.'
                )}
          </small>
        )}
        <footer>
          {item && (
            <button type="button" className="dialog-danger" onClick={() => remove(kind, item)}>
              <Trash2 />
              {t('删除', 'Delete')}
            </button>
          )}
          <span className="grow" />
          <button type="button" className="btn" onClick={close}>
            {t('取消', 'Cancel')}
          </button>
          <button type="submit" className="btn primary" disabled={blocked}>
            {kind === 'chat' && !item ? t('创建群聊', 'Start chat') : t('保存', 'Save')}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

function installError(issue, t) {
  if (!issue) return explain('install_failed', t)
  const source = issue.stage === 'runtime' ? 'GitHub' : 'Hugging Face'
  return (
    {
      network: t(
        '无法连接 ' + source + '，请检查网络后重试。',
        'Cannot reach ' + source + '. Check the network and retry.'
      ),
      timeout: t(
        '从 ' + source + ' 下载超时，请检查网络后重试。',
        'Download from ' + source + ' timed out. Check the network and retry.'
      ),
      checksum: t(
        '文件校验失败，已放弃安装。请重新下载。',
        'Verification failed. Installation stopped. Download again.'
      ),
      disk: t('磁盘空间不足，请清理空间后重试。', 'Storage is full. Free up space and retry.'),
      permissions: t(
        '无法写入应用数据目录，请检查写入权限。',
        'Cannot write to the app data directory. Check its permissions.'
      )
    }[issue.reason] || explain('install_failed', t)
  )
}

function LocalModels({ setup }) {
  const {
    state: { settings },
    t,
    save,
    model,
    engine,
    refresh,
    online
  } = useApp()
  const { models, supported, progress, error, devices, installIssue } = engine
  const [action, setAction] = useState('')
  const [feedback, setFeedback] = useState('')
  async function run(op) {
    if (action) return
    setAction(op)
    setFeedback('')
    try {
      if (op !== 'refresh') await api(op, {})
      await refresh()
      if (op === 'refresh') setFeedback('refreshed')
    } catch {
      setFeedback('offline')
    } finally {
      setAction('')
    }
  }
  const source = (id) =>
    id.startsWith('managed/') ? t('内置引擎', 'Managed') : id.startsWith('ollama/') ? 'Ollama' : 'LM Studio'
  const installed = models.some((m) => m.startsWith('managed/'))
  const missing = settings.model && !models.includes(settings.model)
  const detect = !!devices
  const available = detect && online && model
  return (
    <>
      <div className="model-status">
        <span className={'model-icon ' + (available ? 'ready' : '')}>
          {available ? <CircleCheck /> : <Cpu />}
        </span>
        <div className="grow">
          <b>
            {available
              ? displayModel(model)
              : !online
                ? t('服务连接中断', 'Local service offline')
                : !detect
                  ? t('正在查找模型…', 'Looking for models…')
                  : missing
                    ? t('默认模型不可用', 'Default model unavailable')
                    : t('尚未连接模型', 'No model connected')}
          </b>
          <small role="status">
            {available
              ? source(model) + ' · ' + t('本机运行', 'On device')
              : !detect
                ? t('正在检查本机服务', 'Checking local services')
                : missing
                  ? models.length
                    ? t(
                        '请选择其他本机模型或「自动选择」。',
                        'Choose a different local model or select Automatic.'
                      )
                    : displayModel(settings.model)
                  : t('在本机运行，无需 API 密钥', 'Run locally without an API key')}
          </small>
        </div>
        <Icon
          icon={RotateCw}
          label={t('重新检测', 'Refresh')}
          disabled={!!action}
          className={action === 'refresh' ? 'spin' : ''}
          onClick={() => run('refresh')}
        />
      </div>
      {feedback === 'offline' && (
        <small className="warning" role="alert">
          {t('无法连接本机服务，请重新打开应用。', 'Reopen the app to reconnect to the local service.')}
        </small>
      )}
      {feedback === 'refreshed' && (
        <small role="status">
          {t(
            '检测完成，找到 ' + models.length + ' 个模型。',
            'Models detected on this device · ' + models.length
          )}
        </small>
      )}
      {(models.length > 0 || missing) && (
        <LabeledSelect
          label={t('本地默认模型', 'Default local model')}
          value={settings.model}
          onChange={(v) => save('settings', { model: v })}
          options={[
            ['', t('自动选择', 'Automatic')],
            ...models.map((m) => [m, displayModel(m) + ' · ' + source(m)]),
            ...(missing
              ? [[settings.model, t('不可用 · ', 'Unavailable · ') + displayModel(settings.model)]]
              : [])
          ]}
        />
      )}
      {supported && !installed && (
        <section className="installer">
          <div className="row">
            <b className="grow">Qwen3-0.6B · Q8</b>
            <small>≈ 660 MB</small>
          </div>
          {progress ? (
            <>
              <div className="row">
                <Progress />
                <Icon
                  label={t('取消下载', 'Cancel download')}
                  icon={Square}
                  disabled={!!action}
                  onClick={() => run('cancel-install')}
                />
              </div>
              <small>
                {t(
                  '下载并校验完成后即可使用。关闭此窗口不影响下载，请保留应用运行。',
                  'The model is ready after verification. You can close this dialog while the app keeps downloading.'
                )}
              </small>
            </>
          ) : (
            <>
              <small>
                {t(
                  '从 GitHub 和 Hugging Face 下载 llama.cpp 与轻量模型。校验后可离线使用，首次加载可能需要数十秒。',
                  'Download llama.cpp and the starter model from GitHub and Hugging Face. After verification it works offline. The first reply may take a moment.'
                )}
              </small>
              {error && (
                <small className="warning" role="alert">
                  {installError(installIssue, t)}
                </small>
              )}
              <button
                className={'btn' + (!available ? ' primary' : '')}
                disabled={!!action || !online}
                data-autofocus={setup || undefined}
                onClick={() => run('install')}
              >
                <Download />
                {error ? t('重新下载', 'Retry download') : t('下载并安装', 'Download and install')}
              </button>
            </>
          )}
        </section>
      )}
      <div className="engine-help">
        <b>{t('使用本机 Ollama 或 LM Studio', 'Use local Ollama or LM Studio')}</b>
        <small>
          {t(
            '启动 Ollama（11434）或 LM Studio（1234）的本地服务并加载模型，再点右上方的重新检测。请关闭云端转发和 LM Link。',
            'Start Ollama (11434) or LM Studio (1234), load a local model, then click Refresh. Disable cloud forwarding and LM Link.'
          )}
        </small>
      </div>
      {setup && available && (
        <small>
          {t(
            '已连接本地模型。对话与附件文本以明文保存在这台电脑上。',
            'Model connected. This computer stores chats and attachment text unencrypted.'
          )}
        </small>
      )}
    </>
  )
}

function Settings({ setup, item, providers }) {
  const {
    state: { settings },
    t,
    save,
    engine,
    model,
    cloudId,
    chooseCloud,
    show,
    close,
    online
  } = useApp()
  const devices = engine.devices
  const fromLibrary = item?.back === 'routines'
  const [apiKeys, setApiKeys] = useState(providers)
  return (
    <Dialog title={setup ? t('设置模型', 'Set up model') : t('设置', 'Settings')}>
      <div className="settings-fields">
        {!setup && (
          <>
            <LabeledSelect
              label={t('语言', 'Language')}
              icon={Languages}
              value={settings.language}
              options={[
                ['zh', '简体中文'],
                ['en', 'English']
              ]}
              onChange={(language) => save('settings', { language })}
            />
            <LabeledSelect
              label={t('外观', 'Appearance')}
              icon={SlidersHorizontal}
              value={settings.theme}
              options={[
                ['system', t('跟随系统', 'System')],
                ['light', t('浅色', 'Light')],
                ['dark', t('深色', 'Dark')]
              ]}
              onChange={(theme) => save('settings', { theme })}
            />
          </>
        )}
        {fromLibrary ? (
          <small>{t('定时任务仅使用本地模型。', 'Routines only use local models.')}</small>
        ) : (
          <ModelTabs apiKeys={apiKeys} onChange={setApiKeys} />
        )}
        {apiKeys ? <ProviderPanel /> : <LocalModels setup={setup} />}
        {!setup && (
          <>
            <div className="dialog-divider">{t('关于这台电脑', 'This computer')}</div>
            {devices && (
              <div className="row">
                <Monitor />
                <span className="grow">
                  {{ darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[devices.platform] ||
                    devices.platform}{' '}
                  · {devices.arch} · {devices.memory} GB
                </span>
                <small>127.0.0.1</small>
              </div>
            )}
            <small>
              {t(
                '对话、附件文本和记忆以明文保存在当前用户的应用数据目录。批准保存的文件独立保留。',
                'Chats, attachment text and memory are stored unencrypted in your local app data directory. Approved files are kept separately.'
              )}
            </small>
          </>
        )}
        {setup && !apiKeys && model && online && (
          <footer>
            <button
              className="btn primary"
              onClick={() => {
                if (fromLibrary) return show('routines')
                if (cloudId) return chooseCloud('')
                close()
                requestAnimationFrame(() => document.querySelector('.composer textarea')?.focus())
              }}
            >
              {fromLibrary
                ? t('返回定时任务', 'Back to routines')
                : cloudId
                  ? t('在此对话使用本地模型', 'Use local model in this chat')
                  : t('开始对话', 'Start chatting')}
              <ArrowRight />
            </button>
          </footer>
        )}
      </div>
    </Dialog>
  )
}

function RoutineActions({ routine }) {
  const { state, t, show, save, select, model, online } = useApp()
  const [submitting, setSubmitting] = useState(false)
  const { id, botId, chatId, enabled } = routine
  const busy = state.chats.some((c) => c.id === chatId && c.busy)
  const elapsed = routine.frequency === 'once' && Date.parse(routine.start) <= Date.now()
  async function run() {
    if (!model) return show('setup', { back: 'routines' })
    if (submitting || busy) return
    setSubmitting(true)
    try {
      const result = await save('run', { id, model })
      if (result) select([botId], result.id)
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <>
      {chatId && (
        <Icon
          icon={MessageCircle}
          label={t('查看结果', 'Results')}
          onClick={() => select([botId], chatId)}
        />
      )}
      <Icon
        icon={Play}
        label={busy ? t('执行中', 'Running') : t('立即执行', 'Run now')}
        disabled={!online || submitting || busy}
        onClick={run}
      />
      {!enabled && elapsed ? (
        <Icon
          icon={CalendarClock}
          label={t('重新安排', 'Reschedule')}
          onClick={() => show('routine', { ...routine, enabled: true })}
        />
      ) : (
        <Icon
          icon={enabled ? Pause : RotateCw}
          label={enabled ? t('暂停', 'Pause') : t('恢复', 'Resume')}
          onClick={() => save('routine', { id, enabled: !enabled })}
        />
      )}
    </>
  )
}

function Library({ kind }) {
  const { state, t, show, applySkill } = useApp()
  const type = kind.slice(0, -1)
  const items = state[kind]
  const bot = kind === 'bots'
  const skill = kind === 'skills'
  const [title, description, empty, action] = {
    skills: [
      t('技能库', 'Skills'),
      t('保存常用指令，在任意对话中调用。', 'Save instructions and use them in any chat.'),
      t('还没有技能', 'No skills yet'),
      t(
        '试着把「总结纪要，列出负责人和期限」保存为技能。',
        'Try saving “Summarize meeting notes and list owners and deadlines.”'
      )
    ],
    routines: [
      t('定时任务', 'Routines'),
      t(
        '使用本地模型，按本机时间运行。结果保存在对话中。',
        'Uses local models and local time. Results appear in chat history.'
      ),
      t('还没有定时任务', 'No routines yet'),
      t(
        '选择执行助手和时间，让它定期整理本地资料。',
        'Choose a bot and a time to review local documents regularly.'
      )
    ],
    bots: [
      t('管理助手', 'Manage bots'),
      t('编辑助手的角色、指令和记忆。', 'Edit roles, instructions and memory.')
    ]
  }[kind]
  function detail(item) {
    if (bot) return item.hidden ? t('已隐藏', 'Hidden') : role(item, t)
    if (skill) return item.prompt
    const name = state.bots.find((b) => b.id === item.botId)?.name
    const inactive =
      item.frequency === 'once' && item.lastRun && Date.parse(item.start) <= Date.now()
        ? t('已执行', 'Ran once')
        : t('已停用', 'Inactive')
    return [
      name,
      frequencies(t)[item.frequency],
      item.nextRun ? timeString(item.nextRun, state.settings.language) : inactive
    ].join(' · ')
  }
  return (
    <Dialog title={title} wide>
      <div className="dialog-toolbar">
        <small className="grow">{description}</small>
        <button className="btn primary" onClick={() => show(type)}>
          <Plus />
          {t('新建', 'New')}
        </button>
      </div>
      <div className="dialog-list">
        {items.map((x) => (
          <div className="library-row" key={x.id}>
            <button className="dialog-entry grow" onClick={() => show(type, x)}>
              {bot ? <Avatar bot={x} size={20} /> : skill ? <Layers /> : <Clock3 />}
              <span className="grow text">
                <b className="text" title={x.name}>
                  {x.name}
                </b>
                <small className="text">{detail(x)}</small>
              </span>
            </button>
            <div className="dialog-actions">
              {skill ? (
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
                !bot && <RoutineActions routine={x} />
              )}
              <Icon icon={Pencil} label={t('编辑', 'Edit')} onClick={() => show(type, x)} />
            </div>
          </div>
        ))}
        {!items.length && (
          <Empty icon={skill ? Layers : Clock3} title={empty}>
            {action}
          </Empty>
        )}
      </div>
    </Dialog>
  )
}

function Searcher() {
  const { state, select, show, t } = useApp()
  const [q, set] = useState('')
  const [cursor, highlight] = useState(0)
  const list = useRef()
  const query = q.trim().toLowerCase()
  const matches = (s) => s.toLowerCase().includes(query)
  const results = []
  const chats = [...state.chats].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt
  )
  for (const c of chats) {
    const message = query ? c.messages.findLast((m) => matches(m.content)) : c.messages.at(-1)
    if (!message && !matches(c.title)) continue
    const content = message?.content || ''
    const index = content.toLowerCase().indexOf(query)
    const excerpt = index > 25 ? '…' + content.slice(index - 25, index + 120) : content.slice(0, 145)
    results.push({
      id: c.id,
      title: c.title,
      description: excerpt,
      icon: c.pinned ? <Pin /> : <MessageCircle />,
      visit: () => select(c.botIds, c.id, query ? message?.id : undefined)
    })
  }
  for (const b of state.bots) {
    if (!matches(b.name)) continue
    results.push({
      id: b.id,
      title: b.name,
      description: b.hidden ? t('已隐藏 · 编辑助手', 'Hidden · Edit bot') : role(b, t),
      icon: <Avatar bot={b} size={18} />,
      visit: () => (b.hidden ? show('bot', b) : select([b.id]))
    })
  }
  const active = Math.min(cursor, results.length - 1)
  function keydown(e) {
    if (e.nativeEvent.isComposing || !results.length) return
    if (e.key === 'Enter') {
      e.preventDefault()
      results[active].visit()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = (active + results.length + (e.key === 'ArrowDown' ? 1 : -1)) % results.length
      highlight(next)
      list.current?.children[next]?.scrollIntoView({ block: 'nearest' })
    }
  }
  return (
    <Dialog title={t('搜索', 'Search')}>
      <div className="dialog-search">
        <Search />
        <input
          type="search"
          role="combobox"
          data-autofocus
          aria-label={t('搜索助手、对话标题和消息', 'Search bots, chat titles and messages')}
          aria-expanded={true}
          aria-controls="search-items"
          aria-activedescendant={active >= 0 ? 'search-item-' + active : undefined}
          value={q}
          placeholder={t('搜索助手、对话标题和消息', 'Search bots, chat titles and messages')}
          onKeyDown={keydown}
          onChange={(e) => {
            set(e.target.value)
            highlight(0)
            list.current?.scrollTo(0, 0)
          }}
        />
      </div>
      <div
        className="dialog-results"
        ref={list}
        id="search-items"
        role="listbox"
        aria-label={t('搜索结果', 'Search results')}
      >
        {results.map((r, n) => (
          <button
            key={r.id}
            className="dialog-entry"
            role="option"
            id={'search-item-' + n}
            aria-selected={active === n}
            onClick={r.visit}
          >
            {r.icon}
            <span className="grow text">
              <b className="text">{r.title}</b>
              <small className="text">{r.description}</small>
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
      {!results.length && (
        <Empty icon={Search} title={t('无匹配结果', 'No matches')}>
          {t('试试其他关键词。', 'Try another search term.')}
        </Empty>
      )}
    </Dialog>
  )
}

function Files() {
  const { state, files, engine, t, select, openFile, openFolder, listFiles, notify } = useApp()
  const pending = state.chats.flatMap((c) =>
    c.messages.filter((m) => m.proposal?.status === 'pending').map((m) => ({ c, m }))
  )
  return (
    <Dialog title={t('本机文件', 'Local files')} wide>
      {pending.length > 0 && (
        <>
          <div className="dialog-toolbar">
            <b>
              {t('待审批', 'For review')} · {pending.length}
            </b>
          </div>
          {pending.map(({ c, m }) => (
            <button key={m.id} className="dialog-entry" onClick={() => select(c.botIds, c.id, m.id)}>
              <ShieldCheck />
              <span className="grow text">
                <b className="text" title={m.proposal.name}>
                  {m.proposal.name}
                </b>
                <small className="text">{c.title}</small>
              </span>
              <span className="dialog-review">{t('查看并审批', 'Review')}</span>
              <ChevronRight />
            </button>
          ))}
          <hr />
        </>
      )}
      <div className="dialog-toolbar">
        <b className="grow">
          {t('已保存', 'Saved')} · {files.length}
        </b>
        <Icon
          label={t('刷新', 'Refresh')}
          icon={RotateCw}
          onClick={() => listFiles().catch(() => notify(explain('IO_ERROR', t)))}
        />
        {engine.devices?.desktop && (
          <button className="btn" onClick={openFolder}>
            <FolderOpen />
            {t('打开输出文件夹', 'Open output folder')}
          </button>
        )}
      </div>
      {files.map((f) => (
        <button className="dialog-entry" key={f.name} onClick={() => openFile(f)}>
          <FileText />
          <span className="grow text" title={f.name}>
            {f.name}
          </span>
          <small>{timeString(f.time, state.settings.language)}</small>
          <ChevronRight />
        </button>
      ))}
      {!files.length && !pending.length && (
        <Empty icon={FolderOpen} title={t('尚未保存文件', 'No saved files')}>
          {t(
            '在回复下点击「保存为文件」，批准后可在这里查看。',
            'Click Save as file under a reply, then approve it to see it here.'
          )}
        </Empty>
      )}
    </Dialog>
  )
}

export function Dialogs() {
  const { modal, t, close, files, show } = useApp()
  if (!modal) return null
  const { kind, item } = modal
  if (['setup', 'settings', 'providers'].includes(kind))
    return <Settings setup={kind !== 'settings'} item={item} providers={kind === 'providers'} />
  if (kind === 'search') return <Searcher />
  if (kind === 'confirm')
    return (
      <Dialog title={t('确认删除？', 'Delete this item?')}>
        <div className="dialog-confirm">
          <b>{item.name}</b>
          <small>
            {t(
              '此操作无法撤销。已批准保存的文件会保留。',
              'This cannot be undone. Approved files will be kept.'
            )}
          </small>
        </div>
        <footer>
          <button className="btn" data-autofocus onClick={close}>
            {t('取消', 'Cancel')}
          </button>
          <button className="btn destructive" onClick={item.confirm}>
            {t('删除', 'Delete')}
          </button>
        </footer>
      </Dialog>
    )
  if (kind === 'files') return <Files />
  if (kind === 'file')
    return (
      <Dialog title={item.name} wide>
        {/\.(md|markdown)$/i.test(item.name) ? (
          <Rich text={item.text} />
        ) : (
          <pre className="dialog-plain">{item.text}</pre>
        )}
        <footer>
          {files.some((f) => f.name === item.name) && (
            <button className="btn" onClick={() => show('files')}>
              {t('返回文件列表', 'Back to files')}
            </button>
          )}
          <span className="grow" />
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

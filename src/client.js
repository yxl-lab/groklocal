import { useEffect, useState, useCallback, useRef } from 'react'

const secret = location.hash.slice(1)
if (secret) {
  sessionStorage.setItem('session', secret)
  history.replaceState(null, '', '/')
}
const authorization = 'Bearer ' + sessionStorage.getItem('session')
export async function api(path, body) {
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error)
  return data
}

export function useServer() {
  const [packet, setPacket] = useState()
  const [engine, setEngine] = useState({ models: [] })
  const [online, setOnline] = useState(true)
  const [files, setFiles] = useState([])
  const update = useCallback(
    (next) =>
      setPacket((old) => {
        if (old && old.revision > next.revision) return old
        if (next.state) return next
        const chats = old.state.chats.map((c) => {
          const patch = next.changes.find((p) => p.id === c.id)
          if (!patch) return c
          return { ...c, messages: c.messages.map((m) => (m.id === patch.message.id ? patch.message : m)) }
        })
        return { revision: next.revision, state: { ...old.state, chats } }
      }),
    []
  )
  const statusSeq = useRef(0)
  const refresh = useCallback(async () => {
    const seq = ++statusSeq.current
    const next = await api('status')
    if (seq === statusSeq.current) setEngine(next)
  }, [])
  const listFiles = useCallback(
    async () => setFiles((await api('files')).sort((a, b) => b.time - a.time)),
    []
  )
  useEffect(() => {
    let closed = false,
      connection = new AbortController(),
      retry
    async function listen() {
      try {
        const stream = await fetch('/api/stream', { headers: { authorization }, signal: connection.signal })
        if (!stream.ok) throw new Error('DENIED')
        const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader()
        let pending = ''
        while (!closed) {
          const { value, done } = await reader.read()
          if (done) break
          pending += value
          const parts = pending.split('\n')
          pending = parts.pop()
          for (const part of parts) if (part) update(JSON.parse(part))
          setOnline(true)
        }
      } catch {}
      if (!closed) {
        setOnline(false)
        retry = setTimeout(listen, 2000)
      }
    }
    listen()
    listFiles().catch(() => {})
    return () => {
      closed = true
      connection.abort()
      clearTimeout(retry)
    }
  }, [])
  useEffect(() => {
    const check = () => refresh().catch(() => {})
    check()
    const id = setInterval(check, engine.progress ? 900 : 6000)
    return () => clearInterval(id)
  }, [!!engine.progress])
  const command = useCallback(async (op, args) => {
    const { result, ...next } = await (op === 'chooseFolder'
      ? api('folder', args)
      : api('command', { op, args }))
    update(next)
    if (op === 'review') listFiles().catch(() => {})
    return result
  }, [])
  return { state: packet?.state, online, engine, command, refresh, files, listFiles }
}

export function explain(code, t) {
  return (
    {
      BYOK_CHANGED: t(
        '发送范围或密钥已变更，已停止后续调用。请检查后重新发送。',
        'The shared context or key changed. Review it before resending.'
      ),
      BYOK_KEY: t(
        '请填写有效的 API 密钥，不能包含空格或换行。',
        'Enter an API key without spaces or line breaks.'
      ),
      BYOK_MISSING: t(
        '找不到此配置，请重新添加密钥。',
        'Provider configuration missing. Add the key again.'
      ),
      BYOK_MODEL: t(
        '请检查模型 ID 和该账号的模型访问权限。',
        'Check the model ID and access for this account.'
      ),
      BYOK_AUTH: t(
        '认证失败，请检查密钥、服务区域和访问权限。',
        'Authentication failed. Check your key, region and permissions.'
      ),
      BYOK_STORAGE: t(
        '系统加密存储不可用。请重新输入密钥，或取消勾选记住密钥。',
        'Secure storage is unavailable. Re-enter your key or turn off remembering it.'
      ),
      BYOK_LIMIT: t(
        '服务商限制了请求，请检查余额、额度或稍后重试。',
        'Provider limit reached. Check your balance or quota, or try later.'
      ),
      BYOK_NETWORK: t(
        '无法连接服务商，请检查网络后重试。',
        'Could not connect to the provider. Check your network and retry.'
      ),
      BYOK_TIMEOUT: t('服务商响应超时，请稍后重试。', 'The provider timed out. Please retry later.'),
      BYOK_CONSENT: t(
        '外部模型仅支持确认后发送的对话。',
        'Confirm each chat request before using an external model.'
      ),
      BYOK_BLOCKED: t(
        '服务商未返回可显示的回答，请调整问题。',
        'The provider blocked this response. Try revising the prompt.'
      ),
      BYOK_FAILED: t(
        '外部模型请求未完成，请检查模型配置和服务状态。',
        'Request incomplete. Check your model settings and provider status.'
      ),
      FOLDER_UNAVAILABLE: t(
        '资料文件夹不可用，请检查授权或断开文件夹',
        'Source folder unavailable. Check access or disconnect it.'
      ),
      BUSY: t('助手正在工作，请稍后再试', 'This chat is busy. Try again soon.'),
      INVALID: t('请检查输入内容及长度', 'Check the values and lengths of the fields.'),
      LAST_BOT: t('至少保留一个可见的助手', 'Keep at least one visible bot.'),
      NOT_FOUND: t('找不到该项目', 'Item not found.'),
      IN_USE: t(
        '请先移除关联的对话和定时任务，或隐藏助手',
        'Remove linked chats and routines first, or hide this bot.'
      ),
      NO_MODEL: t('请先连接本地模型', 'Connect a local model first.'),
      START_IN_PAST: t('单次任务的开始时间应在未来', 'Choose a future start time for a one-time routine.'),
      TOO_LARGE: t('内容过长，请缩短后重试', 'Content too long. Shorten it and try again.'),
      FILE: t(
        '最多 5 个非空 UTF-8 文本文件，每个不超过 64,000 字，总共不超过 128,000 字',
        'Attach up to 5 non-empty UTF-8 text files, 64,000 characters each and 128,000 total.'
      ),
      INTERRUPTED: t('回复已中断', 'Response interrupted.'),
      STOPPED: t('生成已停止', 'Generation stopped.'),
      IO_ERROR: t('无法保存，请检查磁盘和权限', 'Could not save. Check disk space and permissions.'),
      GENERATION_LIMIT: t(
        '达到输出上限，请让助手分段生成。',
        'Output limit reached. Ask for a shorter answer or split the task.'
      ),
      GENERATION_FAILED: t(
        '生成失败，请检查本地模型或缩短上下文',
        'Generation failed. Check your model or shorten the context.'
      ),
      context_too_long: t('上下文超出模型限制，请缩短内容', 'Model context exceeded. Shorten your input.'),
      model_unavailable: t('模型不可用，请重新选择', 'Model unavailable. Choose another model.'),
      install_failed: t(
        '安装未完成，请检查网络和可用空间后重试',
        'Installation failed. Check your connection and available storage.'
      )
    }[code] ||
    t('操作失败，请检查本机服务后重试', 'Something went wrong. Check the local service and retry.')
  )
}

export function displayModel(id) {
  return id?.replace(/^(managed|ollama|lmstudio)\//, '').replace(/-Q8_0$/, '') || ''
}
export const role = (bot, t) =>
  ({
    nova: t('全能助手', 'General assistant'),
    sage: t('研究分析', 'Research analyst'),
    pixel: t('创意写作', 'Creative writer'),
    atlas: t('编程开发', 'Coding assistant')
  })[bot?.id] || t('自定义助手', 'Custom bot')
export function saveText(name, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.download = name.replace(/[\\/:*?"<>|]/g, '-')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export function timeString(n, lang, short = false) {
  return new Date(n).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-GB', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    ...(!short && { month: 'short', day: 'numeric' })
  })
}

export function providerName(provider, t) {
  if (!provider) return ''
  const localized = {
    'qwen-cn': '通义千问（中国大陆）',
    'qwen-intl': '通义千问（新加坡）',
    moonshot: '月之暗面 Kimi',
    zhipu: '智谱 GLM'
  }
  return t(localized[provider.id] || provider.name, provider.name)
}

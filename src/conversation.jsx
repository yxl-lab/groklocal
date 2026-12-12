import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import {
  Clock3,
  Cloud,
  KeyRound,
  PenLine,
  NotebookPen,
  ListChecks,
  UsersRound,
  Settings2,
  Lightbulb,
  FileText,
  FilePlus2,
  Check,
  Copy,
  ChevronDown,
  ArrowUp,
  Square,
  Paperclip,
  X,
  Plus,
  Layers3,
  LockKeyhole,
  RotateCcw,
  CodeXml,
  ScanSearch,
  AtSign,
  Brain,
  ArrowDown
} from 'lucide-react'
import { useApp, Avatar, Faces, Icon, Rich, Progress } from './common'
import { displayModel, explain, timeString, providerName } from './client'

function Suggestions({ draft }) {
  const { t, active } = useApp()
  const group = active.length > 1
  const presets = {
    sage: [
      [
        ScanSearch,
        t('对比方案', 'Compare options'),
        t(
          '请从成本、收益和风险三个角度对比以下方案：',
          'Compare cost, benefits, and risks of these options: '
        )
      ],
      [
        FileText,
        t('提取要点', 'Key points'),
        t(
          '从以下资料中提取事实、关键数据和未解问题：',
          'Identify facts, key figures, and open questions in: '
        )
      ],
      [
        Lightbulb,
        t('检查假设', 'Check assumptions'),
        t('找出这个观点隐含的假设和反例：', 'Find hidden assumptions and counterexamples for: ')
      ]
    ],
    pixel: [
      [
        PenLine,
        t('润色文字', 'Polish text'),
        t('请保留原意，使下面的文字更生动自然：', 'Polish the following text while keeping its meaning: ')
      ],
      [
        NotebookPen,
        t('写篇短文', 'Write a story'),
        t('帮我写一篇短文，主题是', 'Write a short story about ')
      ],
      [
        Lightbulb,
        t('起个标题', 'Find a title'),
        t('为以下内容拟五个简短鲜明的标题：', 'Write five punchy titles for: ')
      ]
    ],
    atlas: [
      [
        CodeXml,
        t('解释代码', 'Explain code'),
        t('解释下面代码的功能和复杂度：', 'Explain this code and its complexity: ')
      ],
      [
        ListChecks,
        t('编写测试', 'Write tests'),
        t('为以下函数编写单元测试，注意边界条件：', 'Write unit tests including edge cases for: ')
      ],
      [
        Lightbulb,
        t('排查问题', 'Debug'),
        t('分析报错，并说明怎么验证修复：', 'Explain this error and how to verify a fix: ')
      ]
    ]
  }
  const prompts = (!group && presets[active[0].id]) || [
    [
      FileText,
      t('总结文档', 'Summarize'),
      t(
        '请总结这份文档，列出三个要点和下一步行动。',
        'Summarize the document in three key points and list next steps.'
      )
    ],
    [
      ListChecks,
      t('制定计划', 'Make a plan'),
      t(
        '请帮我把目标拆解为一周内可执行的计划。我的目标是',
        'Break my goal into a practical one-week plan. My goal is '
      )
    ],
    [
      PenLine,
      t('润色文字', 'Rewrite'),
      t('请保留原意，让下面的文字更简洁、自然。', 'Polish the following text while keeping its meaning. ')
    ]
  ]
  return (
    <div className="suggestions">
      {prompts.map(([I, label, prompt]) => (
        <button key={label} onClick={() => draft(prompt)}>
          <I />
          {label}
        </button>
      ))}
    </div>
  )
}

function PendingReply({ started, external }) {
  const { t } = useApp()
  const age = () => Math.max(0, Math.floor((Date.now() - started) / 1000))
  const [seconds, setSeconds] = useState(age)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(age()), 1000)
    return () => clearInterval(timer)
  }, [started])
  return (
    <div className="thinking" role="status" aria-label={t('正在生成', 'Generating')}>
      <i />
      <i />
      <i />
      {seconds >= 2 && (
        <small>
          {external
            ? t('正在等待外部模型回复', 'Waiting for the provider')
            : t(
                '正在等待本地模型，首次加载可能需要数十秒',
                'Waiting for the local model. The first reply can take a moment.'
              )}
          <span aria-hidden="true">
            {' '}
            · {seconds}
            {t(' 秒', 's')}
          </span>
        </small>
      )}
    </div>
  )
}

function Message({ message: m, pending, retry }) {
  const { state, chat, lang, t, save, notify, show } = useApp()
  const user = m.role === 'user'
  const bot = state.bots.find((b) => b.id === m.botId)
  const proposal = m.proposal
  const review = (approve) => save('review', { id: chat.id, messageId: m.id, approve })
  async function copy() {
    try {
      await navigator.clipboard.writeText(m.content)
      notify(t('已复制', 'Copied'))
    } catch {
      notify(t('请手动复制文本', 'Select and copy the text manually.'))
    }
  }
  return (
    <section className={'message ' + (user ? 'user' : '')} id={'m' + m.id}>
      <div className="body">
        {!user && (
          <div className="by">
            <Avatar bot={bot} size={19} />
            <b>{bot?.name}</b>
            {m.externalModel && (
              <small className="external by-provider" title={m.externalModel.slice(5)}>
                <Cloud />
                {m.externalModel.slice(5)}
              </small>
            )}
            <time>{timeString(m.createdAt, lang, true)}</time>
          </div>
        )}
        {!!m.sources?.length && (
          <details>
            <summary>
              {t('已读取本机文件', 'Read local files')} · {m.sources.length}
            </summary>
            {m.sources.map((f) => (
              <div key={f}>{f}</div>
            ))}
          </details>
        )}
        {m.attachments?.map((f, i) => (
          <button key={i} className="chip" onClick={() => show('file', f)}>
            <Paperclip />
            {f.name}
          </button>
        ))}
        {user && m.skillId && state.skills.some((s) => s.id === m.skillId) && (
          <span className="chip">
            <Layers3 />
            {state.skills.find((s) => s.id === m.skillId).name}
          </span>
        )}
        {user ? (
          m.content && <div className="bubble">{m.content}</div>
        ) : m.content ? (
          <Rich text={m.content} />
        ) : pending ? (
          <PendingReply started={m.createdAt} external={!!m.externalModel} />
        ) : null}
        {m.error && <span className="warning">{explain(m.error, t)}</span>}
        {proposal && (
          <div className="proposal">
            <div className="row">
              <FileText />
              <b className="text">{proposal.name}</b>
            </div>
            {proposal.status === 'pending' ? (
              <>
                <small>
                  {t('将以上回复保存到本机输出文件夹？', 'Save this response to the local output folder?')}
                </small>
                <div className="row">
                  <button className="btn primary" onClick={() => review(true)}>
                    <Check />
                    {t('批准保存', 'Approve save')}
                  </button>
                  <button className="btn" onClick={() => review(false)}>
                    {t('拒绝', 'Decline')}
                  </button>
                </div>
              </>
            ) : (
              <small>
                {proposal.status === 'approved'
                  ? t('已保存到本机', 'Saved locally')
                  : t('已拒绝', 'Declined')}
              </small>
            )}
          </div>
        )}
        {!pending && (
          <div className="tools">
            {user && <time>{timeString(m.createdAt, lang, true)}</time>}
            {user && m.content && (
              <>
                <Icon
                  icon={Layers3}
                  label={t('另存为技能', 'Save as skill')}
                  onClick={() =>
                    show('skill', { name: chat.title.slice(0, 80), prompt: m.content.slice(0, 4000) })
                  }
                />
                <Icon
                  icon={Clock3}
                  label={t('设为定时任务', 'Schedule prompt')}
                  onClick={() => show('routine', { name: chat.title.slice(0, 80), prompt: m.content })}
                />
              </>
            )}
            {m.content && <Icon icon={Copy} label={t('复制', 'Copy')} onClick={copy} />}
            {!user && !proposal && !m.error && (
              <Icon
                icon={FilePlus2}
                label={t('保存为文件', 'Save as file')}
                onClick={() => save('propose', { id: chat.id, messageId: m.id })}
              />
            )}
            {!user && !m.error && m.content && bot && (
              <Icon
                icon={Brain}
                label={t('添加到助手记忆', 'Add to memory')}
                onClick={() =>
                  show('bot', {
                    ...bot,
                    memory: [bot.memory, m.content].filter(Boolean).join('\n').slice(0, 4000)
                  })
                }
              />
            )}
            {retry && <Icon icon={RotateCcw} label={t('重新发送', 'Resend')} onClick={retry} />}
          </div>
        )}
      </div>
    </section>
  )
}

export function Conversation() {
  const {
    active,
    t,
    state,
    show,
    save,
    model,
    cloud,
    chooseCloud,
    chat,
    engine,
    toast,
    notify,
    applySkill,
    skill,
    attachChat,
    current,
    online,
    drafts,
    select,
    modal
  } = useApp()
  const profiles = engine.byok?.profiles || []
  // The server may announce the new chat one render after navigation.
  // Use the selected ID immediately so the pending group draft is preserved.
  const draftKey = current.id || 'new'
  const cached = drafts.get(draftKey)
  const [content, setContent] = useState(cached?.content || '')
  const [attachments, setAttachments] = useState(cached?.attachments || [])
  const [createFile, setFile] = useState(cached?.createFile || false)
  useLayoutEffect(() => {
    if (content || attachments.length || createFile || skill)
      drafts.set(draftKey, { content, attachments, createFile, skillId: skill?.id })
    else drafts.delete(draftKey)
  }, [draftKey, content, attachments, createFile, skill?.id])
  const [menu, setMenu] = useState('')
  const [busy, setBusy] = useState(false)
  const [jump, setJump] = useState(false)
  const menuBox = useRef()
  const input = useRef(),
    picker = useRef(),
    scroll = useRef(),
    bottom = useRef(true),
    mounted = useRef(false)
  const messages = chat?.messages || []
  const last = messages.at(-1)
  const group = active.length > 1
  const draft = (s) => {
    if (s.length > 16000) return notify(explain('TOO_LARGE', t))
    setContent(s)
    input.current.focus()
  }
  const insertPrompt = (s) => draft(content.trim() ? s + '\n' + content : s)
  useEffect(() => {
    if (!menu) return
    const closeOutside = (e) => {
      if (!menuBox.current?.contains(e.target) && !e.target.closest('.bar [aria-expanded]')) setMenu('')
    }
    const keys = (e) => {
      if (e.key === 'Tab') {
        setMenu('')
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setMenu('')
        input.current.focus()
      }
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
      const items = [...menuBox.current.querySelectorAll('button:not([disabled])')]
      const index = items.indexOf(document.activeElement)
      e.preventDefault()
      items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
    menuBox.current?.querySelector('button')?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', keys)
    }
  }, [menu])
  useEffect(() => {
    if (modal) setMenu('')
  }, [modal])
  const toggle = (k) => setMenu(menu === k ? '' : k)
  const toEnd = () => {
    if (scroll.current) {
      scroll.current.scrollTop = scroll.current.scrollHeight
      bottom.current = true
    }
  }
  useEffect(() => {
    mounted.current = true
    if (current.anchor) {
      const anchor = document.getElementById('m' + current.anchor)
      const target = anchor?.querySelector('.proposal') || anchor
      target?.scrollIntoView({ block: 'center' })
      target?.classList.add('located')
    } else toEnd()
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (bottom.current && (!current.anchor || chat?.busy)) toEnd()
  }, [last?.content, last?.id, chat?.busy])
  useEffect(() => {
    input.current.style.height = 'auto'
    input.current.style.height = Math.min(input.current.scrollHeight, 135) + 'px'
  }, [content])
  const load = async (entries) => {
    try {
      if (!entries.length) return
      if (entries.length + attachments.length > 5) throw Error()
      const next = await Promise.all(
        Array.from(entries).map(async (f) => {
          if (f.size > 256000) throw Error()
          const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
          if (!text.trim() || text.includes('\0') || text.length > 64000) throw Error()
          return { name: f.name, text }
        })
      )
      const all = attachments.concat(next)
      if (all.reduce((n, f) => n + f.text.length, 0) > 128000) throw Error()
      if (!mounted.current) return
      setAttachments(all)
      if (toast === explain('FILE', t)) notify('')
      input.current.focus()
    } catch {
      if (mounted.current) notify(explain('FILE', t))
    }
  }
  const send = async (previous = null, consent) => {
    if (busy || chat?.busy || !online) return
    if (!model && !cloud) return show('setup')
    const request = previous || { content, attachments, skillId: skill?.id, createFile }
    if (!request.content.trim() && !request.attachments?.length) return
    if (cloud && !consent) {
      show('share', { target: cloud, request, confirm: (selection) => send(previous, selection) })
      return
    }
    setBusy(true)
    bottom.current = true
    const r = await save('send', {
      id: chat?.id,
      botIds: active.map((b) => b.id),
      model: cloud?.id || model,
      consent,
      ...request
    })
    if (!mounted.current) return
    setBusy(false)
    if (r) {
      if (!previous) drafts.delete(draftKey)
      attachChat(r.id)
      if (!previous) {
        setContent('')
        setAttachments([])
        applySkill()
        setFile(false)
      }
      setMenu('')
      requestAnimationFrame(() => {
        toEnd()
        input.current?.focus()
      })
    }
  }
  const retry = () => {
    const q = messages.findLast((m) => m.role === 'user')
    if (q)
      send({
        content: q.content,
        attachments: q.attachments,
        skillId: state.skills.find((s) => s.id === q.skillId)?.id,
        createFile: q.createFile ?? !!last.proposal
      })
  }
  return (
    <div
      className={'conversation ' + (!messages.length ? 'landing' : 'thread-open')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        load(e.dataTransfer.files)
      }}
    >
      {messages.length ? (
        <div
          ref={scroll}
          className="stream"
          onScroll={(e) => {
            const el = e.currentTarget
            bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90
            setJump(!bottom.current)
          }}
        >
          <div className="measure">
            {messages.map((m) => (
              <Message
                key={m.id}
                message={m}
                pending={chat.busy && last === m}
                retry={!chat.busy && last === m ? retry : null}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="welcome">
          <img width="56" height="56" alt="" className="logo" src="/logo.svg" />
          <h1>
            {group
              ? t('和助手们一起工作', 'Meet your team')
              : t('今天想做点什么？', 'What’s on your mind?')}
          </h1>
          {group && (
            <small>
              {t('成员会依次回复，也可用 @ 指定助手。', 'Everyone replies in turn. Use @ to pick one bot.')}
            </small>
          )}
        </div>
      )}
      <div className="bottom">
        {jump && (
          <Icon className="jump" label={t('回到底部', 'Jump to bottom')} onClick={toEnd} icon={ArrowDown} />
        )}
        <div className="measure composer">
          {(attachments.length > 0 || skill || createFile) && (
            <div className="chips">
              {attachments.map((a, i) => (
                <button
                  className="chip"
                  key={i}
                  title={a.name}
                  aria-label={t('移除附件 ', 'Remove attachment ') + a.name}
                  onClick={() => setAttachments(attachments.filter((_, j) => j !== i))}
                >
                  <Paperclip />
                  <span className="text">{a.name}</span>
                  <X />
                </button>
              ))}
              {skill && (
                <button
                  className="chip"
                  title={skill.name}
                  aria-label={t('移除技能 ', 'Remove skill ') + skill.name}
                  onClick={() => applySkill()}
                >
                  <Layers3 />
                  <span className="text">{skill.name}</span>
                  <X />
                </button>
              )}
              {createFile && (
                <button
                  className="chip"
                  aria-label={t('取消生成 Markdown 文件', 'Remove Markdown output')}
                  onClick={() => setFile(false)}
                >
                  <FileText />
                  Markdown
                  <X />
                </button>
              )}
            </div>
          )}
          <textarea
            ref={input}
            aria-label={t('消息', 'Message')}
            value={content}
            rows="1"
            maxLength={16000}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              group
                ? t('给群聊发消息，输入 @ 指定助手…', 'Message the group, @ to mention…')
                : t('发消息给 ' + active[0].name + '…', 'Message ' + active[0].name + '…')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault()
                send()
              }
              if (e.key === 'Escape') setMenu('')
            }}
          />
          <div className="bar">
            <input
              ref={picker}
              type="file"
              hidden
              multiple
              accept=".txt,.csv,.md,.json,.log,.py,.ts,.js,.html,.css,.yml,.yaml,.xml,.jsx,.tsx,.sql,.go,.swift,.rs"
              onChange={(e) => {
                load(Array.from(e.target.files))
                e.target.value = ''
              }}
            />
            <Icon
              className="attach"
              icon={Plus}
              label={t('添加资料和工具', 'Add context and tools')}
              onClick={() => toggle('add')}
              aria-expanded={menu === 'add'}
            />
            <button className="bot-picker" aria-expanded={menu === 'bots'} onClick={() => toggle('bots')}>
              {group ? <Faces bots={active} size={16} /> : <Avatar bot={active[0]} />}
              <span className="text">{group ? t('群聊', 'Group') : active[0].name}</span>
              <ChevronDown />
            </button>
            {group && (
              <Icon
                icon={AtSign}
                aria-expanded={menu === 'mention'}
                label={t('提及助手', 'Mention bot')}
                onClick={() => toggle('mention')}
              />
            )}
            <span className="grow" />
            <button
              className={'model' + (cloud ? ' external' : '')}
              title={cloud ? cloud.name + ' · ' + cloud.model : displayModel(model)}
              aria-expanded={menu === 'model'}
              onClick={() => (model || profiles.length ? toggle('model') : show('setup'))}
            >
              {cloud && <Cloud />}
              <span className="text">
                {cloud?.model || displayModel(model) || t('选择模型', 'Choose model')}
              </span>
              <ChevronDown />
            </button>
            {chat?.busy ? (
              <button
                className="send"
                aria-label={t('停止', 'Stop')}
                onClick={() => save('stop', { id: chat.id })}
              >
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button
                className="send"
                disabled={busy || !online || (!content.trim() && !attachments.length)}
                aria-label={t('发送', 'Send')}
                onClick={() => send()}
              >
                <ArrowUp size={21} />
              </button>
            )}
          </div>
          {menu && (
            <>
              <div
                ref={menuBox}
                className={'popover pop-' + menu}
                onClick={() => setMenu('')}
                onBlur={(e) => {
                  if (
                    e.relatedTarget &&
                    !e.currentTarget.contains(e.relatedTarget) &&
                    !e.relatedTarget.closest?.('.bar [aria-expanded]')
                  )
                    setMenu('')
                }}
              >
                {menu === 'add' ? (
                  <>
                    <button onClick={() => picker.current.click()}>
                      <Paperclip />
                      {t('添加文本文件', 'Attach text files')}
                    </button>
                    <button onClick={() => show('skills')}>
                      <Layers3 />
                      {t('使用技能', 'Use a skill')}
                    </button>
                    <button
                      onClick={() => {
                        setFile(!createFile)
                        input.current.focus()
                      }}
                    >
                      <FilePlus2 />
                      {t('生成 Markdown 文件', 'Generate Markdown file')}
                      {createFile && <Check />}
                    </button>
                    <button onClick={() => show('routine', { prompt: content })}>
                      <Clock3 />
                      {t('新建定时任务', 'New routine')}
                    </button>
                  </>
                ) : menu === 'bots' ? (
                  <>
                    {chat
                      ? active.map((b) => (
                          <button key={b.id} onClick={() => show('bot', b)}>
                            <Avatar bot={b} />
                            <span className="text grow">{b.name}</span>
                            <Settings2 />
                          </button>
                        ))
                      : state.bots
                          .filter((b) => !b.hidden)
                          .map((b) => (
                            <button
                              key={b.id}
                              onClick={() => {
                                if (b.id !== active[0].id || group) select([b.id])
                                else input.current.focus()
                              }}
                            >
                              <Avatar bot={b} />
                              <span className="text grow">{b.name}</span>
                              {active.some((x) => x.id === b.id) && <Check />}
                            </button>
                          ))}
                    <hr />
                    <button onClick={() => show('chat', chat)}>
                      <UsersRound />
                      {chat ? t('管理对话成员', 'Manage members') : t('创建群聊', 'Group chat')}
                    </button>
                    <button onClick={() => show('bots')}>
                      <Settings2 />
                      {t('管理助手', 'Manage bots')}
                    </button>
                  </>
                ) : menu === 'model' ? (
                  <>
                    {engine.models.map((m) => (
                      <button
                        key={m}
                        onClick={async () => {
                          if (await save('settings', { model: m })) chooseCloud('')
                        }}
                      >
                        <span className="text grow">
                          {displayModel(m)}
                          <small>
                            {m.startsWith('managed/')
                              ? t('本地引擎', 'Local engine')
                              : m.startsWith('ollama/')
                                ? 'Ollama'
                                : 'LM Studio'}
                          </small>
                        </span>
                        {!cloud && model === m && <Check />}
                      </button>
                    ))}
                    {cloud && (
                      <button onClick={() => chooseCloud('')}>
                        <LockKeyhole />
                        {t('退出外部模式', 'Exit external mode')}
                      </button>
                    )}
                    {profiles.length > 0 && engine.models.length > 0 && <hr />}
                    {profiles.map((p) => {
                      const vendor = engine.byok.providers.find((v) => v.id === p.provider)
                      return (
                        <button
                          key={p.id}
                          title={vendor?.host}
                          onClick={() =>
                            p.persist && !engine.byok.persistent ? show('providers') : chooseCloud(p.id)
                          }
                        >
                          <Cloud />
                          <span className="text grow">
                            {p.model}
                            <small>{providerName(vendor, t)} · API</small>
                          </span>
                          {cloud?.id === p.id && <Check />}
                        </button>
                      )
                    })}
                    <hr />
                    <button onClick={() => show('providers')}>
                      <KeyRound />
                      {t('API 密钥 (BYOK)', 'API keys (BYOK)')}
                    </button>
                    <button onClick={() => show('settings')}>
                      <Settings2 />
                      {t('管理本地模型', 'Manage local models')}
                    </button>
                  </>
                ) : (
                  active.map((b) => (
                    <button key={b.id} onClick={() => draft(content + ' @' + b.name + ' ')}>
                      <Avatar bot={b} />
                      <span className="text">{b.name}</span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
        {!model && !cloud && engine.devices && (
          <div className="setup">
            {engine.progress ? (
              <button onClick={() => show('setup')}>
                <Progress />
              </button>
            ) : (
              <button className="btn primary" onClick={() => show('setup')}>
                {t('设置模型', 'Set up model')}
                <ArrowUp />
              </button>
            )}
          </div>
        )}
        {!messages.length && <Suggestions draft={insertPrompt} />}
      </div>
      <div className="privacy">
        {cloud ? (
          <>
            <Cloud />
            {t(
              '外部 API · 每次发送前确认 · 可能收费',
              'External API · Confirm before each send · Charges may apply'
            )}
          </>
        ) : (
          <>
            <LockKeyhole />
            {active.some((b) => b.folder)
              ? t(
                  '已授权只读资料文件夹 · 回复会使用本地资料',
                  'Read-only folder connected · Replies use local files'
                )
              : chat?.messages.some((m) => m.externalModel)
                ? t(
                    '当前使用本地模型 · 本对话曾选择外部 API',
                    'Local mode · This chat has used an external API'
                  )
                : t('对话仅保存在这台电脑上', 'Chats are saved on this computer')}
          </>
        )}
      </div>
    </div>
  )
}

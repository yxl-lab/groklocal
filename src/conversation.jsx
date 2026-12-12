import React, { useState, useEffect, useRef } from 'react'
import {
  Clock3,
  PenLine,
  NotebookPen,
  ClipboardList,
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
import { displayModel, explain, timeString } from './client'

function Welcome({ draft }) {
  const { t, active, model, engine, show } = useApp()
  const group = active.length > 1
  const name = active[0].name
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
        ClipboardList,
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
      ClipboardList,
      t('制定计划', 'Make a plan'),
      t(
        '请帮我把目标拆解为一周内可执行的计划。我的目标是',
        'Break my goal into a practical one-week plan. My goal is '
      )
    ],
    [
      FileText,
      t('总结文档', 'Summarize'),
      t(
        '请总结以下材料，列出三个要点和下一步行动：',
        'Summarize the following material into three key points and next steps: '
      )
    ],
    [
      Lightbulb,
      t('头脑风暴', 'Brainstorm'),
      t(
        '请提出五个不同角度的创意，并列出各自的优点。主题是',
        'Generate five distinct ideas and their advantages. The topic is '
      )
    ]
  ]
  const intro = {
    sage: t(
      '我可以分析资料、梳理证据，帮你比较不同方案。',
      'I can analyze sources, weigh evidence, and compare options.'
    ),
    pixel: t(
      '一起打磨文字、创作故事，或为新项目找灵感。',
      'Let’s polish a draft, tell a story, or explore new ideas.'
    ),
    atlas: t(
      '我可以解释代码、编写测试，和你一起排查问题。',
      'I can explain code, write tests, and help debug problems.'
    )
  }
  return (
    <div className="welcome">
      <div className="portrait">
        <i />
        <i />
        <i />
        <Faces bots={active} size={group ? 76 : 132} />
      </div>
      <h1>{group ? t('和助手们一起工作', 'Meet your team') : t('你好，我是 ', 'Hi, I’m ') + name}</h1>
      <p>
        {group
          ? t(
              '所有成员会依次回复，也可以用 @ 指定助手。',
              'Everyone replies in turn, or use @ to pick a bot.'
            )
          : intro[active[0].id] ||
            t(
              '我可以帮你规划任务、整理资料，或一起探索新想法。',
              'I can plan tasks, organize notes, and explore new ideas with you.'
            )}
      </p>
      <div className="suggestions">
        {prompts.map(([I, label, prompt]) => (
          <button key={label} onClick={() => draft(prompt)}>
            <I />
            {label}
          </button>
        ))}
      </div>
      {!model && engine.devices && (
        <div className="setup">
          {engine.progress ? (
            <Progress />
          ) : (
            <button className="btn primary" onClick={() => show('settings')}>
              {t('设置本地模型', 'Set up local model')}
            </button>
          )}
        </div>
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
      {!user && <Avatar bot={bot} size={36} />}
      <div className="body">
        {!user && (
          <div className="by">
            <b>{bot?.name}</b>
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
          <div className="bubble">{m.content}</div>
        ) : m.content ? (
          <Rich text={m.content} />
        ) : pending ? (
          <div className="thinking">
            <i />
            <i />
            <i />
          </div>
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
    chat,
    engine,
    notify,
    applySkill,
    skill,
    attachChat,
    current,
    online
  } = useApp()
  const [content, setContent] = useState('')
  const [attachments, setAttachments] = useState([])
  const [createFile, setFile] = useState(false)
  const [menu, setMenu] = useState('')
  const [busy, setBusy] = useState(false)
  const [jump, setJump] = useState(false)
  const input = useRef(),
    picker = useRef(),
    scroll = useRef(),
    bottom = useRef(true),
    mounted = useRef(false)
  const messages = chat?.messages || []
  const last = messages.at(-1)
  const group = active.length > 1
  const draft = (s) => {
    setContent(s)
    input.current.focus()
  }
  const toggle = (k) => setMenu(menu === k ? '' : k)
  const toEnd = () => {
    if (scroll.current) {
      scroll.current.scrollTop = scroll.current.scrollHeight
      bottom.current = true
    }
  }
  useEffect(() => {
    mounted.current = true
    if (current.anchor) document.getElementById('m' + current.anchor)?.scrollIntoView({ block: 'center' })
    else toEnd()
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (bottom.current && (!current.anchor || chat?.busy)) toEnd()
  }, [last?.content, last?.id, chat?.busy])
  useEffect(() => {
    input.current.style.height = 'auto'
    input.current.style.height = Math.min(input.current.scrollHeight, 145) + 'px'
  }, [content])
  const load = async (entries) => {
    try {
      if (entries.length + attachments.length > 5) throw Error()
      const next = await Promise.all(
        Array.from(entries).map(async (f) => {
          if (f.size > 256000) throw Error()
          const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
          if (text.includes('\0') || text.length > 64000) throw Error()
          return { name: f.name, text }
        })
      )
      const all = attachments.concat(next)
      if (all.reduce((n, f) => n + f.text.length, 0) > 128000) throw Error()
      setAttachments(all)
      input.current.focus()
    } catch {
      notify(explain('FILE', t))
    }
  }
  const send = async (previous = null) => {
    if (busy || chat?.busy || !online) return
    if (!model) return show('settings')
    const request = previous || { content, attachments, skillId: skill?.id, createFile }
    if (!request.content.trim() && !request.attachments?.length) return
    setBusy(true)
    bottom.current = true
    const r = await save('send', { id: chat?.id, botIds: active.map((b) => b.id), model, ...request })
    if (!mounted.current) return
    setBusy(false)
    if (r) {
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
        createFile: !!last.proposal
      })
  }
  return (
    <div
      className="conversation"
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
        <Welcome draft={draft} />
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
                  onClick={() => setAttachments(attachments.filter((_, j) => j !== i))}
                >
                  <Paperclip />
                  <span className="text">{a.name}</span>
                  <X />
                </button>
              ))}
              {skill && (
                <button className="chip" onClick={() => applySkill()}>
                  <Layers3 />
                  {skill.name}
                  <X />
                </button>
              )}
              {createFile && (
                <button className="chip" onClick={() => setFile(false)}>
                  <FileText />
                  Markdown
                  <X />
                </button>
              )}
            </div>
          )}
          <textarea
            ref={input}
            value={content}
            rows="1"
            maxLength={16000}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              group
                ? t('给群聊发消息，输入 @ 指定助手…', 'Message the group, @ to mention…')
                : t('给 ' + active[0].name + ' 发消息…', 'Message ' + active[0].name + '…')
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
              icon={Paperclip}
              label={t('添加文本文件', 'Attach text files')}
              onClick={() => picker.current.click()}
            />
            <Icon
              icon={FilePlus2}
              label={t('生成 Markdown 文件', 'Generate Markdown file')}
              active={createFile}
              onClick={() => setFile(!createFile)}
            />
            {group && (
              <Icon icon={AtSign} label={t('提及助手', 'Mention bot')} onClick={() => toggle('mention')} />
            )}
            <button className="skill-picker" onClick={() => toggle('skill')}>
              <Layers3 />
              {t('技能', 'Skills')}
              <ChevronDown />
            </button>
            <span className="grow" />
            <button className="model" onClick={() => toggle('model')}>
              <span className="text">{displayModel(model) || t('选择模型', 'Choose model')}</span>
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
              <button className="dismiss" onClick={() => setMenu('')} />
              <div className={'popover ' + menu} onClick={() => setMenu('')}>
                {menu === 'model' ? (
                  <>
                    {engine.models.map((m) => (
                      <button key={m} onClick={() => save('settings', { model: m })}>
                        <span className="text">
                          {displayModel(m)}
                          <small>
                            {m.split('/')[0] === 'managed' ? t('内置引擎', 'Managed') : m.split('/')[0]}
                          </small>
                        </span>
                        {model === m && <Check />}
                      </button>
                    ))}
                    <button onClick={() => show('settings')}>
                      <Plus />
                      {t('管理本地模型', 'Manage local models')}
                    </button>
                  </>
                ) : menu === 'skill' ? (
                  <>
                    {state.skills.map((s) => (
                      <button key={s.id} onClick={() => applySkill(s)}>
                        <Layers3 />
                        <span className="text">{s.name}</span>
                      </button>
                    ))}
                    <button onClick={() => show('skill')}>
                      <Plus />
                      {t('新建技能', 'New skill')}
                    </button>
                  </>
                ) : (
                  active.map((b) => (
                    <button key={b.id} onClick={() => draft(content + ' @' + b.name + ' ')}>
                      <Avatar bot={b} size={24} />
                      {b.name}
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
        <div className="privacy">
          <LockKeyhole />
          {active.some((b) => b.folder)
            ? t(
                '已授权只读资料文件夹 · 回复会使用本地资料',
                'Read-only folder connected · Replies use local files'
              )
            : t('对话和文件保存在此电脑上', 'Chats and files stay on this computer')}
        </div>
      </div>
    </div>
  )
}

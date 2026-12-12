import React, { useState } from 'react'
import { Cloud, Send } from 'lucide-react'
import { Dialog, useApp } from './common'
import { responders } from '../server/work-prompt.mjs'

export function ShareDialog() {
  const { t, active, chat, close, modal, state, cloudId } = useApp()
  const { target, request, confirm } = modal.item
  const [selected, setSelected] = useState({})
  const replying = responders(active, request.content)
  const names = replying.map((bot) => bot.name).join(t('、', ', '))
  const options = [
    [
      chat?.messages.length,
      'history',
      t('近期对话和历史附件', 'Recent chat history and earlier attachments')
    ],
    [replying.some((b) => b.memory), 'memory', t('助手记忆', 'Bot memory')],
    [
      replying.some((b) => b.folder),
      'folder',
      t('已授权文件夹的文件名和内容摘录', 'File names and excerpts from connected folders')
    ]
  ].filter(([available]) => available)
  const skill = state.skills.find((s) => s.id === request.skillId)
  const scope = JSON.stringify([active, skill, chat?.updatedAt, chat?.messages.length])
  const [initial] = useState(scope)
  const changed = scope !== initial || cloudId !== target.id
  const attachments = request.attachments?.map((f) => f.name).join(' · ')
  return (
    <Dialog title={t('确认发送到外部模型', 'Confirm external request')}>
      <div className="share-details">
        <div className="share-target">
          <Cloud />
          <div className="grow">
            <b>
              {target.name} · {target.model}
            </b>
            <small>{target.host}</small>
          </div>
        </div>
        <div>
          {t(
            '本次会发送当前消息和助手角色指令。服务商可能按用量收费。',
            'This sends your message and bot instructions. The provider may charge for usage.'
          )}
          {target.provider === 'openrouter' && (
            <small>
              {t(
                'OpenRouter 会把请求转发到所选模型的推理服务商。',
                'OpenRouter forwards requests to an inference provider for the selected model.'
              )}
            </small>
          )}
          {active.length > 1 && (
            <small>
              {t(
                '本轮回复者为 ' +
                  names +
                  '，最多调用 ' +
                  replying.length +
                  ' 次。后续请求会包含本轮已有回复。',
                'Replying bots — ' +
                  names +
                  '. Up to ' +
                  replying.length +
                  ' API ' +
                  (replying.length === 1 ? 'call' : 'calls') +
                  '. Later requests include earlier replies in this round.'
              )}
            </small>
          )}
          {attachments && (
            <small>
              {t('本次附件 · ', 'Attachments · ')}
              {attachments}
            </small>
          )}
          {skill && (
            <small>
              {t('技能指令 · ', 'Skill instructions · ')}
              {skill.name}
            </small>
          )}
        </div>
        {options.length > 0 && (
          <fieldset>
            <legend>{t('仅本次额外发送', 'Also include for this request')}</legend>
            {options.map(([, key, label]) => (
              <label key={key} className="dialog-switch">
                <input
                  type="checkbox"
                  checked={!!selected[key]}
                  onChange={(e) => setSelected((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <small>
          {t(
            '发送后将适用该服务商的数据政策。定时任务仍只用本地模型。',
            'The provider’s data policy applies. Routines stay on local models.'
          )}
        </small>
      </div>
      {changed && (
        <small role="alert" className="warning">
          {t(
            '对话或资料已变更，请取消后重新检查发送内容。',
            'The chat or its context changed. Cancel and review the request again.'
          )}
        </small>
      )}
      <footer>
        <button data-autofocus className="btn" onClick={close}>
          {t('取消', 'Cancel')}
        </button>
        <button
          className="btn primary"
          disabled={changed}
          onClick={() => {
            close()
            confirm({ ...selected, model: target.id })
          }}
        >
          <Send />
          {t('确认发送', 'Confirm send')}
        </button>
      </footer>
    </Dialog>
  )
}

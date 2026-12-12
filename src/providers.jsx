import React, { useRef, useState, useEffect } from 'react'
import { ArrowRight, ChevronDown, Cpu, Globe, KeyRound, LoaderCircle, Trash2 } from 'lucide-react'
import { useApp } from './common'
import { api, explain, providerName } from './client'

export function ModelTabs({ apiKeys, onChange }) {
  const { t } = useApp()
  return (
    <div className="model-tabs" role="group" aria-label={t('模型来源', 'Model source')}>
      <button type="button" aria-pressed={!apiKeys} onClick={() => onChange(false)}>
        <Cpu />
        {t('本地模型', 'Local models')}
      </button>
      <button type="button" aria-pressed={apiKeys} onClick={() => onChange(true)}>
        <KeyRound />
        {t('API 密钥 (BYOK)', 'API keys (BYOK)')}
      </button>
    </div>
  )
}

// Suggested IDs are shortcuts. Users can also enter an ID directly.
function ModelInput({ suggestions, value, change }) {
  const { t } = useApp()
  return (
    <div className="provider-field">
      <label htmlFor="provider-model">{t('模型 ID', 'Model ID')}</label>
      <div className="provider-model">
        <input
          id="provider-model"
          type="text"
          title={t('输入或选择模型 ID', 'Enter or choose a model ID')}
          spellCheck={false}
          autoComplete="off"
          placeholder={t('输入或选择模型 ID', 'Enter or choose a model ID')}
          value={value}
          onChange={(e) => change(e.target.value)}
          required
        />
        {!!suggestions.length && (
          <div className="provider-suggestions">
            <ChevronDown />
            <select
              aria-label={t('推荐模型', 'Suggested models')}
              value=""
              onChange={(e) => change(e.target.value)}
            >
              <option value="" disabled>
                {t('推荐模型', 'Suggested models')}
              </option>
              {suggestions.map((id) => (
                <option key={id}>{id}</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  )
}

function Credentials({ provider, profile, choices, select }) {
  const { t, engine, online, refresh, chooseCloud, cloudId } = useApp()
  const persistent = engine.byok.persistent
  const [model, setModel] = useState(profile?.model || provider.models[0] || '')
  const [remember, setRemember] = useState(null)
  const providerField = useRef(null)
  const result = useRef(null)
  // Keep newly entered material in this field only. A saved key never comes back
  // to the renderer. Remounting for a new provider clears the previous field.
  const keyField = useRef(null)
  const [entered, setEntered] = useState(false)
  const [busy, setBusy] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const active = profile && cloudId === profile.id
  const persist = !!persistent && (remember ?? (!entered && !!profile?.persist))
  const locked = profile?.persist && !persistent
  const canRequest = online && !busy && !!model.trim() && (entered || (!!profile && !locked))
  const modified = !profile || entered || model.trim() !== profile.model || persist !== profile.persist

  useEffect(() => {
    // Replacing the key field when switching providers must not lose keyboard focus.
    providerField.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (feedback) result.current?.scrollIntoView({ block: 'nearest' })
  }, [feedback])
  useEffect(() => {
    setModel(profile?.model || provider.models[0] || '')
    setRemember(null)
  }, [profile?.model, profile?.persist])

  async function run(action) {
    if (busy || !online) return
    const args = { provider: provider.id }
    if (action !== 'delete') {
      if (!canRequest || confirm || (action === 'save' && !modified)) return
      args.model = model.trim()
      const key = keyField.current.value.trim()
      if (key) args.key = key
      if (action === 'save') args.persist = persist
    }
    select(provider.id)
    setBusy(action)
    setFeedback(null)
    try {
      await api('byok/' + action, args)
      if (action !== 'test') {
        if (keyField.current) keyField.current.value = ''
        setEntered(false)
        setRemember(null)
        setConfirm(false)
      }
      await refresh()
      setFeedback({ action })
    } catch (error) {
      setFeedback({ error: error.message })
    } finally {
      setBusy('')
    }
  }

  function edit(fn) {
    setFeedback(null)
    fn()
  }
  const status = feedback?.error
    ? explain(feedback.error, t)
    : {
        save: t('已保存。', 'Saved.'),
        test: t('连接成功。', 'Connection successful.'),
        delete: t('已从 groklocal 删除密钥。', 'Key removed from groklocal.')
      }[feedback?.action]
  return (
    <form
      className="provider-form"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        run('save')
      }}
    >
      <fieldset disabled={!!busy || confirm}>
        <div className="provider-field">
          <label htmlFor="provider-vendor">{t('提供商', 'Provider')}</label>
          <select
            id="provider-vendor"
            ref={providerField}
            data-autofocus
            value={provider.id}
            onChange={(e) => select(e.target.value)}
          >
            {choices.map(([id, title]) => (
              <option value={id} key={id}>
                {title}
              </option>
            ))}
          </select>
          <small className="provider-host">
            <Globe />
            {provider.host}
          </small>
        </div>
        <ModelInput value={model} suggestions={provider.models} change={(v) => edit(() => setModel(v))} />
        <div className="provider-field">
          <label htmlFor="provider-secret">{t('API 密钥', 'API key')}</label>
          <input
            id="provider-secret"
            ref={keyField}
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            required={!profile}
            placeholder={
              locked
                ? t('输入新密钥以替换加密副本', 'Enter a new key to replace the encrypted copy')
                : profile
                  ? t('留空沿用已保存的密钥', 'Leave blank to keep saved key')
                  : t('粘贴 API 密钥', 'Paste your API key')
            }
            onChange={(e) => edit(() => setEntered(!!e.target.value.trim()))}
          />
        </div>
        <div className="provider-storage">
          {persistent && (
            <label className="dialog-switch">
              <input
                type="checkbox"
                checked={persist}
                onChange={(e) => edit(() => setRemember(e.target.checked))}
              />
              {t('在此电脑上加密记住密钥', 'Remember encrypted key on this computer')}
            </label>
          )}
          {locked && (
            <small className="warning">
              {t(
                '系统加密暂不可用。可以稍后重启重试，或删除已保存的加密副本。',
                'System encryption is unavailable. Restart to try again, or delete the encrypted copy.'
              )}
            </small>
          )}
          {!persist && (
            <small>
              {profile?.persist
                ? t(
                    '保存后会移除加密副本，密钥仅在本机服务运行时有效。',
                    'Saving removes the encrypted copy. The key is kept until the local server stops.'
                  )
                : t('仅在本机服务运行期间保留密钥。', 'The key is kept until the local server stops.')}
            </small>
          )}
        </div>
      </fieldset>
      {confirm ? (
        <section className="provider-confirm">
          <b>
            {t('删除 ' + provider.name + ' 的 API 密钥？', 'Delete the ' + provider.name + ' API key?')}
          </b>
          <small>
            {t(
              '密钥仅从 groklocal 中移除，在提供商处仍然有效。',
              'Removing this key from groklocal won’t revoke it at the provider.'
            )}
          </small>
          <div className="provider-actions">
            <button
              type="button"
              className="btn"
              disabled={!!busy}
              autoFocus
              onClick={() => edit(() => setConfirm(false))}
            >
              {t('取消', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn destructive"
              disabled={!!busy || !online}
              onClick={() => run('delete')}
            >
              {t('确认删除', 'Confirm deletion')}
            </button>
          </div>
        </section>
      ) : (
        <>
          {provider.id === 'openrouter' && (
            <small>
              {t(
                'OpenRouter 会把请求转发到所选模型的推理服务商。',
                'OpenRouter forwards requests to an inference provider for the selected model.'
              )}
            </small>
          )}
          <small id="provider-test-info">
            {t(
              '测试仅向提供商发送一条固定短消息，不含用户资料，可能收费。',
              'Testing sends only “Reply only with OK.” to the provider, without your personal content. Charges may apply.'
            )}
          </small>
          <div className="provider-actions">
            {profile && (
              <button
                type="button"
                className="dialog-danger"
                disabled={!!busy}
                onClick={() => edit(() => setConfirm(true))}
              >
                <Trash2 />
                {t('删除', 'Delete')}
              </button>
            )}
            <span className="grow" />
            <button
              type="button"
              className="btn"
              disabled={!canRequest}
              aria-describedby="provider-test-info"
              onClick={() => run('test')}
            >
              {busy === 'test' && <LoaderCircle className="spin" />}
              {t('测试连接', 'Test connection')}
            </button>
            <button
              type="submit"
              disabled={!canRequest || !modified}
              className={'btn' + (modified ? ' primary' : '')}
            >
              {busy === 'save' && <LoaderCircle className="spin" />}
              {profile ? t('更新', 'Update') : t('保存', 'Save')}
            </button>
          </div>
        </>
      )}
      {status && (
        <small
          ref={result}
          role={feedback.error ? 'alert' : 'status'}
          className={feedback.error ? 'warning' : 'provider-success'}
        >
          {status}
        </small>
      )}
      {profile && !confirm && (
        <div className="provider-current">
          <div className="grow">
            <b title={profile.model} className="text">
              {profile.model}
            </b>
            <small>
              {active
                ? t('当前对话使用中', 'In use in this chat')
                : profile.persist
                  ? t('已加密保存', 'Stored encrypted')
                  : t('临时保存', 'Session only')}
            </small>
          </div>
          <button
            type="button"
            className="btn primary"
            disabled={!!busy || modified || !online || !!locked}
            onClick={() => chooseCloud(profile.id)}
          >
            {t('在此对话使用', 'Use in this chat')}
            <ArrowRight />
          </button>
        </div>
      )}
    </form>
  )
}

export function ProviderPanel() {
  const { t, engine, cloudId } = useApp()
  const [choice, select] = useState('')
  const byok = engine.byok
  if (!byok?.providers?.length)
    return (
      <small role="status">
        {t('暂时无法获取提供商列表。', 'The provider list is currently unavailable.')}
      </small>
    )
  const { providers, profiles, storageWarning } = byok
  const initial = choice || profiles.find((p) => p.id === cloudId)?.provider || profiles[0]?.provider
  const provider = providers.find((p) => p.id === initial) || providers[0]
  const configured = (id) => profiles.find((p) => p.provider === id)
  const choices = providers.map((p) => [
    p.id,
    providerName(p, t) + (configured(p.id) ? t(' · 已配置', ' · Configured') : '')
  ])
  return (
    <>
      <small>
        {t(
          '使用自己的密钥连接云端模型。发送对话前会请你确认。定时任务只用本地模型。',
          'Connect a cloud model with your own key. You’ll confirm before sending chat content. Routines stay local.'
        )}
      </small>
      {storageWarning && (
        <small className="warning" role="alert">
          {t(
            '部分加密配置无法读取。请重新保存对应提供商的密钥。',
            'Some encrypted settings could not be read. Save the affected providers’ keys again.'
          )}
        </small>
      )}
      <Credentials
        key={provider.id}
        provider={provider}
        profile={configured(provider.id)}
        select={select}
        choices={choices}
      />
    </>
  )
}

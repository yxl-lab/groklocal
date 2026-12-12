import React, { useContext, createContext, useEffect, useRef } from 'react'
import {
  X,
  LoaderCircle,
  Orbit,
  Aperture,
  Shapes,
  CodeXml,
  Fingerprint,
  Compass,
  Feather,
  Blocks
} from 'lucide-react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'

export const Context = createContext(null)
export const useApp = () => useContext(Context)

export function Icon({ label, icon: I, onClick, active = false, className = '', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={'icon ' + className + (active ? ' active' : '')}
      {...rest}
    >
      <I size={17} />
    </button>
  )
}
const symbols = [Orbit, Aperture, Shapes, CodeXml, Fingerprint, Compass, Feather, Blocks]

export function Avatar({ bot, size = 17 }) {
  const id = bot?.avatar ?? 0
  const Mark = symbols[id] || Orbit
  return (
    <span className={'avatar mark-' + id} style={{ width: size, height: size }} aria-hidden="true">
      <Mark />
    </span>
  )
}
export function Faces({ bots, size }) {
  return (
    <span className="faces">
      {bots.slice(0, 4).map((b) => (
        <Avatar key={b.id} bot={b} size={size} />
      ))}
    </span>
  )
}
export function Dialog({ title, children, wide }) {
  const { close, t, toast } = useApp()
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    el.querySelector('[data-autofocus]')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inside">
        <header>
          <h2>{title}</h2>
          <Icon label={t('关闭', 'Close')} icon={X} onClick={close} />
        </header>
        <div className="dialog-body">{children}</div>
        {toast && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </div>
    </dialog>
  )
}
const components = {
  a: ({ children }) => <span className="link">{children}</span>,
  img: ({ alt }) => alt || null,
  table: ({ children }) => (
    <div className="table">
      <table>{children}</table>
    </div>
  )
}
export const Rich = React.memo(({ text }) => (
  <div className="rich">
    <Markdown skipHtml components={components} remarkPlugins={[gfm]}>
      {text}
    </Markdown>
  </div>
))
export function Progress() {
  const { engine, t } = useApp()
  const p = engine.progress
  if (!p) return null
  return (
    <div className="progress">
      <LoaderCircle size={16} className="spin" />
      {p.label === 'model'
        ? t('下载模型', 'Downloading model')
        : t('准备推理引擎', 'Preparing engine')}{' '}
      <progress max="100" value={p.percent} /> {Math.round(p.percent)}%
    </div>
  )
}

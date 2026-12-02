import { useEffect, useId, useRef, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type ButtonHTMLAttributes } from 'react'
import { AlertCircle, X } from 'lucide-react'

export const cx = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(' ')

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cx('min-w-0 rounded-xl border border-line bg-surface shadow-panel', className)}>{children}</div>
)

const variants = {
  primary: 'border-brand bg-brand text-white hover:bg-brand-hover',
  outline: 'border-field bg-surface text-ink hover:bg-tint',
  quiet: 'border-transparent text-brand hover:bg-tint',
}

export const Button = ({ variant = 'primary', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) => (
  <button
    {...props}
    type={type}
    className={cx('inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-65', variants[variant], className)}
  />
)

const control = 'min-h-11 w-full min-w-0 rounded-lg border border-field bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted disabled:bg-tint [color-scheme:light] aria-invalid:border-danger'
export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => <input {...props} className={cx(control, className)} />
export const Select = ({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...props} className={cx(control, 'cursor-pointer', className)} />

export function Field({ id, label, required, hint, error, className, children }: {
  id: string; label: string; required?: boolean; hint?: string; error?: string; className?: string
  children: (attributes: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; required?: boolean }) => ReactNode
}) {
  return (
    <div className={cx('grid min-w-0 content-start gap-1.5', className)}>
      <div className="flex gap-1 text-sm font-semibold">
        <label htmlFor={id}>{label}</label>
        {required && <span aria-hidden="true" className="text-danger">*</span>}
      </div>
      {children({ id, 'aria-describedby': error || hint ? id + '-description' : undefined, 'aria-invalid': error ? true : undefined, required })}
      {(error || hint) && <p id={id + '-description'} className={cx('text-xs', error ? 'font-semibold text-danger' : 'text-muted')}>{error ?? hint}</p>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-ink md:text-[2.25rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted md:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export const Badge = ({ tone = 'neutral', children }: { tone?: 'neutral' | 'active' | 'success' | 'warning'; children: ReactNode }) => (
  <span className={cx('inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
    { neutral: 'bg-tint text-muted', active: 'bg-tint text-brand', success: 'bg-success-bg text-success', warning: 'bg-warning-bg text-warning' }[tone])}>
    {children}
  </span>
)

export function Feedback({ children, kind = 'error', action }: { children: ReactNode; kind?: 'error' | 'note' | 'success'; action?: ReactNode }) {
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cx(
      'flex flex-wrap items-start justify-between gap-3 rounded-lg border border-line px-4 py-3 text-sm',
      { error: 'bg-danger-bg text-danger', note: 'bg-tint text-ink', success: 'bg-success-bg text-success' }[kind],
    )}>
      <div className="max-w-prose">{children}</div>{action}
    </div>
  )
}

export function ErrorSummary({ message, fields, prefix, labels }: {
  message: string; fields: Record<string, string>; prefix: string; labels: Record<string, string>
}) {
  const region = useRef<HTMLDivElement>(null)
  useEffect(() => { if (message) region.current?.focus() }, [message, fields])
  if (!message) return null
  const recognized = Object.entries(fields).filter(([field]) => labels[field])
  return (
    <div ref={region} tabIndex={-1} role="alert" className="rounded-lg border border-danger bg-danger-bg p-4 text-sm text-danger">
      <p className="flex items-center gap-2 font-semibold"><AlertCircle size={17} aria-hidden="true" />{message}</p>
      {recognized.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1">
        {recognized.map(([field, text]) => (
          <li key={field}><a className="underline" href={'#' + prefix + field}>{labels[field]} — {text}</a></li>
        ))}
      </ul>}
    </div>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const modal = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = modal.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return (
    <dialog
      ref={modal}
      aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl rounded-xl border border-line bg-surface text-ink shadow-xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-surface px-5 py-3">
        <h2 id={id} className="text-lg font-bold">{title}</h2>
        <Button variant="quiet" aria-label="Fechar" onClick={onClose}><X size={19} aria-hidden="true" /></Button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}

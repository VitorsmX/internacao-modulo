import { type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type ButtonHTMLAttributes } from 'react'

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cx('rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm', className)}>{children}</div>
)

const variants = {
  default: 'bg-zinc-900 text-white hover:bg-zinc-800',
  primary: 'bg-sky-700 text-white hover:bg-sky-800',
  outline: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
}
export const Button = ({ variant = 'default', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) => (
  <button
    {...p}
    className={cx('inline-flex h-9 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600', variants[variant], className)}
  />
)

const field = 'h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-3 focus:ring-sky-500/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500'
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(field, className)} />
export const Select = ({ options, placeholder, className, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: string[]; placeholder?: string }) => (
  <select {...p} className={cx(field, 'cursor-pointer', className)}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => <option key={o}>{o}</option>)}
  </select>
)
export const Field = ({ label, required, className, children }: { label: string; required?: boolean; className?: string; children: ReactNode }) => (
  <label className={cx('flex flex-col gap-1.5', className)}>
    <span className="text-sm font-medium text-slate-700">{label}{required && <span className="text-red-500"> *</span>}</span>
    {children}
  </label>
)

export const clinicStyle = {
  Cirúrgica: { border: 'border-l-sky-500', badge: 'bg-sky-50 text-sky-700', stroke: '#0ea5e9' },
  Médica: { border: 'border-l-indigo-500', badge: 'bg-indigo-50 text-indigo-700', stroke: '#6366f1' },
  Obstétrica: { border: 'border-l-pink-500', badge: 'bg-pink-50 text-pink-700', stroke: '#ec4899' },
} as const
export type Clinic = keyof typeof clinicStyle
export const clinics = Object.keys(clinicStyle) as Clinic[]

export const Badge = ({ className, children }: { className?: string; children: ReactNode }) => (
  <span className={cx('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium', className)}>{children}</span>
)

export const PageHeader = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div>
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
  </div>
)

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

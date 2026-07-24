import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink md:text-[1.75rem]">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-ink-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-line/80 bg-panel/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md ${className}`}
    >
      {children}
    </div>
  )
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
}) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-brand-deep shadow-sm',
    secondary: 'bg-navy text-white hover:bg-navy-soft',
    ghost: 'bg-white text-ink border border-line hover:bg-surface',
    danger: 'bg-danger text-white hover:opacity-90',
  }[variant]
  return (
    <button
      className={`inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
      {...props}
    />
  )
}

export function Input({
  className = '',
  invalid,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm outline-none transition ${
        invalid
          ? 'border-danger focus:border-danger focus:ring-4 focus:ring-danger/15'
          : 'border-line focus:border-brand focus:ring-4 focus:ring-brand/15'
      } disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-muted ${className}`}
      {...props}
    />
  )
}

export function TextArea({
  className = '',
  invalid,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm outline-none transition ${
        invalid
          ? 'border-danger focus:border-danger focus:ring-4 focus:ring-danger/15'
          : 'border-line focus:border-brand focus:ring-4 focus:ring-brand/15'
      } disabled:cursor-not-allowed disabled:bg-surface ${className}`}
      {...props}
    />
  )
}

export function Select({
  className = '',
  invalid,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm outline-none transition ${
        invalid
          ? 'border-danger focus:border-danger focus:ring-4 focus:ring-danger/15'
          : 'border-line focus:border-brand focus:ring-4 focus:ring-brand/15'
      } disabled:cursor-not-allowed disabled:bg-surface ${className}`}
      {...props}
    >
      {children}
    </select>
  )
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted"
    >
      {children}
    </label>
  )
}

export function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string
  hint?: string
  error?: string | null
  required?: boolean
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <Label>
        {label}
        {required ? (
          <span className="ml-0.5 font-bold text-danger" title="Required" aria-label="required">
            *
          </span>
        ) : null}
      </Label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'brand'
  className?: string
}) {
  const tones = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    ok: 'bg-emerald-50 text-ok border-emerald-200',
    warn: 'bg-amber-50 text-warn border-amber-200',
    danger: 'bg-red-50 text-danger border-red-200',
    brand: 'bg-orange-50 text-brand-deep border-orange-200',
  }[tone]
  return (
    <span className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-semibold capitalize ${tones} ${className}`}>
      {children}
    </span>
  )
}

export function statusTone(status: string): 'neutral' | 'ok' | 'warn' | 'danger' | 'brand' {
  if (['paid', 'ready', 'confirmed', 'completed', 'active', 'trial', 'received', 'approved', 'posted'].includes(status)) return 'ok'
  if (['cancelled', 'void', 'voided', 'rejected', 'no_show', 'suspended', 'archived'].includes(status)) return 'danger'
  if (['qc', 'awaiting_approval', 'estimate_pending', 'partially_paid', 'requested', 'past_due', 'submitted', 'ordered'].includes(status)) return 'warn'
  if (['in_progress', 'checked_in', 'posted', 'draft'].includes(status)) return 'brand'
  return 'neutral'
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="font-display text-lg font-semibold text-ink">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{hint}</p> : null}
    </div>
  )
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-danger" role="alert">
      {message}
    </div>
  )
}

export function SuccessBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-ok" role="status">
      {message}
    </div>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-16 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className={`w-full rounded-2xl border border-line bg-white shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <button type="button" className="rounded-lg px-2 py-1 text-ink-muted hover:bg-surface hover:text-ink" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-line text-[11px] uppercase tracking-[0.06em] text-ink-muted">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-3 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
        checked ? 'bg-brand' : 'bg-slate-300'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
      title={label}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onClose,
  busy,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void | Promise<void>
  onClose: () => void
  busy?: boolean
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
        <p className="mt-2 text-sm text-ink-muted">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="danger" disabled={busy} onClick={() => void onConfirm()}>
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function PaginationBar({
  page,
  lastPage,
  total,
  perPage,
  onPageChange,
  disabled,
}: {
  page: number
  lastPage: number
  total: number
  perPage: number
  onPageChange: (page: number) => void
  disabled?: boolean
}) {
  if (total <= 0 || lastPage <= 1) return null

  const start = (page - 1) * perPage + 1
  const end = Math.min(page * perPage, total)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
      <p className="text-sm text-ink-muted">
        Showing <span className="font-semibold text-ink">{start}</span>–
        <span className="font-semibold text-ink">{end}</span> of{' '}
        <span className="font-semibold text-ink">{total}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-muted">
          Page {page} of {lastPage}
        </span>
        <Button
          type="button"
          variant="ghost"
          className="!px-3 !py-1.5 !text-xs"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="!px-3 !py-1.5 !text-xs"
          disabled={disabled || page >= lastPage}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  )
}

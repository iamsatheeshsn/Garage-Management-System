import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { useApi } from '../../api/useApi'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Panel,
  Select,
  SuccessBanner,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import { mapApiFieldErrors, type FieldErrors } from '../../lib/form'
import { when } from '../../lib/format'

type LocaleOption = { code: string; label: string }

type Payload = {
  grouped: Record<string, string | number | boolean | string[]>
  options: {
    locales: LocaleOption[]
    date_formats: string[]
    time_formats: { value: string; label: string }[]
    week_starts: { value: string; label: string }[]
    currency_displays: { value: string; label: string }[]
    timezones: string[]
  }
  summary: {
    total_keys: number
    customized: number
    default_locale: string
    available_count: number
    date_format: string
    time_format: string
    timezone_display: string
  }
  preview: {
    date: string
    time: string
    datetime: string
    number: string
    currency_example: string
  }
  related: { label: string; to: string; live: boolean }[]
  generated_at?: string
}

type FormState = {
  default_locale: string
  fallback_locale: string
  available_locales: string[]
  date_format: string
  time_format: string
  first_day_of_week: string
  number_decimal: string
  number_thousands: string
  currency_display: string
  timezone_display: string
}

function fromGrouped(g: Record<string, string | number | boolean | string[]>): FormState {
  const available = Array.isArray(g.available_locales) ? g.available_locales.map(String) : ['en']
  return {
    default_locale: String(g.default_locale ?? 'en'),
    fallback_locale: String(g.fallback_locale ?? 'en'),
    available_locales: available,
    date_format: String(g.date_format ?? 'DD/MM/YYYY'),
    time_format: String(g.time_format ?? '24h'),
    first_day_of_week: String(g.first_day_of_week ?? 'monday'),
    number_decimal: String(g.number_decimal ?? '.'),
    number_thousands: String(g.number_thousands ?? ','),
    currency_display: String(g.currency_display ?? 'symbol'),
    timezone_display: String(g.timezone_display ?? 'Asia/Kolkata'),
  }
}

export function PlatformLocalizationSettingsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<Payload['summary'] | null>(null)
  const [options, setOptions] = useState<Payload['options'] | null>(null)
  const [preview, setPreview] = useState<Payload['preview'] | null>(null)
  const [related, setRelated] = useState<Payload['related']>([])
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(fromGrouped({}))
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const apply = useCallback((data: Payload) => {
    setSummary(data.summary)
    setOptions(data.options)
    setPreview(data.preview)
    setRelated(data.related || [])
    setForm(fromGrouped(data.grouped || {}))
    setGeneratedAt(data.generated_at || null)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      apply(await apiRef.current.get<Payload>('/platform/settings/localization'))
      setError(null)
      setFieldErrors({})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load localization settings')
    } finally {
      setLoading(false)
    }
  }, [apply])

  useEffect(() => {
    void load()
  }, [load])

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldErrors((e) => ({ ...e, [key]: '' }))
  }

  function toggleLocale(code: string) {
    setForm((f) => {
      const has = f.available_locales.includes(code)
      if (has && f.available_locales.length === 1) return f
      if (has && (code === f.default_locale || code === f.fallback_locale)) return f
      const available_locales = has
        ? f.available_locales.filter((c) => c !== code)
        : [...f.available_locales, code]
      return { ...f, available_locales }
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const data = await api.put<Payload>('/platform/settings/localization', {
        localization: {
          default_locale: form.default_locale,
          fallback_locale: form.fallback_locale,
          available_locales: form.available_locales,
          date_format: form.date_format,
          time_format: form.time_format,
          first_day_of_week: form.first_day_of_week,
          number_decimal: form.number_decimal,
          number_thousands: form.number_thousands,
          currency_display: form.currency_display,
          timezone_display: form.timezone_display,
        },
      })
      apply(data)
      setSuccess('Localization settings saved.')
      setError(null)
      setFieldErrors({})
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function onReset() {
    setBusy(true)
    setConfirmReset(false)
    try {
      apply(await api.post<Payload>('/platform/settings/localization/reset'))
      setSuccess('Localization settings restored to defaults.')
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Reset failed')
    } finally {
      setBusy(false)
    }
  }

  const defaultLabel =
    options?.locales.find((l) => l.code === summary?.default_locale)?.label || summary?.default_locale || '—'

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Settings</p>
              <Badge tone="neutral">Language & formats</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Localization
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Platform locale defaults — languages, date and time formats, number separators, currency display,
              and calendar week start for the admin experience.
            </p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/settings"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Global settings
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Default language" value={defaultLabel} hint={`Fallback ${summary?.default_locale || 'en'}`} tone="brand" />
        <Kpi label="Enabled locales" value={String(summary?.available_count ?? 0)} hint="Available in UI" tone="ok" />
        <Kpi label="Date format" value={summary?.date_format || '—'} hint={`${summary?.time_format || '24h'} time`} />
        <Kpi label="Display TZ" value={summary?.timezone_display || '—'} hint="Timestamps shown in" tone="warn" />
      </section>

      {related.length > 0 ? (
        <Panel>
          <h2 className="font-display text-lg font-semibold">Related settings</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {related.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-xl border border-line bg-surface/50 px-4 py-3 transition hover:border-brand/40 hover:bg-white"
              >
                <p className="font-semibold text-ink">{item.label}</p>
                <p className="mt-0.5 text-xs text-ink-muted">Open</p>
              </Link>
            ))}
          </div>
        </Panel>
      ) : null}

      <form onSubmit={onSave} className="space-y-4" noValidate>
        <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Languages</h2>
            <p className="mt-1 text-sm text-ink-muted">Choose which locales are enabled and the platform default.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Default locale">
                <Select
                  disabled={busy || loading}
                  value={form.default_locale}
                  onChange={(e) => {
                    const code = e.target.value
                    setForm((f) => ({
                      ...f,
                      default_locale: code,
                      available_locales: f.available_locales.includes(code)
                        ? f.available_locales
                        : [...f.available_locales, code],
                    }))
                  }}
                >
                  {(options?.locales || []).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Fallback locale">
                <Select
                  disabled={busy || loading}
                  value={form.fallback_locale}
                  onChange={(e) => {
                    const code = e.target.value
                    setForm((f) => ({
                      ...f,
                      fallback_locale: code,
                      available_locales: f.available_locales.includes(code)
                        ? f.available_locales
                        : [...f.available_locales, code],
                    }))
                  }}
                >
                  {(options?.locales || []).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Available locales</p>
              <div className="flex flex-wrap gap-2">
                {(options?.locales || []).map((l) => {
                  const on = form.available_locales.includes(l.code)
                  const locked = on && (l.code === form.default_locale || l.code === form.fallback_locale)
                  return (
                    <button
                      key={l.code}
                      type="button"
                      disabled={busy || loading || locked}
                      onClick={() => toggleLocale(l.code)}
                      className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                        on
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-line bg-white text-ink-muted hover:bg-surface'
                      } ${locked ? 'opacity-70' : ''}`}
                    >
                      {l.label}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-xs text-ink-muted">Default and fallback locales stay enabled.</p>
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Live preview</h2>
            <p className="mt-1 text-sm text-ink-muted">How formats look with the saved settings.</p>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-3 rounded-xl border border-line bg-surface/50 px-4 py-3">
                <dt className="text-ink-muted">Date</dt>
                <dd className="font-semibold tabular-nums">{preview?.date || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-xl border border-line bg-surface/50 px-4 py-3">
                <dt className="text-ink-muted">Time</dt>
                <dd className="font-semibold tabular-nums">{preview?.time || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-xl border border-line bg-surface/50 px-4 py-3">
                <dt className="text-ink-muted">Number</dt>
                <dd className="font-semibold tabular-nums">{preview?.number || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-xl border border-line bg-surface/50 px-4 py-3">
                <dt className="text-ink-muted">Currency</dt>
                <dd className="font-semibold tabular-nums">{preview?.currency_example || '—'}</dd>
              </div>
            </dl>
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Date & calendar</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Date format" error={fieldErrors['localization.date_format']}>
                <Select
                  disabled={busy || loading}
                  value={form.date_format}
                  onChange={(e) => setField('date_format', e.target.value)}
                >
                  {(options?.date_formats || []).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Time format">
                <Select
                  disabled={busy || loading}
                  value={form.time_format}
                  onChange={(e) => setField('time_format', e.target.value)}
                >
                  {(options?.time_formats || []).map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="First day of week">
                <Select
                  disabled={busy || loading}
                  value={form.first_day_of_week}
                  onChange={(e) => setField('first_day_of_week', e.target.value)}
                >
                  {(options?.week_starts || []).map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Timezone display">
                <Select
                  disabled={busy || loading}
                  value={form.timezone_display}
                  onChange={(e) => setField('timezone_display', e.target.value)}
                >
                  {(options?.timezones || []).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Numbers & currency</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Decimal separator">
                <Select
                  disabled={busy || loading}
                  value={form.number_decimal}
                  onChange={(e) => setField('number_decimal', e.target.value)}
                >
                  <option value=".">Dot (1.23)</option>
                  <option value=",">Comma (1,23)</option>
                </Select>
              </Field>
              <Field label="Thousands separator">
                <Select
                  disabled={busy || loading}
                  value={form.number_thousands}
                  onChange={(e) => setField('number_thousands', e.target.value)}
                >
                  <option value=",">Comma (1,234)</option>
                  <option value=".">Dot (1.234)</option>
                  <option value=" ">Space (1 234)</option>
                  <option value="">None</option>
                </Select>
              </Field>
              <Field label="Currency display">
                <Select
                  disabled={busy || loading}
                  value={form.currency_display}
                  onChange={(e) => setField('currency_display', e.target.value)}
                >
                  {(options?.currency_displays || []).map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Panel>
        </div>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Save changes</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Preview updates after save. Changes are audited.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" disabled={busy || loading} onClick={() => setConfirmReset(true)}>
                Reset to defaults
              </Button>
              <Button type="submit" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Save localization'}
              </Button>
            </div>
          </div>
        </Panel>
      </form>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void onReset()}
        title="Reset localization settings?"
        message="This restores languages, date/time formats, and number separators to factory defaults."
        confirmLabel="Reset settings"
      />
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint: string
  tone?: 'ok' | 'warn' | 'danger' | 'brand'
}) {
  const bar =
    tone === 'ok'
      ? 'border-l-emerald-500'
      : tone === 'warn'
        ? 'border-l-amber-500'
        : tone === 'danger'
          ? 'border-l-rose-500'
          : tone === 'brand'
            ? 'border-l-brand'
            : 'border-l-line'
  return (
    <div
      className={`rounded-2xl border border-line border-l-4 ${bar} bg-panel px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1.5 font-display text-xl font-bold tracking-tight text-ink truncate" title={value}>
        {value}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

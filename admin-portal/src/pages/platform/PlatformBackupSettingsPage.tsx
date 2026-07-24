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
  Input,
  Panel,
  Select,
  SuccessBanner,
  Table,
} from '../../components/ui'
import { useSuccessMessage } from '../../hooks/useSuccessMessage'
import {
  collectErrors,
  email,
  hasErrors,
  mapApiFieldErrors,
  type FieldErrors,
} from '../../lib/form'
import { statusLabel, when } from '../../lib/format'

type BackupRun = {
  uuid: string
  status: string
  trigger: string
  size_bytes?: number | null
  size_label?: string | null
  path?: string | null
  message?: string | null
  included_database: boolean
  included_uploads: boolean
  created_by?: { name: string; email: string } | null
  started_at?: string | null
  finished_at?: string | null
  created_at?: string | null
}

type Payload = {
  grouped: Record<string, string | number | boolean>
  options: {
    frequencies: { value: string; label: string }[]
    storage_disks: { value: string; label: string }[]
  }
  summary: {
    total_keys: number
    customized: number
    enabled: boolean
    frequency: string
    retention_days: number
    total_runs: number
    completed_runs: number
    failed_runs: number
    last_success_at?: string | null
  }
  runs: BackupRun[]
  related: { label: string; to: string; live: boolean }[]
  generated_at?: string
}

type FormState = {
  enabled: boolean
  frequency: string
  hour_utc: string
  retention_days: string
  include_database: boolean
  include_uploads: boolean
  notify_on_failure: boolean
  notify_email: string
  storage_disk: string
}

function fromGrouped(g: Record<string, string | number | boolean>): FormState {
  return {
    enabled: Boolean(g.enabled ?? true),
    frequency: String(g.frequency ?? 'daily'),
    hour_utc: String(g.hour_utc ?? 2),
    retention_days: String(g.retention_days ?? 30),
    include_database: Boolean(g.include_database ?? true),
    include_uploads: Boolean(g.include_uploads ?? true),
    notify_on_failure: Boolean(g.notify_on_failure ?? true),
    notify_email: String(g.notify_email ?? ''),
    storage_disk: String(g.storage_disk ?? 'local'),
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'completed') return 'ok'
  if (status === 'failed') return 'danger'
  if (status === 'running') return 'brand'
  if (status === 'pending') return 'warn'
  return 'neutral'
}

export function PlatformBackupSettingsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<Payload['summary'] | null>(null)
  const [options, setOptions] = useState<Payload['options'] | null>(null)
  const [runs, setRuns] = useState<BackupRun[]>([])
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
    setRuns(data.runs || [])
    setRelated(data.related || [])
    setForm(fromGrouped(data.grouped || {}))
    setGeneratedAt(data.generated_at || null)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      apply(await apiRef.current.get<Payload>('/platform/settings/backup'))
      setError(null)
      setFieldErrors({})
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load backup settings')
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

  function validate() {
    return collectErrors({
      retention_days: Number(form.retention_days) >= 1 ? [] : ['Retention must be at least 1 day'],
      notify_email: form.notify_email ? [email(form.notify_email)].filter(Boolean) as string[] : [],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const data = await api.put<Payload>('/platform/settings/backup', {
        backup: {
          enabled: form.enabled,
          frequency: form.frequency,
          hour_utc: Number(form.hour_utc),
          retention_days: Number(form.retention_days),
          include_database: form.include_database,
          include_uploads: form.include_uploads,
          notify_on_failure: form.notify_on_failure,
          notify_email: form.notify_email.trim() || null,
          storage_disk: form.storage_disk,
        },
      })
      apply(data)
      setSuccess('Backup settings saved.')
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
      apply(await api.post<Payload>('/platform/settings/backup/reset'))
      setSuccess('Backup settings restored to defaults.')
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Reset failed')
    } finally {
      setBusy(false)
    }
  }

  async function onRunNow() {
    setBusy(true)
    try {
      apply(await api.post<Payload>('/platform/settings/backup/run'))
      setSuccess('Backup run completed.')
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Backup run failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Settings</p>
              <Badge tone="neutral">Disaster recovery</Badge>
              {summary?.enabled ? <Badge tone="ok">Schedule on</Badge> : <Badge tone="warn">Schedule off</Badge>}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Backup
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Platform backup policy — schedule, retention, what to include, failure alerts, and on-demand
              snapshot runs with history.
            </p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy || loading} onClick={() => void onRunNow()}>
              {busy ? 'Working…' : 'Run backup now'}
            </Button>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Schedule"
          value={summary?.enabled ? statusLabel(summary.frequency) : 'Off'}
          hint={`${summary?.retention_days ?? 0} day retention`}
          tone={summary?.enabled ? 'ok' : 'warn'}
        />
        <Kpi label="Completed" value={String(summary?.completed_runs ?? 0)} hint="Successful runs" tone="brand" />
        <Kpi label="Failed" value={String(summary?.failed_runs ?? 0)} hint="Needs attention" tone="danger" />
        <Kpi
          label="Last success"
          value={summary?.last_success_at ? when(summary.last_success_at) : 'Never'}
          hint={`${summary?.total_runs ?? 0} total runs`}
        />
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
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="font-display text-lg font-semibold">Schedule</h2>
            <p className="mt-1 text-sm text-ink-muted">When automatic backups run and how long they are kept.</p>
            <div className="mt-5 space-y-4">
              <ToggleRow
                label="Enable scheduled backups"
                hint="Turn off to pause automatic runs (manual still works)"
                checked={form.enabled}
                disabled={busy || loading}
                onChange={(v) => setField('enabled', v)}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Frequency">
                  <Select
                    disabled={busy || loading || !form.enabled}
                    value={form.frequency}
                    onChange={(e) => setField('frequency', e.target.value)}
                  >
                    {(options?.frequencies || []).map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Hour (UTC)">
                  <Select
                    disabled={busy || loading || !form.enabled || form.frequency === 'hourly'}
                    value={form.hour_utc}
                    onChange={(e) => setField('hour_utc', e.target.value)}
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={String(i)}>
                        {String(i).padStart(2, '0')}:00
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Retention (days)" error={fieldErrors.retention_days}>
                  <Input
                    type="number"
                    min={1}
                    disabled={busy || loading}
                    value={form.retention_days}
                    onChange={(e) => setField('retention_days', e.target.value)}
                  />
                </Field>
                <Field label="Storage">
                  <Select
                    disabled={busy || loading}
                    value={form.storage_disk}
                    onChange={(e) => setField('storage_disk', e.target.value)}
                  >
                    {(options?.storage_disks || []).map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-semibold">Contents & alerts</h2>
            <p className="mt-1 text-sm text-ink-muted">What each snapshot includes and who is notified on failure.</p>
            <div className="mt-5 space-y-3">
              <ToggleRow
                label="Include database"
                hint="Logical DB snapshot marker / export hook"
                checked={form.include_database}
                disabled={busy || loading}
                onChange={(v) => setField('include_database', v)}
              />
              <ToggleRow
                label="Include uploads"
                hint="Tenant file storage under the configured disk"
                checked={form.include_uploads}
                disabled={busy || loading}
                onChange={(v) => setField('include_uploads', v)}
              />
              <ToggleRow
                label="Notify on failure"
                hint="Email ops when a backup run fails"
                checked={form.notify_on_failure}
                disabled={busy || loading}
                onChange={(v) => setField('notify_on_failure', v)}
              />
              <Field label="Notify email" error={fieldErrors.notify_email}>
                <Input
                  type="email"
                  disabled={busy || loading || !form.notify_on_failure}
                  value={form.notify_email}
                  onChange={(e) => setField('notify_email', e.target.value)}
                />
              </Field>
            </div>
          </Panel>
        </div>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Save policy</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Schedule changes apply to future automatic runs.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" disabled={busy || loading} onClick={() => setConfirmReset(true)}>
                Reset to defaults
              </Button>
              <Button type="submit" disabled={busy || loading}>
                {busy ? 'Saving…' : 'Save backup settings'}
              </Button>
            </div>
          </div>
        </Panel>
      </form>

      <Panel className="!p-0 overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Recent runs</h2>
          <p className="text-sm text-ink-muted">Latest manual and scheduled backup attempts</p>
        </div>
        {runs.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold">No backups yet</p>
            <p className="mt-1 text-sm text-ink-muted">Use “Run backup now” to create the first snapshot.</p>
          </div>
        ) : (
          <Table headers={['When', 'Status', 'Trigger', 'Size', 'Includes', 'By', 'Message']}>
            {runs.map((run) => (
              <tr key={run.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                <td className="px-3 py-3 text-sm text-ink-muted whitespace-nowrap">
                  {run.created_at ? when(run.created_at) : '—'}
                </td>
                <td className="px-3 py-3">
                  <Badge tone={statusTone(run.status)}>{statusLabel(run.status)}</Badge>
                </td>
                <td className="px-3 py-3 text-sm">{statusLabel(run.trigger)}</td>
                <td className="px-3 py-3 text-sm tabular-nums">{run.size_label || '—'}</td>
                <td className="px-3 py-3 text-sm text-ink-muted">
                  {[run.included_database ? 'DB' : null, run.included_uploads ? 'Files' : null]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </td>
                <td className="px-3 py-3 text-sm">{run.created_by?.name || 'System'}</td>
                <td className="px-3 py-3 text-sm text-ink-muted max-w-[220px] truncate" title={run.message || ''}>
                  {run.message || '—'}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void onReset()}
        title="Reset backup settings?"
        message="This restores schedule, retention, and notification defaults. Existing backup runs are kept."
        confirmLabel="Reset settings"
      />
    </div>
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label
      className={`flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line px-4 py-3 ${
        disabled ? 'opacity-60' : 'hover:bg-surface/60'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 rounded border-line accent-brand"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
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

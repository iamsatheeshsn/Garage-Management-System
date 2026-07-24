import type { FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { PageMeta } from '../../api/types'
import { useApi } from '../../api/useApi'
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  PaginationBar,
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
  required,
  type FieldErrors,
} from '../../lib/form'
import { statusLabel, when } from '../../lib/format'
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination'

type ProviderRow = {
  uuid: string
  code: string
  name: string
  description?: string | null
  driver: string
  host?: string | null
  port?: number | null
  encryption: string
  username?: string | null
  has_password: boolean
  has_api_key: boolean
  api_domain?: string | null
  from_email: string
  from_name?: string | null
  reply_to?: string | null
  is_default: boolean
  is_active: boolean
  status: string
  last_test_status: string
  last_test_message?: string | null
  last_tested_at?: string | null
  notes?: string | null
}

type ProvidersPayload = {
  summary: {
    total: number
    active: number
    inactive: number
    defaults: number
    tested_ok: number
    tested_failed: number
  }
  drivers: string[]
  providers: ProviderRow[]
  generated_at?: string
}

type TestResult = {
  ok: boolean
  message: string
  provider: ProviderRow
}

const emptyForm = {
  code: '',
  name: '',
  description: '',
  driver: 'smtp',
  host: '',
  port: '587',
  encryption: 'tls',
  username: '',
  password: '',
  api_key: '',
  api_domain: '',
  from_email: '',
  from_name: '',
  reply_to: '',
  is_default: false,
  is_active: true,
  notes: '',
}

function driverLabel(d: string) {
  const map: Record<string, string> = {
    smtp: 'SMTP',
    sendgrid: 'SendGrid',
    mailgun: 'Mailgun',
    ses: 'Amazon SES',
    postmark: 'Postmark',
    resend: 'Resend',
    log: 'Log (dev)',
  }
  return map[d] || d
}

function needsSmtp(driver: string) {
  return driver === 'smtp'
}

function needsApiKey(driver: string) {
  return ['sendgrid', 'mailgun', 'ses', 'postmark', 'resend'].includes(driver)
}

function needsDomain(driver: string) {
  return driver === 'mailgun' || driver === 'ses'
}

function statusTone(row: ProviderRow): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (!row.is_active) return 'neutral'
  if (row.is_default) return 'brand'
  return 'ok'
}

function testTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (status === 'passed') return 'ok'
  if (status === 'failed') return 'danger'
  if (status === 'untested') return 'warn'
  return 'neutral'
}

export function PlatformEmailProvidersPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<ProvidersPayload['summary'] | null>(null)
  const [drivers, setDrivers] = useState<string[]>([])
  const [rows, setRows] = useState<ProviderRow[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [driverFilter, setDriverFilter] = useState('')
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ProviderRow | null>(null)
  const [form, setForm] = useState(emptyForm)

  const [viewing, setViewing] = useState<ProviderRow | null>(null)
  const [pendingToggle, setPendingToggle] = useState<ProviderRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ProviderRow | null>(null)
  const [pendingDefault, setPendingDefault] = useState<ProviderRow | null>(null)

  const [testOpen, setTestOpen] = useState(false)
  const [testing, setTesting] = useState<ProviderRow | null>(null)
  const [testEmail, setTestEmail] = useState('platform@gms.local')
  const [testResult, setTestResult] = useState<TestResult | null>(null)
  const [testErrors, setTestErrors] = useState<FieldErrors>({})

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<ProvidersPayload>('/platform/integrations/email', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(driverFilter ? { driver: driverFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        setSummary(res.data.summary)
        setDrivers(res.data.drivers || [])
        setRows(Array.isArray(res.data.providers) ? res.data.providers : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load email providers')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, driverFilter, q],
  )

  useEffect(() => {
    void load(page, q)
  }, [page, statusFilter, driverFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, driverFilter])

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1)
      void load(1, q)
    }, 350)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const subtitle = useMemo(
    () =>
      'Configure outbound email for platform notifications — SMTP and API providers, default relay, connection checks, and from-address identity.',
    [],
  )

  function openCreate() {
    setEditing(null)
    setForm({ ...emptyForm })
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row: ProviderRow) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      driver: row.driver,
      host: row.host || '',
      port: row.port != null ? String(row.port) : '',
      encryption: row.encryption || 'none',
      username: row.username || '',
      password: '',
      api_key: '',
      api_domain: row.api_domain || '',
      from_email: row.from_email,
      from_name: row.from_name || '',
      reply_to: row.reply_to || '',
      is_default: row.is_default,
      is_active: row.is_active,
      notes: row.notes || '',
    })
    setFieldErrors({})
    setModalOpen(true)
  }

  function validateForm() {
    const errs = collectErrors({
      code: [
        required(form.code, 'Code'),
        !/^[A-Za-z0-9_-]+$/.test(form.code.trim()) ? 'Use letters, numbers, hyphens, or underscores only.' : null,
      ],
      name: [required(form.name, 'Name')],
      from_email: [required(form.from_email, 'From email'), email(form.from_email)],
      reply_to: [form.reply_to ? email(form.reply_to) : null],
      host: [needsSmtp(form.driver) ? required(form.host, 'Host') : null],
      port: [
        needsSmtp(form.driver) && form.port
          ? Number(form.port) < 1 || Number(form.port) > 65535
            ? 'Port must be between 1 and 65535.'
            : null
          : needsSmtp(form.driver)
            ? required(form.port, 'Port')
            : null,
      ],
      api_key: [
        needsApiKey(form.driver) && !editing?.has_api_key && !form.api_key
          ? 'API key is required for this driver.'
          : null,
      ],
      api_domain: [needsDomain(form.driver) ? required(form.api_domain, form.driver === 'ses' ? 'Region' : 'Domain') : null],
    })
    return errs
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault()
    const errs = validateForm()
    setFieldErrors(errs)
    if (hasErrors(errs)) return

    const body: Record<string, unknown> = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      driver: form.driver,
      host: form.host.trim() || null,
      port: form.port ? Number(form.port) : null,
      encryption: form.encryption,
      username: form.username.trim() || null,
      api_domain: form.api_domain.trim() || null,
      from_email: form.from_email.trim(),
      from_name: form.from_name.trim() || null,
      reply_to: form.reply_to.trim() || null,
      is_default: form.is_default,
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    }
    if (form.password) body.password = form.password
    if (form.api_key) body.api_key = form.api_key

    setBusy(true)
    try {
      if (editing) {
        await api.put(`/platform/integrations/email/${editing.uuid}`, body)
        setSuccess(`Provider ${body.code} updated.`)
      } else {
        await api.post('/platform/integrations/email', body)
        setSuccess(`Provider ${body.code} created.`)
      }
      setModalOpen(false)
      await load(editing ? page : 1, q)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Failed to save email provider')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      const updated = await api.post<ProviderRow>(`/platform/integrations/email/${pendingToggle.uuid}/toggle`, {})
      setSuccess(updated.is_active ? `${updated.code} activated.` : `${updated.code} deactivated.`)
      setPendingToggle(null)
      if (viewing?.uuid === pendingToggle.uuid) setViewing(updated)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Toggle failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDefault() {
    if (!pendingDefault) return
    setBusy(true)
    try {
      const updated = await api.post<ProviderRow>(
        `/platform/integrations/email/${pendingDefault.uuid}/set-default`,
        {},
      )
      setSuccess(`${updated.code} set as default email provider.`)
      setPendingDefault(null)
      if (viewing?.uuid === pendingDefault.uuid) setViewing(updated)
      await load(page, q)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Set default failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/platform/integrations/email/${pendingDelete.uuid}`)
      setSuccess(`${pendingDelete.code} deleted.`)
      setPendingDelete(null)
      if (viewing?.uuid === pendingDelete.uuid) setViewing(null)
      await load(1, q)
      setPage(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  function openTest(row: ProviderRow) {
    setTesting(row)
    setTestEmail('platform@gms.local')
    setTestResult(null)
    setTestErrors({})
    setTestOpen(true)
  }

  async function runTest(e: FormEvent) {
    e.preventDefault()
    if (!testing) return
    const errs = collectErrors({
      to_email: [testEmail ? email(testEmail) : null],
    })
    setTestErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const result = await api.post<TestResult>(`/platform/integrations/email/${testing.uuid}/test`, {
        to_email: testEmail || undefined,
      })
      setTestResult(result)
      setRows((prev) => prev.map((r) => (r.uuid === result.provider.uuid ? result.provider : r)))
      if (viewing?.uuid === result.provider.uuid) setViewing(result.provider)
      if (result.ok) {
        setSuccess(`Connection check passed for ${testing.code}.`)
        setError(null)
      } else {
        setError(result.message)
      }
    } catch (err) {
      if (err instanceof ApiError) {
        // 422 from failed test may still include provider payload in some clients — show message
        setTestResult({
          ok: false,
          message: err.message,
          provider: testing,
        })
        setError(err.message)
        await load(page, q)
      } else {
        setError('Connection check failed')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Integrations</p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Email Providers
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/health"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              System health
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page, q)}>
              Refresh
            </Button>
            <Button type="button" onClick={openCreate}>
              Add provider
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active providers" value={String(summary?.active ?? 0)} hint="Ready for outbound mail" tone="ok" />
        <StatCard label="Default relay" value={String(summary?.defaults ?? 0)} hint="Primary platform sender" tone="brand" />
        <StatCard label="Checks passed" value={String(summary?.tested_ok ?? 0)} hint="Last connection OK" />
        <StatCard
          label="Failed / inactive"
          value={String((summary?.tested_failed ?? 0) + (summary?.inactive ?? 0))}
          hint={`${summary?.total ?? 0} configured`}
          tone="danger"
        />
      </section>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold">Provider directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} provider${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-52"
            placeholder="Search code, host, from…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Select className="w-full sm:w-40" value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)}>
            <option value="">All drivers</option>
            {(drivers.length ? drivers : ['smtp', 'sendgrid', 'mailgun', 'ses', 'postmark', 'resend', 'log']).map(
              (d) => (
                <option key={d} value={d}>
                  {driverLabel(d)}
                </option>
              ),
            )}
          </Select>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No email providers yet</p>
            <p className="mt-1 text-sm text-ink-muted">Add an SMTP or API provider for platform notifications.</p>
            <div className="mt-4">
              <Button type="button" onClick={openCreate}>
                Add provider
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Provider', 'Driver / endpoint', 'From', 'Health', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-mono text-sm font-semibold tracking-wide text-ink">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{driverLabel(row.driver)}</p>
                    <p className="text-xs text-ink-muted">
                      {row.driver === 'smtp'
                        ? `${row.host || '—'}:${row.port || '—'}`
                        : row.api_domain || (row.has_api_key ? 'API key set' : 'No API key')}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p>{row.from_email}</p>
                    {row.from_name ? <p className="text-xs text-ink-muted">{row.from_name}</p> : null}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={testTone(row.last_test_status)}>{statusLabel(row.last_test_status)}</Badge>
                    {row.last_tested_at ? (
                      <p className="mt-1 text-[11px] text-ink-muted">{when(row.last_tested_at)}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={statusTone(row)}>{statusLabel(row.status)}</Badge>
                      {row.is_default ? <Badge tone="brand">Default</Badge> : null}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => setViewing(row)}
                      >
                        View
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => openEdit(row)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => openTest(row)}
                      >
                        Test
                      </Button>
                      {!row.is_default && row.is_active ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-2.5 !py-1.5 !text-xs"
                          onClick={() => setPendingDefault(row)}
                        >
                          Set default
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => setPendingToggle(row)}
                      >
                        {row.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => setPendingDelete(row)}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
            <PaginationBar
              page={meta.current_page}
              lastPage={meta.last_page}
              total={meta.total}
              perPage={meta.per_page || DEFAULT_PAGE_SIZE}
              onPageChange={setPage}
              disabled={loading}
            />
          </>
        )}
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.code}` : 'Add email provider'}
        wide
      >
        <form className="space-y-4" onSubmit={submitForm}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" error={fieldErrors.code}>
              <Input
                className="font-mono uppercase"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="SMTP-PRIMARY"
              />
            </Field>
            <Field label="Name" error={fieldErrors.name}>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Primary SMTP"
              />
            </Field>
          </div>
          <Field label="Description" error={fieldErrors.description}>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Where this provider is used"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Driver" error={fieldErrors.driver}>
              <Select value={form.driver} onChange={(e) => setForm((f) => ({ ...f, driver: e.target.value }))}>
                {(drivers.length
                  ? drivers
                  : ['smtp', 'sendgrid', 'mailgun', 'ses', 'postmark', 'resend', 'log']
                ).map((d) => (
                  <option key={d} value={d}>
                    {driverLabel(d)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="From email" error={fieldErrors.from_email}>
              <Input
                type="email"
                value={form.from_email}
                onChange={(e) => setForm((f) => ({ ...f, from_email: e.target.value }))}
                placeholder="noreply@yourdomain.com"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From name" error={fieldErrors.from_name}>
              <Input
                value={form.from_name}
                onChange={(e) => setForm((f) => ({ ...f, from_name: e.target.value }))}
                placeholder="GMS Platform"
              />
            </Field>
            <Field label="Reply-to" error={fieldErrors.reply_to}>
              <Input
                type="email"
                value={form.reply_to}
                onChange={(e) => setForm((f) => ({ ...f, reply_to: e.target.value }))}
                placeholder="support@yourdomain.com"
              />
            </Field>
          </div>

          {needsSmtp(form.driver) ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Host" error={fieldErrors.host}>
                  <Input
                    value={form.host}
                    onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
                    placeholder="smtp.example.com"
                  />
                </Field>
                <Field label="Port" error={fieldErrors.port}>
                  <Input
                    type="number"
                    value={form.port}
                    onChange={(e) => setForm((f) => ({ ...f, port: e.target.value }))}
                  />
                </Field>
                <Field label="Encryption" error={fieldErrors.encryption}>
                  <Select
                    value={form.encryption}
                    onChange={(e) => setForm((f) => ({ ...f, encryption: e.target.value }))}
                  >
                    <option value="tls">TLS</option>
                    <option value="ssl">SSL</option>
                    <option value="none">None</option>
                  </Select>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Username" error={fieldErrors.username}>
                  <Input
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    autoComplete="off"
                  />
                </Field>
                <Field
                  label={editing?.has_password ? 'Password (leave blank to keep)' : 'Password'}
                  error={fieldErrors.password}
                >
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
            </>
          ) : null}

          {needsApiKey(form.driver) ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={editing?.has_api_key ? 'API key (leave blank to keep)' : 'API key'}
                error={fieldErrors.api_key}
              >
                <Input
                  type="password"
                  value={form.api_key}
                  onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
                  autoComplete="new-password"
                />
              </Field>
              {needsDomain(form.driver) ? (
                <Field label={form.driver === 'ses' ? 'Region' : 'Sending domain'} error={fieldErrors.api_domain}>
                  <Input
                    value={form.api_domain}
                    onChange={(e) => setForm((f) => ({ ...f, api_domain: e.target.value }))}
                    placeholder={form.driver === 'ses' ? 'ap-south-1' : 'mg.yourdomain.com'}
                  />
                </Field>
              ) : (
                <div />
              )}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                className="rounded border-line"
              />
              Set as default platform email provider
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="rounded border-line"
              />
              Active
            </label>
          </div>
          <Field label="Notes" error={fieldErrors.notes}>
            <Input
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Internal note"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {editing ? 'Save changes' : 'Create provider'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing ? viewing.code : 'Provider'}>
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(viewing)}>{statusLabel(viewing.status)}</Badge>
              {viewing.is_default ? <Badge tone="brand">Default</Badge> : null}
              <Badge tone={testTone(viewing.last_test_status)}>{statusLabel(viewing.last_test_status)}</Badge>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Driver</dt>
                <dd className="mt-0.5 font-semibold">{driverLabel(viewing.driver)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">From</dt>
                <dd className="mt-0.5">
                  {viewing.from_name ? `${viewing.from_name} · ` : ''}
                  {viewing.from_email}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Last check</dt>
                <dd className="mt-0.5 text-ink-muted">
                  {viewing.last_test_message || 'Not tested yet'}
                  {viewing.last_tested_at ? ` · ${when(viewing.last_tested_at)}` : ''}
                </dd>
              </div>
            </dl>
            {viewing.description ? <p className="text-sm text-ink-muted">{viewing.description}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="ghost" onClick={() => openTest(viewing)}>
                Test connection
              </Button>
              <Button type="button" variant="ghost" onClick={() => openEdit(viewing)}>
                Edit
              </Button>
              <Button type="button" onClick={() => setViewing(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={testOpen} onClose={() => setTestOpen(false)} title={testing ? `Test ${testing.code}` : 'Test'}>
        <form className="space-y-4" onSubmit={runTest}>
          <p className="text-sm text-ink-muted">
            Runs a configuration / reachability check for this provider. Live message delivery is not performed from
            this screen.
          </p>
          <Field label="Optional recipient note" error={testErrors.to_email}>
            <Input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="ops@yourdomain.com"
            />
          </Field>
          {testResult ? (
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <p className="font-semibold">{testResult.ok ? 'Check passed' : 'Check failed'}</p>
              <p className="mt-1">{testResult.message}</p>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setTestOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Testing…' : 'Run check'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate provider?' : 'Activate provider?'}
        message={
          pendingToggle?.is_active
            ? `Deactivate “${pendingToggle?.code || ''}”? It will no longer be used for outbound platform email.`
            : `Activate “${pendingToggle?.code || ''}” for platform email delivery.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onConfirm={() => void confirmToggle()}
        onClose={() => setPendingToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDefault)}
        title="Set as default?"
        message={`Make “${pendingDefault?.code || ''}” the default platform email provider?`}
        confirmLabel="Set default"
        busy={busy}
        onConfirm={() => void confirmDefault()}
        onClose={() => setPendingDefault(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete provider?"
        message={`Permanently remove “${pendingDelete?.code || ''}”. Stored credentials will be deleted.`}
        confirmLabel="Delete"
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  )
}

function StatCard({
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
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

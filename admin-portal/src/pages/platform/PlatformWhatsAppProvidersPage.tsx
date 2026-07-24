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
  phone_number_id?: string | null
  business_account_id?: string | null
  has_api_token: boolean
  has_api_secret: boolean
  display_phone: string
  api_base_url?: string | null
  webhook_verify_token?: string | null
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

const DEFAULT_DRIVERS = ['meta', 'twilio', 'messagebird', 'gupshup', 'dialog360', 'log']

const emptyForm = {
  code: '',
  name: '',
  description: '',
  driver: 'meta',
  phone_number_id: '',
  business_account_id: '',
  api_token: '',
  api_secret: '',
  display_phone: '',
  api_base_url: '',
  webhook_verify_token: '',
  is_default: false,
  is_active: true,
  notes: '',
}

function driverLabel(d: string) {
  const map: Record<string, string> = {
    meta: 'Meta Cloud API',
    twilio: 'Twilio',
    messagebird: 'MessageBird',
    gupshup: 'Gupshup',
    dialog360: '360Dialog',
    log: 'Log (dev)',
  }
  return map[d] || d
}

function needsPhoneNumberId(driver: string) {
  return driver === 'meta'
}

function needsBusinessAccount(driver: string) {
  return driver === 'meta' || driver === 'twilio'
}

function needsApiToken(driver: string) {
  return ['meta', 'messagebird', 'gupshup', 'dialog360'].includes(driver)
}

function needsApiSecret(driver: string) {
  return driver === 'twilio'
}

function businessAccountLabel(driver: string) {
  return driver === 'twilio' ? 'Account SID' : 'WhatsApp Business Account ID'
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

function phoneHint(value: string): string | null {
  const v = value.trim()
  if (!v) return null
  if (!/^\+?[0-9\s()-]{7,20}$/.test(v)) return 'Enter a valid phone number (digits, optional +).'
  return null
}

export function PlatformWhatsAppProvidersPage() {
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
  const [testPhone, setTestPhone] = useState('+919876543210')
  const [testResult, setTestResult] = useState<TestResult | null>(null)
  const [testErrors, setTestErrors] = useState<FieldErrors>({})

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<ProvidersPayload>('/platform/integrations/whatsapp', {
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
        setError(e instanceof ApiError ? e.message : 'Failed to load WhatsApp providers')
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
      'Configure WhatsApp Business messaging — Cloud API and BSP gateways, display numbers, access tokens, default channel, and connection checks.',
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
      phone_number_id: row.phone_number_id || '',
      business_account_id: row.business_account_id || '',
      api_token: '',
      api_secret: '',
      display_phone: row.display_phone,
      api_base_url: row.api_base_url || '',
      webhook_verify_token: row.webhook_verify_token || '',
      is_default: row.is_default,
      is_active: row.is_active,
      notes: row.notes || '',
    })
    setFieldErrors({})
    setModalOpen(true)
  }

  function validateForm() {
    return collectErrors({
      code: [
        required(form.code, 'Code'),
        !/^[A-Za-z0-9_-]+$/.test(form.code.trim()) ? 'Use letters, numbers, hyphens, or underscores only.' : null,
      ],
      name: [required(form.name, 'Name')],
      display_phone: [required(form.display_phone, 'Display phone')],
      phone_number_id: [needsPhoneNumberId(form.driver) ? required(form.phone_number_id, 'Phone Number ID') : null],
      business_account_id: [
        needsBusinessAccount(form.driver)
          ? required(form.business_account_id, businessAccountLabel(form.driver))
          : null,
      ],
      api_token: [
        needsApiToken(form.driver) && !editing?.has_api_token && !form.api_token
          ? 'Access token is required for this driver.'
          : null,
      ],
      api_secret: [
        needsApiSecret(form.driver) && !editing?.has_api_secret && !form.api_secret
          ? 'Auth token is required for Twilio.'
          : null,
      ],
      api_base_url: [
        form.api_base_url.trim() && !/^https?:\/\//i.test(form.api_base_url.trim())
          ? 'API base URL must start with http:// or https://.'
          : null,
      ],
    })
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
      phone_number_id: form.phone_number_id.trim() || null,
      business_account_id: form.business_account_id.trim() || null,
      display_phone: form.display_phone.trim(),
      api_base_url: form.api_base_url.trim() || null,
      webhook_verify_token: form.webhook_verify_token.trim() || null,
      is_default: form.is_default,
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    }
    if (form.api_token) body.api_token = form.api_token
    if (form.api_secret) body.api_secret = form.api_secret

    setBusy(true)
    try {
      if (editing) {
        await api.put(`/platform/integrations/whatsapp/${editing.uuid}`, body)
        setSuccess(`Provider ${body.code} updated.`)
      } else {
        await api.post('/platform/integrations/whatsapp', body)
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
        setError('Failed to save WhatsApp provider')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      const updated = await api.post<ProviderRow>(
        `/platform/integrations/whatsapp/${pendingToggle.uuid}/toggle`,
        {},
      )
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
        `/platform/integrations/whatsapp/${pendingDefault.uuid}/set-default`,
        {},
      )
      setSuccess(`${updated.code} set as default WhatsApp provider.`)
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
      await api.del(`/platform/integrations/whatsapp/${pendingDelete.uuid}`)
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
    setTestPhone('+919876543210')
    setTestResult(null)
    setTestErrors({})
    setTestOpen(true)
  }

  async function runTest(e: FormEvent) {
    e.preventDefault()
    if (!testing) return
    const errs = collectErrors({
      to_phone: [phoneHint(testPhone)],
    })
    setTestErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const result = await api.post<TestResult>(`/platform/integrations/whatsapp/${testing.uuid}/test`, {
        to_phone: testPhone.trim() || undefined,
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

  const driverOptions = drivers.length ? drivers : DEFAULT_DRIVERS

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Integrations</p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              WhatsApp Providers
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/integrations/sms"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              SMS providers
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
        <StatCard label="Active providers" value={String(summary?.active ?? 0)} hint="Ready for WhatsApp send" tone="ok" />
        <StatCard label="Default channel" value={String(summary?.defaults ?? 0)} hint="Primary platform sender" tone="brand" />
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
            placeholder="Search code, phone…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Select className="w-full sm:w-44" value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)}>
            <option value="">All drivers</option>
            {driverOptions.map((d) => (
              <option key={d} value={d}>
                {driverLabel(d)}
              </option>
            ))}
          </Select>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No WhatsApp providers yet</p>
            <p className="mt-1 text-sm text-ink-muted">Add Meta Cloud API or a BSP gateway for business messaging.</p>
            <div className="mt-4">
              <Button type="button" onClick={openCreate}>
                Add provider
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Provider', 'Driver / account', 'Display phone', 'Health', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-mono text-sm font-semibold tracking-wide text-ink">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{driverLabel(row.driver)}</p>
                    <p className="text-xs text-ink-muted">
                      {row.driver === 'meta'
                        ? row.phone_number_id || 'No Phone Number ID'
                        : row.driver === 'twilio'
                          ? row.business_account_id || 'No Account SID'
                          : row.has_api_token
                            ? 'Token set'
                            : row.driver === 'log'
                              ? 'Local log only'
                              : 'No token'}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-sm font-mono">{row.display_phone}</td>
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
        title={editing ? `Edit ${editing.code}` : 'Add WhatsApp provider'}
        wide
      >
        <form className="space-y-4" onSubmit={submitForm}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" error={fieldErrors.code}>
              <Input
                className="font-mono uppercase"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="META-CLOUD"
              />
            </Field>
            <Field label="Name" error={fieldErrors.name}>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Meta Cloud API"
              />
            </Field>
          </div>
          <Field label="Description" error={fieldErrors.description}>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Where this channel is used"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Driver" error={fieldErrors.driver}>
              <Select value={form.driver} onChange={(e) => setForm((f) => ({ ...f, driver: e.target.value }))}>
                {driverOptions.map((d) => (
                  <option key={d} value={d}>
                    {driverLabel(d)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Display phone" error={fieldErrors.display_phone}>
              <Input
                className="font-mono"
                value={form.display_phone}
                onChange={(e) => setForm((f) => ({ ...f, display_phone: e.target.value }))}
                placeholder="+15551234567"
              />
            </Field>
          </div>

          {needsPhoneNumberId(form.driver) ? (
            <Field label="Phone Number ID" error={fieldErrors.phone_number_id}>
              <Input
                className="font-mono"
                value={form.phone_number_id}
                onChange={(e) => setForm((f) => ({ ...f, phone_number_id: e.target.value }))}
                placeholder="100000000000000"
                autoComplete="off"
              />
            </Field>
          ) : null}

          {needsBusinessAccount(form.driver) ? (
            <Field label={businessAccountLabel(form.driver)} error={fieldErrors.business_account_id}>
              <Input
                className="font-mono"
                value={form.business_account_id}
                onChange={(e) => setForm((f) => ({ ...f, business_account_id: e.target.value }))}
                placeholder={form.driver === 'twilio' ? 'ACxxxxxxxx' : '200000000000000'}
                autoComplete="off"
              />
            </Field>
          ) : null}

          {needsApiToken(form.driver) ? (
            <Field
              label={editing?.has_api_token ? 'Access token (leave blank to keep)' : 'Access token'}
              error={fieldErrors.api_token}
            >
              <Input
                type="password"
                value={form.api_token}
                onChange={(e) => setForm((f) => ({ ...f, api_token: e.target.value }))}
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          {needsApiSecret(form.driver) ? (
            <Field
              label={editing?.has_api_secret ? 'Auth token (leave blank to keep)' : 'Auth token'}
              error={fieldErrors.api_secret}
            >
              <Input
                type="password"
                value={form.api_secret}
                onChange={(e) => setForm((f) => ({ ...f, api_secret: e.target.value }))}
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="API base URL (optional)" error={fieldErrors.api_base_url}>
              <Input
                value={form.api_base_url}
                onChange={(e) => setForm((f) => ({ ...f, api_base_url: e.target.value }))}
                placeholder="https://graph.facebook.com/v19.0"
              />
            </Field>
            <Field label="Webhook verify token" error={fieldErrors.webhook_verify_token}>
              <Input
                value={form.webhook_verify_token}
                onChange={(e) => setForm((f) => ({ ...f, webhook_verify_token: e.target.value }))}
                placeholder="Optional verify string"
                autoComplete="off"
              />
            </Field>
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                className="rounded border-line"
              />
              Set as default platform WhatsApp provider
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
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Display phone</dt>
                <dd className="mt-0.5 font-mono">{viewing.display_phone}</dd>
              </div>
              {viewing.phone_number_id ? (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Phone Number ID</dt>
                  <dd className="mt-0.5 font-mono text-xs">{viewing.phone_number_id}</dd>
                </div>
              ) : null}
              {viewing.business_account_id ? (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {viewing.driver === 'twilio' ? 'Account SID' : 'WABA ID'}
                  </dt>
                  <dd className="mt-0.5 font-mono text-xs">{viewing.business_account_id}</dd>
                </div>
              ) : null}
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
            Runs a configuration check for this WhatsApp channel. Live message delivery is not performed from this
            screen.
          </p>
          <Field label="Optional recipient phone" error={testErrors.to_phone}>
            <Input
              className="font-mono"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="+919876543210"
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
            ? `Deactivate “${pendingToggle?.code || ''}”? It will no longer be used for outbound WhatsApp.`
            : `Activate “${pendingToggle?.code || ''}” for platform WhatsApp messaging.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onConfirm={() => void confirmToggle()}
        onClose={() => setPendingToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDefault)}
        title="Set as default?"
        message={`Make “${pendingDefault?.code || ''}” the default platform WhatsApp provider?`}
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

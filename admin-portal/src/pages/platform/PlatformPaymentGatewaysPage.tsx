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

type GatewayRow = {
  uuid: string
  code: string
  name: string
  description?: string | null
  driver: string
  mode: string
  merchant_id?: string | null
  public_key?: string | null
  has_api_key: boolean
  has_api_secret: boolean
  has_webhook_secret: boolean
  currency_code: string
  statement_descriptor?: string | null
  api_base_url?: string | null
  is_default: boolean
  is_active: boolean
  status: string
  last_test_status: string
  last_test_message?: string | null
  last_tested_at?: string | null
  notes?: string | null
}

type GatewaysPayload = {
  summary: {
    total: number
    active: number
    inactive: number
    defaults: number
    live: number
    tested_ok: number
    tested_failed: number
  }
  drivers: string[]
  modes: string[]
  gateways: GatewayRow[]
  generated_at?: string
}

type TestResult = {
  ok: boolean
  message: string
  gateway: GatewayRow
}

const DEFAULT_DRIVERS = ['razorpay', 'stripe', 'paypal', 'payu', 'cashfree', 'phonepe', 'manual', 'log']

const emptyForm = {
  code: '',
  name: '',
  description: '',
  driver: 'razorpay',
  mode: 'test',
  merchant_id: '',
  public_key: '',
  api_key: '',
  api_secret: '',
  webhook_secret: '',
  currency_code: 'INR',
  statement_descriptor: '',
  api_base_url: '',
  is_default: false,
  is_active: true,
  notes: '',
}

function driverLabel(d: string) {
  const map: Record<string, string> = {
    razorpay: 'Razorpay',
    stripe: 'Stripe',
    paypal: 'PayPal',
    payu: 'PayU',
    cashfree: 'Cashfree',
    phonepe: 'PhonePe',
    manual: 'Manual / offline',
    log: 'Log (dev)',
  }
  return map[d] || d
}

function needsCredentials(driver: string) {
  return !['manual', 'log'].includes(driver)
}

function needsPublicKey(driver: string) {
  return driver === 'stripe' || driver === 'razorpay'
}

function needsApiKey(driver: string) {
  return ['razorpay', 'paypal', 'payu', 'cashfree', 'phonepe'].includes(driver)
}

function needsApiSecret(driver: string) {
  return needsCredentials(driver)
}

function apiKeyLabel(driver: string) {
  if (driver === 'paypal') return 'Client ID'
  if (driver === 'razorpay') return 'Key ID'
  return 'API key / merchant key'
}

function statusTone(row: GatewayRow): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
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

export function PlatformPaymentGatewaysPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { success, setSuccess } = useSuccessMessage()

  const [summary, setSummary] = useState<GatewaysPayload['summary'] | null>(null)
  const [drivers, setDrivers] = useState<string[]>([])
  const [rows, setRows] = useState<GatewayRow[]>([])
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
  const [modeFilter, setModeFilter] = useState('')
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<GatewayRow | null>(null)
  const [form, setForm] = useState(emptyForm)

  const [viewing, setViewing] = useState<GatewayRow | null>(null)
  const [pendingToggle, setPendingToggle] = useState<GatewayRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<GatewayRow | null>(null)
  const [pendingDefault, setPendingDefault] = useState<GatewayRow | null>(null)

  const [testOpen, setTestOpen] = useState(false)
  const [testing, setTesting] = useState<GatewayRow | null>(null)
  const [testAmount, setTestAmount] = useState('1.00')
  const [testResult, setTestResult] = useState<TestResult | null>(null)
  const [testErrors, setTestErrors] = useState<FieldErrors>({})

  const load = useCallback(
    async (pageNum = page, search = q) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<GatewaysPayload>('/platform/integrations/payments', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(driverFilter ? { driver: driverFilter } : {}),
          ...(modeFilter ? { mode: modeFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        setSummary(res.data.summary)
        setDrivers(res.data.drivers || [])
        setRows(Array.isArray(res.data.gateways) ? res.data.gateways : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setGeneratedAt(res.data.generated_at || null)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load payment gateways')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, driverFilter, modeFilter, q],
  )

  useEffect(() => {
    void load(page, q)
  }, [page, statusFilter, driverFilter, modeFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, driverFilter, modeFilter])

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
      'Configure SaaS billing payment gateways — API keys, test/live mode, settlement currency, default processor, and connection checks.',
    [],
  )

  function openCreate() {
    setEditing(null)
    setForm({ ...emptyForm })
    setFieldErrors({})
    setModalOpen(true)
  }

  function openEdit(row: GatewayRow) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      description: row.description || '',
      driver: row.driver,
      mode: row.mode || 'test',
      merchant_id: row.merchant_id || '',
      public_key: row.public_key || '',
      api_key: '',
      api_secret: '',
      webhook_secret: '',
      currency_code: row.currency_code || 'INR',
      statement_descriptor: row.statement_descriptor || '',
      api_base_url: row.api_base_url || '',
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
      currency_code: [
        required(form.currency_code, 'Currency'),
        !/^[A-Za-z]{3}$/.test(form.currency_code.trim()) ? 'Use a 3-letter ISO currency code.' : null,
      ],
      public_key: [
        needsPublicKey(form.driver) && !form.public_key.trim() && !(editing?.public_key)
          ? 'Publishable / public key is required.'
          : null,
      ],
      api_key: [
        needsApiKey(form.driver) && !editing?.has_api_key && !form.api_key && !form.public_key.trim()
          ? `${apiKeyLabel(form.driver)} is required.`
          : null,
      ],
      api_secret: [
        needsApiSecret(form.driver) && !editing?.has_api_secret && !form.api_secret
          ? 'Secret key is required for this driver.'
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
      mode: form.mode,
      merchant_id: form.merchant_id.trim() || null,
      public_key: form.public_key.trim() || null,
      currency_code: form.currency_code.trim().toUpperCase(),
      statement_descriptor: form.statement_descriptor.trim() || null,
      api_base_url: form.api_base_url.trim() || null,
      is_default: form.is_default,
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    }
    if (form.api_key) body.api_key = form.api_key
    if (form.api_secret) body.api_secret = form.api_secret
    if (form.webhook_secret) body.webhook_secret = form.webhook_secret

    setBusy(true)
    try {
      if (editing) {
        await api.put(`/platform/integrations/payments/${editing.uuid}`, body)
        setSuccess(`Gateway ${body.code} updated.`)
      } else {
        await api.post('/platform/integrations/payments', body)
        setSuccess(`Gateway ${body.code} created.`)
      }
      setModalOpen(false)
      await load(editing ? page : 1, q)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err))
        setError(err.message)
      } else {
        setError('Failed to save payment gateway')
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!pendingToggle) return
    setBusy(true)
    try {
      const updated = await api.post<GatewayRow>(
        `/platform/integrations/payments/${pendingToggle.uuid}/toggle`,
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
      const updated = await api.post<GatewayRow>(
        `/platform/integrations/payments/${pendingDefault.uuid}/set-default`,
        {},
      )
      setSuccess(`${updated.code} set as default payment gateway.`)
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
      await api.del(`/platform/integrations/payments/${pendingDelete.uuid}`)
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

  function openTest(row: GatewayRow) {
    setTesting(row)
    setTestAmount('1.00')
    setTestResult(null)
    setTestErrors({})
    setTestOpen(true)
  }

  async function runTest(e: FormEvent) {
    e.preventDefault()
    if (!testing) return
    const amountNum = testAmount.trim() ? Number(testAmount) : undefined
    const errs = collectErrors({
      amount: [
        testAmount.trim() && (Number.isNaN(amountNum!) || amountNum! <= 0)
          ? 'Enter a valid amount greater than zero.'
          : null,
      ],
    })
    setTestErrors(errs)
    if (hasErrors(errs)) return

    setBusy(true)
    try {
      const result = await api.post<TestResult>(`/platform/integrations/payments/${testing.uuid}/test`, {
        amount: amountNum,
      })
      setTestResult(result)
      setRows((prev) => prev.map((r) => (r.uuid === result.gateway.uuid ? result.gateway : r)))
      if (viewing?.uuid === result.gateway.uuid) setViewing(result.gateway)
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
          gateway: testing,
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
              Payment Gateways
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{subtitle}</p>
            {generatedAt ? <p className="mt-2 text-xs text-ink-muted">Updated {when(generatedAt)}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/platform/billing/payments"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Billing payments
            </Link>
            <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(page, q)}>
              Refresh
            </Button>
            <Button type="button" onClick={openCreate}>
              Add gateway
            </Button>
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active gateways" value={String(summary?.active ?? 0)} hint="Ready to collect payments" tone="ok" />
        <StatCard label="Default processor" value={String(summary?.defaults ?? 0)} hint="Primary checkout path" tone="brand" />
        <StatCard label="Live mode" value={String(summary?.live ?? 0)} hint="Production credentials" tone="warn" />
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
            <h2 className="font-display text-lg font-semibold">Gateway directory</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} gateway${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <Input
            className="w-full sm:w-48"
            placeholder="Search code, merchant…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select className="w-full sm:w-32" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Select className="w-full sm:w-28" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
            <option value="">All modes</option>
            <option value="test">Test</option>
            <option value="live">Live</option>
          </Select>
          <Select className="w-full sm:w-36" value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)}>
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
            <p className="font-display text-lg font-semibold text-ink">No payment gateways yet</p>
            <p className="mt-1 text-sm text-ink-muted">Add Razorpay, Stripe, or another processor for SaaS checkout.</p>
            <div className="mt-4">
              <Button type="button" onClick={openCreate}>
                Add gateway
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Table headers={['Gateway', 'Driver / mode', 'Currency', 'Health', 'Status', 'Actions']}>
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-mono text-sm font-semibold tracking-wide text-ink">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold">{driverLabel(row.driver)}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge tone={row.mode === 'live' ? 'danger' : 'warn'}>{statusLabel(row.mode)}</Badge>
                      {row.has_api_secret || row.has_api_key || row.public_key ? (
                        <span className="text-[11px] text-ink-muted">Credentials set</span>
                      ) : row.driver === 'manual' || row.driver === 'log' ? (
                        <span className="text-[11px] text-ink-muted">No remote API</span>
                      ) : (
                        <span className="text-[11px] text-ink-muted">Missing credentials</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm font-mono font-semibold">{row.currency_code}</td>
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
        title={editing ? `Edit ${editing.code}` : 'Add payment gateway'}
        wide
      >
        <form className="space-y-4" onSubmit={submitForm}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" error={fieldErrors.code}>
              <Input
                className="font-mono uppercase"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="RAZORPAY-TEST"
              />
            </Field>
            <Field label="Name" error={fieldErrors.name}>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Razorpay Test"
              />
            </Field>
          </div>
          <Field label="Description" error={fieldErrors.description}>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Where this gateway is used"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Driver" error={fieldErrors.driver}>
              <Select value={form.driver} onChange={(e) => setForm((f) => ({ ...f, driver: e.target.value }))}>
                {driverOptions.map((d) => (
                  <option key={d} value={d}>
                    {driverLabel(d)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mode" error={fieldErrors.mode}>
              <Select value={form.mode} onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}>
                <option value="test">Test</option>
                <option value="live">Live</option>
              </Select>
            </Field>
            <Field label="Currency" error={fieldErrors.currency_code}>
              <Input
                className="font-mono uppercase"
                value={form.currency_code}
                onChange={(e) => setForm((f) => ({ ...f, currency_code: e.target.value.toUpperCase() }))}
                maxLength={3}
                placeholder="INR"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Merchant ID (optional)" error={fieldErrors.merchant_id}>
              <Input
                className="font-mono"
                value={form.merchant_id}
                onChange={(e) => setForm((f) => ({ ...f, merchant_id: e.target.value }))}
                autoComplete="off"
              />
            </Field>
            <Field label="Statement descriptor" error={fieldErrors.statement_descriptor}>
              <Input
                value={form.statement_descriptor}
                onChange={(e) => setForm((f) => ({ ...f, statement_descriptor: e.target.value }))}
                maxLength={22}
                placeholder="GMS SAAS"
              />
            </Field>
          </div>

          {needsPublicKey(form.driver) ? (
            <Field label="Publishable / public key" error={fieldErrors.public_key}>
              <Input
                className="font-mono"
                value={form.public_key}
                onChange={(e) => setForm((f) => ({ ...f, public_key: e.target.value }))}
                placeholder={form.driver === 'stripe' ? 'pk_test_…' : 'rzp_test_…'}
                autoComplete="off"
              />
            </Field>
          ) : null}

          {needsApiKey(form.driver) ? (
            <Field
              label={editing?.has_api_key ? `${apiKeyLabel(form.driver)} (leave blank to keep)` : apiKeyLabel(form.driver)}
              error={fieldErrors.api_key}
            >
              <Input
                type="password"
                value={form.api_key}
                onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          {needsApiSecret(form.driver) ? (
            <Field
              label={editing?.has_api_secret ? 'Secret key (leave blank to keep)' : 'Secret key'}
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

          {needsCredentials(form.driver) ? (
            <Field
              label={editing?.has_webhook_secret ? 'Webhook secret (leave blank to keep)' : 'Webhook secret (optional)'}
              error={fieldErrors.webhook_secret}
            >
              <Input
                type="password"
                value={form.webhook_secret}
                onChange={(e) => setForm((f) => ({ ...f, webhook_secret: e.target.value }))}
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          <Field label="API base URL (optional)" error={fieldErrors.api_base_url}>
            <Input
              value={form.api_base_url}
              onChange={(e) => setForm((f) => ({ ...f, api_base_url: e.target.value }))}
              placeholder="https://api.razorpay.com/v1"
            />
          </Field>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                className="rounded border-line"
              />
              Set as default platform payment gateway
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
              {editing ? 'Save changes' : 'Create gateway'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing ? viewing.code : 'Gateway'}>
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(viewing)}>{statusLabel(viewing.status)}</Badge>
              {viewing.is_default ? <Badge tone="brand">Default</Badge> : null}
              <Badge tone={viewing.mode === 'live' ? 'danger' : 'warn'}>{statusLabel(viewing.mode)}</Badge>
              <Badge tone={testTone(viewing.last_test_status)}>{statusLabel(viewing.last_test_status)}</Badge>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Driver</dt>
                <dd className="mt-0.5 font-semibold">{driverLabel(viewing.driver)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Currency</dt>
                <dd className="mt-0.5 font-mono font-semibold">{viewing.currency_code}</dd>
              </div>
              {viewing.public_key ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Public key</dt>
                  <dd className="mt-0.5 font-mono text-xs break-all">{viewing.public_key}</dd>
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
            Runs a configuration check for this gateway. No live charge or refund is created from this screen.
          </p>
          <Field label="Optional sample amount" error={testErrors.amount}>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={testAmount}
              onChange={(e) => setTestAmount(e.target.value)}
              placeholder="1.00"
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
        title={pendingToggle?.is_active ? 'Deactivate gateway?' : 'Activate gateway?'}
        message={
          pendingToggle?.is_active
            ? `Deactivate “${pendingToggle?.code || ''}”? It will no longer be used for SaaS checkout.`
            : `Activate “${pendingToggle?.code || ''}” for platform payment collection.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        busy={busy}
        onConfirm={() => void confirmToggle()}
        onClose={() => setPendingToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDefault)}
        title="Set as default?"
        message={`Make “${pendingDefault?.code || ''}” the default platform payment gateway?`}
        confirmLabel="Set default"
        busy={busy}
        onConfirm={() => void confirmDefault()}
        onClose={() => setPendingDefault(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete gateway?"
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

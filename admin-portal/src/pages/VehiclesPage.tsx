import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { Customer, PageMeta, Vehicle } from '../api/types'
import { useApi } from '../api/useApi'
import { useAuth } from '../auth/AuthContext'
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
  TextArea,
} from '../components/ui'
import { useSuccessMessage } from '../hooks/useSuccessMessage'
import { collectErrors, hasErrors, mapApiFieldErrors, required, type FieldErrors } from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  customer_uuid: string
  plate_no: string
  vin: string
  make: string
  model: string
  year: string
  color: string
  fuel_type: string
  odometer_unit: 'km' | 'mi'
  last_odometer: string
  notes: string
}

const emptyForm = (): FormState => ({
  customer_uuid: '',
  plate_no: '',
  vin: '',
  make: '',
  model: '',
  year: '',
  color: '',
  fuel_type: '',
  odometer_unit: 'km',
  last_odometer: '',
  notes: '',
})

const FUEL_TYPES = [
  { value: '', label: 'Any / unspecified' },
  { value: 'petrol', label: 'Petrol' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'cng', label: 'CNG' },
  { value: 'electric', label: 'Electric' },
  { value: 'hybrid', label: 'Hybrid' },
]

function fuelLabel(value?: string | null): string {
  if (!value) return '—'
  const found = FUEL_TYPES.find((f) => f.value === value)
  return found?.label || value
}

export function VehiclesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('vehicles.write')
  const canCustomers = hasPermission('customers.read')
  const { success, setSuccess } = useSuccessMessage()
  const [searchParams, setSearchParams] = useSearchParams()

  const [rows, setRows] = useState<Vehicle[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [summary, setSummary] = useState({ total: 0, with_vin: 0, makes: 0, owners: 0 })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [customerFilter, setCustomerFilter] = useState(searchParams.get('customer') || '')
  const [fuelFilter, setFuelFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Vehicle | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [pendingDelete, setPendingDelete] = useState<Vehicle | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Customer[]>('/staff/customers', { per_page: 100 })
        setCustomers(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional for filters */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Vehicle[]>('/staff/vehicles', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(customerFilter ? { customer_uuid: customerFilter } : {}),
          ...(fuelFilter ? { fuel_type: fuelFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          with_vin: res.meta.summary?.with_vin ?? 0,
          makes: res.meta.summary?.makes ?? 0,
          owners: res.meta.summary?.owners ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load vehicles')
      } finally {
        setLoading(false)
      }
    },
    [page, customerFilter, fuelFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, customerFilter, fuelFilter])

  useEffect(() => {
    setPage(1)
  }, [customerFilter, fuelFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function onCustomerFilter(uuid: string) {
    setCustomerFilter(uuid)
    if (uuid) setSearchParams({ customer: uuid })
    else setSearchParams({})
  }

  function openCreate() {
    setEditing(null)
    setForm({
      ...emptyForm(),
      customer_uuid: customerFilter || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(v: Vehicle) {
    setEditing(v)
    setForm({
      customer_uuid: v.customer?.uuid || '',
      plate_no: v.plate_no,
      vin: v.vin || '',
      make: v.make || '',
      model: v.model || '',
      year: v.year ? String(v.year) : '',
      color: v.color || '',
      fuel_type: v.fuel_type || '',
      odometer_unit: v.odometer_unit === 'mi' ? 'mi' : 'km',
      last_odometer: v.last_odometer != null ? String(v.last_odometer) : '',
      notes: v.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      customer_uuid: [required(form.customer_uuid, 'Customer')],
      plate_no: [required(form.plate_no, 'Plate number')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const payload = {
      customer_uuid: form.customer_uuid,
      plate_no: form.plate_no.trim().toUpperCase(),
      vin: form.vin.trim() || null,
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year: form.year ? Number(form.year) : null,
      color: form.color.trim() || null,
      fuel_type: form.fuel_type || null,
      odometer_unit: form.odometer_unit,
      last_odometer: form.last_odometer !== '' ? Number(form.last_odometer) : null,
      notes: form.notes.trim() || null,
    }
    try {
      if (editing) await api.put(`/staff/vehicles/${editing.uuid}`, payload)
      else await api.post('/staff/vehicles', payload)
      setOpen(false)
      setEditing(null)
      setForm(emptyForm())
      setFieldErrors({})
      setSuccess(editing ? 'Vehicle updated successfully.' : 'Vehicle registered successfully.')
      await load(editing ? page : 1)
      if (!editing) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setBusy(true)
    try {
      await api.del(`/staff/vehicles/${pendingDelete.uuid}`)
      setPendingDelete(null)
      setSuccess('Vehicle deleted successfully.')
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  function resetFilters() {
    setCustomerFilter('')
    setFuelFilter('')
    setQDraft('')
    setQ('')
    setPage(1)
    setSearchParams({})
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Vehicles</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Register</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Vehicles
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Plates and ownership linked to customers — register units for appointments, job cards, and service
              history.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canCustomers ? (
              <Link
                to="/customers"
                className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
              >
                Customers
              </Link>
            ) : null}
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate} disabled={customers.length === 0}>
                New vehicle
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total vehicles" value={String(summary.total)} hint="Registered on this garage" />
        <Kpi label="With VIN" value={String(summary.with_vin)} hint="Chassis ID on file" tone="ok" />
        <Kpi label="Makes" value={String(summary.makes)} hint="Distinct brands" />
        <Kpi label="Owners" value={String(summary.owners)} hint="Linked customers" tone="warn" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Owner
            </label>
            <Select className="w-56" value={customerFilter} onChange={(e) => onCustomerFilter(e.target.value)}>
              <option value="">All customers</option>
              {customers.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.display_name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Fuel
            </label>
            <Select className="w-40" value={fuelFilter} onChange={(e) => setFuelFilter(e.target.value)}>
              <option value="">All fuels</option>
              {FUEL_TYPES.filter((f) => f.value).map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Search
            </label>
            <Input
              className="w-64"
              placeholder="Plate, VIN, make, model, owner…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button type="button" variant="ghost" disabled={loading} onClick={() => void load(1)}>
            Apply
          </Button>
          <Button type="button" variant="ghost" onClick={resetFilters}>
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Vehicle register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} vehicle${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canWrite ? (
            <p className="text-xs text-ink-muted">You need vehicles.write to register or edit vehicles.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No vehicles found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || customerFilter || fuelFilter
                ? 'Try adjusting filters, or reset to see all vehicles.'
                : canWrite
                  ? 'Register the first plate and link it to a customer to start booking jobs.'
                  : 'Ask reception to register vehicles for this garage.'}
            </p>
            {canWrite && !q && !customerFilter && !fuelFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate} disabled={customers.length === 0}>
                New vehicle
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Plate', 'Vehicle', 'Owner', 'Fuel / Odo', '']}>
              {rows.map((v) => (
                <tr key={v.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3">
                    <p className="font-mono text-sm font-semibold tracking-wide">{v.plate_no}</p>
                    {v.vin ? <p className="text-[11px] text-ink-muted">VIN · {v.vin}</p> : null}
                  </td>
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold text-ink">
                      {[v.make, v.model].filter(Boolean).join(' ') || '—'}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {[v.year, v.color].filter(Boolean).join(' · ') || 'No year / color'}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    {v.customer ? (
                      canCustomers ? (
                        <Link
                          to={`/customers/history?customer=${v.customer.uuid}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          {v.customer.display_name}
                        </Link>
                      ) : (
                        <span className="font-semibold">{v.customer.display_name}</span>
                      )
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    <p>{fuelLabel(v.fuel_type)}</p>
                    <p className="text-[11px]">
                      {v.last_odometer != null
                        ? `${Number(v.last_odometer).toLocaleString()} ${v.odometer_unit || 'km'}`
                        : 'Odo —'}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Link
                        to={`/vehicles/history?vehicle=${v.uuid}`}
                        className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
                      >
                        History
                      </Link>
                      <Link
                        to={`/vehicles/documents?vehicle=${v.uuid}`}
                        className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
                      >
                        Docs
                      </Link>
                      {canWrite ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(v)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDelete(v)}
                          >
                            Delete
                          </Button>
                        </>
                      ) : null}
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
        open={open}
        title={editing ? 'Edit vehicle' : 'New vehicle'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Owner (customer)" required error={fieldErrors.customer_uuid}>
              <Select
                disabled={busy}
                invalid={Boolean(fieldErrors.customer_uuid)}
                value={form.customer_uuid}
                onChange={(e) => setForm({ ...form, customer_uuid: e.target.value })}
              >
                <option value="">Select customer…</option>
                {customers.map((c) => (
                  <option key={c.uuid} value={c.uuid}>
                    {c.display_name}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Plate number" required error={fieldErrors.plate_no} hint="Unique per garage">
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.plate_no)}
                value={form.plate_no}
                onChange={(e) => setForm({ ...form, plate_no: e.target.value.toUpperCase() })}
                placeholder="MH12AB1234"
              />
            </Field>
            <Field label="VIN">
              <Input
                disabled={busy}
                value={form.vin}
                onChange={(e) => setForm({ ...form, vin: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Year">
              <Input
                type="number"
                disabled={busy}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                placeholder="2022"
              />
            </Field>
            <Field label="Make">
              <Input
                disabled={busy}
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
                placeholder="Toyota"
              />
            </Field>
            <Field label="Model">
              <Input
                disabled={busy}
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Innova"
              />
            </Field>
            <Field label="Color">
              <Input
                disabled={busy}
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
              />
            </Field>
            <Field label="Fuel type">
              <Select
                disabled={busy}
                value={form.fuel_type}
                onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}
              >
                {FUEL_TYPES.map((f) => (
                  <option key={f.value || 'any'} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Odometer">
              <Input
                type="number"
                disabled={busy}
                value={form.last_odometer}
                onChange={(e) => setForm({ ...form, last_odometer: e.target.value })}
                placeholder="45200"
              />
            </Field>
            <Field label="Odometer unit">
              <Select
                disabled={busy}
                value={form.odometer_unit}
                onChange={(e) =>
                  setForm({ ...form, odometer_unit: e.target.value === 'mi' ? 'mi' : 'km' })
                }
              >
                <option value="km">Kilometers</option>
                <option value="mi">Miles</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes">
            <TextArea
              rows={3}
              disabled={busy}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Fitment notes, warranty, key tags…"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Register vehicle'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete vehicle?"
        message={
          pendingDelete
            ? `Remove “${pendingDelete.plate_no}” from the register? Historical work orders stay for audit.`
            : ''
        }
        confirmLabel="Delete"
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint: string
  tone?: 'neutral' | 'ok' | 'warn'
}) {
  const ring =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white'
        : 'border-line bg-panel'
  return (
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${ring}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

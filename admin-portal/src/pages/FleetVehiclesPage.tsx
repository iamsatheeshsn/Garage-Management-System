import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { FleetAccount, PageMeta, Vehicle } from '../api/types'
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
import { statusLabel } from '../lib/format'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type FormState = {
  fleet_account_uuid: string
  plate_no: string
  vin: string
  make: string
  model: string
  year: string
  color: string
  fuel_type: string
  odometer_unit: 'km' | 'mi'
  last_odometer: string
  fleet_unit_code: string
  fleet_status: string
  assigned_driver: string
  notes: string
}

const FLEET_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'in_workshop', label: 'In workshop' },
  { value: 'retired', label: 'Retired' },
]

const FUEL_TYPES = [
  { value: '', label: 'Any / unspecified' },
  { value: 'petrol', label: 'Petrol' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'cng', label: 'CNG' },
  { value: 'electric', label: 'Electric' },
  { value: 'hybrid', label: 'Hybrid' },
]

function emptyForm(): FormState {
  return {
    fleet_account_uuid: '',
    plate_no: '',
    vin: '',
    make: '',
    model: '',
    year: '',
    color: '',
    fuel_type: '',
    odometer_unit: 'km',
    last_odometer: '',
    fleet_unit_code: '',
    fleet_status: 'active',
    assigned_driver: '',
    notes: '',
  }
}

function fuelLabel(value?: string | null): string {
  if (!value) return '—'
  return FUEL_TYPES.find((f) => f.value === value)?.label || value
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'in_workshop') return 'warn'
  if (status === 'retired') return 'danger'
  if (status === 'inactive') return 'neutral'
  return 'neutral'
}

export function FleetVehiclesPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canRead = hasPermission('vehicles.read')
  const canWrite = hasPermission('vehicles.write')
  const { success, setSuccess } = useSuccessMessage()

  const [rows, setRows] = useState<Vehicle[]>([])
  const [accounts, setAccounts] = useState<FleetAccount[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    in_workshop: 0,
    retired: 0,
    with_vin: 0,
    makes: 0,
    accounts: 0,
  })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [fuelFilter, setFuelFilter] = useState('')
  const [accountFilter, setAccountFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Vehicle | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Vehicle | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    if (!canRead) return
    void (async () => {
      try {
        const res = await apiRef.current.getPage<FleetAccount[]>('/staff/fleet/customers', {
          page: 1,
          per_page: 100,
        })
        setAccounts(Array.isArray(res.data) ? res.data : [])
      } catch {
        setAccounts([])
      }
    })()
  }, [canRead])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<Vehicle[]>('/staff/fleet/vehicles', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { fleet_status: statusFilter } : {}),
          ...(fuelFilter ? { fuel_type: fuelFilter } : {}),
          ...(accountFilter ? { fleet_account_uuid: accountFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          active: res.meta.summary?.active ?? 0,
          inactive: res.meta.summary?.inactive ?? 0,
          in_workshop: res.meta.summary?.in_workshop ?? 0,
          retired: res.meta.summary?.retired ?? 0,
          with_vin: res.meta.summary?.with_vin ?? 0,
          makes: res.meta.summary?.makes ?? 0,
          accounts: res.meta.summary?.accounts ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load fleet vehicles')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, fuelFilter, accountFilter, q],
  )

  useEffect(() => {
    if (!canRead) return
    void load(page)
  }, [page, statusFilter, fuelFilter, accountFilter, canRead, load])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, fuelFilter, accountFilter])

  useEffect(() => {
    if (!canRead) return
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function openCreate() {
    setEditing(null)
    const f = emptyForm()
    if (accountFilter) f.fleet_account_uuid = accountFilter
    else if (accounts[0]) f.fleet_account_uuid = accounts[0].uuid
    setForm(f)
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(row: Vehicle) {
    setEditing(row)
    setForm({
      fleet_account_uuid: row.fleet_account?.uuid || '',
      plate_no: row.plate_no,
      vin: row.vin || '',
      make: row.make || '',
      model: row.model || '',
      year: row.year != null ? String(row.year) : '',
      color: row.color || '',
      fuel_type: row.fuel_type || '',
      odometer_unit: (row.odometer_unit === 'mi' ? 'mi' : 'km') as 'km' | 'mi',
      last_odometer: row.last_odometer != null ? String(row.last_odometer) : '',
      fleet_unit_code: row.fleet_unit_code || '',
      fleet_status: row.fleet_status || 'active',
      assigned_driver: row.assigned_driver || '',
      notes: row.notes || '',
    })
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      fleet_account_uuid: [required(form.fleet_account_uuid, 'Fleet account')],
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
      fleet_account_uuid: form.fleet_account_uuid,
      plate_no: form.plate_no.trim().toUpperCase(),
      vin: form.vin.trim() || null,
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year: form.year ? Number(form.year) : null,
      color: form.color.trim() || null,
      fuel_type: form.fuel_type || null,
      odometer_unit: form.odometer_unit,
      last_odometer: form.last_odometer !== '' ? Number(form.last_odometer) : null,
      fleet_unit_code: form.fleet_unit_code.trim() || null,
      fleet_status: form.fleet_status,
      assigned_driver: form.assigned_driver.trim() || null,
      notes: form.notes.trim() || null,
    }

    try {
      if (editing) {
        await api.put(`/staff/fleet/vehicles/${editing.uuid}`, payload)
        setSuccess(`Fleet vehicle ${payload.plate_no} updated.`)
      } else {
        await api.post('/staff/fleet/vehicles', payload)
        setSuccess(`Fleet vehicle ${payload.plate_no} registered.`)
      }
      setOpen(false)
      setEditing(null)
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

  async function quickStatus(row: Vehicle, status: string) {
    if (!canWrite) return
    setBusy(true)
    try {
      await api.put(`/staff/fleet/vehicles/${row.uuid}`, { fleet_status: status })
      setSuccess(`${row.plate_no} marked ${statusLabel(status)}.`)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !canWrite) return
    setBusy(true)
    try {
      await api.del(`/staff/fleet/vehicles/${pendingDelete.uuid}`)
      setSuccess(`Vehicle ${pendingDelete.plate_no} removed from fleet.`)
      setPendingDelete(null)
      await load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  if (!canRead) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need vehicles.read permission to view fleet vehicles." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Fleet</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone="neutral">Corporate units</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Fleet vehicles
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Register and track company vehicles under fleet accounts — plates, unit codes, drivers, and workshop
              status for corporate service work.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/fleet/customers" className="font-medium text-brand hover:underline">
                Fleet customers
              </Link>
              {' · '}
              <Link to="/fleet/contracts" className="font-medium text-brand hover:underline">
                Fleet contracts
              </Link>
              {' · '}
              <Link to="/vehicles" className="font-medium text-brand hover:underline">
                All vehicles
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate} disabled={accounts.length === 0}>
                Add fleet vehicle
              </Button>
            ) : null}
          </div>
        </div>
        {canWrite && accounts.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">
            Create a{' '}
            <Link to="/fleet/customers" className="font-medium text-brand hover:underline">
              fleet customer account
            </Link>{' '}
            before registering fleet vehicles.
          </p>
        ) : null}
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <Kpi label="Fleet units" value={String(summary.total)} hint="Under fleet accounts" />
        <Kpi label="Active" value={String(summary.active)} hint="On the road" tone="ok" />
        <Kpi label="In workshop" value={String(summary.in_workshop)} hint="Being serviced" tone="warn" />
        <Kpi label="Inactive" value={String(summary.inactive)} hint="Parked / hold" />
        <Kpi label="Retired" value={String(summary.retired)} hint="Out of fleet" />
        <Kpi label="With VIN" value={String(summary.with_vin)} hint="Chassis on file" />
        <Kpi label="Makes" value={String(summary.makes)} hint="Distinct brands" />
        <Kpi label="Accounts" value={String(summary.accounts)} hint="Fleet customers" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Status</label>
            <Select className="w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              {FLEET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Fuel</label>
            <Select className="w-40" value={fuelFilter} onChange={(e) => setFuelFilter(e.target.value)}>
              {FUEL_TYPES.map((f) => (
                <option key={f.value || 'any'} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Fleet account
            </label>
            <Select className="w-52" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.uuid} value={a.uuid}>
                  {a.account_code} — {a.customer?.display_name || 'Account'}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Search</label>
            <Input
              className="w-56"
              placeholder="Plate, unit, driver, VIN…"
              value={qDraft}
              onChange={(e) => setQDraft(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStatusFilter('')
              setFuelFilter('')
              setAccountFilter('')
              setQDraft('')
              setQ('')
            }}
          >
            Reset
          </Button>
        </div>
      </Panel>

      <Panel className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Fleet vehicle register</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} vehicle${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No fleet vehicles yet</p>
            <p className="mt-1 text-sm text-ink-muted">
              Add company vehicles under a fleet account to track plates, drivers, and workshop status.
            </p>
            {canWrite && accounts.length > 0 ? (
              <Button className="mt-4" type="button" onClick={openCreate}>
                Add fleet vehicle
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table
              headers={['Vehicle', 'Fleet account', 'Unit / driver', 'Fuel / odo', 'Status', '']}
            >
              {rows.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{row.plate_no}</p>
                    <p className="text-sm text-ink-muted">
                      {[row.make, row.model, row.year].filter(Boolean).join(' ') || '—'}
                      {row.color ? ` · ${row.color}` : ''}
                    </p>
                    {row.vin ? <p className="text-xs text-ink-muted">VIN {row.vin}</p> : null}
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">
                      {row.fleet_account?.customer?.display_name || row.customer?.display_name || '—'}
                    </p>
                    <p className="text-xs text-ink-muted">{row.fleet_account?.account_code || '—'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{row.fleet_unit_code || 'No unit code'}</p>
                    <p className="text-xs text-ink-muted">{row.assigned_driver || 'No driver assigned'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-sm">
                    <p>{fuelLabel(row.fuel_type)}</p>
                    <p className="text-xs text-ink-muted">
                      {row.last_odometer != null
                        ? `${row.last_odometer} ${row.odometer_unit || 'km'}`
                        : 'Odo not set'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={statusTone(row.fleet_status || 'active')}>
                      {statusLabel(row.fleet_status || 'active')}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {canWrite ? (
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                        {row.fleet_status !== 'in_workshop' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'in_workshop')}
                          >
                            In workshop
                          </Button>
                        ) : (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'active')}
                          >
                            Release
                          </Button>
                        )}
                        {row.fleet_status === 'active' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'inactive')}
                          >
                            Deactivate
                          </Button>
                        ) : null}
                        {row.fleet_status === 'inactive' ? (
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void quickStatus(row, 'active')}
                          >
                            Activate
                          </Button>
                        ) : null}
                        <Button
                          className="!px-2 !py-1 text-xs"
                          variant="ghost"
                          onClick={() => setPendingDelete(row)}
                        >
                          Delete
                        </Button>
                      </div>
                    ) : null}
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
            />
          </>
        )}
      </Panel>

      <Modal
        open={open}
        title={editing ? `Edit · ${editing.plate_no}` : 'Add fleet vehicle'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
          setFieldErrors({})
        }}
        wide
      >
        <form className="grid gap-3 md:grid-cols-2" onSubmit={onSave} noValidate>
          <div className="md:col-span-2">
            <Field label="Fleet account" required error={fieldErrors.fleet_account_uuid}>
              <Select
                value={form.fleet_account_uuid}
                onChange={(e) => {
                  setForm({ ...form, fleet_account_uuid: e.target.value })
                  setFieldErrors((f) => ({ ...f, fleet_account_uuid: '' }))
                }}
              >
                <option value="">Select fleet account…</option>
                {accounts.map((a) => (
                  <option key={a.uuid} value={a.uuid}>
                    {a.account_code} — {a.customer?.display_name || 'Account'}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Plate number" required error={fieldErrors.plate_no}>
            <Input
              value={form.plate_no}
              onChange={(e) => {
                setForm({ ...form, plate_no: e.target.value.toUpperCase() })
                setFieldErrors((f) => ({ ...f, plate_no: '' }))
              }}
              placeholder="MH12AB1234"
            />
          </Field>
          <Field label="Unit / asset code" error={fieldErrors.fleet_unit_code}>
            <Input
              value={form.fleet_unit_code}
              onChange={(e) => setForm({ ...form, fleet_unit_code: e.target.value.toUpperCase() })}
              placeholder="UNIT-01"
            />
          </Field>
          <Field label="VIN" error={fieldErrors.vin}>
            <Input value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} />
          </Field>
          <Field label="Fleet status" error={fieldErrors.fleet_status}>
            <Select
              value={form.fleet_status}
              onChange={(e) => setForm({ ...form, fleet_status: e.target.value })}
            >
              {FLEET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Make" error={fieldErrors.make}>
            <Input value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
          </Field>
          <Field label="Model" error={fieldErrors.model}>
            <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          </Field>
          <Field label="Year" error={fieldErrors.year}>
            <Input
              type="number"
              min={1900}
              max={2100}
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
            />
          </Field>
          <Field label="Color" error={fieldErrors.color}>
            <Input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </Field>
          <Field label="Fuel type" error={fieldErrors.fuel_type}>
            <Select value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}>
              {FUEL_TYPES.map((f) => (
                <option key={f.value || 'any'} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Assigned driver" error={fieldErrors.assigned_driver}>
            <Input
              value={form.assigned_driver}
              onChange={(e) => setForm({ ...form, assigned_driver: e.target.value })}
              placeholder="Optional"
            />
          </Field>
          <Field label="Odometer unit" error={fieldErrors.odometer_unit}>
            <Select
              value={form.odometer_unit}
              onChange={(e) =>
                setForm({ ...form, odometer_unit: e.target.value as 'km' | 'mi' })
              }
            >
              <option value="km">Kilometres</option>
              <option value="mi">Miles</option>
            </Select>
          </Field>
          <Field label="Last odometer" error={fieldErrors.last_odometer}>
            <Input
              type="number"
              min={0}
              step="0.1"
              value={form.last_odometer}
              onChange={(e) => setForm({ ...form, last_odometer: e.target.value })}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes" error={fieldErrors.notes}>
              <TextArea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Insurance, GPS unit, special service notes…"
              />
            </Field>
          </div>

          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOpen(false)
                setEditing(null)
              }}
            >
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
        title="Delete fleet vehicle?"
        message={
          pendingDelete?.fleet_status === 'in_workshop'
            ? `${pendingDelete.plate_no} is marked in workshop. Release or change status before deleting.`
            : `Remove ${pendingDelete?.plate_no || ''} from the fleet register? This soft-deletes the vehicle record.`
        }
        confirmLabel={pendingDelete?.fleet_status === 'in_workshop' ? 'Understood' : 'Delete'}
        busy={busy}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete?.fleet_status === 'in_workshop') {
            setPendingDelete(null)
            return
          }
          void confirmDelete()
        }}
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
    <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${ring}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
    </div>
  )
}

import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import type { PageMeta, Vehicle } from '../api/types'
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

type DocRow = {
  uuid: string
  doc_type: string
  title: string
  document_number?: string | null
  issued_on?: string | null
  expires_on?: string | null
  expiry_status: string
  notes?: string | null
  original_name: string
  mime_type: string
  size_bytes: number
  created_at?: string | null
  vehicle?: {
    uuid: string
    plate_no: string
    make?: string | null
    model?: string | null
    customer?: { uuid: string; display_name: string } | null
  } | null
}

type FormState = {
  vehicle_uuid: string
  doc_type: string
  title: string
  document_number: string
  issued_on: string
  expires_on: string
  notes: string
}

const DOC_TYPES = [
  { value: 'rc', label: 'Registration (RC)' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'puc', label: 'PUC / emissions' },
  { value: 'warranty', label: 'Warranty' },
  { value: 'photo', label: 'Photo' },
  { value: 'other', label: 'Other' },
]

const emptyForm = (vehicleUuid = ''): FormState => ({
  vehicle_uuid: vehicleUuid,
  doc_type: 'rc',
  title: '',
  document_number: '',
  issued_on: '',
  expires_on: '',
  notes: '',
})

function typeLabel(value: string): string {
  return DOC_TYPES.find((t) => t.value === value)?.label || value
}

function expiryTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' {
  if (status === 'valid') return 'ok'
  if (status === 'expiring') return 'warn'
  if (status === 'expired') return 'danger'
  return 'neutral'
}

function expiryLabel(status: string): string {
  if (status === 'valid') return 'Valid'
  if (status === 'expiring') return 'Expiring soon'
  if (status === 'expired') return 'Expired'
  return 'No expiry'
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function VehicleDocumentsPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canWrite = hasPermission('vehicles.write')
  const { success, setSuccess } = useSuccessMessage()
  const [searchParams, setSearchParams] = useSearchParams()

  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [rows, setRows] = useState<DocRow[]>([])
  const [summary, setSummary] = useState({ total: 0, valid: 0, expiring: 0, expired: 0 })
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [vehicleFilter, setVehicleFilter] = useState(searchParams.get('vehicle') || '')
  const [typeFilter, setTypeFilter] = useState('')
  const [expiryFilter, setExpiryFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<DocRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [file, setFile] = useState<File | null>(null)
  const [pendingDelete, setPendingDelete] = useState<DocRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Vehicle[]>('/staff/vehicles', { per_page: 100 })
        setVehicles(Array.isArray(res.data) ? res.data : [])
      } catch {
        /* optional */
      }
    })()
  }, [])

  const load = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<DocRow[]>('/staff/vehicle-documents', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(vehicleFilter ? { vehicle_uuid: vehicleFilter } : {}),
          ...(typeFilter ? { doc_type: typeFilter } : {}),
          ...(expiryFilter ? { expiry: expiryFilter } : {}),
          ...(q ? { q } : {}),
        })
        setRows(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setSummary({
          total: res.meta.summary?.total ?? res.meta.total ?? 0,
          valid: res.meta.summary?.valid ?? 0,
          expiring: res.meta.summary?.expiring ?? 0,
          expired: res.meta.summary?.expired ?? 0,
        })
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load vehicle documents')
      } finally {
        setLoading(false)
      }
    },
    [page, vehicleFilter, typeFilter, expiryFilter, q],
  )

  useEffect(() => {
    void load(page)
  }, [page, vehicleFilter, typeFilter, expiryFilter])

  useEffect(() => {
    setPage(1)
  }, [vehicleFilter, typeFilter, expiryFilter])

  useEffect(() => {
    setPage(1)
    void load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  function onVehicleFilter(uuid: string) {
    setVehicleFilter(uuid)
    if (uuid) setSearchParams({ vehicle: uuid })
    else setSearchParams({})
  }

  function openCreate() {
    setEditing(null)
    setForm(emptyForm(vehicleFilter || vehicles[0]?.uuid || ''))
    setFile(null)
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function openEdit(doc: DocRow) {
    setEditing(doc)
    setForm({
      vehicle_uuid: doc.vehicle?.uuid || '',
      doc_type: doc.doc_type,
      title: doc.title,
      document_number: doc.document_number || '',
      issued_on: doc.issued_on || '',
      expires_on: doc.expires_on || '',
      notes: doc.notes || '',
    })
    setFile(null)
    setFieldErrors({})
    setError(null)
    setOpen(true)
  }

  function validate() {
    return collectErrors({
      ...(editing ? {} : { vehicle_uuid: [required(form.vehicle_uuid, 'Vehicle')], file: [file ? null : 'File is required.'] }),
      title: [required(form.title, 'Title')],
      doc_type: [required(form.doc_type, 'Document type')],
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canWrite) return
    const errs = validate()
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      if (editing) {
        await api.put(`/staff/vehicle-documents/${editing.uuid}`, {
          doc_type: form.doc_type,
          title: form.title.trim(),
          document_number: form.document_number.trim() || null,
          issued_on: form.issued_on || null,
          expires_on: form.expires_on || null,
          notes: form.notes.trim() || null,
        })
      } else {
        const fd = new FormData()
        fd.append('vehicle_uuid', form.vehicle_uuid)
        fd.append('doc_type', form.doc_type)
        fd.append('title', form.title.trim())
        if (form.document_number.trim()) fd.append('document_number', form.document_number.trim())
        if (form.issued_on) fd.append('issued_on', form.issued_on)
        if (form.expires_on) fd.append('expires_on', form.expires_on)
        if (form.notes.trim()) fd.append('notes', form.notes.trim())
        if (file) fd.append('file', file)
        await api.post('/staff/vehicle-documents', fd)
      }
      setOpen(false)
      setEditing(null)
      setForm(emptyForm(vehicleFilter))
      setFile(null)
      setFieldErrors({})
      setSuccess(editing ? 'Document updated.' : 'Document uploaded.')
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
      await api.del(`/staff/vehicle-documents/${pendingDelete.uuid}`)
      setPendingDelete(null)
      setSuccess('Document deleted.')
      await load(page)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  async function onDownload(doc: DocRow) {
    try {
      await api.download(`/staff/vehicle-documents/${doc.uuid}/download`, doc.original_name)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Download failed')
    }
  }

  function resetFilters() {
    setVehicleFilter('')
    setTypeFilter('')
    setExpiryFilter('')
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
              <Badge tone="neutral">Compliance</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Vehicle Documents
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Store RC, insurance, PUC, warranty, and photos per plate — track expiry so compliance stays visible on
              the shop floor.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/vehicles"
              className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface"
            >
              Vehicles
            </Link>
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void load(page)}>
              {loading ? 'Loading…' : 'Refresh'}
            </Button>
            {canWrite ? (
              <Button type="button" onClick={openCreate} disabled={vehicles.length === 0}>
                Upload document
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total docs" value={String(summary.total)} hint="On file for filters" />
        <Kpi label="Valid" value={String(summary.valid)} hint="No urgent expiry" tone="ok" />
        <Kpi label="Expiring soon" value={String(summary.expiring)} hint="Within 30 days" tone="warn" />
        <Kpi label="Expired" value={String(summary.expired)} hint="Needs renewal" />
      </section>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Vehicle
            </label>
            <Select className="w-56" value={vehicleFilter} onChange={(e) => onVehicleFilter(e.target.value)}>
              <option value="">All vehicles</option>
              {vehicles.map((v) => (
                <option key={v.uuid} value={v.uuid}>
                  {v.plate_no}
                  {[v.make, v.model].filter(Boolean).length
                    ? ` — ${[v.make, v.model].filter(Boolean).join(' ')}`
                    : ''}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">Type</label>
            <Select className="w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              {DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Expiry
            </label>
            <Select className="w-44" value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="valid">Valid</option>
              <option value="expiring">Expiring soon</option>
              <option value="expired">Expired</option>
              <option value="none">No expiry</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Search
            </label>
            <Input
              className="w-56"
              placeholder="Title, number, plate…"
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
            <h2 className="font-display text-lg font-semibold">Document library</h2>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading…' : `${meta.total} document${meta.total === 1 ? '' : 's'}`}
            </p>
          </div>
          {!canWrite ? (
            <p className="text-xs text-ink-muted">You need vehicles.write to upload or edit documents.</p>
          ) : null}
        </div>

        {rows.length === 0 && !loading ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-lg font-semibold text-ink">No documents found</p>
            <p className="mt-1 text-sm text-ink-muted">
              {q || vehicleFilter || typeFilter || expiryFilter
                ? 'Try adjusting filters, or reset to see all documents.'
                : canWrite
                  ? 'Upload RC, insurance, or photos so advisors have paperwork at check-in.'
                  : 'Ask an advisor to upload vehicle compliance documents.'}
            </p>
            {canWrite && !q && !vehicleFilter && !typeFilter && !expiryFilter ? (
              <Button type="button" className="mt-4" onClick={openCreate} disabled={vehicles.length === 0}>
                Upload document
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <Table headers={['Document', 'Vehicle', 'Expiry', 'File', '']}>
              {rows.map((doc) => (
                <tr key={doc.uuid} className="border-b border-line/70 last:border-0 hover:bg-surface/60">
                  <td className="px-3 py-3 text-sm">
                    <p className="font-semibold text-ink">{doc.title}</p>
                    <p className="text-[11px] text-ink-muted">
                      {typeLabel(doc.doc_type)}
                      {doc.document_number ? ` · ${doc.document_number}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-sm">
                    {doc.vehicle ? (
                      <>
                        <p className="font-mono text-xs font-semibold">{doc.vehicle.plate_no}</p>
                        <p className="text-[11px] text-ink-muted">
                          {[doc.vehicle.make, doc.vehicle.model].filter(Boolean).join(' ') ||
                            doc.vehicle.customer?.display_name ||
                            '—'}
                        </p>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={expiryTone(doc.expiry_status)}>{expiryLabel(doc.expiry_status)}</Badge>
                    <p className="mt-1 text-[11px] text-ink-muted">{doc.expires_on || 'No date'}</p>
                  </td>
                  <td className="px-3 py-3 text-sm text-ink-muted">
                    <p className="line-clamp-1">{doc.original_name}</p>
                    <p className="text-[11px]">{formatBytes(doc.size_bytes)}</p>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        className="!px-2.5 !py-1.5 !text-xs"
                        onClick={() => void onDownload(doc)}
                      >
                        Download
                      </Button>
                      {canWrite ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => openEdit(doc)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            className="!px-2.5 !py-1.5 !text-xs"
                            onClick={() => setPendingDelete(doc)}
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
        title={editing ? 'Edit document' : 'Upload document'}
        onClose={() => {
          if (busy) return
          setOpen(false)
          setFieldErrors({})
        }}
        wide
      >
        <form className="space-y-4" onSubmit={(e) => void onSave(e)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            {!editing ? (
              <Field label="Vehicle" required error={fieldErrors.vehicle_uuid}>
                <Select
                  disabled={busy}
                  invalid={Boolean(fieldErrors.vehicle_uuid)}
                  value={form.vehicle_uuid}
                  onChange={(e) => setForm({ ...form, vehicle_uuid: e.target.value })}
                >
                  <option value="">Select vehicle…</option>
                  {vehicles.map((v) => (
                    <option key={v.uuid} value={v.uuid}>
                      {v.plate_no}
                      {[v.make, v.model].filter(Boolean).length
                        ? ` — ${[v.make, v.model].filter(Boolean).join(' ')}`
                        : ''}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="Vehicle">
                <Input disabled value={editing.vehicle?.plate_no || '—'} />
              </Field>
            )}
            <Field label="Document type" required>
              <Select
                disabled={busy}
                value={form.doc_type}
                onChange={(e) => setForm({ ...form, doc_type: e.target.value })}
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Title" required error={fieldErrors.title}>
              <Input
                disabled={busy}
                invalid={Boolean(fieldErrors.title)}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Comprehensive insurance 2026"
              />
            </Field>
            <Field label="Document number">
              <Input
                disabled={busy}
                value={form.document_number}
                onChange={(e) => setForm({ ...form, document_number: e.target.value })}
              />
            </Field>
            <Field label="Issued on">
              <Input
                type="date"
                disabled={busy}
                value={form.issued_on}
                onChange={(e) => setForm({ ...form, issued_on: e.target.value })}
              />
            </Field>
            <Field label="Expires on">
              <Input
                type="date"
                disabled={busy}
                value={form.expires_on}
                onChange={(e) => setForm({ ...form, expires_on: e.target.value })}
              />
            </Field>
          </div>
          {!editing ? (
            <Field label="File" required error={fieldErrors.file} hint="PDF, image, or Word — max 10 MB">
              <Input
                type="file"
                disabled={busy}
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </Field>
          ) : (
            <p className="text-sm text-ink-muted">
              File: <span className="font-medium text-ink">{editing.original_name}</span> (
              {formatBytes(editing.size_bytes)})
            </p>
          )}
          <Field label="Notes">
            <TextArea
              rows={3}
              disabled={busy}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Upload'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete document?"
        message={
          pendingDelete
            ? `Delete “${pendingDelete.title}” for ${pendingDelete.vehicle?.plate_no || 'this vehicle'}? The file will be removed from storage.`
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

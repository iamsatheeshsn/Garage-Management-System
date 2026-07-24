import type { FormEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import type {
  Customer,
  LoyaltyMember,
  LoyaltyProgram,
  LoyaltyTier,
  PageMeta,
} from '../api/types'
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
import { money, statusLabel } from '../lib/format'
import {
  collectErrors,
  hasErrors,
  mapApiFieldErrors,
  positiveNumber,
  required,
  type FieldErrors,
} from '../lib/form'
import { DEFAULT_PAGE_SIZE } from '../lib/pagination'

type TabId = 'program' | 'tiers' | 'members'

type OverviewPayload = {
  program: LoyaltyProgram
  summary: {
    members: number
    active: number
    suspended: number
    closed: number
    tiers: number
    points_balance: number
    lifetime_earned: number
    lifetime_redeemed: number
    program_active: boolean
  }
}

type ProgramForm = {
  name: string
  is_active: boolean
  earn_spend_amount: string
  earn_points: string
  point_value: string
  min_redeem_points: string
  welcome_bonus_points: string
  points_expiry_days: string
  terms: string
  notes: string
}

type TierForm = {
  code: string
  name: string
  min_points: string
  earn_multiplier: string
  benefits: string
  sort_order: string
  is_active: boolean
}

type MemberForm = {
  customer_uuid: string
  status: string
  enrolled_on: string
  notes: string
  welcome_bonus: boolean
}

type AdjustForm = {
  entry_type: 'earn' | 'redeem' | 'adjust' | 'bonus'
  points: string
  debit: boolean
  reason: string
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'program', label: 'Program rules' },
  { id: 'tiers', label: 'Tiers' },
  { id: 'members', label: 'Members' },
]

const MEMBER_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'closed', label: 'Closed' },
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function emptyTierForm(): TierForm {
  return {
    code: '',
    name: '',
    min_points: '0',
    earn_multiplier: '1',
    benefits: '',
    sort_order: '0',
    is_active: true,
  }
}

function emptyMemberForm(): MemberForm {
  return {
    customer_uuid: '',
    status: 'active',
    enrolled_on: todayStr(),
    notes: '',
    welcome_bonus: true,
  }
}

function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'neutral' | 'brand' {
  if (status === 'active') return 'ok'
  if (status === 'suspended') return 'warn'
  if (status === 'closed') return 'danger'
  return 'neutral'
}

export function MarketingLoyaltyPage() {
  const api = useApi()
  const apiRef = useRef(api)
  apiRef.current = api
  const { hasPermission, tenant } = useAuth()
  const canManage = hasPermission('tenants.settings')
  const { success, setSuccess } = useSuccessMessage()

  const [tab, setTab] = useState<TabId>('members')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const [program, setProgram] = useState<LoyaltyProgram | null>(null)
  const [summary, setSummary] = useState({
    members: 0,
    active: 0,
    suspended: 0,
    closed: 0,
    tiers: 0,
    points_balance: 0,
    lifetime_earned: 0,
    lifetime_redeemed: 0,
    program_active: false,
  })
  const [programForm, setProgramForm] = useState<ProgramForm | null>(null)

  const [tiers, setTiers] = useState<LoyaltyTier[]>([])
  const [tierOpen, setTierOpen] = useState(false)
  const [editingTier, setEditingTier] = useState<LoyaltyTier | null>(null)
  const [tierForm, setTierForm] = useState<TierForm>(emptyTierForm())
  const [pendingTierDelete, setPendingTierDelete] = useState<LoyaltyTier | null>(null)

  const [members, setMembers] = useState<LoyaltyMember[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [meta, setMeta] = useState<PageMeta>({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: DEFAULT_PAGE_SIZE,
  })
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [tierFilter, setTierFilter] = useState('')
  const [qDraft, setQDraft] = useState('')
  const [q, setQ] = useState('')
  const [memberOpen, setMemberOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<LoyaltyMember | null>(null)
  const [memberForm, setMemberForm] = useState<MemberForm>(emptyMemberForm())
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustTarget, setAdjustTarget] = useState<LoyaltyMember | null>(null)
  const [adjustForm, setAdjustForm] = useState<AdjustForm>({
    entry_type: 'earn',
    points: '',
    debit: false,
    reason: '',
  })
  const [pendingMemberDelete, setPendingMemberDelete] = useState<LoyaltyMember | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [qDraft])

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRef.current.get<OverviewPayload>('/staff/marketing/loyalty')
      setProgram(data.program)
      setSummary(data.summary)
      setProgramForm({
        name: data.program.name,
        is_active: data.program.is_active,
        earn_spend_amount: String(data.program.earn_spend_amount),
        earn_points: String(data.program.earn_points),
        point_value: String(data.program.point_value),
        min_redeem_points: String(data.program.min_redeem_points),
        welcome_bonus_points: String(data.program.welcome_bonus_points),
        points_expiry_days:
          data.program.points_expiry_days != null ? String(data.program.points_expiry_days) : '',
        terms: data.program.terms || '',
        notes: data.program.notes || '',
      })
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load loyalty program')
    }
  }, [])

  const loadTiers = useCallback(async () => {
    try {
      const res = await apiRef.current.getPage<LoyaltyTier[]>('/staff/marketing/loyalty/tiers', {
        page: 1,
        per_page: 100,
      })
      setTiers(Array.isArray(res.data) ? res.data : [])
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load tiers')
    }
  }, [])

  const loadMembers = useCallback(
    async (pageNum = page) => {
      setLoading(true)
      try {
        const res = await apiRef.current.getPage<LoyaltyMember[]>('/staff/marketing/loyalty/members', {
          page: pageNum,
          per_page: DEFAULT_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(tierFilter ? { tier_uuid: tierFilter } : {}),
          ...(q ? { q } : {}),
        })
        setMembers(Array.isArray(res.data) ? res.data : [])
        setMeta(res.meta)
        setPage(res.meta.current_page)
        setError(null)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load members')
      } finally {
        setLoading(false)
      }
    },
    [page, statusFilter, tierFilter, q],
  )

  useEffect(() => {
    if (!canManage) return
    void (async () => {
      setLoading(true)
      await Promise.all([loadOverview(), loadTiers()])
      setLoading(false)
    })()
  }, [canManage, loadOverview, loadTiers])

  useEffect(() => {
    if (!canManage) return
    void loadMembers(page)
  }, [page, statusFilter, tierFilter, canManage, loadMembers])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, tierFilter])

  useEffect(() => {
    if (!canManage) return
    setPage(1)
    void loadMembers(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  useEffect(() => {
    if (!canManage) return
    void (async () => {
      try {
        const res = await apiRef.current.getPage<Customer[]>('/staff/customers', {
          page: 1,
          per_page: 100,
        })
        setCustomers(Array.isArray(res.data) ? res.data : [])
      } catch {
        setCustomers([])
      }
    })()
  }, [canManage])

  async function refreshAll() {
    setBusy(true)
    try {
      await Promise.all([loadOverview(), loadTiers(), loadMembers(page)])
      setSuccess('Loyalty data refreshed.')
    } finally {
      setBusy(false)
    }
  }

  async function saveProgram(e: FormEvent) {
    e.preventDefault()
    if (!canManage || !programForm) return
    const errs = collectErrors({
      name: [required(programForm.name, 'Program name')],
      earn_spend_amount: [
        required(programForm.earn_spend_amount, 'Spend amount'),
        positiveNumber(programForm.earn_spend_amount, 'Spend amount'),
      ],
      earn_points: [required(programForm.earn_points, 'Earn points'), positiveNumber(programForm.earn_points, 'Earn points')],
      point_value: [required(programForm.point_value, 'Point value')],
      min_redeem_points: [
        required(programForm.min_redeem_points, 'Min redeem'),
        positiveNumber(programForm.min_redeem_points, 'Min redeem'),
      ],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const updated = await api.put<LoyaltyProgram>('/staff/marketing/loyalty/program', {
        name: programForm.name.trim(),
        is_active: programForm.is_active,
        earn_spend_amount: Number(programForm.earn_spend_amount),
        earn_points: Number(programForm.earn_points),
        point_value: Number(programForm.point_value),
        min_redeem_points: Number(programForm.min_redeem_points),
        welcome_bonus_points: Number(programForm.welcome_bonus_points) || 0,
        points_expiry_days:
          programForm.points_expiry_days.trim() === '' ? null : Number(programForm.points_expiry_days),
        terms: programForm.terms.trim() || null,
        notes: programForm.notes.trim() || null,
      })
      setProgram(updated)
      setSuccess('Loyalty program rules saved.')
      await loadOverview()
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Failed to save program')
    } finally {
      setBusy(false)
    }
  }

  function openTierCreate() {
    setEditingTier(null)
    setTierForm(emptyTierForm())
    setFieldErrors({})
    setTierOpen(true)
  }

  function openTierEdit(row: LoyaltyTier) {
    setEditingTier(row)
    setTierForm({
      code: row.code,
      name: row.name,
      min_points: String(row.min_points),
      earn_multiplier: String(row.earn_multiplier),
      benefits: row.benefits || '',
      sort_order: String(row.sort_order),
      is_active: row.is_active,
    })
    setFieldErrors({})
    setTierOpen(true)
  }

  async function saveTier(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    const errs = collectErrors({
      code: [required(tierForm.code, 'Code')],
      name: [required(tierForm.name, 'Name')],
      min_points: [required(tierForm.min_points, 'Min points')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    const payload = {
      code: tierForm.code.trim().toUpperCase(),
      name: tierForm.name.trim(),
      min_points: Number(tierForm.min_points) || 0,
      earn_multiplier: Number(tierForm.earn_multiplier) || 1,
      benefits: tierForm.benefits.trim() || null,
      sort_order: Number(tierForm.sort_order) || 0,
      is_active: tierForm.is_active,
    }
    try {
      if (editingTier) {
        await api.put(`/staff/marketing/loyalty/tiers/${editingTier.uuid}`, payload)
        setSuccess(`Tier ${payload.code} updated.`)
      } else {
        await api.post('/staff/marketing/loyalty/tiers', payload)
        setSuccess(`Tier ${payload.code} created.`)
      }
      setTierOpen(false)
      setEditingTier(null)
      await Promise.all([loadTiers(), loadOverview()])
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Failed to save tier')
    } finally {
      setBusy(false)
    }
  }

  async function confirmTierDelete() {
    if (!pendingTierDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/marketing/loyalty/tiers/${pendingTierDelete.uuid}`)
      setSuccess(`Tier ${pendingTierDelete.code} deleted.`)
      setPendingTierDelete(null)
      await Promise.all([loadTiers(), loadOverview()])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingTierDelete(null)
    } finally {
      setBusy(false)
    }
  }

  function openMemberCreate() {
    setEditingMember(null)
    setMemberForm(emptyMemberForm())
    setFieldErrors({})
    setMemberOpen(true)
  }

  function openMemberEdit(row: LoyaltyMember) {
    setEditingMember(row)
    setMemberForm({
      customer_uuid: row.customer?.uuid || '',
      status: row.status,
      enrolled_on: row.enrolled_on || todayStr(),
      notes: row.notes || '',
      welcome_bonus: false,
    })
    setFieldErrors({})
    setMemberOpen(true)
  }

  async function saveMember(e: FormEvent) {
    e.preventDefault()
    if (!canManage) return
    if (!editingMember) {
      const errs = collectErrors({ customer_uuid: [required(memberForm.customer_uuid, 'Customer')] })
      setFieldErrors(errs)
      if (hasErrors(errs)) return
    }
    setBusy(true)
    try {
      if (editingMember) {
        await api.put(`/staff/marketing/loyalty/members/${editingMember.uuid}`, {
          status: memberForm.status,
          enrolled_on: memberForm.enrolled_on || null,
          notes: memberForm.notes.trim() || null,
          tier_uuid: editingMember.tier?.uuid || null,
        })
        setSuccess(`Member ${editingMember.member_code} updated.`)
      } else {
        await api.post('/staff/marketing/loyalty/members', {
          customer_uuid: memberForm.customer_uuid,
          status: memberForm.status,
          enrolled_on: memberForm.enrolled_on || null,
          notes: memberForm.notes.trim() || null,
          welcome_bonus: memberForm.welcome_bonus,
        })
        setSuccess('Customer enrolled in loyalty.')
      }
      setMemberOpen(false)
      setEditingMember(null)
      await Promise.all([loadMembers(editingMember ? page : 1), loadOverview()])
      if (!editingMember) setPage(1)
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Failed to save member')
    } finally {
      setBusy(false)
    }
  }

  function openAdjust(row: LoyaltyMember) {
    setAdjustTarget(row)
    setAdjustForm({ entry_type: 'earn', points: '', debit: false, reason: '' })
    setFieldErrors({})
    setAdjustOpen(true)
  }

  async function saveAdjust(e: FormEvent) {
    e.preventDefault()
    if (!canManage || !adjustTarget) return
    const errs = collectErrors({
      points: [required(adjustForm.points, 'Points'), positiveNumber(adjustForm.points, 'Points')],
    })
    setFieldErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await api.post(`/staff/marketing/loyalty/members/${adjustTarget.uuid}/adjust`, {
        entry_type: adjustForm.entry_type,
        points: Number(adjustForm.points),
        debit: adjustForm.entry_type === 'adjust' ? adjustForm.debit : false,
        reason: adjustForm.reason.trim() || null,
      })
      setSuccess(`Points updated for ${adjustTarget.member_code}.`)
      setAdjustOpen(false)
      setAdjustTarget(null)
      await Promise.all([loadMembers(page), loadOverview()])
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(mapApiFieldErrors(err.fields))
        setError(err.message)
      } else setError('Points adjustment failed')
    } finally {
      setBusy(false)
    }
  }

  async function confirmMemberDelete() {
    if (!pendingMemberDelete || !canManage) return
    setBusy(true)
    try {
      await api.del(`/staff/marketing/loyalty/members/${pendingMemberDelete.uuid}`)
      setSuccess(`Member ${pendingMemberDelete.member_code} removed.`)
      setPendingMemberDelete(null)
      await Promise.all([loadMembers(page), loadOverview()])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
      setPendingMemberDelete(null)
    } finally {
      setBusy(false)
    }
  }

  if (!canManage) {
    return (
      <div className="space-y-4">
        <ErrorBanner message="You need tenants.settings permission to manage the loyalty program." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Marketing</p>
              {tenant ? <Badge tone="brand">{tenant}</Badge> : null}
              <Badge tone={summary.program_active ? 'ok' : 'neutral'}>
                {summary.program_active ? 'Program on' : 'Program off'}
              </Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Loyalty program
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Reward repeat garage customers with points and tiers — set earn and redeem rules, manage memberships,
              and track balances for loyalty-driven service visits.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Related:{' '}
              <Link to="/marketing/coupons" className="font-medium text-brand hover:underline">
                Coupons
              </Link>
              {' · '}
              <Link to="/marketing/promotions" className="font-medium text-brand hover:underline">
                Promotions
              </Link>
              {' · '}
              <Link to="/customers" className="font-medium text-brand hover:underline">
                Customers
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" disabled={loading || busy} onClick={() => void refreshAll()}>
              {loading || busy ? 'Loading…' : 'Refresh'}
            </Button>
            {tab === 'members' ? (
              <Button type="button" onClick={openMemberCreate} disabled={customers.length === 0}>
                Enroll customer
              </Button>
            ) : null}
            {tab === 'tiers' ? (
              <Button type="button" onClick={openTierCreate}>
                Add tier
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <Kpi label="Members" value={String(summary.members)} hint="Enrolled customers" />
        <Kpi label="Active" value={String(summary.active)} hint="Can earn & redeem" tone="ok" />
        <Kpi label="Suspended" value={String(summary.suspended)} hint="On hold" tone="warn" />
        <Kpi label="Closed" value={String(summary.closed)} hint="Ended" />
        <Kpi label="Tiers" value={String(summary.tiers)} hint="Active tiers" />
        <Kpi label="Points out" value={String(summary.points_balance)} hint="Current balances" />
        <Kpi label="Earned" value={String(summary.lifetime_earned)} hint="Lifetime total" />
        <Kpi label="Redeemed" value={String(summary.lifetime_redeemed)} hint="Lifetime total" />
      </section>

      <div className="flex flex-wrap gap-2 border-b border-line pb-px">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-t-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-panel text-brand border border-b-panel border-line -mb-px'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'program' && programForm ? (
        <Panel>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={saveProgram} noValidate>
            <div className="md:col-span-2">
              <h2 className="font-display text-lg font-semibold">
                {program?.name || 'Program'} rules
              </h2>
              <p className="text-sm text-ink-muted">
                Earn {programForm.earn_points} point(s) for every {money(programForm.earn_spend_amount)} spent · 1
                point ≈ {money(programForm.point_value)} when redeeming
              </p>
            </div>
            <Field label="Program name" required error={fieldErrors.name}>
              <Input
                value={programForm.name}
                onChange={(e) => setProgramForm({ ...programForm, name: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <Select
                value={programForm.is_active ? '1' : '0'}
                onChange={(e) => setProgramForm({ ...programForm, is_active: e.target.value === '1' })}
              >
                <option value="1">Active</option>
                <option value="0">Paused</option>
              </Select>
            </Field>
            <Field label="Spend amount (to earn)" required error={fieldErrors.earn_spend_amount}>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                value={programForm.earn_spend_amount}
                onChange={(e) => setProgramForm({ ...programForm, earn_spend_amount: e.target.value })}
              />
            </Field>
            <Field label="Points earned" required error={fieldErrors.earn_points}>
              <Input
                type="number"
                min={1}
                value={programForm.earn_points}
                onChange={(e) => setProgramForm({ ...programForm, earn_points: e.target.value })}
              />
            </Field>
            <Field label="Point redeem value" required error={fieldErrors.point_value}>
              <Input
                type="number"
                min={0}
                step="0.0001"
                value={programForm.point_value}
                onChange={(e) => setProgramForm({ ...programForm, point_value: e.target.value })}
              />
            </Field>
            <Field label="Minimum redeem points" required error={fieldErrors.min_redeem_points}>
              <Input
                type="number"
                min={1}
                value={programForm.min_redeem_points}
                onChange={(e) => setProgramForm({ ...programForm, min_redeem_points: e.target.value })}
              />
            </Field>
            <Field label="Welcome bonus points" error={fieldErrors.welcome_bonus_points}>
              <Input
                type="number"
                min={0}
                value={programForm.welcome_bonus_points}
                onChange={(e) => setProgramForm({ ...programForm, welcome_bonus_points: e.target.value })}
              />
            </Field>
            <Field label="Points expiry (days)" error={fieldErrors.points_expiry_days}>
              <Input
                type="number"
                min={1}
                value={programForm.points_expiry_days}
                onChange={(e) => setProgramForm({ ...programForm, points_expiry_days: e.target.value })}
                placeholder="Never"
              />
            </Field>
            <div className="md:col-span-2">
              <Field label="Customer terms" error={fieldErrors.terms}>
                <TextArea
                  rows={3}
                  value={programForm.terms}
                  onChange={(e) => setProgramForm({ ...programForm, terms: e.target.value })}
                  placeholder="Points cannot be transferred, redeemable on labour…"
                />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Internal notes" error={fieldErrors.notes}>
                <TextArea
                  rows={2}
                  value={programForm.notes}
                  onChange={(e) => setProgramForm({ ...programForm, notes: e.target.value })}
                />
              </Field>
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save program rules'}
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      {tab === 'tiers' ? (
        <Panel className="!p-0 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Membership tiers</h2>
            <p className="text-sm text-ink-muted">
              Thresholds auto-assign as members earn points. Higher min points = higher tier.
            </p>
          </div>
          {tiers.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="font-display text-lg font-semibold">No tiers yet</p>
              <p className="mt-1 text-sm text-ink-muted">Add Bronze / Silver / Gold to differentiate rewards.</p>
              <Button className="mt-4" type="button" onClick={openTierCreate}>
                Add tier
              </Button>
            </div>
          ) : (
            <Table headers={['Tier', 'Threshold', 'Multiplier', 'Members', 'Status', '']}>
              {tiers.map((row) => (
                <tr key={row.uuid} className="border-b border-line/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold">{row.code}</p>
                    <p className="text-sm text-ink-muted">{row.name}</p>
                    {row.benefits ? <p className="text-xs text-ink-muted">{row.benefits}</p> : null}
                  </td>
                  <td className="px-3 py-2.5 text-sm">{row.min_points} pts</td>
                  <td className="px-3 py-2.5 text-sm">{row.earn_multiplier}×</td>
                  <td className="px-3 py-2.5 text-sm">{row.members_count ?? 0}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={row.is_active ? 'ok' : 'neutral'}>
                      {row.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button className="!px-2 !py-1 text-xs" variant="ghost" onClick={() => openTierEdit(row)}>
                        Edit
                      </Button>
                      <Button
                        className="!px-2 !py-1 text-xs"
                        variant="ghost"
                        onClick={() => setPendingTierDelete(row)}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      ) : null}

      {tab === 'members' ? (
        <>
          <Panel>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Status
                </label>
                <Select className="w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">All</option>
                  {MEMBER_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Tier
                </label>
                <Select className="w-40" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
                  <option value="">All tiers</option>
                  {tiers.map((t) => (
                    <option key={t.uuid} value={t.uuid}>
                      {t.code} — {t.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Search
                </label>
                <Input
                  className="w-52"
                  placeholder="Code, name, phone…"
                  value={qDraft}
                  onChange={(e) => setQDraft(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStatusFilter('')
                  setTierFilter('')
                  setQDraft('')
                  setQ('')
                }}
              >
                Reset
              </Button>
            </div>
          </Panel>

          <Panel className="!p-0 overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold">Loyalty members</h2>
              <p className="text-sm text-ink-muted">
                {loading ? 'Loading…' : `${meta.total} member${meta.total === 1 ? '' : 's'}`}
              </p>
            </div>
            {members.length === 0 && !loading ? (
              <div className="px-5 py-12 text-center">
                <p className="font-display text-lg font-semibold">No members yet</p>
                <p className="mt-1 text-sm text-ink-muted">
                  Enroll a customer to start tracking points and tier progress.
                </p>
                {customers.length > 0 ? (
                  <Button className="mt-4" type="button" onClick={openMemberCreate}>
                    Enroll customer
                  </Button>
                ) : (
                  <p className="mt-3 text-sm text-ink-muted">
                    Add a{' '}
                    <Link to="/customers" className="font-medium text-brand hover:underline">
                      customer
                    </Link>{' '}
                    first.
                  </p>
                )}
              </div>
            ) : (
              <>
                <Table headers={['Member', 'Customer', 'Tier', 'Balance', 'Lifetime', 'Status', '']}>
                  {members.map((row) => (
                    <tr key={row.uuid} className="border-b border-line/70">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold">{row.member_code}</p>
                        <p className="text-xs text-ink-muted">Since {row.enrolled_on}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium">{row.customer?.display_name || '—'}</p>
                        <p className="text-xs text-ink-muted">
                          {row.customer?.phone || row.customer?.email || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-sm">
                        {row.tier ? `${row.tier.code} · ${row.tier.name}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 font-medium">{row.points_balance} pts</td>
                      <td className="px-3 py-2.5 text-sm">
                        <p>+{row.lifetime_earned}</p>
                        <p className="text-xs text-ink-muted">−{row.lifetime_redeemed} redeemed</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            onClick={() => openAdjust(row)}
                          >
                            Points
                          </Button>
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            onClick={() => openMemberEdit(row)}
                          >
                            Edit
                          </Button>
                          <Button
                            className="!px-2 !py-1 text-xs"
                            variant="ghost"
                            onClick={() => setPendingMemberDelete(row)}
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
                />
              </>
            )}
          </Panel>
        </>
      ) : null}

      <Modal
        open={tierOpen}
        title={editingTier ? `Edit · ${editingTier.code}` : 'Add tier'}
        onClose={() => {
          setTierOpen(false)
          setEditingTier(null)
        }}
      >
        <form className="grid gap-3" onSubmit={saveTier} noValidate>
          <Field label="Code" required error={fieldErrors.code}>
            <Input
              value={tierForm.code}
              onChange={(e) => setTierForm({ ...tierForm, code: e.target.value.toUpperCase() })}
              placeholder="GOLD"
            />
          </Field>
          <Field label="Name" required error={fieldErrors.name}>
            <Input
              value={tierForm.name}
              onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })}
              placeholder="Gold"
            />
          </Field>
          <Field label="Min points" required error={fieldErrors.min_points}>
            <Input
              type="number"
              min={0}
              value={tierForm.min_points}
              onChange={(e) => setTierForm({ ...tierForm, min_points: e.target.value })}
            />
          </Field>
          <Field label="Earn multiplier" error={fieldErrors.earn_multiplier}>
            <Input
              type="number"
              min={0.1}
              step="0.01"
              value={tierForm.earn_multiplier}
              onChange={(e) => setTierForm({ ...tierForm, earn_multiplier: e.target.value })}
            />
          </Field>
          <Field label="Sort order" error={fieldErrors.sort_order}>
            <Input
              type="number"
              min={0}
              value={tierForm.sort_order}
              onChange={(e) => setTierForm({ ...tierForm, sort_order: e.target.value })}
            />
          </Field>
          <Field label="Benefits" error={fieldErrors.benefits}>
            <TextArea
              rows={2}
              value={tierForm.benefits}
              onChange={(e) => setTierForm({ ...tierForm, benefits: e.target.value })}
              placeholder="Priority bay, free wash…"
            />
          </Field>
          <label className="inline-flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-line text-brand"
              checked={tierForm.is_active}
              onChange={(e) => setTierForm({ ...tierForm, is_active: e.target.checked })}
            />
            Active
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setTierOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editingTier ? 'Save' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={memberOpen}
        title={editingMember ? `Edit · ${editingMember.member_code}` : 'Enroll customer'}
        onClose={() => {
          setMemberOpen(false)
          setEditingMember(null)
        }}
      >
        <form className="grid gap-3" onSubmit={saveMember} noValidate>
          {!editingMember ? (
            <Field label="Customer" required error={fieldErrors.customer_uuid}>
              <Select
                value={memberForm.customer_uuid}
                onChange={(e) => setMemberForm({ ...memberForm, customer_uuid: e.target.value })}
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
          ) : (
            <p className="text-sm text-ink-muted">
              {editingMember.customer?.display_name} · {editingMember.member_code}
            </p>
          )}
          <Field label="Status" error={fieldErrors.status}>
            <Select
              value={memberForm.status}
              onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value })}
            >
              {MEMBER_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Enrolled on" error={fieldErrors.enrolled_on}>
            <Input
              type="date"
              value={memberForm.enrolled_on}
              onChange={(e) => setMemberForm({ ...memberForm, enrolled_on: e.target.value })}
            />
          </Field>
          {!editingMember ? (
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line text-brand"
                checked={memberForm.welcome_bonus}
                onChange={(e) => setMemberForm({ ...memberForm, welcome_bonus: e.target.checked })}
              />
              Apply welcome bonus ({program?.welcome_bonus_points ?? 0} pts)
            </label>
          ) : null}
          <Field label="Notes" error={fieldErrors.notes}>
            <TextArea
              rows={2}
              value={memberForm.notes}
              onChange={(e) => setMemberForm({ ...memberForm, notes: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setMemberOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : editingMember ? 'Save' : 'Enroll'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={adjustOpen}
        title={adjustTarget ? `Points · ${adjustTarget.member_code}` : 'Adjust points'}
        onClose={() => {
          setAdjustOpen(false)
          setAdjustTarget(null)
        }}
      >
        <form className="grid gap-3" onSubmit={saveAdjust} noValidate>
          <p className="text-sm text-ink-muted">
            Balance: <span className="font-semibold text-ink">{adjustTarget?.points_balance ?? 0} pts</span>
            {program ? ` · Min redeem ${program.min_redeem_points}` : ''}
          </p>
          <Field label="Entry type" error={fieldErrors.entry_type}>
            <Select
              value={adjustForm.entry_type}
              onChange={(e) =>
                setAdjustForm({
                  ...adjustForm,
                  entry_type: e.target.value as AdjustForm['entry_type'],
                })
              }
            >
              <option value="earn">Earn (invoice / service)</option>
              <option value="bonus">Bonus</option>
              <option value="redeem">Redeem</option>
              <option value="adjust">Manual adjust</option>
            </Select>
          </Field>
          <Field label="Points" required error={fieldErrors.points}>
            <Input
              type="number"
              min={1}
              value={adjustForm.points}
              onChange={(e) => setAdjustForm({ ...adjustForm, points: e.target.value })}
            />
          </Field>
          {adjustForm.entry_type === 'adjust' ? (
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line text-brand"
                checked={adjustForm.debit}
                onChange={(e) => setAdjustForm({ ...adjustForm, debit: e.target.checked })}
              />
              Debit (subtract) instead of credit
            </label>
          ) : null}
          <Field label="Reason" error={fieldErrors.reason}>
            <Input
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
              placeholder="Optional note"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Apply'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingTierDelete)}
        title="Delete tier?"
        message={
          (pendingTierDelete?.members_count ?? 0) > 0
            ? `${pendingTierDelete?.code || ''} still has members. Deactivate it instead.`
            : `Remove tier ${pendingTierDelete?.code || ''}?`
        }
        confirmLabel={(pendingTierDelete?.members_count ?? 0) > 0 ? 'Understood' : 'Delete'}
        busy={busy}
        onClose={() => setPendingTierDelete(null)}
        onConfirm={() => {
          if ((pendingTierDelete?.members_count ?? 0) > 0) {
            setPendingTierDelete(null)
            return
          }
          void confirmTierDelete()
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingMemberDelete)}
        title="Delete loyalty member?"
        message={
          (pendingMemberDelete?.points_balance ?? 0) > 0 && pendingMemberDelete?.status === 'active'
            ? `${pendingMemberDelete.member_code} still has a points balance. Close or redeem first.`
            : `Remove ${pendingMemberDelete?.member_code || ''} from the loyalty program?`
        }
        confirmLabel={
          (pendingMemberDelete?.points_balance ?? 0) > 0 && pendingMemberDelete?.status === 'active'
            ? 'Understood'
            : 'Delete'
        }
        busy={busy}
        onClose={() => setPendingMemberDelete(null)}
        onConfirm={() => {
          if (
            (pendingMemberDelete?.points_balance ?? 0) > 0 &&
            pendingMemberDelete?.status === 'active'
          ) {
            setPendingMemberDelete(null)
            return
          }
          void confirmMemberDelete()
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

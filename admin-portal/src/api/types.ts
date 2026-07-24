export type ApiErrorBody = {
  error: {
    code: string
    message: string
    fields?: Record<string, string[]>
  }
}

export type PageMeta = {
  current_page: number
  last_page: number
  total: number
  per_page?: number
  summary?: {
    total?: number
    active?: number
    inactive?: number
    invited?: number
    disabled?: number
    individual?: number
    corporate?: number
    members?: number
    with_vin?: number
    makes?: number
    owners?: number
    expired?: number
    expiring?: number
    valid?: number
    requested?: number
    confirmed?: number
    checked_in?: number
    cancelled?: number
    today?: number
    open?: number
    in_progress?: number
    ready?: number
    awaiting_approval?: number
    overdue?: number
    templates?: number
    awaiting_inspection?: number
    completed_today?: number
    categories?: number
    with_min_stock?: number
    brands?: number
    matched?: number
    scoped?: boolean
    total_qty?: number
    total_value?: number
    zero_stock?: number
    low_stock?: number
    movements_today?: number
    receipts?: number
    issues?: number
    adjustments?: number
    draft?: number
    submitted?: number
    approved?: number
    ordered?: number
    received?: number
    open_value?: number
    posted?: number
    with_gstin?: number
    with_email?: number
    paid_total?: number
    paid_this_month?: number
    suppliers_paid?: number
    voided?: number
    present?: number
    absent?: number
    late?: number
    on_leave?: number
    half_day?: number
    scheduled?: number
    completed?: number
    no_show?: number
    sent?: number
    rejected?: number
    partially_paid?: number
    paid?: number
    recorded?: number
    under_review?: number
    suspended?: number
    in_workshop?: number
    retired?: number
    accounts?: number
    exhausted?: number
    redemptions?: number
    featured?: number
    conversions?: number
    members?: number
    points_balance?: number
    lifetime_earned?: number
    lifetime_redeemed?: number
    program_active?: boolean
    closed?: number
  }
  filters?: {
    status?: string | null
    category?: string | null
    brand?: string | null
    q?: string | null
    categories?: string[]
    [key: string]: unknown
  }
}

export type Paginated<T> = {
  data: T
  meta: PageMeta
}

export type BranchRef = {
  uuid: string
  code: string
  name: string
  is_primary?: boolean
  status?: string
}

export type PlatformUser = {
  uuid: string
  name: string
  email: string
  role: string
  role_name?: string
  permissions?: string[]
  realm: 'platform'
}

export type StaffUser = {
  uuid: string
  name: string
  email: string
  phone?: string | null
  status: string
  realm: 'staff'
  tenant?: { slug: string; legal_name: string; status: string } | null
  is_tenant_owner: boolean
  can_access_all_branches: boolean
  access_scope: 'tenant' | 'branch'
  default_branch: BranchRef | null
  roles: { code: string; name: string }[]
  permissions: string[]
  branches: BranchRef[]
}

export type Customer = {
  uuid: string
  customer_type: string
  display_name: string
  email?: string | null
  phone?: string | null
  alt_phone?: string | null
  tax_id?: string | null
  notes?: string | null
  vehicles_count?: number
  vehicles?: { uuid: string; plate_no: string; make?: string; model?: string }[] | null
}

export type Vehicle = {
  uuid: string
  plate_no: string
  vin?: string | null
  make?: string | null
  model?: string | null
  year?: number | null
  color?: string | null
  fuel_type?: string | null
  odometer_unit?: string | null
  last_odometer?: number | null
  notes?: string | null
  fleet_unit_code?: string | null
  fleet_status?: string | null
  assigned_driver?: string | null
  customer?: { uuid: string; display_name: string } | null
  fleet_account?: {
    uuid: string
    account_code: string
    status: string
    customer?: { uuid: string; display_name: string } | null
  } | null
}

export type Appointment = {
  uuid: string
  status: string
  scheduled_start: string
  scheduled_end?: string | null
  checked_in_at?: string | null
  cancelled_at?: string | null
  cancel_reason?: string | null
  source?: string | null
  notes?: string | null
  customer?: { uuid: string; display_name: string; phone?: string | null } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  work_order_id?: number | null
  work_order?: { uuid: string; wo_number: string; status: string } | null
}

export type WorkOrderLine = {
  uuid: string
  line_type: string
  description: string
  qty: number | string
  unit_price: number | string
  tax_amount: number | string
  line_total: number | string
  is_billable: boolean
}

export type WorkOrder = {
  uuid: string
  wo_number: string
  status: string
  priority: string
  complaint?: string | null
  advisor_notes?: string | null
  odometer_in?: number | string | null
  payment_status?: string | null
  promised_at?: string | null
  checked_in_at?: string | null
  ready_at?: string | null
  created_at?: string | null
  is_overdue?: boolean
  customer?: { uuid: string; display_name: string; phone?: string | null } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  lines?: WorkOrderLine[] | null
}

export type Part = {
  uuid: string
  sku: string
  name: string
  brand?: string | null
  category?: string | null
  uom: string
  default_sell_price: number | string
  min_stock?: number | string | null
  max_stock?: number | string | null
  is_active: boolean
  qty_on_hand?: number | string | null
  is_low_stock?: boolean
}

export type StockRow = {
  part_uuid?: string
  sku?: string
  name?: string
  brand?: string | null
  category?: string | null
  uom?: string | null
  min_stock?: number | string | null
  qty_on_hand: number | string
  avg_unit_cost: number | string
  stock_value?: number | string
  is_low_stock?: boolean
  is_zero?: boolean
}

export type StockMovement = {
  uuid: string
  movement_type: string
  qty: number | string
  unit_cost: number | string
  balance_after: number | string
  occurred_at?: string | null
  reason_code?: string | null
  note?: string | null
  part_uuid?: string | null
  sku?: string | null
  name?: string | null
  uom?: string | null
}

export type Supplier = {
  uuid: string
  code?: string | null
  name: string
  phone?: string | null
  email?: string | null
  gstin?: string | null
  address?: string | null
  is_active: boolean
  po_count?: number
}

export type SupplierPayment = {
  uuid: string
  payment_number: string
  status: string
  method: string
  amount: number | string
  payment_date?: string | null
  reference_no?: string | null
  notes?: string | null
  voided_at?: string | null
  void_reason?: string | null
  created_at?: string | null
  supplier?: { uuid: string; name: string; code?: string | null } | null
  purchase_order?: { uuid: string; po_number: string; status: string; total?: number | string } | null
}

export type PurchaseOrderLine = {
  uuid: string
  part_uuid?: string | null
  sku?: string | null
  name?: string | null
  description?: string | null
  qty_ordered: number | string
  qty_received: number | string
  unit_cost: number | string
  line_total: number | string
}

export type PurchaseOrder = {
  uuid: string
  po_number: string
  status: string
  order_date?: string | null
  expected_date?: string | null
  subtotal: number | string
  tax_amount: number | string
  total: number | string
  notes?: string | null
  supplier?: { uuid: string; name: string; code?: string | null } | null
  lines?: PurchaseOrderLine[] | null
  line_count?: number | null
  submitted_at?: string | null
  approved_at?: string | null
  ordered_at?: string | null
  received_at?: string | null
  cancelled_at?: string | null
}

export type PurchaseReturnLine = {
  uuid: string
  part_uuid?: string | null
  sku?: string | null
  name?: string | null
  description?: string | null
  qty: number | string
  unit_cost: number | string
  line_total: number | string
}

export type PurchaseReturn = {
  uuid: string
  return_number: string
  status: string
  reason_code?: string | null
  return_date?: string | null
  subtotal: number | string
  tax_amount: number | string
  total: number | string
  notes?: string | null
  supplier?: { uuid: string; name: string; code?: string | null } | null
  purchase_order?: { uuid: string; po_number: string; status: string } | null
  lines?: PurchaseReturnLine[] | null
  line_count?: number | null
  submitted_at?: string | null
  approved_at?: string | null
  posted_at?: string | null
  cancelled_at?: string | null
}

export type Invoice = {
  uuid: string
  invoice_number: string
  status: string
  invoice_date?: string | null
  due_date?: string | null
  subtotal: number | string
  discount_amount?: number | string
  tax_amount: number | string
  total: number | string
  amount_paid: number | string
  amount_due: number | string
  posted_at?: string | null
  notes?: string | null
  branch?: BranchRef | null
  customer?: {
    uuid: string
    display_name: string
    phone?: string | null
    email?: string | null
    tax_id?: string | null
  } | null
  work_order?: { uuid: string; wo_number: string; status?: string } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  lines?: {
    line_type: string
    description: string
    qty: number | string
    unit_price: number | string
    tax_amount: number | string
    line_total: number | string
  }[] | null
}

export type Estimate = {
  uuid: string
  estimate_number: string
  status: string
  estimate_date?: string | null
  valid_until?: string | null
  subtotal: number | string
  discount_amount?: number | string
  tax_amount: number | string
  total: number | string
  notes?: string | null
  customer_notes?: string | null
  sent_at?: string | null
  approved_at?: string | null
  rejected_at?: string | null
  branch?: BranchRef | null
  customer?: {
    uuid: string
    display_name: string
    phone?: string | null
    email?: string | null
  } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  work_order?: { uuid: string; wo_number: string; status?: string } | null
  lines?: {
    line_type: string
    description: string
    qty: number | string
    unit_price: number | string
    tax_amount: number | string
    line_total: number | string
  }[] | null
}

export type Expense = {
  uuid: string
  expense_number: string
  expense_date: string
  category: string
  title: string
  vendor_name?: string | null
  payment_method: string
  status: string
  amount: number | string
  tax_amount: number | string
  total: number | string
  reference_no?: string | null
  notes?: string | null
  branch?: BranchRef | null
  recorded_by?: { uuid: string; name: string } | null
}

export type WarrantyService = {
  uuid: string
  code: string
  name: string
  description?: string | null
  coverage_months?: number | null
  coverage_km?: number | null
  is_active: boolean
  notes?: string | null
  claims_count?: number
  catalog_service?: { uuid: string; code: string; name: string } | null
}

export type WarrantyClaim = {
  uuid: string
  claim_number: string
  claim_date: string
  status: string
  priority: string
  title: string
  issue_summary?: string | null
  diagnosis?: string | null
  resolution_notes?: string | null
  claimed_amount: number | string
  approved_amount?: number | string | null
  reference_no?: string | null
  submitted_at?: string | null
  resolved_at?: string | null
  branch?: BranchRef | null
  customer?: {
    uuid: string
    display_name: string
    phone?: string | null
    email?: string | null
  } | null
  vehicle?: { uuid: string; plate_no: string; make?: string | null; model?: string | null } | null
  warranty_service?: { uuid: string; code: string; name: string } | null
  work_order?: { uuid: string; wo_number: string } | null
  reported_by?: { uuid: string; name: string } | null
}

export type FleetAccount = {
  uuid: string
  account_code: string
  status: string
  billing_cycle: string
  payment_terms_days: number
  credit_limit?: number | string | null
  account_opened_on?: string | null
  primary_contact_name?: string | null
  primary_contact_phone?: string | null
  primary_contact_email?: string | null
  billing_email?: string | null
  notes?: string | null
  vehicles_count?: number
  customer?: {
    uuid: string
    display_name: string
    phone?: string | null
    email?: string | null
    tax_id?: string | null
    customer_type?: string
  } | null
}

export type FleetContract = {
  uuid: string
  contract_number: string
  title: string
  status: string
  start_date: string
  end_date?: string | null
  signed_on?: string | null
  contract_value: number | string
  billing_cycle: string
  payment_terms_days: number
  vehicle_limit?: number | null
  auto_renew: boolean
  coverage_summary?: string | null
  notes?: string | null
  days_remaining?: number | null
  fleet_account?: {
    uuid: string
    account_code: string
    status: string
    customer?: { uuid: string; display_name: string } | null
  } | null
}

export type MarketingCoupon = {
  uuid: string
  code: string
  name: string
  description?: string | null
  discount_type: 'percent' | 'fixed' | string
  discount_value: number
  currency: string
  max_redemptions?: number | null
  times_redeemed: number
  remaining_redemptions?: number | null
  min_amount?: number | null
  applies_to: string
  is_active: boolean
  status: string
  is_redeemable: boolean
  starts_at?: string | null
  ends_at?: string | null
  notes?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export type MarketingPromotion = {
  uuid: string
  code: string
  title: string
  headline?: string | null
  description?: string | null
  promo_type: string
  discount_type: 'none' | 'percent' | 'fixed' | string
  discount_value?: number | null
  channel: string
  priority: number
  badge_label?: string | null
  is_active: boolean
  featured: boolean
  status: string
  is_live: boolean
  starts_at?: string | null
  ends_at?: string | null
  terms?: string | null
  notes?: string | null
  impressions: number
  conversions: number
  created_at?: string | null
  updated_at?: string | null
}

export type LoyaltyProgram = {
  uuid: string
  name: string
  is_active: boolean
  earn_spend_amount: number
  earn_points: number
  point_value: number
  min_redeem_points: number
  welcome_bonus_points: number
  points_expiry_days?: number | null
  terms?: string | null
  notes?: string | null
}

export type LoyaltyTier = {
  uuid: string
  code: string
  name: string
  min_points: number
  earn_multiplier: number
  benefits?: string | null
  sort_order: number
  is_active: boolean
  members_count?: number
}

export type LoyaltyMember = {
  uuid: string
  member_code: string
  status: string
  points_balance: number
  lifetime_earned: number
  lifetime_redeemed: number
  enrolled_on: string
  notes?: string | null
  customer?: {
    uuid: string
    display_name: string
    phone?: string | null
    email?: string | null
  } | null
  tier?: { uuid: string; code: string; name: string } | null
}

export type TaxRate = {
  uuid: string
  code: string
  name: string
  rate_percent: number | string
  is_inclusive: boolean
  is_active: boolean
}

export type ServiceItem = {
  uuid: string
  code: string
  name: string
  description?: string | null
  duration_minutes?: number | null
  default_price: number | string
  is_active: boolean
  category?: { uuid: string; code: string; name: string } | null
  tax_rate?: {
    uuid: string
    code: string
    name: string
    rate_percent: number | string
  } | null
}

export type Role = {
  uuid: string
  code: string
  name: string
  realm?: 'tenant' | 'platform'
  is_system: boolean
  is_locked: boolean
  is_template?: boolean
  permissions: string[]
  permission_count: number
}

export type PermissionGroup = {
  module: string
  permissions: { code: string; name: string }[]
}

export type StaffMember = {
  uuid: string
  name: string
  email: string
  phone?: string | null
  status: string
  roles: { code: string; name: string; uuid?: string }[]
  branches: BranchRef[]
  permissions?: string[]
}

export type StaffAttendance = {
  uuid: string
  attendance_date: string
  status: string
  check_in_at?: string | null
  check_out_at?: string | null
  notes?: string | null
  branch?: BranchRef | null
  staff_user?: { uuid: string; name: string; email: string } | null
}

export type StaffShift = {
  uuid: string
  shift_date: string
  start_time: string
  end_time: string
  break_minutes: number
  status: string
  notes?: string | null
  branch?: BranchRef | null
  staff_user?: { uuid: string; name: string; email: string } | null
}

export type PlatformTenant = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  timezone?: string
  currency_code?: string
  plan?: { code: string; name: string } | null
  trial_ends_at?: string | null
}

export type Plan = {
  uuid: string
  code: string
  name: string
  max_branches: number | null
  max_users: number | null
  max_storage_mb: number | null
  is_active?: boolean
  monthly_price?: number | null
  currency?: string
  garages_count?: number
  entitlements: { feature_key: string; is_enabled: boolean; limit_value?: number | null }[]
}

export type DashboardReport = {
  as_of: string
  scope: 'tenant' | 'branch'
  kpis: {
    open_jobs: number
    appointments_today: number
    revenue_today: number
    revenue_mtd: number
    invoiced_today: number
    receivables: number
    low_stock_alerts: number
    overdue_jobs: number
  }
  jobs_by_status: Record<string, number>
  aging_buckets: { '0_2': number; '3_7': number; '8_14': number; '15_plus': number }
  low_stock: {
    part_uuid: string
    sku: string
    name: string
    qty_on_hand: number
    min_stock: number
    branch?: BranchRef | null
  }[]
  branches?: {
    uuid: string
    code: string
    name: string
    open_jobs: number
    appointments_today: number
    revenue_today: number
  }[]
  recent_work_orders: { uuid: string; wo_number: string; status: string; customer?: string | null }[]
  todays_appointments: {
    uuid: string
    scheduled_start?: string | null
    status: string
    customer?: string | null
  }[]
  recent_invoices: {
    uuid: string
    invoice_number: string
    status: string
    total: number
    amount_due: number
    invoice_date?: string | null
  }[]
}

export type AgingReport = {
  summary: {
    buckets: { '0_2': number; '3_7': number; '8_14': number; '15_plus': number }
    overdue: number
    open_total: number
  }
  rows: {
    uuid: string
    wo_number: string
    status: string
    age_days: number
    promised_at?: string | null
    is_overdue: boolean
    customer?: string | null
    vehicle_plate?: string | null
  }[]
  advisor_productivity: {
    advisor?: { uuid: string; name: string } | null
    jobs_total: number
    jobs_open: number
    jobs_completed: number
  }[]
}

export type SalesReport = {
  from: string
  to: string
  totals: {
    invoice_count: number
    subtotal: number
    tax_amount: number
    total: number
    amount_paid: number
    amount_due: number
  }
  by_branch: { branch_code: string; invoice_count: number; total: number }[]
  by_advisor: { advisor: string; invoice_count: number; total: number }[]
  rows: {
    uuid: string
    invoice_number: string
    invoice_date?: string | null
    status: string
    total: number
    amount_due: number
    customer?: string | null
    advisor?: { uuid: string; name: string } | null
  }[]
}

export type CustomerReport = {
  from: string
  to: string
  totals: {
    customer_count: number
    invoice_count: number
    total: number
    amount_paid: number
    amount_due: number
    open_jobs: number
  }
  rows: {
    customer: {
      uuid?: string | null
      name: string
      phone?: string | null
      email?: string | null
    }
    invoice_count: number
    total: number
    amount_paid: number
    amount_due: number
    last_invoice_date?: string | null
    jobs_in_period: number
    open_jobs: number
  }[]
}

export type InventoryValuationReport = {
  totals: {
    line_count: number
    qty_on_hand: number
    valuation: number
    low_stock_count: number
  }
  rows: {
    part_uuid: string
    sku: string
    name: string
    qty_on_hand: number
    avg_unit_cost: number
    valuation: number
    min_stock: number
    is_low: boolean
    branch?: BranchRef | null
  }[]
}

export type InventoryMovementsReport = {
  from: string
  to: string
  by_type: { movement_type: string; count: number; qty_net: number }[]
  rows: {
    uuid: string
    movement_type: string
    qty: number
    balance_after: number
    occurred_at?: string | null
    part: { uuid: string; sku: string; name: string }
    branch?: BranchRef | null
  }[]
}

export type ProfitLossReport = {
  period: {
    from: string
    to: string
    previous_from: string
    previous_to: string
  }
  summary: {
    invoice_count: number
    expense_count: number
    revenue_gross: number
    discounts: number
    net_sales: number
    tax_collected: number
    revenue_total: number
    amount_paid: number
    amount_due: number
    expenses: number
    net_profit: number
    margin_percent?: number | null
    previous_net_sales: number
    previous_expenses: number
    previous_net_profit: number
    net_profit_change: number
  }
  lines: {
    section: string
    label: string
    amount: number
    emphasize?: boolean
    memo?: boolean
  }[]
  expenses_by_category: { category: string; count: number; total: number }[]
  trend: {
    period: string
    net_sales: number
    expenses: number
    net_profit: number
    invoice_count: number
    expense_count: number
  }[]
  generated_at?: string
}

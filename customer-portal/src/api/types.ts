export type TenantProfile = {
  uuid: string
  slug: string
  legal_name: string
  trade_name?: string | null
  status: string
  timezone?: string
  currency_code?: string
}

export type CustomerUser = {
  uuid: string
  name: string
  email: string
  phone?: string | null
  role: string
  status: string
  realm: 'customer'
  customer?: { uuid: string; display_name: string } | null
}

export type Vehicle = {
  uuid: string
  plate_no: string
  make?: string | null
  model?: string | null
  year?: number | null
  color?: string | null
  fuel_type?: string | null
  last_odometer?: number | string | null
}

export type Branch = {
  uuid: string
  code: string
  name: string
  city?: string | null
  phone?: string | null
}

export type Appointment = {
  uuid: string
  status: string
  scheduled_start: string
  scheduled_end?: string | null
  notes?: string | null
  source?: string | null
  vehicle?: { uuid: string; plate_no: string } | null
}

export type WorkOrder = {
  uuid: string
  wo_number: string
  status: string
  priority: string
  complaint?: string | null
  promised_at?: string | null
  ready_at?: string | null
  payment_status?: string | null
  checked_in_at?: string | null
  service_started_at?: string | null
  delivered_at?: string | null
  odometer_in?: number | string | null
  customer_notes?: string | null
  vehicle?: {
    uuid: string
    plate_no: string
    make?: string | null
    model?: string | null
    year?: number | null
    color?: string | null
  } | null
  lines?: {
    description: string
    line_type?: string | null
    qty: number | string
    unit_price: number | string
    line_total: number | string
    is_billable?: boolean
  }[]
  timeline?: {
    from_status?: string | null
    to_status: string
    note?: string | null
    at?: string | null
  }[]
}

export type Invoice = {
  uuid: string
  invoice_number: string
  status: string
  invoice_date?: string | null
  due_date?: string | null
  subtotal?: number | string
  discount_amount?: number | string
  tax_amount?: number | string
  total: number | string
  amount_paid: number | string
  amount_due: number | string
  notes?: string | null
  branch?: { name: string; city?: string | null; phone?: string | null } | null
  vehicle?: { uuid: string; plate_no: string } | null
  work_order?: { uuid: string; wo_number: string } | null
  lines?: { description: string; qty: number | string; unit_price: number | string; line_total: number | string }[]
}

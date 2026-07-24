import type { NavSection } from './types'

const owner: NavSection[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    items: [{ to: '/', label: 'Dashboard', live: true, perms: ['reports.view'] }],
  },
  {
    id: 'business',
    label: 'Business Management',
    items: [
      { to: '/settings/garage', label: 'Garage Profile', live: true, perms: ['tenants.settings'] },
      { to: '/settings/branches', label: 'Branch Management', live: true, perms: ['branches.manage'] },
      { to: '/settings/hours', label: 'Working Hours', live: true, perms: ['tenants.settings'] },
      { to: '/settings/bays', label: 'Service Bays', live: true, perms: ['tenants.settings'] },
    ],
  },
  {
    id: 'crm',
    label: 'Customer Management',
    items: [
      { to: '/customers', label: 'Customers', live: true, perms: ['customers.read'] },
      { to: '/customers/groups', label: 'Customer Groups', live: true, perms: ['customers.read'] },
      { to: '/customers/history', label: 'Customer History', live: true, perms: ['customers.read'] },
    ],
  },
  {
    id: 'vehicles',
    label: 'Vehicle Management',
    items: [
      { to: '/vehicles', label: 'Vehicles', live: true, perms: ['vehicles.read'] },
      { to: '/vehicles/history', label: 'Vehicle History', live: true, perms: ['vehicles.read'] },
      { to: '/vehicles/documents', label: 'Vehicle Documents', live: true, perms: ['vehicles.read'] },
    ],
  },
  {
    id: 'appointments',
    label: 'Appointment Management',
    items: [
      { to: '/appointments', label: 'Service Appointments', live: true, perms: ['appointments.manage'] },
      { to: '/appointments/calendar', label: 'Calendar', live: true, perms: ['appointments.manage'] },
    ],
  },
  {
    id: 'work-orders',
    label: 'Work Order Management',
    items: [
      { to: '/job-cards', label: 'Job Cards', live: true, perms: ['work_orders.manage'] },
      { to: '/work-orders', label: 'Work Orders', live: true, perms: ['work_orders.manage'] },
      { to: '/garage-workflow', label: 'Garage Workflow', live: true, perms: ['work_orders.manage'] },
      { to: '/service-progress', label: 'Service Progress', live: true, perms: ['work_orders.manage'] },
    ],
  },
  {
    id: 'inspection',
    label: 'Inspection',
    items: [
      { to: '/vehicle-inspection', label: 'Vehicle Inspection', live: true, perms: ['work_orders.manage'] },
      { to: '/inspection/checklist', label: 'Inspection Checklist', live: true, perms: ['work_orders.qc', 'work_orders.manage'] },
    ],
  },
  {
    id: 'services',
    label: 'Service Management',
    items: [
      { to: '/service-packages', label: 'Service Packages', live: true, perms: ['tenants.settings'] },
      { to: '/labor-charges', label: 'Labor Charges', live: true, perms: ['tenants.settings'] },
      { to: '/service-categories', label: 'Service Categories', live: true, perms: ['tenants.settings'] },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory Management',
    items: [
      { to: '/parts', label: 'Spare Parts', live: true, perms: ['inventory.manage', 'inventory.issue'] },
      { to: '/parts?category=lubricants', label: 'Lubricants', live: true, perms: ['inventory.manage'] },
      { to: '/parts?category=tires', label: 'Tires', live: true, perms: ['inventory.manage'] },
      { to: '/parts?category=batteries', label: 'Batteries', live: true, perms: ['inventory.manage'] },
      { to: '/parts?category=tools', label: 'Tools', live: true, perms: ['inventory.manage'] },
      { to: '/stock', label: 'Stock', live: true, perms: ['inventory.manage', 'inventory.issue'] },
      { to: '/stock/adjustments', label: 'Stock Adjustment', live: true, perms: ['inventory.adjust', 'inventory.manage'] },
    ],
  },
  {
    id: 'purchase',
    label: 'Purchase Management',
    items: [
      { to: '/purchase/orders', label: 'Purchase Orders', live: true, perms: ['inventory.manage'] },
      { to: '/stock/receipts', label: 'Goods Receipt', live: true, perms: ['inventory.manage'] },
      { to: '/purchase/returns', label: 'Purchase Returns', live: true, perms: ['inventory.manage'] },
    ],
  },
  {
    id: 'suppliers',
    label: 'Supplier Management',
    items: [
      { to: '/suppliers', label: 'Suppliers', live: true, perms: ['inventory.manage'] },
      { to: '/suppliers/payments', label: 'Supplier Payments', live: true, perms: ['payments.collect', 'inventory.manage'] },
    ],
  },
  {
    id: 'staff',
    label: 'Staff Management',
    items: [
      { to: '/team', label: 'Employees', live: true, perms: ['users.manage'] },
      { to: '/roles', label: 'Roles', live: true, perms: ['roles.manage', 'users.manage'] },
      { to: '/staff/attendance', label: 'Attendance', live: true, perms: ['users.manage'] },
      { to: '/staff/shifts', label: 'Shift Management', live: true, perms: ['users.manage'] },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      { to: '/estimates', label: 'Estimates', live: true, perms: ['estimates.send', 'work_orders.manage'] },
      { to: '/invoices', label: 'Invoices', live: true, perms: ['invoices.post', 'payments.collect'] },
      { to: '/invoices', label: 'Payments', live: true, perms: ['payments.collect'] },
      { to: '/finance/expenses', label: 'Expenses', live: true, perms: ['invoices.post'] },
      { to: '/catalog', label: 'Taxes', live: true, perms: ['tenants.settings'] },
    ],
  },
  {
    id: 'warranty',
    label: 'Warranty',
    items: [
      { to: '/warranty/claims', label: 'Warranty Claims', live: true, perms: ['work_orders.manage'] },
      { to: '/warranty/services', label: 'Warranty Services', live: true, perms: ['work_orders.manage'] },
    ],
  },
  {
    id: 'fleet',
    label: 'Fleet Management',
    items: [
      { to: '/fleet/customers', label: 'Fleet Customers', live: true, perms: ['customers.read'] },
      { to: '/fleet/contracts', label: 'Fleet Contracts', live: true, perms: ['customers.read'] },
      { to: '/fleet/vehicles', label: 'Fleet Vehicles', live: true, perms: ['vehicles.read'] },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    items: [
      { to: '/marketing/coupons', label: 'Coupons', live: true, perms: ['tenants.settings'] },
      { to: '/marketing/promotions', label: 'Promotions', live: true, perms: ['tenants.settings'] },
      { to: '/marketing/loyalty', label: 'Loyalty Program', live: true, perms: ['tenants.settings'] },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    items: [
      { to: '/reports?tab=sales', label: 'Revenue', live: true, perms: ['reports.view'] },
      { to: '/reports/pnl', label: 'Profit & Loss', live: true, perms: ['reports.view'] },
      { to: '/reports?tab=aging', label: 'Service Reports', live: true, perms: ['reports.view'] },
      { to: '/reports?tab=mechanics', label: 'Mechanic Performance', live: true, perms: ['reports.view'] },
      { to: '/reports?tab=inventory', label: 'Inventory Reports', live: true, perms: ['reports.view'] },
      { to: '/reports?tab=customers', label: 'Customer Reports', live: true, perms: ['reports.view'] },
    ],
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    items: [{ to: '/audit', label: 'Audit Logs', live: true, perms: ['audit.view'] }],
  },
  {
    id: 'settings',
    label: 'Settings',
    items: [
      { to: '/settings', label: 'Settings', live: true, perms: ['tenants.settings'] },
      { to: '/roles', label: 'RBAC', live: true, perms: ['roles.manage', 'users.manage'] },
    ],
  },
]

/** Role-code → menu blueprint (subset of owner where not full owner) */
export const staffNavByRole: Record<string, NavSection[]> = {
  tenant_owner: owner,
  branch_manager: [
    {
      id: 'dashboard',
      label: 'Dashboard',
      items: [{ to: '/', label: 'Dashboard', live: true, perms: ['reports.view'] }],
    },
    {
      id: 'ops',
      label: 'Operations',
      items: [
        { to: '/customers', label: 'Customers', live: true, perms: ['customers.read'] },
        { to: '/vehicles', label: 'Vehicles', live: true, perms: ['vehicles.read'] },
        { to: '/appointments', label: 'Appointments', live: true, perms: ['appointments.manage'] },
        { to: '/work-orders', label: 'Work Orders', live: true, perms: ['work_orders.manage'] },
        { to: '/team', label: 'Mechanics', live: true, perms: ['users.manage'] },
        { to: '/parts', label: 'Inventory', live: true, perms: ['inventory.manage', 'inventory.issue'] },
        { to: '/reports', label: 'Reports', live: true, perms: ['reports.view'] },
      ],
    },
  ],
  service_advisor: [
    {
      id: 'dashboard',
      label: 'Dashboard',
      items: [{ to: '/', label: 'Dashboard', live: true }],
    },
    {
      id: 'front',
      label: 'Front office',
      items: [
        { to: '/customers', label: 'Customers', live: true, perms: ['customers.read'] },
        { to: '/vehicles', label: 'Vehicles', live: true, perms: ['vehicles.read'] },
        { to: '/appointments', label: 'Appointments', live: true, perms: ['appointments.manage'] },
        { to: '/vehicle-inspection', label: 'Vehicle Inspection', live: true, perms: ['work_orders.manage'] },
        { to: '/estimates', label: 'Estimates', live: true, perms: ['estimates.send'] },
        { to: '/work-orders', label: 'Work Orders', live: true, perms: ['work_orders.manage'] },
        { to: '/invoices', label: 'Invoices', live: true, perms: ['invoices.post', 'payments.collect'] },
      ],
    },
  ],
  receptionist: [
    {
      id: 'desk',
      label: 'Reception',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/customers', label: 'Customer Registration', live: true, perms: ['customers.write', 'customers.read'] },
        { to: '/vehicles', label: 'Vehicle Registration', live: true, perms: ['vehicles.write', 'vehicles.read'] },
        { to: '/appointments', label: 'Appointments', live: true, perms: ['appointments.manage'] },
        { to: '/appointments', label: 'Check-in', live: true, perms: ['appointments.manage'] },
        { to: '/service-progress', label: 'Check-out', live: true, perms: ['work_orders.manage', 'appointments.manage'] },
        { to: '/invoices', label: 'Payments', live: true, perms: ['payments.collect'] },
      ],
    },
  ],
  supervisor: [
    {
      id: 'shop',
      label: 'Workshop',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/work-orders', label: 'Work Orders', live: true, perms: ['work_orders.manage'] },
        { to: '/team', label: 'Mechanics', live: true, perms: ['users.manage', 'work_orders.manage'] },
        { to: '/settings/bays', label: 'Service Bays', live: true, perms: ['work_orders.manage'] },
        { to: '/service-progress', label: 'Quality Review', live: true, perms: ['work_orders.qc'] },
        { to: '/work-orders', label: 'Job Assignment', live: true, perms: ['work_orders.manage'] },
      ],
    },
  ],
  technician: [
    {
      id: 'floor',
      label: 'My work',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/work-orders', label: 'Assigned Jobs', live: true, perms: ['work_orders.manage'] },
        { to: '/vehicle-inspection', label: 'Vehicle Inspection', live: true, perms: ['work_orders.manage'] },
        { to: '/work-orders', label: 'Repair Tasks', live: true, perms: ['work_orders.manage'] },
        { to: '/parts', label: 'Parts Request', live: true, perms: ['inventory.issue'] },
        { to: '/work-orders', label: 'Labor Time', live: true, perms: ['work_orders.manage'] },
        { to: '/service-progress', label: 'Job Completion', live: true, perms: ['work_orders.manage'] },
      ],
    },
  ],
  auditor: [
    {
      id: 'audit',
      label: 'Audit',
      items: [
        { to: '/', label: 'Dashboard', live: true, perms: ['reports.view'] },
        { to: '/audit', label: 'Audit Logs', live: true, perms: ['audit.view'] },
        { to: '/reports?tab=sales', label: 'Financial Audit', live: true, perms: ['reports.view'] },
        { to: '/reports?tab=inventory', label: 'Inventory Audit', live: true, perms: ['reports.view'] },
        { to: '/reports?tab=aging', label: 'Work Order Audit', live: true, perms: ['reports.view'] },
        { to: '/team', label: 'Staff Activity', live: false, perms: ['audit.view'] },
        { to: '/reports', label: 'Compliance Reports', live: true, perms: ['reports.view'] },
      ],
    },
  ],
  store_manager: [
    {
      id: 'store',
      label: 'Parts store',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/parts', label: 'Spare Parts', live: true, perms: ['inventory.manage'] },
        { to: '/parts?category=lubricants', label: 'Lubricants', live: true, perms: ['inventory.manage'] },
        { to: '/parts?category=tires', label: 'Tires', live: true, perms: ['inventory.manage'] },
        { to: '/parts?category=batteries', label: 'Batteries', live: true, perms: ['inventory.manage'] },
        { to: '/stock/receipts', label: 'Stock In', live: true, perms: ['inventory.manage'] },
        { to: '/stock', label: 'Stock Out', live: true, perms: ['inventory.issue'] },
        { to: '/stock/adjustments', label: 'Stock Adjustment', live: true, perms: ['inventory.adjust', 'inventory.manage'] },
        { to: '/stock/transfer', label: 'Stock Transfer', live: false, perms: ['inventory.manage'] },
        { to: '/reports?tab=inventory', label: 'Inventory Reports', live: true, perms: ['reports.view'] },
      ],
    },
  ],
  cashier: [
    {
      id: 'cash',
      label: 'Cashier',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/estimates', label: 'Estimates', live: true, perms: ['invoices.post'] },
        { to: '/invoices', label: 'Invoices', live: true, perms: ['invoices.post', 'payments.collect'] },
        { to: '/invoices', label: 'Payments', live: true, perms: ['payments.collect'] },
        { to: '/invoices/refunds', label: 'Refunds', live: false, perms: ['payments.collect'] },
        { to: '/reports?tab=sales', label: 'Daily Collection', live: true, perms: ['reports.view', 'payments.collect'] },
      ],
    },
  ],
  accountant: [
    {
      id: 'finance',
      label: 'Finance',
      items: [
        { to: '/', label: 'Dashboard', live: true, perms: ['reports.view'] },
        { to: '/invoices', label: 'Invoices', live: true, perms: ['invoices.post'] },
        { to: '/invoices', label: 'Payments', live: true, perms: ['payments.collect'] },
        { to: '/finance/expenses', label: 'Expenses', live: true, perms: ['invoices.post'] },
        { to: '/catalog', label: 'Taxes', live: true, perms: ['tenants.settings', 'invoices.post'] },
        { to: '/reports?tab=sales', label: 'Financial Reports', live: true, perms: ['reports.view'] },
        { to: '/reports/pnl', label: 'Profit & Loss', live: true, perms: ['reports.view'] },
      ],
    },
  ],
  quality_inspector: [
    {
      id: 'qc',
      label: 'Quality',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/service-progress', label: 'Completed Jobs', live: true, perms: ['work_orders.qc', 'work_orders.manage'] },
        { to: '/inspection/checklist', label: 'Inspection Checklist', live: true, perms: ['work_orders.qc', 'work_orders.manage'] },
        { to: '/service-progress', label: 'Test Drive', live: true, perms: ['work_orders.qc'] },
        { to: '/service-progress', label: 'Rework Requests', live: true, perms: ['work_orders.qc'] },
        { to: '/service-progress', label: 'Approval', live: true, perms: ['work_orders.qc'] },
      ],
    },
  ],
  purchase_manager: [
    {
      id: 'purchase',
      label: 'Purchasing',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/suppliers', label: 'Suppliers', live: true, perms: ['inventory.manage'] },
        { to: '/purchase/quotations', label: 'Quotations', live: false, perms: ['inventory.manage'] },
        { to: '/purchase/orders', label: 'Purchase Orders', live: true, perms: ['inventory.manage'] },
        { to: '/stock/receipts', label: 'Goods Receipt', live: true, perms: ['inventory.manage'] },
        { to: '/purchase/returns', label: 'Purchase Returns', live: true, perms: ['inventory.manage'] },
        { to: '/reports?tab=inventory', label: 'Reports', live: true, perms: ['reports.view'] },
      ],
    },
  ],
  fleet_manager: [
    {
      id: 'fleet',
      label: 'Fleet',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/fleet/customers', label: 'Fleet Customers', live: true, perms: ['customers.read'] },
        { to: '/fleet/vehicles', label: 'Fleet Vehicles', live: true, perms: ['vehicles.read'] },
        { to: '/appointments', label: 'Maintenance Schedule', live: true, perms: ['appointments.manage'] },
        { to: '/fleet/contracts', label: 'Contracts', live: true, perms: ['customers.read'] },
        { to: '/reports', label: 'Reports', live: true, perms: ['reports.view'] },
      ],
    },
  ],
  support_executive: [
    {
      id: 'support',
      label: 'Support',
      items: [
        { to: '/', label: 'Dashboard', live: true },
        { to: '/customers', label: 'Customers', live: true, perms: ['customers.read'] },
        { to: '/support/complaints', label: 'Complaints', live: false, perms: ['customers.read'] },
        { to: '/support/tickets', label: 'Support Tickets', live: false, perms: ['customers.read'] },
        { to: '/support/feedback', label: 'Feedback', live: false, perms: ['customers.read'] },
        { to: '/warranty/claims', label: 'Warranty Requests', live: true, perms: ['work_orders.manage'] },
      ],
    },
  ],
}

export const defaultStaffNav = owner

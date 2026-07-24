import type { NavSection } from './types'

/** Super Admin (SaaS Platform Owner) sidebar — exact IA */
export const platformNav: NavSection[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    items: [
      { to: '/platform', label: 'Platform Dashboard', live: true, perms: ['platform.dashboard.view'] },
      { to: '/platform/analytics', label: 'SaaS Analytics', live: true, perms: ['platform.analytics.view'] },
      { to: '/platform/revenue', label: 'Revenue Dashboard', live: true, perms: ['platform.revenue.view'] },
      { to: '/platform/health', label: 'System Health', live: true, perms: ['platform.health.view'] },
    ],
  },
  {
    id: 'tenants',
    label: 'Tenant Management',
    items: [
      {
        to: '/platform/tenants',
        label: 'Garages',
        live: true,
        perms: ['platform.tenants.read', 'platform.tenants.manage'],
      },
      {
        to: '/platform/branches',
        label: 'Branches',
        live: true,
        perms: ['platform.branches.manage', 'platform.tenants.read', 'platform.tenants.manage'],
      },
      {
        to: '/platform/plans',
        label: 'Subscription Plans',
        live: true,
        perms: ['platform.plans.read', 'platform.plans.manage'],
      },
      {
        to: '/platform/subscriptions',
        label: 'Active Subscriptions',
        live: true,
        perms: ['platform.subscriptions.manage', 'platform.tenants.read', 'platform.tenants.manage'],
      },
      {
        to: '/platform/trials',
        label: 'Trial Accounts',
        live: true,
        perms: ['platform.subscriptions.manage', 'platform.tenants.read', 'platform.tenants.manage'],
      },
    ],
  },
  {
    id: 'users',
    label: 'User Management',
    items: [
      { to: '/platform/users', label: 'Platform Users', live: true, perms: ['platform.users.manage'] },
      { to: '/platform/roles', label: 'Roles', live: true, perms: ['platform.roles.manage', 'platform.users.manage'] },
      {
        to: '/platform/permissions',
        label: 'Permissions',
        live: true,
        perms: ['platform.roles.manage', 'platform.users.manage'],
      },
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    items: [
      {
        to: '/platform/billing/invoices',
        label: 'Subscription Invoices',
        live: true,
        perms: ['platform.billing.manage'],
      },
      { to: '/platform/billing/payments', label: 'Payments', live: true, perms: ['platform.billing.manage'] },
      { to: '/platform/billing/coupons', label: 'Coupons', live: true, perms: ['platform.billing.manage'] },
      { to: '/platform/billing/taxes', label: 'Taxes', live: true, perms: ['platform.billing.manage'] },
    ],
  },
  {
    id: 'integrations',
    label: 'Integrations',
    items: [
      { to: '/platform/integrations/email', label: 'Email Providers', live: true, perms: ['platform.support'] },
      { to: '/platform/integrations/sms', label: 'SMS Providers', live: true, perms: ['platform.support'] },
      {
        to: '/platform/integrations/whatsapp',
        label: 'WhatsApp Providers',
        live: true,
        perms: ['platform.support'],
      },
      {
        to: '/platform/integrations/payments',
        label: 'Payment Gateways',
        live: true,
        perms: ['platform.billing.manage'],
      },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    items: [
      { to: '/platform/reports/revenue', label: 'Revenue Reports', live: true, perms: ['platform.reports.view'] },
      {
        to: '/platform/reports/subscriptions',
        label: 'Subscription Reports',
        live: true,
        perms: ['platform.reports.view'],
      },
      {
        to: '/platform/reports/tenants',
        label: 'Tenant Reports',
        live: true,
        perms: ['platform.reports.view', 'platform.tenants.read'],
      },
      { to: '/platform/reports/usage', label: 'Usage Reports', live: true, perms: ['platform.reports.view'] },
    ],
  },
  {
    id: 'audit',
    label: 'Audit',
    items: [
      { to: '/platform/audit/logs', label: 'Audit Logs', live: true, perms: ['platform.support'] },
      { to: '/platform/audit/logins', label: 'Login History', live: true, perms: ['platform.support'] },
      { to: '/platform/audit/activity', label: 'Activity Logs', live: true, perms: ['platform.support'] },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    items: [
      { to: '/platform/settings', label: 'Global Settings', live: true, perms: ['platform.support'] },
      { to: '/platform/settings/security', label: 'Security', live: true, perms: ['platform.support'] },
      { to: '/platform/settings/backup', label: 'Backup', live: true, perms: ['platform.support'] },
      { to: '/platform/settings/localization', label: 'Localization', live: true, perms: ['platform.support'] },
      {
        to: '/platform/settings/rbac',
        label: 'RBAC',
        live: true,
        perms: ['platform.roles.manage', 'platform.users.manage'],
      },
    ],
  },
]

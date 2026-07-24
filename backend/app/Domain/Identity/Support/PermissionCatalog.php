<?php

namespace App\Domain\Identity\Support;

final class PermissionCatalog
{
    /**
     * @return array<int, array{code: string, name: string, module: string}>
     */
    public static function all(): array
    {
        return [
            ['code' => 'tenants.settings', 'name' => 'Manage tenant settings', 'module' => 'tenancy'],
            ['code' => 'branches.manage', 'name' => 'Manage branches', 'module' => 'organization'],
            ['code' => 'branches.view_all', 'name' => 'Access all branches', 'module' => 'organization'],
            ['code' => 'users.manage', 'name' => 'Manage staff users', 'module' => 'identity'],
            ['code' => 'roles.manage', 'name' => 'Manage roles', 'module' => 'identity'],
            ['code' => 'customers.write', 'name' => 'Create/update customers', 'module' => 'crm'],
            ['code' => 'customers.read', 'name' => 'View customers', 'module' => 'crm'],
            ['code' => 'vehicles.write', 'name' => 'Create/update vehicles', 'module' => 'vehicle'],
            ['code' => 'vehicles.read', 'name' => 'View vehicles', 'module' => 'vehicle'],
            ['code' => 'appointments.manage', 'name' => 'Manage appointments', 'module' => 'scheduling'],
            ['code' => 'work_orders.manage', 'name' => 'Manage work orders', 'module' => 'work_order'],
            ['code' => 'work_orders.qc', 'name' => 'QC sign-off', 'module' => 'work_order'],
            ['code' => 'estimates.send', 'name' => 'Send estimates', 'module' => 'work_order'],
            ['code' => 'inventory.adjust', 'name' => 'Stock adjustments', 'module' => 'inventory'],
            ['code' => 'inventory.issue', 'name' => 'Issue/return parts', 'module' => 'inventory'],
            ['code' => 'inventory.manage', 'name' => 'Manage parts master', 'module' => 'inventory'],
            ['code' => 'invoices.post', 'name' => 'Post invoices', 'module' => 'billing'],
            ['code' => 'payments.collect', 'name' => 'Collect payments', 'module' => 'billing'],
            ['code' => 'reports.view', 'name' => 'View reports', 'module' => 'reporting'],
            ['code' => 'audit.view', 'name' => 'View audit logs', 'module' => 'audit'],

            // Platform (GMS operator) permissions — used by realm=platform roles
            ['code' => 'platform.dashboard.view', 'name' => 'View platform dashboard', 'module' => 'platform'],
            ['code' => 'platform.analytics.view', 'name' => 'View SaaS analytics', 'module' => 'platform'],
            ['code' => 'platform.revenue.view', 'name' => 'View revenue dashboard', 'module' => 'platform'],
            ['code' => 'platform.health.view', 'name' => 'View system health', 'module' => 'platform'],
            ['code' => 'platform.tenants.manage', 'name' => 'Manage tenants', 'module' => 'platform'],
            ['code' => 'platform.tenants.read', 'name' => 'View tenants', 'module' => 'platform'],
            ['code' => 'platform.branches.manage', 'name' => 'Manage branches (platform)', 'module' => 'platform'],
            ['code' => 'platform.plans.manage', 'name' => 'Manage plans', 'module' => 'platform'],
            ['code' => 'platform.plans.read', 'name' => 'View plans', 'module' => 'platform'],
            ['code' => 'platform.subscriptions.manage', 'name' => 'Manage subscriptions', 'module' => 'platform'],
            ['code' => 'platform.users.manage', 'name' => 'Manage platform users', 'module' => 'platform'],
            ['code' => 'platform.roles.manage', 'name' => 'Manage platform roles & permissions', 'module' => 'platform'],
            ['code' => 'platform.billing.manage', 'name' => 'Manage SaaS billing', 'module' => 'platform'],
            ['code' => 'platform.reports.view', 'name' => 'View platform reports', 'module' => 'platform'],
            ['code' => 'platform.support', 'name' => 'Support tools', 'module' => 'platform'],
        ];
    }

    /**
     * System role templates and their permission codes.
     *
     * @return array<string, array{name: string, permissions: list<string>}>
     */
    public static function roleTemplates(): array
    {
        $all = array_column(self::all(), 'code');
        $tenantOnly = array_values(array_filter(
            $all,
            fn (string $code) => ! str_starts_with($code, 'platform.')
        ));

        return [
            'tenant_owner' => [
                'name' => 'Tenant Owner',
                'permissions' => $tenantOnly,
            ],
            'branch_manager' => [
                'name' => 'Branch Manager',
                'permissions' => [
                    'branches.manage', 'users.manage', 'customers.write', 'customers.read',
                    'vehicles.write', 'vehicles.read', 'appointments.manage', 'work_orders.manage',
                    'work_orders.qc', 'estimates.send', 'inventory.manage', 'inventory.issue',
                    'inventory.adjust', 'invoices.post', 'payments.collect', 'reports.view',
                ],
            ],
            'service_advisor' => [
                'name' => 'Service Advisor',
                'permissions' => [
                    'customers.write', 'customers.read', 'vehicles.write', 'vehicles.read',
                    'appointments.manage', 'work_orders.manage', 'estimates.send', 'reports.view',
                ],
            ],
            'technician' => [
                'name' => 'Technician',
                'permissions' => [
                    'customers.read', 'vehicles.read', 'work_orders.manage', 'inventory.issue',
                ],
            ],
            'supervisor' => [
                'name' => 'Supervisor / QC',
                'permissions' => [
                    'customers.read', 'vehicles.read', 'work_orders.manage', 'work_orders.qc',
                    'appointments.manage', 'reports.view',
                ],
            ],
            'store_manager' => [
                'name' => 'Store Manager',
                'permissions' => [
                    'inventory.manage', 'inventory.issue', 'inventory.adjust', 'reports.view',
                ],
            ],
            'cashier' => [
                'name' => 'Cashier',
                'permissions' => [
                    'customers.read', 'invoices.post', 'payments.collect',
                ],
            ],
            'accountant' => [
                'name' => 'Accountant',
                'permissions' => [
                    'customers.read', 'invoices.post', 'payments.collect', 'reports.view', 'audit.view',
                ],
            ],
            'receptionist' => [
                'name' => 'Receptionist',
                'permissions' => [
                    'customers.write', 'customers.read', 'vehicles.write', 'vehicles.read', 'appointments.manage',
                ],
            ],
            'auditor' => [
                'name' => 'Read-Only Auditor',
                'permissions' => [
                    'customers.read', 'vehicles.read', 'reports.view', 'audit.view',
                ],
            ],
            'quality_inspector' => [
                'name' => 'Quality Inspector',
                'permissions' => [
                    'customers.read', 'vehicles.read', 'work_orders.manage', 'work_orders.qc', 'reports.view',
                ],
            ],
            'purchase_manager' => [
                'name' => 'Purchase Manager',
                'permissions' => [
                    'inventory.manage', 'inventory.adjust', 'inventory.issue', 'reports.view',
                ],
            ],
            'fleet_manager' => [
                'name' => 'Fleet Manager',
                'permissions' => [
                    'customers.read', 'customers.write', 'vehicles.read', 'vehicles.write',
                    'appointments.manage', 'work_orders.manage', 'reports.view',
                ],
            ],
            'support_executive' => [
                'name' => 'Customer Support Executive',
                'permissions' => [
                    'customers.read', 'customers.write', 'vehicles.read', 'work_orders.manage', 'reports.view',
                ],
            ],
        ];
    }

    /**
     * Platform (GMS operator) role templates — stored in `roles` with realm=platform.
     *
     * @return array<string, array{name: string, permissions: list<string>}>
     */
    public static function platformRoleTemplates(): array
    {
        $platform = array_values(array_filter(
            array_column(self::all(), 'code'),
            fn (string $code) => str_starts_with($code, 'platform.')
        ));

        return [
            'platform_owner' => [
                'name' => 'Platform Owner',
                'permissions' => $platform,
            ],
            'platform_user' => [
                'name' => 'Platform User',
                'permissions' => [
                    'platform.dashboard.view',
                    'platform.tenants.read',
                    'platform.plans.read',
                    'platform.support',
                ],
            ],
        ];
    }
}

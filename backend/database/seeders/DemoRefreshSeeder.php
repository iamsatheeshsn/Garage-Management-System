<?php

namespace Database\Seeders;

use App\Domain\Billing\Models\Expense;
use App\Domain\Billing\Models\Invoice;
use App\Domain\Billing\Models\InvoiceLine;
use App\Domain\Billing\Models\Payment;
use App\Domain\Billing\Models\PaymentAllocation;
use App\Domain\Billing\Models\SubscriptionCoupon;
use App\Domain\Billing\Models\SubscriptionInvoice;
use App\Domain\Billing\Models\SubscriptionPayment;
use App\Domain\Billing\Models\SubscriptionTaxRate;
use App\Domain\Catalog\Models\ServiceCategory;
use App\Domain\Catalog\Models\ServiceItem;
use App\Domain\Catalog\Models\ServicePackage;
use App\Domain\Catalog\Models\ServicePackageItem;
use App\Domain\Catalog\Models\TaxRate;
use App\Domain\Crm\Models\Customer;
use App\Domain\Crm\Models\CustomerGroup;
use App\Domain\Fleet\Models\FleetAccount;
use App\Domain\Fleet\Models\FleetContract;
use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Identity\Support\PermissionCatalog;
use App\Domain\Integrations\Models\EmailProvider;
use App\Domain\Integrations\Models\PaymentGateway;
use App\Domain\Integrations\Models\SmsProvider;
use App\Domain\Integrations\Models\WhatsAppProvider;
use App\Domain\Inventory\Models\Part;
use App\Domain\Inventory\Models\StockBalance;
use App\Domain\Marketing\Models\LoyaltyMember;
use App\Domain\Marketing\Models\LoyaltyProgram;
use App\Domain\Marketing\Models\LoyaltyTier;
use App\Domain\Marketing\Models\MarketingCoupon;
use App\Domain\Marketing\Models\MarketingPromotion;
use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Bay;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Models\BranchWorkingHour;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Purchasing\Models\PurchaseOrder;
use App\Domain\Purchasing\Models\PurchaseOrderLine;
use App\Domain\Purchasing\Models\Supplier;
use App\Domain\Purchasing\Models\SupplierPayment;
use App\Domain\Scheduling\Enums\AppointmentStatus;
use App\Domain\Scheduling\Models\Appointment;
use App\Domain\Shared\Models\AuditLog;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\PlanEntitlement;
use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Tenancy\Services\TenantSettingsService;
use App\Domain\Vehicle\Models\Vehicle;
use App\Domain\Vehicle\Models\VehicleDocument;
use App\Domain\Warranty\Models\WarrantyClaim;
use App\Domain\Warranty\Models\WarrantyService;
use App\Domain\WorkOrder\Enums\WorkOrderStatus;
use App\Domain\WorkOrder\Models\WorkOrder;
use App\Domain\WorkOrder\Models\WorkOrderLine;
use App\Domain\WorkOrder\Models\WorkOrderStatusHistory;
use App\Domain\Workforce\Models\StaffAttendance;
use App\Domain\Workforce\Models\StaffShift;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Flush operational data (keep permissions + platform/tenant role catalog),
 * recreate demo tenant users for every role, and fill modules with 10+ rows.
 *
 * Password for all logins: Password123
 */
class DemoRefreshSeeder extends Seeder
{
    public const PASSWORD = 'Password123';

    /** @var list<array{realm:string,email:string,name:string,role:string,password:string}> */
    public array $credentials = [];

    public function run(): void
    {
        $this->command?->info('Flushing non-RBAC data…');
        $this->flushOperationalData();

        $rbac = app(RbacService::class);
        $rbac->syncPermissionCatalog();
        $rbac->provisionPlatformRoles();

        $this->command?->info('Seeding foundation + users…');
        [$tenant, $branch, $owner] = $this->seedFoundation($rbac);

        $this->command?->info('Seeding operational demo data (10+ per area)…');
        $this->seedCatalog($tenant, $branch);
        $customers = $this->seedCustomersAndVehicles($tenant);
        $this->seedCustomerUsers($tenant, $customers);
        $this->seedAppointmentsAndJobs($tenant, $branch, $customers, $owner);
        $this->seedPurchasing($tenant, $branch, $owner);
        $this->seedWorkforce($tenant, $branch, $owner);
        $this->seedFleetMarketingWarranty($tenant, $customers);
        $this->seedPlatformExtras($tenant);
        $this->seedAudit($tenant, $owner);

        $this->command?->info('Demo refresh complete.');
        $this->printCredentials();
    }

    protected function flushOperationalData(): void
    {
        $keep = [
            'permissions',
            'roles',
            'role_permission',
            'migrations',
            'cache',
            'cache_locks',
            'jobs',
            'job_batches',
            'failed_jobs',
            'password_reset_tokens',
        ];

        $tables = array_map(
            fn ($row) => array_values((array) $row)[0],
            DB::select('SHOW TABLES')
        );

        // Drop tenant-scoped roles; keep platform roles + all permissions.
        $tenantRoleIds = Role::query()->withoutGlobalScopes()->whereNotNull('tenant_id')->pluck('id');
        if ($tenantRoleIds->isNotEmpty()) {
            DB::table('role_permission')->whereIn('role_id', $tenantRoleIds)->delete();
            DB::table('staff_user_role')->whereIn('role_id', $tenantRoleIds)->delete();
            Role::query()->withoutGlobalScopes()->whereIn('id', $tenantRoleIds)->delete();
        }

        Schema::disableForeignKeyConstraints();
        foreach ($tables as $table) {
            if (in_array($table, $keep, true)) {
                continue;
            }
            DB::table($table)->truncate();
        }
        Schema::enableForeignKeyConstraints();
    }

    /**
     * @return array{0: Tenant, 1: Branch, 2: StaffUser}
     */
    protected function seedFoundation(RbacService $rbac): array
    {
        $settings = app(TenantSettingsService::class);
        $numberSeries = app(NumberSeriesService::class);

        $starter = Plan::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'starter',
            'name' => 'Starter',
            'max_branches' => 1,
            'max_users' => 10,
            'max_storage_mb' => 2048,
            'is_active' => true,
            'meta_json' => ['monthly_price' => 1999, 'currency' => 'INR'],
        ]);
        $growth = Plan::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'growth',
            'name' => 'Growth',
            'max_branches' => 5,
            'max_users' => 50,
            'max_storage_mb' => 10240,
            'is_active' => true,
            'meta_json' => ['monthly_price' => 4999, 'currency' => 'INR'],
        ]);
        foreach ([$starter, $growth] as $plan) {
            PlanEntitlement::query()->create([
                'plan_id' => $plan->id,
                'feature_key' => 'inventory.transfers',
                'is_enabled' => $plan->code !== 'starter',
            ]);
            PlanEntitlement::query()->create([
                'plan_id' => $plan->id,
                'feature_key' => 'billing.cashier_sessions',
                'is_enabled' => $plan->code !== 'starter',
            ]);
        }

        $tenant = Tenant::query()->create([
            'uuid' => (string) Str::uuid(),
            'slug' => 'demo',
            'legal_name' => 'Demo Garage Pvt Ltd',
            'trade_name' => 'Demo Garage',
            'status' => TenantStatus::Active,
            'plan_id' => $growth->id,
            'timezone' => 'Asia/Kolkata',
            'currency_code' => 'INR',
            'locale' => 'en',
        ]);
        $rbac->provisionTenantRoles($tenant);
        $settings->seedDefaults($tenant);

        $branch = Branch::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => 'HQ',
            'name' => 'Head Office',
            'status' => BranchStatus::Active,
            'city' => 'Mumbai',
            'country_code' => 'IN',
            'phone' => '022-4000-1000',
        ]);
        $branchWest = Branch::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => 'WEST',
            'name' => 'Andheri West',
            'status' => BranchStatus::Active,
            'city' => 'Mumbai',
            'country_code' => 'IN',
            'phone' => '022-4000-2000',
        ]);
        $numberSeries->ensureDefaults($tenant->id, $branch->id);
        $numberSeries->ensureDefaults($tenant->id, $branchWest->id);

        foreach (range(0, 6) as $dow) {
            BranchWorkingHour::query()->withoutGlobalScopes()->create([
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'weekday' => $dow,
                'opens_at' => $dow === 0 ? null : '09:00:00',
                'closes_at' => $dow === 0 ? null : '18:00:00',
            ]);
        }

        foreach (range(1, 10) as $i) {
            Bay::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'code' => 'BAY-'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'name' => 'Service Bay '.$i,
                'is_active' => true,
            ]);
        }

        // Platform users
        $this->addCred('platform', 'platform@gms.local', 'Platform Super Admin', 'platform_owner');
        PlatformUser::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Platform Super Admin',
            'email' => 'platform@gms.local',
            'password' => self::PASSWORD,
            'role' => 'platform_owner',
            'is_active' => true,
        ]);
        $this->addCred('platform', 'platform.user@gms.local', 'Platform Operator', 'platform_user');
        PlatformUser::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Platform Operator',
            'email' => 'platform.user@gms.local',
            'password' => self::PASSWORD,
            'role' => 'platform_user',
            'is_active' => true,
        ]);

        // One staff user per tenant role
        $owner = null;
        foreach (PermissionCatalog::roleTemplates() as $code => $meta) {
            $local = str_replace('_', '.', $code);
            $email = $code === 'tenant_owner' ? 'owner@demo.local' : "{$local}@demo.local";
            $name = $meta['name'].' User';
            $user = StaffUser::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'email' => $email,
                'name' => $name,
                'password' => self::PASSWORD,
                'status' => StaffUserStatus::Active,
                'default_branch_id' => $branch->id,
                'phone' => '90000'.str_pad((string) random_int(10000, 99999), 5, '0', STR_PAD_LEFT),
            ]);
            $role = Role::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->where('code', $code)
                ->first();
            if ($role) {
                $user->roles()->sync([$role->id]);
            }
            $user->branches()->sync([
                $branch->id => ['is_primary' => true],
                $branchWest->id => ['is_primary' => false],
            ]);
            $this->addCred('staff', $email, $name, $code);
            if ($code === 'tenant_owner') {
                $owner = $user;
            }
        }

        return [$tenant, $branch, $owner];
    }

    protected function seedCatalog(Tenant $tenant, Branch $branch): void
    {
        $gst = TaxRate::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => 'GST18',
            'name' => 'GST 18%',
            'rate_percent' => 18,
            'is_inclusive' => false,
            'is_active' => true,
        ]);
        TaxRate::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => 'GST5',
            'name' => 'GST 5%',
            'rate_percent' => 5,
            'is_inclusive' => false,
            'is_active' => true,
        ]);

        $categories = [];
        foreach (['Periodic', 'Brakes', 'AC', 'Electrical', 'Body', 'Engine', 'Tyres', 'Detailing', 'Diagnostics', 'Accessories'] as $i => $name) {
            $categories[] = ServiceCategory::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'CAT-'.str_pad((string) ($i + 1), 2, '0', STR_PAD_LEFT),
                'name' => $name,
                'is_active' => true,
            ]);
        }

        $services = [
            ['OIL', 'Engine Oil Change', 60, 1499],
            ['INSP', 'General Inspection', 45, 799],
            ['BRAKE', 'Brake Pad Replacement', 120, 3499],
            ['AC', 'AC Gas Top-up', 90, 2499],
            ['WHEEL', 'Wheel Alignment', 60, 999],
            ['BAT', 'Battery Replacement', 45, 1999],
            ['SPARK', 'Spark Plug Replacement', 60, 1299],
            ['FILTER', 'Air Filter Replacement', 30, 699],
            ['DETAIL', 'Full Car Detailing', 180, 3999],
            ['DIAG', 'OBD Diagnostics', 40, 899],
            ['COOL', 'Coolant Flush', 75, 1599],
            ['CLUTCH', 'Clutch Overhaul', 300, 8999],
        ];
        $serviceModels = [];
        foreach ($services as $i => [$code, $name, $mins, $price]) {
            $serviceModels[] = ServiceItem::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => $code,
                'name' => $name,
                'description' => $name.' labour package',
                'duration_minutes' => $mins,
                'default_price' => $price,
                'tax_rate_id' => $gst->id,
                'service_category_id' => $categories[$i % count($categories)]->id,
                'is_active' => true,
            ]);
        }

        $pkg = ServicePackage::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'code' => 'PKG-BASIC',
            'name' => 'Basic Service Package',
            'package_price' => 2999,
            'is_active' => true,
        ]);
        foreach (array_slice($serviceModels, 0, 3) as $svc) {
            ServicePackageItem::query()->create([
                'tenant_id' => $tenant->id,
                'service_package_id' => $pkg->id,
                'service_id' => $svc->id,
                'qty' => 1,
            ]);
        }

        $parts = [
            ['SKU-OIL-5W30', 'Engine Oil 5W-30 4L', 'Castrol', 'Lubricants', 2200],
            ['SKU-PAD-FR', 'Front Brake Pads', 'Bosch', 'Brakes', 1800],
            ['SKU-PAD-RR', 'Rear Brake Pads', 'Bosch', 'Brakes', 1400],
            ['SKU-FIL-AIR', 'Air Filter', 'Mann', 'Filters', 450],
            ['SKU-FIL-OIL', 'Oil Filter', 'Mann', 'Filters', 350],
            ['SKU-BAT-45', 'Battery 45Ah', 'Exide', 'Electrical', 5200],
            ['SKU-SPARK', 'Spark Plug Iridium', 'NGK', 'Engine', 650],
            ['SKU-WIPER', 'Wiper Blade Pair', 'Bosch', 'Accessories', 799],
            ['SKU-COOL', 'Coolant 3L', 'Shell', 'Lubricants', 680],
            ['SKU-AC-GAS', 'AC Refrigerant R134a', 'Refron', 'AC', 1200],
            ['SKU-TYRE', 'Tyre 185/65 R15', 'MRF', 'Tyres', 4500],
            ['SKU-DISC', 'Brake Disc Rotor', 'Brembo', 'Brakes', 3200],
        ];
        foreach ($parts as $i => [$sku, $name, $brand, $cat, $price]) {
            $part = Part::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'sku' => $sku,
                'name' => $name,
                'brand' => $brand,
                'category' => $cat,
                'uom' => 'ea',
                'tax_rate_id' => $gst->id,
                'default_sell_price' => $price,
                'min_stock' => 2,
                'max_stock' => 50,
                'is_active' => true,
            ]);
            StockBalance::query()->create([
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'part_id' => $part->id,
                'qty_on_hand' => 10 + $i,
                'avg_unit_cost' => round($price * 0.7, 2),
            ]);
        }
    }

    /**
     * @return list<Customer>
     */
    protected function seedCustomersAndVehicles(Tenant $tenant): array
    {
        $groups = [];
        foreach (['Retail', 'Fleet', 'VIP', 'Walk-in', 'Corporate', 'Insurance', 'Warranty', 'Online', 'Referral', 'Staff'] as $i => $name) {
            $groups[] = CustomerGroup::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'GRP-'.str_pad((string) ($i + 1), 2, '0', STR_PAD_LEFT),
                'name' => $name,
            ]);
        }

        $makes = [
            ['Honda', 'City'], ['Maruti', 'Swift'], ['Hyundai', 'Creta'], ['Tata', 'Nexon'],
            ['Toyota', 'Innova'], ['Mahindra', 'XUV700'], ['Kia', 'Seltos'], ['VW', 'Polo'],
            ['Skoda', 'Slavia'], ['Renault', 'Kiger'], ['MG', 'Astor'], ['Nissan', 'Magnite'],
        ];
        $customers = [];
        foreach (range(1, 12) as $i) {
            [$make, $model] = $makes[$i - 1];
            $customer = Customer::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'customer_type' => $i % 4 === 0 ? 'company' : 'individual',
                'display_name' => $i === 1 ? 'Demo Customer' : "Customer {$i}",
                'email' => $i === 1 ? 'customer@demo.local' : "customer{$i}@demo.local",
                'phone' => '98'.str_pad((string) (10000000 + $i), 8, '0', STR_PAD_LEFT),
                'notes' => 'Seeded demo customer',
            ]);
            $customers[] = $customer;
            $customer->groups()->attach($groups[($i - 1) % count($groups)]->id, ['tenant_id' => $tenant->id]);

            $plate = sprintf('MH12%c%c%04d', 65 + (($i - 1) % 26), 65 + (($i * 3) % 26), 1000 + $i);
            Vehicle::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'customer_id' => $customer->id,
                'plate_no' => $plate,
                'plate_no_normalized' => Vehicle::normalizePlate($plate),
                'make' => $make,
                'model' => $model,
                'year' => 2016 + ($i % 8),
                'color' => ['Silver', 'White', 'Black', 'Red', 'Blue'][($i - 1) % 5],
                'fuel_type' => $i % 3 === 0 ? 'diesel' : 'petrol',
                'odometer_unit' => 'km',
                'last_odometer' => 8000 + $i * 1500,
            ]);

            VehicleDocument::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'vehicle_id' => Vehicle::query()->withoutGlobalScopes()->where('customer_id', $customer->id)->value('id'),
                'doc_type' => 'insurance',
                'title' => 'Insurance policy',
                'document_number' => 'INS-'.$i.'-2026',
                'issued_on' => now()->subMonths(2)->toDateString(),
                'expires_on' => now()->addMonths(10)->toDateString(),
                'notes' => 'Comprehensive cover',
                'disk' => 'local',
                'path' => 'demo/insurance-'.$i.'.pdf',
                'original_name' => 'insurance-'.$i.'.pdf',
                'mime_type' => 'application/pdf',
                'size_bytes' => 1024,
            ]);
        }

        return $customers;
    }

    /**
     * @param  list<Customer>  $customers
     */
    protected function seedCustomerUsers(Tenant $tenant, array $customers): void
    {
        foreach (array_slice($customers, 0, 10) as $i => $customer) {
            $email = $customer->email;
            $name = $customer->display_name;
            CustomerUser::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'customer_id' => $customer->id,
                'name' => $name,
                'email' => $email,
                'phone' => $customer->phone,
                'password' => self::PASSWORD,
                'role' => 'customer',
                'status' => 'active',
            ]);
            $this->addCred('customer', $email, $name, 'customer');
        }
    }

    /**
     * @param  list<Customer>  $customers
     */
    protected function seedAppointmentsAndJobs(Tenant $tenant, Branch $branch, array $customers, StaffUser $owner): void
    {
        $statuses = [
            AppointmentStatus::Requested,
            AppointmentStatus::Confirmed,
            AppointmentStatus::CheckedIn,
            AppointmentStatus::Completed,
            AppointmentStatus::Cancelled,
            AppointmentStatus::NoShow,
            AppointmentStatus::Confirmed,
            AppointmentStatus::Requested,
            AppointmentStatus::CheckedIn,
            AppointmentStatus::Completed,
            AppointmentStatus::Confirmed,
            AppointmentStatus::Requested,
        ];
        $woStatuses = [
            WorkOrderStatus::Inspection,
            WorkOrderStatus::InProgress,
            WorkOrderStatus::EstimatePending,
            WorkOrderStatus::Ready,
            WorkOrderStatus::Qc,
            WorkOrderStatus::Approved,
            WorkOrderStatus::PartsPending,
            WorkOrderStatus::Delivered,
            WorkOrderStatus::CheckedIn,
            WorkOrderStatus::AwaitingApproval,
            WorkOrderStatus::InProgress,
            WorkOrderStatus::Closed,
        ];

        $services = ServiceItem::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->get();

        foreach (range(1, 12) as $i) {
            $customer = $customers[$i - 1];
            $vehicle = Vehicle::query()->withoutGlobalScopes()->where('customer_id', $customer->id)->first();
            $start = now()->addDays($i - 4)->setTime(10 + ($i % 6), 0);

            $appt = Appointment::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'customer_id' => $customer->id,
                'vehicle_id' => $vehicle->id,
                'service_id' => $services[($i - 1) % $services->count()]->id,
                'status' => $statuses[$i - 1],
                'scheduled_start' => $start,
                'scheduled_end' => (clone $start)->addHour(),
                'source' => $i % 2 === 0 ? 'customer_portal' : 'admin',
                'notes' => 'Service request #'.$i,
            ]);

            $wo = WorkOrder::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'wo_number' => 'WO-'.str_pad((string) $i, 6, '0', STR_PAD_LEFT),
                'appointment_id' => $appt->id,
                'customer_id' => $customer->id,
                'vehicle_id' => $vehicle->id,
                'status' => $woStatuses[$i - 1],
                'priority' => $i % 5 === 0 ? 'high' : 'normal',
                'complaint' => ['Brake noise', 'Oil change', 'AC not cooling', 'Battery weak', 'Vibration'][($i - 1) % 5],
                'checked_in_at' => now()->subDays(max(0, 5 - $i)),
                'odometer_in' => 10000 + $i * 1200,
                'promised_at' => now()->addDays(2),
                'payment_status' => in_array($woStatuses[$i - 1], [WorkOrderStatus::Delivered, WorkOrderStatus::Closed], true) ? 'paid' : null,
            ]);
            $appt->forceFill(['work_order_id' => $wo->id])->save();

            WorkOrderStatusHistory::query()->create([
                'tenant_id' => $tenant->id,
                'work_order_id' => $wo->id,
                'from_status' => 'checked_in',
                'to_status' => $woStatuses[$i - 1]->value,
                'changed_by_type' => 'staff_user',
                'changed_by_id' => $owner->id,
                'note' => 'Seeded status',
                'created_at' => now()->subHours($i),
            ]);

            WorkOrderLine::query()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'work_order_id' => $wo->id,
                'line_type' => 'labor',
                'description' => $services[($i - 1) % $services->count()]->name,
                'qty' => 1,
                'unit_price' => $services[($i - 1) % $services->count()]->default_price,
                'line_total' => $services[($i - 1) % $services->count()]->default_price,
                'is_billable' => true,
                'sort_order' => 1,
            ]);
            WorkOrderLine::query()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'work_order_id' => $wo->id,
                'line_type' => 'part',
                'description' => 'Consumables / parts',
                'qty' => 1,
                'unit_price' => 500 + $i * 50,
                'line_total' => 500 + $i * 50,
                'is_billable' => true,
                'sort_order' => 2,
            ]);

            $subtotal = (float) $services[($i - 1) % $services->count()]->default_price + 500 + $i * 50;
            $tax = round($subtotal * 0.18, 2);
            $total = $subtotal + $tax;
            $paid = in_array($woStatuses[$i - 1], [WorkOrderStatus::Delivered, WorkOrderStatus::Closed], true);
            $invoice = Invoice::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'work_order_id' => $wo->id,
                'customer_id' => $customer->id,
                'invoice_number' => 'INV-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'status' => $paid ? 'paid' : 'posted',
                'invoice_date' => now()->subDays(12 - $i)->toDateString(),
                'due_date' => now()->addDays($i)->toDateString(),
                'subtotal' => $subtotal,
                'discount_amount' => 0,
                'tax_amount' => $tax,
                'total' => $total,
                'amount_paid' => $paid ? $total : ($i % 3 === 0 ? round($total / 2, 2) : 0),
                'amount_due' => $paid ? 0 : ($i % 3 === 0 ? round($total / 2, 2) : $total),
                'posted_at' => now()->subDays(12 - $i),
                'notes' => 'Demo invoice '.$i,
            ]);
            foreach ($wo->lines as $line) {
                InvoiceLine::query()->create([
                    'tenant_id' => $tenant->id,
                    'invoice_id' => $invoice->id,
                    'work_order_line_id' => $line->id,
                    'line_type' => $line->line_type,
                    'description' => $line->description,
                    'qty' => $line->qty,
                    'unit_price' => $line->unit_price,
                    'tax_amount' => 0,
                    'line_total' => $line->line_total,
                    'sort_order' => $line->sort_order,
                ]);
            }

            if ($invoice->amount_paid > 0) {
                $payment = Payment::query()->withoutGlobalScopes()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'customer_id' => $customer->id,
                    'receipt_number' => 'RCP-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                    'method' => $i % 2 === 0 ? 'upi' : 'cash',
                    'status' => 'recorded',
                    'amount' => $invoice->amount_paid,
                    'paid_at' => now()->subDays(10 - $i),
                    'reference_no' => 'PAY-'.$i,
                ]);
                PaymentAllocation::query()->create([
                    'tenant_id' => $tenant->id,
                    'payment_id' => $payment->id,
                    'invoice_id' => $invoice->id,
                    'amount' => $invoice->amount_paid,
                ]);
            }
        }

        foreach (range(1, 12) as $i) {
            Expense::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'expense_number' => 'EXP-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'expense_date' => now()->subDays($i)->toDateString(),
                'category' => ['utilities', 'rent', 'supplies', 'travel', 'maintenance'][($i - 1) % 5],
                'title' => 'Workshop expense '.$i,
                'vendor_name' => 'Vendor '.$i,
                'payment_method' => 'bank_transfer',
                'status' => 'recorded',
                'amount' => 1000 * $i,
                'tax_amount' => 180 * $i,
                'total' => 1180 * $i,
                'recorded_by_staff_user_id' => $owner->id,
            ]);
        }
    }

    protected function seedPurchasing(Tenant $tenant, Branch $branch, StaffUser $owner): void
    {
        $suppliers = [];
        foreach (range(1, 12) as $i) {
            $suppliers[] = Supplier::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'SUP-'.str_pad((string) $i, 3, '0', STR_PAD_LEFT),
                'name' => 'Auto Parts Supplier '.$i,
                'phone' => '022-5'.str_pad((string) $i, 6, '0', STR_PAD_LEFT),
                'email' => "supplier{$i}@parts.local",
                'gstin' => '27AAAAA'.str_pad((string) $i, 4, '0', STR_PAD_LEFT).'Z1Z'.$i,
                'address' => 'Industrial Area '.$i.', Mumbai',
                'is_active' => true,
            ]);
        }

        $parts = Part::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->get();
        foreach (range(1, 12) as $i) {
            $supplier = $suppliers[$i - 1];
            $part = $parts[($i - 1) % $parts->count()];
            $subtotal = 5000 + $i * 250;
            $tax = round($subtotal * 0.18, 2);
            $po = PurchaseOrder::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'supplier_id' => $supplier->id,
                'po_number' => 'PO-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'status' => ['draft', 'approved', 'ordered', 'received', 'cancelled'][($i - 1) % 5],
                'order_date' => now()->subDays($i)->toDateString(),
                'expected_date' => now()->addDays($i)->toDateString(),
                'subtotal' => $subtotal,
                'tax_amount' => $tax,
                'total' => $subtotal + $tax,
                'notes' => 'Demo PO '.$i,
                'created_by' => $owner->id,
            ]);
            PurchaseOrderLine::query()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'purchase_order_id' => $po->id,
                'part_id' => $part->id,
                'description' => $part->name,
                'qty_ordered' => 5 + $i,
                'qty_received' => 0,
                'unit_cost' => round($subtotal / (5 + $i), 2),
                'line_total' => $subtotal + $tax,
                'sort_order' => 1,
            ]);
            SupplierPayment::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'supplier_id' => $supplier->id,
                'payment_number' => 'SPAY-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'method' => 'bank_transfer',
                'status' => 'recorded',
                'amount' => 2000 + $i * 100,
                'payment_date' => now()->subDays($i)->toDateString(),
                'reference_no' => 'NEFT-'.$i,
                'notes' => 'Advance / settlement',
                'created_by' => $owner->id,
            ]);
        }
    }

    protected function seedWorkforce(Tenant $tenant, Branch $branch, StaffUser $owner): void
    {
        $staff = StaffUser::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->get();
        foreach ($staff->take(12) as $i => $user) {
            StaffShift::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'staff_user_id' => $user->id,
                'shift_date' => now()->addDays($i)->toDateString(),
                'start_time' => '09:00:00',
                'end_time' => '18:00:00',
                'break_minutes' => 60,
                'status' => 'scheduled',
                'notes' => 'Demo shift',
            ]);
            StaffAttendance::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'staff_user_id' => $user->id,
                'attendance_date' => now()->subDays($i)->toDateString(),
                'check_in_at' => now()->subDays($i)->setTime(9, 5),
                'check_out_at' => now()->subDays($i)->setTime(18, 10),
                'status' => 'present',
                'notes' => null,
                'recorded_by_staff_user_id' => $owner->id,
            ]);
        }
    }

    /**
     * @param  list<Customer>  $customers
     */
    protected function seedFleetMarketingWarranty(Tenant $tenant, array $customers): void
    {
        $branchId = Branch::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->where('code', 'HQ')->value('id');
        $services = ServiceItem::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->get();

        foreach (range(1, 10) as $i) {
            $customer = $customers[$i - 1];
            $fleet = FleetAccount::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'customer_id' => $customer->id,
                'account_code' => 'FLT-'.str_pad((string) $i, 3, '0', STR_PAD_LEFT),
                'primary_contact_name' => $customer->display_name,
                'primary_contact_phone' => $customer->phone,
                'primary_contact_email' => $customer->email,
                'billing_email' => $customer->email,
                'status' => 'active',
                'billing_cycle' => 'monthly',
                'payment_terms_days' => 30,
                'credit_limit' => 100000 * $i,
                'account_opened_on' => now()->subMonths($i)->toDateString(),
            ]);
            FleetContract::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'fleet_account_id' => $fleet->id,
                'contract_number' => 'FC-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'title' => 'AMC Contract '.$i,
                'status' => 'active',
                'start_date' => now()->subMonths(1)->toDateString(),
                'end_date' => now()->addMonths(11)->toDateString(),
                'contract_value' => 50000 + $i * 5000,
                'billing_cycle' => 'monthly',
                'payment_terms_days' => 30,
                'vehicle_limit' => 10 + $i,
                'auto_renew' => true,
                'coverage_summary' => 'Full fleet AMC',
                'notes' => 'Fleet AMC',
            ]);
        }

        foreach (range(1, 10) as $i) {
            MarketingCoupon::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'SAVE'.$i.'0',
                'name' => 'Save '.$i.'0 coupon',
                'description' => 'Demo coupon',
                'discount_type' => $i % 2 === 0 ? MarketingCoupon::TYPE_PERCENT : MarketingCoupon::TYPE_FIXED,
                'discount_value' => $i % 2 === 0 ? $i * 2 : 100 * $i,
                'currency_code' => 'INR',
                'max_redemptions' => 100,
                'times_redeemed' => $i,
                'min_amount' => 500,
                'applies_to' => 'all',
                'is_active' => true,
                'starts_at' => now()->subDays(10),
                'ends_at' => now()->addMonths(2),
            ]);
            MarketingPromotion::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'PROMO-'.$i,
                'title' => 'Season promo '.$i,
                'headline' => 'Limited offer '.$i,
                'description' => 'Workshop promotion',
                'promo_type' => 'seasonal',
                'discount_type' => 'percent',
                'discount_value' => 5 + $i,
                'channel' => 'all',
                'priority' => $i,
                'is_active' => true,
                'featured' => $i <= 3,
                'starts_at' => now()->subDays(5),
                'ends_at' => now()->addDays(30),
            ]);
        }

        LoyaltyProgram::query()->withoutGlobalScopes()->create([
            'uuid' => (string) Str::uuid(),
            'tenant_id' => $tenant->id,
            'name' => 'Demo Loyalty',
            'is_active' => true,
            'earn_spend_amount' => 100,
            'earn_points' => 1,
            'point_value' => 1,
            'min_redeem_points' => 100,
            'welcome_bonus_points' => 50,
        ]);

        $tiers = [];
        foreach (['Bronze', 'Silver', 'Gold', 'Platinum', 'Elite', 'VIP', 'Partner', 'Staff', 'Fleet', 'Family'] as $i => $tier) {
            $tiers[] = LoyaltyTier::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => strtoupper(substr($tier, 0, 3)).($i + 1),
                'name' => $tier,
                'min_points' => $i * 500,
                'earn_multiplier' => 1 + ($i * 0.1),
                'benefits' => $tier.' member benefits',
                'sort_order' => $i + 1,
                'is_active' => true,
            ]);
        }
        foreach (array_slice($customers, 0, 10) as $i => $customer) {
            LoyaltyMember::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'customer_id' => $customer->id,
                'loyalty_tier_id' => $tiers[$i % count($tiers)]->id,
                'member_code' => 'LM-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                'points_balance' => 100 * ($i + 1),
                'lifetime_earned' => 150 * ($i + 1),
                'lifetime_redeemed' => 50 * ($i + 1),
                'status' => 'active',
                'enrolled_on' => now()->subMonths($i + 1)->toDateString(),
            ]);
        }

        foreach (range(1, 10) as $i) {
            $ws = WarrantyService::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'code' => 'WS-'.$i,
                'name' => 'Extended warranty plan '.$i,
                'description' => 'Powertrain + electrical coverage',
                'coverage_months' => 12 + $i,
                'coverage_km' => 10000 * $i,
                'service_id' => $services[($i - 1) % $services->count()]->id,
                'is_active' => true,
            ]);
            $vehicle = Vehicle::query()->withoutGlobalScopes()->where('tenant_id', $tenant->id)->skip($i - 1)->first();
            WarrantyClaim::query()->withoutGlobalScopes()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branchId,
                'claim_number' => 'WC-'.str_pad((string) $i, 4, '0', STR_PAD_LEFT),
                'customer_id' => $vehicle->customer_id,
                'vehicle_id' => $vehicle->id,
                'warranty_service_id' => $ws->id,
                'claim_date' => now()->subDays($i)->toDateString(),
                'status' => ['open', 'approved', 'rejected', 'settled'][($i - 1) % 4],
                'priority' => 'normal',
                'title' => 'Warranty claim demo '.$i,
                'issue_summary' => 'Seeded warranty issue '.$i,
                'claimed_amount' => 2000 * $i,
            ]);
        }
    }

    protected function seedPlatformExtras(Tenant $tenant): void
    {
        $plan = Plan::query()->where('code', 'growth')->first();

        foreach (range(1, 10) as $i) {
            $inv = SubscriptionInvoice::query()->create([
                'uuid' => (string) Str::uuid(),
                'tenant_id' => $tenant->id,
                'plan_id' => $plan?->id,
                'plan_code' => 'growth',
                'plan_name' => 'Growth',
                'invoice_number' => 'SUB-INV-'.str_pad((string) $i, 3, '0', STR_PAD_LEFT),
                'status' => $i <= 7 ? SubscriptionInvoice::STATUS_PAID : SubscriptionInvoice::STATUS_ISSUED,
                'currency_code' => 'INR',
                'subtotal' => 4999,
                'tax_amount' => 900,
                'total' => 5899,
                'amount_paid' => $i <= 7 ? 5899 : 0,
                'amount_due' => $i <= 7 ? 0 : 5899,
                'invoice_date' => now()->subMonths(10 - $i)->toDateString(),
                'due_date' => now()->subMonths(10 - $i)->addDays(7)->toDateString(),
                'paid_at' => $i <= 7 ? now()->subMonths(10 - $i)->addDays(3) : null,
                'period_start' => now()->subMonths(10 - $i)->startOfMonth()->toDateString(),
                'period_end' => now()->subMonths(10 - $i)->endOfMonth()->toDateString(),
                'billing_name' => $tenant->legal_name,
                'line_description' => 'Growth plan subscription',
            ]);
            if ($i <= 7) {
                SubscriptionPayment::query()->create([
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenant->id,
                    'subscription_invoice_id' => $inv->id,
                    'receipt_number' => 'SUB-RCP-'.$i,
                    'amount' => 5899,
                    'currency_code' => 'INR',
                    'method' => 'upi',
                    'status' => SubscriptionPayment::STATUS_COMPLETED,
                    'paid_at' => now()->subMonths(10 - $i)->addDays(3),
                    'reference_no' => 'rzp_demo_'.$i,
                ]);
            }
        }

        foreach (['WELCOME10', 'GROW20', 'ANNUAL15', 'TRY5', 'LOYAL25', 'FLASH12', 'TEAM8', 'VIP30', 'SAVE18', 'BOOST22'] as $i => $code) {
            SubscriptionCoupon::query()->create([
                'uuid' => (string) Str::uuid(),
                'code' => $code,
                'name' => $code.' coupon',
                'discount_type' => SubscriptionCoupon::TYPE_PERCENT,
                'discount_value' => 5 + $i,
                'currency_code' => 'INR',
                'is_active' => true,
                'max_redemptions' => 100,
                'times_redeemed' => $i,
            ]);
        }
        foreach (['IGST18', 'CGST9', 'SGST9', 'IGST12', 'CGST6', 'SGST6', 'IGST5', 'NIL', 'CESS1', 'CESS2'] as $i => $code) {
            SubscriptionTaxRate::query()->create([
                'uuid' => (string) Str::uuid(),
                'code' => $code,
                'name' => $code.' rate',
                'tax_type' => 'gst',
                'rate_percent' => [18, 9, 9, 12, 6, 6, 5, 0, 1, 2][$i],
                'currency_code' => 'INR',
                'country_code' => 'IN',
                'is_active' => true,
                'is_default' => $i === 0,
            ]);
        }

        EmailProvider::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'LOG-DEFAULT',
            'name' => 'Log mailer',
            'description' => 'Writes mail to the application log',
            'driver' => 'log',
            'from_email' => 'noreply@demo.local',
            'from_name' => 'Demo Garage',
            'is_default' => true,
            'is_active' => true,
            'last_test_status' => 'untested',
        ]);
        SmsProvider::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'LOG-SMS',
            'name' => 'Log SMS',
            'description' => 'Writes SMS to the application log',
            'driver' => 'log',
            'sender_id' => 'GMSLOG',
            'country_code' => 'IN',
            'is_default' => true,
            'is_active' => true,
            'last_test_status' => 'untested',
        ]);
        WhatsAppProvider::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'LOG-WA',
            'name' => 'Log WhatsApp',
            'description' => 'Writes WhatsApp to the application log',
            'driver' => 'log',
            'display_phone' => '+10000000000',
            'is_default' => true,
            'is_active' => true,
            'last_test_status' => 'untested',
        ]);
        PaymentGateway::query()->create([
            'uuid' => (string) Str::uuid(),
            'code' => 'MANUAL',
            'name' => 'Manual',
            'description' => 'Offline / manual payments',
            'driver' => 'manual',
            'mode' => 'live',
            'currency_code' => 'INR',
            'is_default' => true,
            'is_active' => true,
            'last_test_status' => 'untested',
        ]);
    }

    protected function seedAudit(Tenant $tenant, StaffUser $owner): void
    {
        foreach (range(1, 12) as $i) {
            AuditLog::query()->create([
                'tenant_id' => $tenant->id,
                'actor_type' => 'staff_user',
                'actor_id' => $owner->id,
                'action' => 'demo.seeded_event_'.$i,
                'entity_type' => 'system',
                'entity_id' => null,
                'before_json' => null,
                'after_json' => ['index' => $i],
                'ip_address' => '127.0.0.1',
                'user_agent' => 'DemoRefreshSeeder',
                'created_at' => now()->subHours($i),
            ]);
        }
    }

    protected function addCred(string $realm, string $email, string $name, string $role): void
    {
        $this->credentials[] = [
            'realm' => $realm,
            'email' => $email,
            'name' => $name,
            'role' => $role,
            'password' => self::PASSWORD,
        ];
    }

    protected function printCredentials(): void
    {
        $this->command?->newLine();
        $this->command?->table(
            ['Realm', 'Role', 'Name', 'Email', 'Password'],
            array_map(fn ($c) => [$c['realm'], $c['role'], $c['name'], $c['email'], $c['password']], $this->credentials)
        );
    }
}

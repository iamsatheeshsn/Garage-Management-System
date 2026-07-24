<?php

namespace Database\Seeders;

use App\Domain\Billing\Models\SubscriptionCoupon;
use App\Domain\Billing\Models\SubscriptionInvoice;
use App\Domain\Billing\Models\SubscriptionPayment;
use App\Domain\Billing\Models\SubscriptionTaxRate;
use App\Domain\Integrations\Models\EmailProvider;
use App\Domain\Integrations\Models\PaymentGateway;
use App\Domain\Integrations\Models\SmsProvider;
use App\Domain\Integrations\Models\WhatsAppProvider;
use App\Domain\Crm\Models\Customer;
use App\Domain\Identity\Enums\StaffUserStatus;
use App\Domain\Identity\Models\CustomerUser;
use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Identity\Models\Role;
use App\Domain\Identity\Models\StaffUser;
use App\Domain\Identity\Services\RbacService;
use App\Domain\Organization\Enums\BranchStatus;
use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\NumberSeriesService;
use App\Domain\Tenancy\Enums\TenantStatus;
use App\Domain\Tenancy\Models\Plan;
use App\Domain\Tenancy\Models\PlanEntitlement;
use App\Domain\Tenancy\Models\Tenant;
use App\Domain\Tenancy\Services\TenantSettingsService;
use App\Domain\Vehicle\Models\Vehicle;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $rbac = app(RbacService::class);
        $settings = app(TenantSettingsService::class);
        $numberSeries = app(NumberSeriesService::class);

        $rbac->syncPermissionCatalog();
        $rbac->provisionPlatformRoles();

        $starter = Plan::query()->firstOrCreate(
            ['code' => 'starter'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Starter',
                'max_branches' => 1,
                'max_users' => 10,
                'max_storage_mb' => 2048,
                'is_active' => true,
                'meta_json' => ['monthly_price' => 1999, 'currency' => 'INR'],
            ]
        );
        $starter->fill([
            'meta_json' => array_merge($starter->meta_json ?? [], ['monthly_price' => 1999, 'currency' => 'INR']),
        ])->save();

        $growth = Plan::query()->firstOrCreate(
            ['code' => 'growth'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Growth',
                'max_branches' => 5,
                'max_users' => 50,
                'max_storage_mb' => 10240,
                'is_active' => true,
                'meta_json' => ['monthly_price' => 4999, 'currency' => 'INR'],
            ]
        );
        $growth->fill([
            'meta_json' => array_merge($growth->meta_json ?? [], ['monthly_price' => 4999, 'currency' => 'INR']),
        ])->save();

        foreach ([$starter, $growth] as $plan) {
            PlanEntitlement::query()->updateOrCreate(
                ['plan_id' => $plan->id, 'feature_key' => 'inventory.transfers'],
                ['is_enabled' => $plan->code !== 'starter']
            );
            PlanEntitlement::query()->updateOrCreate(
                ['plan_id' => $plan->id, 'feature_key' => 'billing.cashier_sessions'],
                ['is_enabled' => $plan->code !== 'starter']
            );
            PlanEntitlement::query()->updateOrCreate(
                ['plan_id' => $plan->id, 'feature_key' => 'notifications.sms'],
                ['is_enabled' => false]
            );
        }

        $tenant = Tenant::query()->firstOrCreate(
            ['slug' => 'demo'],
            [
                'uuid' => (string) Str::uuid(),
                'legal_name' => 'Demo Garage Pvt Ltd',
                'trade_name' => 'Demo Garage',
                'status' => TenantStatus::Active,
                'plan_id' => $growth->id,
                'timezone' => 'Asia/Kolkata',
                'currency_code' => 'INR',
                'locale' => 'en',
            ]
        );

        $rbac->provisionTenantRoles($tenant);
        $settings->seedDefaults($tenant);

        $branch = Branch::query()->withoutGlobalScopes()->firstOrCreate(
            [
                'tenant_id' => $tenant->id,
                'code' => 'HQ',
            ],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Head Office',
                'status' => BranchStatus::Active,
                'city' => 'Mumbai',
                'country_code' => 'IN',
            ]
        );

        $numberSeries->ensureDefaults($tenant->id, $branch->id);

        PlatformUser::query()->firstOrCreate(
            ['email' => 'platform@gms.local'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Platform Super Admin',
                'password' => 'password',
                'role' => 'platform_owner',
                'is_active' => true,
            ]
        );

        $owner = StaffUser::query()->withoutGlobalScopes()->firstOrCreate(
            [
                'tenant_id' => $tenant->id,
                'email' => 'owner@demo.local',
            ],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Demo Owner',
                'password' => 'password',
                'status' => StaffUserStatus::Active,
                'default_branch_id' => $branch->id,
            ]
        );

        $ownerRole = Role::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenant->id)
            ->where('code', 'tenant_owner')
            ->first();

        if ($ownerRole) {
            $owner->roles()->syncWithoutDetaching([$ownerRole->id]);
        }

        $owner->branches()->syncWithoutDetaching([
            $branch->id => ['is_primary' => true],
        ]);

        $customer = Customer::query()->withoutGlobalScopes()->firstOrCreate(
            [
                'tenant_id' => $tenant->id,
                'email' => 'customer@demo.local',
            ],
            [
                'uuid' => (string) Str::uuid(),
                'customer_type' => 'individual',
                'display_name' => 'Demo Customer',
                'phone' => '555-0200',
            ]
        );

        $vehicle = Vehicle::query()->withoutGlobalScopes()->firstOrCreate(
            [
                'tenant_id' => $tenant->id,
                'plate_no_normalized' => Vehicle::normalizePlate('KA-01-CUST-01'),
            ],
            [
                'uuid' => (string) Str::uuid(),
                'customer_id' => $customer->id,
                'plate_no' => 'KA-01-CUST-01',
                'make' => 'Honda',
                'model' => 'City',
                'year' => 2022,
                'odometer_unit' => 'km',
            ]
        );

        if ($vehicle->customer_id !== $customer->id) {
            $vehicle->forceFill(['customer_id' => $customer->id])->save();
        }

        CustomerUser::query()->withoutGlobalScopes()->firstOrCreate(
            [
                'tenant_id' => $tenant->id,
                'email' => 'customer@demo.local',
            ],
            [
                'uuid' => (string) Str::uuid(),
                'customer_id' => $customer->id,
                'name' => 'Demo Customer',
                'phone' => '555-0200',
                'password' => 'password',
                'role' => 'customer',
                'status' => 'active',
            ]
        );

        $this->seedSubscriptionInvoices($tenant, $growth);
        $this->seedSubscriptionCoupons($starter, $growth);
        $this->seedSubscriptionTaxRates();
        $this->seedEmailProviders();
        $this->seedSmsProviders();
        $this->seedWhatsAppProviders();
        $this->seedPaymentGateways();
    }

    protected function seedPaymentGateways(): void
    {
        PaymentGateway::query()->firstOrCreate(
            ['code' => 'MANUAL'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Manual / offline',
                'description' => 'Record offline bank transfers and cheque payments without a card network.',
                'driver' => 'manual',
                'mode' => 'live',
                'currency_code' => 'INR',
                'is_default' => true,
                'is_active' => true,
                'last_test_status' => 'untested',
                'notes' => 'Seeded default for development',
            ]
        );

        PaymentGateway::query()->firstOrCreate(
            ['code' => 'RAZORPAY-TEST'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Razorpay Test',
                'description' => 'Razorpay test-mode gateway for SaaS subscription checkout.',
                'driver' => 'razorpay',
                'mode' => 'test',
                'public_key' => 'rzp_test_demo_key_id',
                'api_key' => 'rzp_test_demo_key_id',
                'api_secret' => 'demo-razorpay-secret-not-for-production',
                'webhook_secret' => 'demo-razorpay-webhook-secret',
                'currency_code' => 'INR',
                'statement_descriptor' => 'GMS SAAS',
                'is_default' => false,
                'is_active' => true,
                'last_test_status' => 'untested',
            ]
        );

        PaymentGateway::query()->firstOrCreate(
            ['code' => 'STRIPE'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Stripe',
                'description' => 'Stripe for international card payments (inactive until live keys are set).',
                'driver' => 'stripe',
                'mode' => 'test',
                'public_key' => 'pk_test_demo_publishable',
                'api_secret' => 'sk_test_demo_secret_not_for_production',
                'currency_code' => 'USD',
                'statement_descriptor' => 'GMS PLATFORM',
                'is_default' => false,
                'is_active' => false,
                'last_test_status' => 'untested',
            ]
        );
    }

    protected function seedWhatsAppProviders(): void
    {
        WhatsAppProvider::query()->firstOrCreate(
            ['code' => 'LOG-DEFAULT'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Application log (dev)',
                'description' => 'Writes outbound WhatsApp messages to the application log — safe for local development.',
                'driver' => 'log',
                'display_phone' => '+10000000000',
                'is_default' => true,
                'is_active' => true,
                'last_test_status' => 'untested',
                'notes' => 'Seeded default for development',
            ]
        );

        WhatsAppProvider::query()->firstOrCreate(
            ['code' => 'META-CLOUD'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Meta Cloud API',
                'description' => 'Official WhatsApp Cloud API for template and session messages.',
                'driver' => 'meta',
                'phone_number_id' => '100000000000000',
                'business_account_id' => '200000000000000',
                'api_token' => 'EAAdemo-seed-token-not-for-production-abcdefghij',
                'display_phone' => '+15551234567',
                'api_base_url' => 'https://graph.facebook.com/v19.0',
                'webhook_verify_token' => 'gms-wa-verify-demo',
                'is_default' => false,
                'is_active' => true,
                'last_test_status' => 'untested',
            ]
        );

        WhatsAppProvider::query()->firstOrCreate(
            ['code' => 'GUPSHUP'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Gupshup',
                'description' => 'Gupshup BSP for India WhatsApp Business messaging.',
                'driver' => 'gupshup',
                'api_token' => 'demo-gupshup-token-not-for-production',
                'display_phone' => '+919876543210',
                'is_default' => false,
                'is_active' => false,
                'last_test_status' => 'untested',
            ]
        );
    }

    protected function seedSmsProviders(): void
    {
        SmsProvider::query()->firstOrCreate(
            ['code' => 'LOG-DEFAULT'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Application log (dev)',
                'description' => 'Writes outbound SMS to the application log — safe for local development.',
                'driver' => 'log',
                'sender_id' => 'GMSLOG',
                'country_code' => 'IN',
                'is_default' => true,
                'is_active' => true,
                'last_test_status' => 'untested',
                'notes' => 'Seeded default for development',
            ]
        );

        SmsProvider::query()->firstOrCreate(
            ['code' => 'TWILIO-PRIMARY'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Primary Twilio',
                'description' => 'Transactional SMS via Twilio for OTPs and alerts.',
                'driver' => 'twilio',
                'account_sid' => 'ACdemo00000000000000000000000000',
                'api_secret' => 'demo-twilio-auth-token-not-for-production',
                'sender_id' => '+15551234567',
                'country_code' => 'US',
                'is_default' => false,
                'is_active' => true,
                'last_test_status' => 'untested',
            ]
        );

        SmsProvider::query()->firstOrCreate(
            ['code' => 'MSG91'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'MSG91 India',
                'description' => 'MSG91 gateway for India DLT-registered transactional SMS.',
                'driver' => 'msg91',
                'api_key' => 'demo-msg91-authkey-not-for-production',
                'sender_id' => 'GMSAPP',
                'country_code' => 'IN',
                'is_default' => false,
                'is_active' => false,
                'last_test_status' => 'untested',
            ]
        );
    }

    protected function seedEmailProviders(): void
    {
        EmailProvider::query()->firstOrCreate(
            ['code' => 'LOG-DEFAULT'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Application log (dev)',
                'description' => 'Writes outbound mail to the application log — safe for local development.',
                'driver' => 'log',
                'from_email' => 'noreply@gms.local',
                'from_name' => 'GMS Platform',
                'is_default' => true,
                'is_active' => true,
                'last_test_status' => 'untested',
                'notes' => 'Seeded default for development',
            ]
        );

        EmailProvider::query()->firstOrCreate(
            ['code' => 'SMTP-PRIMARY'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Primary SMTP',
                'description' => 'Transactional SMTP relay for platform notifications.',
                'driver' => 'smtp',
                'host' => 'smtp.mailtrap.io',
                'port' => 587,
                'encryption' => 'tls',
                'username' => 'demo-user',
                'password' => 'demo-password',
                'from_email' => 'billing@gms.local',
                'from_name' => 'GMS Billing',
                'reply_to' => 'support@gms.local',
                'is_default' => false,
                'is_active' => true,
                'last_test_status' => 'untested',
            ]
        );

        EmailProvider::query()->firstOrCreate(
            ['code' => 'SENDGRID'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'SendGrid',
                'description' => 'SendGrid API for high-volume platform email.',
                'driver' => 'sendgrid',
                'api_key' => 'SG.demo-seed-key-not-for-production',
                'from_email' => 'alerts@gms.local',
                'from_name' => 'GMS Alerts',
                'is_default' => false,
                'is_active' => false,
                'last_test_status' => 'untested',
            ]
        );
    }

    protected function seedSubscriptionTaxRates(): void
    {
        SubscriptionTaxRate::query()->firstOrCreate(
            ['code' => 'IN-GST-18'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'India GST 18%',
                'description' => 'Standard GST for SaaS subscription billing in India.',
                'tax_type' => 'gst',
                'rate_percent' => 18,
                'is_inclusive' => false,
                'currency_code' => 'INR',
                'country_code' => 'IN',
                'region' => 'India',
                'plan_codes' => null,
                'is_default' => true,
                'is_active' => true,
                'notes' => 'Default platform tax',
            ]
        );

        SubscriptionTaxRate::query()->firstOrCreate(
            ['code' => 'IN-GST-12'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'India GST 12%',
                'description' => 'Reduced GST slab for select subscription offers.',
                'tax_type' => 'gst',
                'rate_percent' => 12,
                'is_inclusive' => false,
                'currency_code' => 'INR',
                'country_code' => 'IN',
                'region' => 'India',
                'plan_codes' => ['starter'],
                'is_default' => false,
                'is_active' => true,
            ]
        );

        SubscriptionTaxRate::query()->firstOrCreate(
            ['code' => 'AE-VAT-5'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'UAE VAT 5%',
                'description' => 'Value-added tax for UAE-billed subscriptions.',
                'tax_type' => 'vat',
                'rate_percent' => 5,
                'is_inclusive' => true,
                'currency_code' => 'AED',
                'country_code' => 'AE',
                'region' => 'United Arab Emirates',
                'plan_codes' => null,
                'is_default' => false,
                'is_active' => true,
            ]
        );

        SubscriptionTaxRate::query()->firstOrCreate(
            ['code' => 'US-SALES-0'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'US Sales Tax (placeholder)',
                'description' => 'Inactive placeholder for US sales tax configuration.',
                'tax_type' => 'sales',
                'rate_percent' => 0,
                'is_inclusive' => false,
                'currency_code' => 'USD',
                'country_code' => 'US',
                'region' => 'United States',
                'plan_codes' => null,
                'is_default' => false,
                'is_active' => false,
            ]
        );
    }

    protected function seedSubscriptionCoupons(Plan $starter, Plan $growth): void
    {
        SubscriptionCoupon::query()->firstOrCreate(
            ['code' => 'WELCOME20'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Welcome 20%',
                'description' => 'Introductory discount for new garage subscriptions.',
                'discount_type' => SubscriptionCoupon::TYPE_PERCENT,
                'discount_value' => 20,
                'currency_code' => 'INR',
                'max_redemptions' => 100,
                'times_redeemed' => 12,
                'min_amount' => null,
                'plan_codes' => null,
                'is_active' => true,
                'starts_at' => now()->subMonth(),
                'ends_at' => now()->addMonths(6),
                'notes' => 'Seeded demo coupon',
            ]
        );

        SubscriptionCoupon::query()->firstOrCreate(
            ['code' => 'GROWTH500'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Growth ₹500 off',
                'description' => 'Fixed discount on Growth plan billing.',
                'discount_type' => SubscriptionCoupon::TYPE_FIXED,
                'discount_value' => 500,
                'currency_code' => 'INR',
                'max_redemptions' => 50,
                'times_redeemed' => 3,
                'min_amount' => 2000,
                'plan_codes' => [$growth->code],
                'is_active' => true,
                'starts_at' => now()->subDays(7),
                'ends_at' => now()->addMonths(3),
            ]
        );

        SubscriptionCoupon::query()->firstOrCreate(
            ['code' => 'STARTER10'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Starter 10%',
                'description' => 'Percent off Starter plan only.',
                'discount_type' => SubscriptionCoupon::TYPE_PERCENT,
                'discount_value' => 10,
                'currency_code' => 'INR',
                'max_redemptions' => null,
                'times_redeemed' => 0,
                'plan_codes' => [$starter->code],
                'is_active' => true,
                'starts_at' => now()->addDays(14),
                'ends_at' => now()->addMonths(2),
            ]
        );

        SubscriptionCoupon::query()->firstOrCreate(
            ['code' => 'OLDLAUNCH'],
            [
                'uuid' => (string) Str::uuid(),
                'name' => 'Launch promo (expired)',
                'description' => 'Past campaign for reference.',
                'discount_type' => SubscriptionCoupon::TYPE_PERCENT,
                'discount_value' => 30,
                'currency_code' => 'INR',
                'max_redemptions' => 25,
                'times_redeemed' => 25,
                'plan_codes' => null,
                'is_active' => true,
                'starts_at' => now()->subMonths(6),
                'ends_at' => now()->subMonth(),
            ]
        );
    }

    protected function seedSubscriptionInvoices(Tenant $tenant, Plan $plan): void
    {
        $price = (float) (($plan->meta_json['monthly_price'] ?? null) ?: 4999);
        $currency = strtoupper((string) ($tenant->currency_code ?: 'INR'));

        $periods = [
            [
                'start' => now()->subMonths(2)->startOfMonth(),
                'end' => now()->subMonths(2)->endOfMonth()->startOfDay(),
                'status' => SubscriptionInvoice::STATUS_PAID,
                'paid' => true,
                'due' => now()->subMonths(2)->startOfMonth()->addDays(15),
            ],
            [
                'start' => now()->subMonth()->startOfMonth(),
                'end' => now()->subMonth()->endOfMonth()->startOfDay(),
                'status' => SubscriptionInvoice::STATUS_PAID,
                'paid' => true,
                'due' => now()->subMonth()->startOfMonth()->addDays(15),
            ],
            [
                'start' => now()->startOfMonth(),
                'end' => now()->endOfMonth()->startOfDay(),
                'status' => SubscriptionInvoice::STATUS_ISSUED,
                'paid' => false,
                'due' => now()->endOfMonth(),
            ],
        ];

        foreach ($periods as $i => $period) {
            $number = 'SUB-'.$period['start']->format('Ym').'-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT);
            $invoice = SubscriptionInvoice::query()->firstOrCreate(
                ['invoice_number' => $number],
                [
                    'uuid' => (string) Str::uuid(),
                    'tenant_id' => $tenant->id,
                    'plan_id' => $plan->id,
                    'plan_code' => $plan->code,
                    'plan_name' => $plan->name,
                    'status' => $period['status'],
                    'period_start' => $period['start']->toDateString(),
                    'period_end' => $period['end']->toDateString(),
                    'invoice_date' => $period['start']->toDateString(),
                    'due_date' => $period['due']->toDateString(),
                    'currency_code' => $currency,
                    'subtotal' => $price,
                    'tax_amount' => 0,
                    'total' => $price,
                    'amount_paid' => $period['paid'] ? $price : 0,
                    'amount_due' => $period['paid'] ? 0 : $price,
                    'line_description' => sprintf(
                        '%s plan — %s to %s',
                        $plan->name,
                        $period['start']->format('M j, Y'),
                        $period['end']->format('M j, Y')
                    ),
                    'billing_name' => $tenant->legal_name,
                    'paid_at' => $period['paid'] ? $period['start']->copy()->addDays(5) : null,
                ]
            );

            if ($period['paid']) {
                $paidAt = $period['start']->copy()->addDays(5);
                $receipt = 'RCP-'.$paidAt->format('Ym').'-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT);
                SubscriptionPayment::query()->firstOrCreate(
                    ['receipt_number' => $receipt],
                    [
                        'uuid' => (string) Str::uuid(),
                        'tenant_id' => $tenant->id,
                        'subscription_invoice_id' => $invoice->id,
                        'amount' => $price,
                        'currency_code' => $currency,
                        'method' => $i === 0 ? 'bank_transfer' : 'upi',
                        'reference_no' => 'TXN-DEMO-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                        'status' => SubscriptionPayment::STATUS_COMPLETED,
                        'paid_at' => $paidAt,
                        'received_by' => 'Platform Super Admin',
                        'notes' => 'Seeded subscription payment',
                    ]
                );
            }
        }

        // Backfill receipts for any paid invoices missing a payment row
        SubscriptionInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', SubscriptionInvoice::STATUS_PAID)
            ->whereDoesntHave('payments')
            ->get()
            ->each(function (SubscriptionInvoice $invoice) use ($tenant) {
                $paidAt = $invoice->paid_at ?: $invoice->invoice_date?->copy()->addDays(5) ?: now();
                $receipt = 'RCP-'.$paidAt->format('Ym').'-BF'.str_pad((string) $invoice->id, 3, '0', STR_PAD_LEFT);
                SubscriptionPayment::query()->firstOrCreate(
                    ['receipt_number' => $receipt],
                    [
                        'uuid' => (string) Str::uuid(),
                        'tenant_id' => $tenant->id,
                        'subscription_invoice_id' => $invoice->id,
                        'amount' => (float) $invoice->amount_paid ?: (float) $invoice->total,
                        'currency_code' => strtoupper((string) ($invoice->currency_code ?: 'INR')),
                        'method' => 'bank_transfer',
                        'reference_no' => 'BACKFILL-'.$invoice->invoice_number,
                        'status' => SubscriptionPayment::STATUS_COMPLETED,
                        'paid_at' => $paidAt,
                        'received_by' => 'Platform Super Admin',
                        'notes' => 'Backfilled from paid invoice',
                    ]
                );
            });
    }
}

<?php

use App\Http\Controllers\Api\V1\Customer\AppointmentController as CustomerAppointmentController;
use App\Http\Controllers\Api\V1\Customer\Auth\CustomerAuthController;
use App\Http\Controllers\Api\V1\Customer\Auth\CustomerTokenController;
use App\Http\Controllers\Api\V1\Customer\BranchDirectoryController as CustomerBranchDirectoryController;
use App\Http\Controllers\Api\V1\Customer\DeviceController as CustomerDeviceController;
use App\Http\Controllers\Api\V1\Customer\InvoiceController as CustomerInvoiceController;
use App\Http\Controllers\Api\V1\Customer\VehicleController as CustomerVehicleController;
use App\Http\Controllers\Api\V1\Customer\WorkOrderController as CustomerWorkOrderController;
use App\Http\Controllers\Api\V1\Auth\PortalLoginController;
use App\Http\Controllers\Api\V1\Platform\Auth\PlatformAuthController;
use App\Http\Controllers\Api\V1\Platform\AnalyticsController as PlatformAnalyticsController;
use App\Http\Controllers\Api\V1\Platform\BranchController as PlatformBranchController;
use App\Http\Controllers\Api\V1\Platform\DashboardController as PlatformDashboardController;
use App\Http\Controllers\Api\V1\Platform\HealthController as PlatformHealthController;
use App\Http\Controllers\Api\V1\Platform\RevenueController as PlatformRevenueController;
use App\Http\Controllers\Api\V1\Platform\RevenueReportController as PlatformRevenueReportController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionReportController as PlatformSubscriptionReportController;
use App\Http\Controllers\Api\V1\Platform\TenantReportController as PlatformTenantReportController;
use App\Http\Controllers\Api\V1\Platform\UsageReportController as PlatformUsageReportController;
use App\Http\Controllers\Api\V1\Platform\ActivityLogController as PlatformActivityLogController;
use App\Http\Controllers\Api\V1\Platform\AuditLogController as PlatformAuditLogController;
use App\Http\Controllers\Api\V1\Platform\BackupSettingsController as PlatformBackupSettingsController;
use App\Http\Controllers\Api\V1\Platform\GlobalSettingsController as PlatformGlobalSettingsController;
use App\Http\Controllers\Api\V1\Platform\LocalizationSettingsController as PlatformLocalizationSettingsController;
use App\Http\Controllers\Api\V1\Platform\LoginHistoryController as PlatformLoginHistoryController;
use App\Http\Controllers\Api\V1\Platform\SecuritySettingsController as PlatformSecuritySettingsController;
use App\Http\Controllers\Api\V1\Platform\PlanController;
use App\Http\Controllers\Api\V1\Platform\PlatformUserController;
use App\Http\Controllers\Api\V1\Platform\RoleController as PlatformRoleController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionController as PlatformSubscriptionController;
use App\Http\Controllers\Api\V1\Platform\EmailProviderController as PlatformEmailProviderController;
use App\Http\Controllers\Api\V1\Platform\SmsProviderController as PlatformSmsProviderController;
use App\Http\Controllers\Api\V1\Platform\WhatsAppProviderController as PlatformWhatsAppProviderController;
use App\Http\Controllers\Api\V1\Platform\PaymentGatewayController as PlatformPaymentGatewayController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionCouponController as PlatformSubscriptionCouponController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionInvoiceController as PlatformSubscriptionInvoiceController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionPaymentController as PlatformSubscriptionPaymentController;
use App\Http\Controllers\Api\V1\Platform\SubscriptionTaxRateController as PlatformSubscriptionTaxRateController;
use App\Http\Controllers\Api\V1\Platform\TenantController;
use App\Http\Controllers\Api\V1\Public\HealthController;
use App\Http\Controllers\Api\V1\Public\MobileReadinessController;
use App\Http\Controllers\Api\V1\Public\TenantBootstrapController;
use App\Http\Controllers\Api\V1\Staff\Auth\StaffAuthController;
use App\Http\Controllers\Api\V1\Staff\Auth\StaffTokenController;
use App\Http\Controllers\Api\V1\Staff\Billing\ExpenseController;
use App\Http\Controllers\Api\V1\Staff\Billing\EstimateController;
use App\Http\Controllers\Api\V1\Staff\Billing\InvoiceController;
use App\Http\Controllers\Api\V1\Staff\Warranty\WarrantyClaimController;
use App\Http\Controllers\Api\V1\Staff\Warranty\WarrantyServiceController;
use App\Http\Controllers\Api\V1\Staff\Fleet\FleetCustomerController;
use App\Http\Controllers\Api\V1\Staff\Fleet\FleetContractController;
use App\Http\Controllers\Api\V1\Staff\Fleet\FleetVehicleController;
use App\Http\Controllers\Api\V1\Staff\Marketing\MarketingCouponController;
use App\Http\Controllers\Api\V1\Staff\Marketing\MarketingPromotionController;
use App\Http\Controllers\Api\V1\Staff\Marketing\MarketingLoyaltyController;
use App\Http\Controllers\Api\V1\Staff\BranchController;
use App\Http\Controllers\Api\V1\Staff\BayController;
use App\Http\Controllers\Api\V1\Staff\Catalog\PackageController;
use App\Http\Controllers\Api\V1\Staff\Catalog\ServiceCategoryController;
use App\Http\Controllers\Api\V1\Staff\Catalog\ServiceController;
use App\Http\Controllers\Api\V1\Staff\Catalog\TaxRateController;
use App\Http\Controllers\Api\V1\Staff\Crm\CustomerController;
use App\Http\Controllers\Api\V1\Staff\Crm\CustomerGroupController;
use App\Http\Controllers\Api\V1\Staff\Crm\CustomerHistoryController;
use App\Http\Controllers\Api\V1\Staff\Crm\VehicleController;
use App\Http\Controllers\Api\V1\Staff\Crm\VehicleDocumentController;
use App\Http\Controllers\Api\V1\Staff\Crm\VehicleHistoryController;
use App\Http\Controllers\Api\V1\Staff\DeviceController as StaffDeviceController;
use App\Http\Controllers\Api\V1\Staff\Inventory\PartController;
use App\Http\Controllers\Api\V1\Staff\Inventory\StockController;
use App\Http\Controllers\Api\V1\Staff\Purchasing\PurchaseOrderController;
use App\Http\Controllers\Api\V1\Staff\Purchasing\PurchaseReturnController;
use App\Http\Controllers\Api\V1\Staff\Purchasing\SupplierController;
use App\Http\Controllers\Api\V1\Staff\Purchasing\SupplierPaymentController;
use App\Http\Controllers\Api\V1\Staff\Ops\WorkOrderController;
use App\Http\Controllers\Api\V1\Staff\Ops\WorkflowController;
use App\Http\Controllers\Api\V1\Staff\Ops\InspectionChecklistController;
use App\Http\Controllers\Api\V1\Staff\Reporting\ReportController;
use App\Http\Controllers\Api\V1\Staff\PermissionController;
use App\Http\Controllers\Api\V1\Staff\RoleController;
use App\Http\Controllers\Api\V1\Staff\Scheduling\AppointmentController;
use App\Http\Controllers\Api\V1\Staff\AttendanceController;
use App\Http\Controllers\Api\V1\Staff\AuditLogController;
use App\Http\Controllers\Api\V1\Staff\ShiftController;
use App\Http\Controllers\Api\V1\Staff\StaffUserController;
use App\Http\Controllers\Api\V1\Staff\TenantSettingsController;
use App\Http\Controllers\Api\V1\Staff\WorkingHoursController;
use App\Http\Middleware\EnsureTenantIsActive;
use App\Http\Middleware\ForceJsonResponse;
use App\Http\Middleware\ResolveTenant;
use App\Http\Middleware\SetBranchContext;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware([ForceJsonResponse::class])->group(function () {
    Route::get('/health', HealthController::class);
    Route::get('/public/mobile-readiness', MobileReadinessController::class);

    // Admin portal unified login (email + password; tenant resolved from account)
    Route::post('/auth/login', PortalLoginController::class);

    Route::middleware([ResolveTenant::class, EnsureTenantIsActive::class])->group(function () {
        Route::get('/public/tenant', TenantBootstrapController::class);
    });

    Route::prefix('staff')->middleware([ResolveTenant::class, EnsureTenantIsActive::class])->group(function () {
        Route::post('/auth/login', [StaffAuthController::class, 'login']);
    });

    Route::prefix('staff')
        ->middleware([
            ResolveTenant::class,
            EnsureTenantIsActive::class,
            'auth:sanctum',
            'realm:staff',
            'tenant.owns_user',
            SetBranchContext::class,
        ])
        ->group(function () {
            Route::post('/auth/logout', [StaffAuthController::class, 'logout']);
            Route::get('/auth/me', [StaffAuthController::class, 'me']);
            Route::get('/auth/password-policy', [StaffAuthController::class, 'passwordPolicy']);
            Route::put('/auth/password', [StaffAuthController::class, 'changePassword']);
            Route::get('/auth/tokens', [StaffTokenController::class, 'index']);
            Route::delete('/auth/tokens/{id}', [StaffTokenController::class, 'destroy']);

            Route::get('/devices', [StaffDeviceController::class, 'index']);
            Route::post('/devices', [StaffDeviceController::class, 'store']);
            Route::delete('/devices/{uuid}', [StaffDeviceController::class, 'destroy']);

            Route::get('/settings', [TenantSettingsController::class, 'show']);
            Route::put('/settings', [TenantSettingsController::class, 'update'])
                ->middleware('permission:tenants.settings');

            Route::get('/branches', [BranchController::class, 'index']);
            Route::post('/branches', [BranchController::class, 'store'])
                ->middleware('permission:branches.manage');
            Route::put('/branches/{uuid}', [BranchController::class, 'update'])
                ->middleware('permission:branches.manage');

            Route::get('/working-hours', [WorkingHoursController::class, 'show']);
            Route::put('/working-hours', [WorkingHoursController::class, 'update'])
                ->middleware('permission:tenants.settings');
            Route::post('/working-hours/holidays', [WorkingHoursController::class, 'storeHoliday'])
                ->middleware('permission:tenants.settings');
            Route::delete('/working-hours/holidays/{uuid}', [WorkingHoursController::class, 'destroyHoliday'])
                ->middleware('permission:tenants.settings');

            Route::get('/bays', [BayController::class, 'index']);
            Route::post('/bays', [BayController::class, 'store'])
                ->middleware('permission:tenants.settings,work_orders.manage');
            Route::put('/bays/{uuid}', [BayController::class, 'update'])
                ->middleware('permission:tenants.settings,work_orders.manage');

            Route::get('/permissions', [PermissionController::class, 'index'])
                ->middleware('permission:users.manage,roles.manage');

            Route::get('/roles', [RoleController::class, 'index'])
                ->middleware('permission:users.manage,roles.manage');
            Route::get('/roles/{uuid}', [RoleController::class, 'show'])
                ->middleware('permission:users.manage,roles.manage');
            Route::put('/roles/{uuid}/permissions', [RoleController::class, 'syncPermissions'])
                ->middleware('permission:roles.manage');

            Route::get('/users', [StaffUserController::class, 'index'])
                ->middleware('permission:users.manage');
            Route::post('/users', [StaffUserController::class, 'store'])
                ->middleware('permission:users.manage');
            Route::get('/users/{uuid}', [StaffUserController::class, 'show'])
                ->middleware('permission:users.manage');
            Route::put('/users/{uuid}', [StaffUserController::class, 'update'])
                ->middleware('permission:users.manage');
            Route::put('/users/{uuid}/roles', [StaffUserController::class, 'syncRoles'])
                ->middleware('permission:users.manage');

            Route::get('/audit/logs', [AuditLogController::class, 'index'])
                ->middleware('permission:audit.view');
            Route::get('/audit/logs/{id}', [AuditLogController::class, 'show'])
                ->whereNumber('id')
                ->middleware('permission:audit.view');

            Route::get('/attendance', [AttendanceController::class, 'index'])
                ->middleware('permission:users.manage');
            Route::post('/attendance', [AttendanceController::class, 'store'])
                ->middleware('permission:users.manage');
            Route::put('/attendance/{uuid}', [AttendanceController::class, 'update'])
                ->middleware('permission:users.manage');
            Route::delete('/attendance/{uuid}', [AttendanceController::class, 'destroy'])
                ->middleware('permission:users.manage');

            Route::get('/shifts', [ShiftController::class, 'index'])
                ->middleware('permission:users.manage');
            Route::post('/shifts', [ShiftController::class, 'store'])
                ->middleware('permission:users.manage');
            Route::put('/shifts/{uuid}', [ShiftController::class, 'update'])
                ->middleware('permission:users.manage');
            Route::delete('/shifts/{uuid}', [ShiftController::class, 'destroy'])
                ->middleware('permission:users.manage');

            // MDM — Customers
            Route::get('/customers', [CustomerController::class, 'index'])
                ->middleware('permission:customers.read');
            Route::post('/customers', [CustomerController::class, 'store'])
                ->middleware('permission:customers.write');
            Route::get('/customers/{uuid}', [CustomerController::class, 'show'])
                ->middleware('permission:customers.read');
            Route::put('/customers/{uuid}', [CustomerController::class, 'update'])
                ->middleware('permission:customers.write');
            Route::delete('/customers/{uuid}', [CustomerController::class, 'destroy'])
                ->middleware('permission:customers.write');

            Route::get('/customer-groups', [CustomerGroupController::class, 'index'])
                ->middleware('permission:customers.read');
            Route::post('/customer-groups', [CustomerGroupController::class, 'store'])
                ->middleware('permission:customers.write');
            Route::get('/customer-groups/{uuid}', [CustomerGroupController::class, 'show'])
                ->middleware('permission:customers.read');
            Route::put('/customer-groups/{uuid}', [CustomerGroupController::class, 'update'])
                ->middleware('permission:customers.write');
            Route::delete('/customer-groups/{uuid}', [CustomerGroupController::class, 'destroy'])
                ->middleware('permission:customers.write');
            Route::put('/customer-groups/{uuid}/members', [CustomerGroupController::class, 'syncMembers'])
                ->middleware('permission:customers.write');
            Route::post('/customer-groups/{uuid}/members', [CustomerGroupController::class, 'addMember'])
                ->middleware('permission:customers.write');
            Route::delete('/customer-groups/{uuid}/members/{customerUuid}', [CustomerGroupController::class, 'removeMember'])
                ->middleware('permission:customers.write');

            Route::get('/customer-history', [CustomerHistoryController::class, 'show'])
                ->middleware('permission:customers.read');

            Route::get('/vehicle-history', [VehicleHistoryController::class, 'show'])
                ->middleware('permission:vehicles.read');

            Route::get('/vehicle-documents', [VehicleDocumentController::class, 'index'])
                ->middleware('permission:vehicles.read');
            Route::post('/vehicle-documents', [VehicleDocumentController::class, 'store'])
                ->middleware('permission:vehicles.write');
            Route::put('/vehicle-documents/{uuid}', [VehicleDocumentController::class, 'update'])
                ->middleware('permission:vehicles.write');
            Route::delete('/vehicle-documents/{uuid}', [VehicleDocumentController::class, 'destroy'])
                ->middleware('permission:vehicles.write');
            Route::get('/vehicle-documents/{uuid}/download', [VehicleDocumentController::class, 'download'])
                ->middleware('permission:vehicles.read');

            // MDM — Vehicles
            Route::get('/vehicles', [VehicleController::class, 'index'])
                ->middleware('permission:vehicles.read');
            Route::post('/vehicles', [VehicleController::class, 'store'])
                ->middleware('permission:vehicles.write');
            Route::get('/vehicles/{uuid}', [VehicleController::class, 'show'])
                ->middleware('permission:vehicles.read');
            Route::put('/vehicles/{uuid}', [VehicleController::class, 'update'])
                ->middleware('permission:vehicles.write');
            Route::delete('/vehicles/{uuid}', [VehicleController::class, 'destroy'])
                ->middleware('permission:vehicles.write');

            // MDM — Catalog
            Route::get('/tax-rates', [TaxRateController::class, 'index']);
            Route::post('/tax-rates', [TaxRateController::class, 'store'])
                ->middleware('permission:tenants.settings');
            Route::put('/tax-rates/{uuid}', [TaxRateController::class, 'update'])
                ->middleware('permission:tenants.settings');

            Route::get('/services', [ServiceController::class, 'index']);
            Route::post('/services', [ServiceController::class, 'store'])
                ->middleware('permission:tenants.settings');
            Route::put('/services/{uuid}', [ServiceController::class, 'update'])
                ->middleware('permission:tenants.settings');

            Route::get('/packages', [PackageController::class, 'index']);
            Route::post('/packages', [PackageController::class, 'store'])
                ->middleware('permission:tenants.settings');
            Route::put('/packages/{uuid}', [PackageController::class, 'update'])
                ->middleware('permission:tenants.settings');

            Route::get('/service-categories', [ServiceCategoryController::class, 'index']);
            Route::post('/service-categories', [ServiceCategoryController::class, 'store'])
                ->middleware('permission:tenants.settings');
            Route::put('/service-categories/{uuid}', [ServiceCategoryController::class, 'update'])
                ->middleware('permission:tenants.settings');
            Route::delete('/service-categories/{uuid}', [ServiceCategoryController::class, 'destroy'])
                ->middleware('permission:tenants.settings');

            // OPS — Appointments
            Route::get('/appointments', [AppointmentController::class, 'index'])
                ->middleware('permission:appointments.manage');
            Route::get('/appointments/calendar', [AppointmentController::class, 'calendar'])
                ->middleware('permission:appointments.manage');
            Route::post('/appointments', [AppointmentController::class, 'store'])
                ->middleware('permission:appointments.manage');
            Route::get('/appointments/{uuid}', [AppointmentController::class, 'show'])
                ->middleware('permission:appointments.manage');
            Route::put('/appointments/{uuid}', [AppointmentController::class, 'update'])
                ->middleware('permission:appointments.manage');
            Route::post('/appointments/{uuid}/confirm', [AppointmentController::class, 'confirm'])
                ->middleware('permission:appointments.manage');
            Route::post('/appointments/{uuid}/cancel', [AppointmentController::class, 'cancel'])
                ->middleware('permission:appointments.manage');
            Route::post('/appointments/{uuid}/check-in', [AppointmentController::class, 'checkIn'])
                ->middleware('permission:appointments.manage');

            // OPS — Work orders
            Route::get('/work-orders', [WorkOrderController::class, 'index'])
                ->middleware('permission:work_orders.manage');
            Route::post('/work-orders', [WorkOrderController::class, 'store'])
                ->middleware('permission:work_orders.manage');
            Route::get('/work-orders/{uuid}', [WorkOrderController::class, 'show'])
                ->middleware('permission:work_orders.manage');
            Route::put('/work-orders/{uuid}', [WorkOrderController::class, 'update'])
                ->middleware('permission:work_orders.manage');
            Route::post('/work-orders/{uuid}/transition', [WorkOrderController::class, 'transition'])
                ->middleware('permission:work_orders.manage');
            Route::put('/work-orders/{uuid}/lines', [WorkOrderController::class, 'syncLines'])
                ->middleware('permission:work_orders.manage');
            Route::post('/work-orders/{uuid}/invoice', [InvoiceController::class, 'createFromWorkOrder'])
                ->middleware('permission:invoices.post');

            // Workflow engine — floor board + stage actions
            Route::get('/workflow/stages', [WorkflowController::class, 'stages'])
                ->middleware('permission:work_orders.manage,appointments.manage');
            Route::get('/workflow/board', [WorkflowController::class, 'board'])
                ->middleware('permission:work_orders.manage,appointments.manage');
            Route::get('/workflow/work-orders/{uuid}', [WorkflowController::class, 'show'])
                ->middleware('permission:work_orders.manage');
            Route::post('/workflow/work-orders/{uuid}/actions/{action}', [WorkflowController::class, 'action'])
                ->middleware('permission:work_orders.manage');

            // OPS — Inspection checklists
            Route::get('/inspection/templates', [InspectionChecklistController::class, 'index'])
                ->middleware('permission:work_orders.manage,work_orders.qc');
            Route::post('/inspection/templates', [InspectionChecklistController::class, 'store'])
                ->middleware('permission:work_orders.manage,work_orders.qc');
            Route::put('/inspection/templates/{uuid}', [InspectionChecklistController::class, 'update'])
                ->middleware('permission:work_orders.manage,work_orders.qc');
            Route::delete('/inspection/templates/{uuid}', [InspectionChecklistController::class, 'destroy'])
                ->middleware('permission:work_orders.manage,work_orders.qc');
            Route::get('/inspection/queue', [InspectionChecklistController::class, 'queue'])
                ->middleware('permission:work_orders.manage,work_orders.qc');
            Route::get('/inspection/recent', [InspectionChecklistController::class, 'recent'])
                ->middleware('permission:work_orders.manage,work_orders.qc');

            // INV — Parts & stock
            Route::get('/parts', [PartController::class, 'index'])
                ->middleware('permission:inventory.manage,inventory.issue');
            Route::post('/parts', [PartController::class, 'store'])
                ->middleware('permission:inventory.manage');
            Route::get('/parts/{uuid}', [PartController::class, 'show'])
                ->middleware('permission:inventory.manage,inventory.issue');
            Route::put('/parts/{uuid}', [PartController::class, 'update'])
                ->middleware('permission:inventory.manage');

            Route::get('/stock', [StockController::class, 'index'])
                ->middleware('permission:inventory.manage,inventory.issue');
            Route::get('/stock/movements', [StockController::class, 'movements'])
                ->middleware('permission:inventory.manage,inventory.issue,inventory.adjust');
            Route::post('/stock/receipts', [StockController::class, 'receive'])
                ->middleware('permission:inventory.manage');
            Route::post('/stock/adjustments', [StockController::class, 'adjust'])
                ->middleware('permission:inventory.adjust');
            Route::post('/stock/issues', [StockController::class, 'issue'])
                ->middleware('permission:inventory.issue');

            // PUR — Suppliers & purchase orders
            Route::get('/suppliers', [SupplierController::class, 'index'])
                ->middleware('permission:inventory.manage');
            Route::post('/suppliers', [SupplierController::class, 'store'])
                ->middleware('permission:inventory.manage');
            Route::get('/suppliers/{uuid}', [SupplierController::class, 'show'])
                ->middleware('permission:inventory.manage');
            Route::put('/suppliers/{uuid}', [SupplierController::class, 'update'])
                ->middleware('permission:inventory.manage');

            Route::get('/supplier-payments', [SupplierPaymentController::class, 'index'])
                ->middleware('permission:payments.collect,inventory.manage');
            Route::post('/supplier-payments', [SupplierPaymentController::class, 'store'])
                ->middleware('permission:payments.collect,inventory.manage');
            Route::get('/supplier-payments/{uuid}', [SupplierPaymentController::class, 'show'])
                ->middleware('permission:payments.collect,inventory.manage');
            Route::post('/supplier-payments/{uuid}/void', [SupplierPaymentController::class, 'voidPayment'])
                ->middleware('permission:payments.collect,inventory.manage');

            Route::get('/purchase-orders', [PurchaseOrderController::class, 'index'])
                ->middleware('permission:inventory.manage');
            Route::post('/purchase-orders', [PurchaseOrderController::class, 'store'])
                ->middleware('permission:inventory.manage');
            Route::get('/purchase-orders/{uuid}', [PurchaseOrderController::class, 'show'])
                ->middleware('permission:inventory.manage');
            Route::put('/purchase-orders/{uuid}', [PurchaseOrderController::class, 'update'])
                ->middleware('permission:inventory.manage');
            Route::post('/purchase-orders/{uuid}/transition', [PurchaseOrderController::class, 'transition'])
                ->middleware('permission:inventory.manage');

            Route::get('/purchase-returns', [PurchaseReturnController::class, 'index'])
                ->middleware('permission:inventory.manage');
            Route::post('/purchase-returns', [PurchaseReturnController::class, 'store'])
                ->middleware('permission:inventory.manage');
            Route::get('/purchase-returns/{uuid}', [PurchaseReturnController::class, 'show'])
                ->middleware('permission:inventory.manage');
            Route::put('/purchase-returns/{uuid}', [PurchaseReturnController::class, 'update'])
                ->middleware('permission:inventory.manage');
            Route::post('/purchase-returns/{uuid}/transition', [PurchaseReturnController::class, 'transition'])
                ->middleware('permission:inventory.manage');

            // BIL — Invoices & payments
            Route::get('/invoices', [InvoiceController::class, 'index'])
                ->middleware('permission:invoices.post,payments.collect');
            Route::get('/invoices/{uuid}', [InvoiceController::class, 'show'])
                ->middleware('permission:invoices.post,payments.collect');
            Route::post('/invoices/{uuid}/payments', [InvoiceController::class, 'recordPayment'])
                ->middleware('permission:payments.collect');

            Route::get('/estimates', [EstimateController::class, 'index'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::post('/estimates', [EstimateController::class, 'store'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::get('/estimates/{uuid}', [EstimateController::class, 'show'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::put('/estimates/{uuid}', [EstimateController::class, 'update'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::delete('/estimates/{uuid}', [EstimateController::class, 'destroy'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::post('/estimates/{uuid}/send', [EstimateController::class, 'send'])
                ->middleware('permission:estimates.send');
            Route::post('/estimates/{uuid}/approve', [EstimateController::class, 'approve'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::post('/estimates/{uuid}/reject', [EstimateController::class, 'reject'])
                ->middleware('permission:estimates.send,work_orders.manage');
            Route::post('/work-orders/{uuid}/estimate', [EstimateController::class, 'createFromWorkOrder'])
                ->middleware('permission:estimates.send,work_orders.manage');

            Route::get('/expenses', [ExpenseController::class, 'index'])
                ->middleware('permission:invoices.post');
            Route::post('/expenses', [ExpenseController::class, 'store'])
                ->middleware('permission:invoices.post');
            Route::get('/expenses/{uuid}', [ExpenseController::class, 'show'])
                ->middleware('permission:invoices.post');
            Route::put('/expenses/{uuid}', [ExpenseController::class, 'update'])
                ->middleware('permission:invoices.post');
            Route::post('/expenses/{uuid}/void', [ExpenseController::class, 'voidExpense'])
                ->middleware('permission:invoices.post');
            Route::delete('/expenses/{uuid}', [ExpenseController::class, 'destroy'])
                ->middleware('permission:invoices.post');

            Route::get('/warranty/services', [WarrantyServiceController::class, 'index'])
                ->middleware('permission:work_orders.manage');
            Route::post('/warranty/services', [WarrantyServiceController::class, 'store'])
                ->middleware('permission:work_orders.manage');
            Route::get('/warranty/services/{uuid}', [WarrantyServiceController::class, 'show'])
                ->middleware('permission:work_orders.manage');
            Route::put('/warranty/services/{uuid}', [WarrantyServiceController::class, 'update'])
                ->middleware('permission:work_orders.manage');
            Route::delete('/warranty/services/{uuid}', [WarrantyServiceController::class, 'destroy'])
                ->middleware('permission:work_orders.manage');

            Route::get('/warranty/claims', [WarrantyClaimController::class, 'index'])
                ->middleware('permission:work_orders.manage');
            Route::post('/warranty/claims', [WarrantyClaimController::class, 'store'])
                ->middleware('permission:work_orders.manage');
            Route::get('/warranty/claims/{uuid}', [WarrantyClaimController::class, 'show'])
                ->middleware('permission:work_orders.manage');
            Route::put('/warranty/claims/{uuid}', [WarrantyClaimController::class, 'update'])
                ->middleware('permission:work_orders.manage');
            Route::post('/warranty/claims/{uuid}/transition', [WarrantyClaimController::class, 'transition'])
                ->middleware('permission:work_orders.manage');
            Route::delete('/warranty/claims/{uuid}', [WarrantyClaimController::class, 'destroy'])
                ->middleware('permission:work_orders.manage');

            // FLT — Fleet accounts (corporate B2B)
            Route::get('/fleet/customers', [FleetCustomerController::class, 'index'])
                ->middleware('permission:customers.read');
            Route::post('/fleet/customers', [FleetCustomerController::class, 'store'])
                ->middleware('permission:customers.write');
            Route::get('/fleet/customers/{uuid}', [FleetCustomerController::class, 'show'])
                ->middleware('permission:customers.read');
            Route::put('/fleet/customers/{uuid}', [FleetCustomerController::class, 'update'])
                ->middleware('permission:customers.write');
            Route::delete('/fleet/customers/{uuid}', [FleetCustomerController::class, 'destroy'])
                ->middleware('permission:customers.write');

            Route::get('/fleet/contracts', [FleetContractController::class, 'index'])
                ->middleware('permission:customers.read');
            Route::post('/fleet/contracts', [FleetContractController::class, 'store'])
                ->middleware('permission:customers.write');
            Route::get('/fleet/contracts/{uuid}', [FleetContractController::class, 'show'])
                ->middleware('permission:customers.read');
            Route::put('/fleet/contracts/{uuid}', [FleetContractController::class, 'update'])
                ->middleware('permission:customers.write');
            Route::delete('/fleet/contracts/{uuid}', [FleetContractController::class, 'destroy'])
                ->middleware('permission:customers.write');

            Route::get('/fleet/vehicles', [FleetVehicleController::class, 'index'])
                ->middleware('permission:vehicles.read');
            Route::post('/fleet/vehicles', [FleetVehicleController::class, 'store'])
                ->middleware('permission:vehicles.write');
            Route::get('/fleet/vehicles/{uuid}', [FleetVehicleController::class, 'show'])
                ->middleware('permission:vehicles.read');
            Route::put('/fleet/vehicles/{uuid}', [FleetVehicleController::class, 'update'])
                ->middleware('permission:vehicles.write');
            Route::delete('/fleet/vehicles/{uuid}', [FleetVehicleController::class, 'destroy'])
                ->middleware('permission:vehicles.write');

            // MKT — Marketing coupons
            Route::get('/marketing/coupons', [MarketingCouponController::class, 'index'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/coupons', [MarketingCouponController::class, 'store'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/coupons/preview', [MarketingCouponController::class, 'preview'])
                ->middleware('permission:tenants.settings');
            Route::get('/marketing/coupons/{uuid}', [MarketingCouponController::class, 'show'])
                ->middleware('permission:tenants.settings');
            Route::put('/marketing/coupons/{uuid}', [MarketingCouponController::class, 'update'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/coupons/{uuid}/toggle', [MarketingCouponController::class, 'toggle'])
                ->middleware('permission:tenants.settings');
            Route::delete('/marketing/coupons/{uuid}', [MarketingCouponController::class, 'destroy'])
                ->middleware('permission:tenants.settings');

            Route::get('/marketing/promotions', [MarketingPromotionController::class, 'index'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/promotions', [MarketingPromotionController::class, 'store'])
                ->middleware('permission:tenants.settings');
            Route::get('/marketing/promotions/{uuid}', [MarketingPromotionController::class, 'show'])
                ->middleware('permission:tenants.settings');
            Route::put('/marketing/promotions/{uuid}', [MarketingPromotionController::class, 'update'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/promotions/{uuid}/toggle', [MarketingPromotionController::class, 'toggle'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/promotions/{uuid}/feature', [MarketingPromotionController::class, 'feature'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/promotions/{uuid}/convert', [MarketingPromotionController::class, 'recordConversion'])
                ->middleware('permission:tenants.settings');
            Route::delete('/marketing/promotions/{uuid}', [MarketingPromotionController::class, 'destroy'])
                ->middleware('permission:tenants.settings');

            Route::get('/marketing/loyalty', [MarketingLoyaltyController::class, 'overview'])
                ->middleware('permission:tenants.settings');
            Route::put('/marketing/loyalty/program', [MarketingLoyaltyController::class, 'updateProgram'])
                ->middleware('permission:tenants.settings');
            Route::get('/marketing/loyalty/tiers', [MarketingLoyaltyController::class, 'tiersIndex'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/loyalty/tiers', [MarketingLoyaltyController::class, 'storeTier'])
                ->middleware('permission:tenants.settings');
            Route::put('/marketing/loyalty/tiers/{uuid}', [MarketingLoyaltyController::class, 'updateTier'])
                ->middleware('permission:tenants.settings');
            Route::delete('/marketing/loyalty/tiers/{uuid}', [MarketingLoyaltyController::class, 'destroyTier'])
                ->middleware('permission:tenants.settings');
            Route::get('/marketing/loyalty/members', [MarketingLoyaltyController::class, 'membersIndex'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/loyalty/members', [MarketingLoyaltyController::class, 'storeMember'])
                ->middleware('permission:tenants.settings');
            Route::put('/marketing/loyalty/members/{uuid}', [MarketingLoyaltyController::class, 'updateMember'])
                ->middleware('permission:tenants.settings');
            Route::post('/marketing/loyalty/members/{uuid}/adjust', [MarketingLoyaltyController::class, 'adjustPoints'])
                ->middleware('permission:tenants.settings');
            Route::delete('/marketing/loyalty/members/{uuid}', [MarketingLoyaltyController::class, 'destroyMember'])
                ->middleware('permission:tenants.settings');

            // RPT — Reports & dashboards
            Route::get('/reports/dashboard', [ReportController::class, 'dashboard'])
                ->middleware('permission:reports.view');
            Route::get('/reports/work-order-aging', [ReportController::class, 'workOrderAging'])
                ->middleware('permission:reports.view');
            Route::get('/reports/sales', [ReportController::class, 'sales'])
                ->middleware('permission:reports.view');
            Route::get('/reports/customers', [ReportController::class, 'customers'])
                ->middleware('permission:reports.view');
            Route::get('/reports/inventory/valuation', [ReportController::class, 'inventoryValuation'])
                ->middleware('permission:reports.view');
            Route::get('/reports/inventory/movements', [ReportController::class, 'inventoryMovements'])
                ->middleware('permission:reports.view');
            Route::get('/reports/pnl', [ReportController::class, 'profitAndLoss'])
                ->middleware('permission:reports.view');
            Route::get('/reports/export/{type}', [ReportController::class, 'export'])
                ->middleware('permission:reports.view');
        });

    Route::prefix('customer')->middleware([ResolveTenant::class, EnsureTenantIsActive::class])->group(function () {
        Route::post('/auth/login', [CustomerAuthController::class, 'login']);
    });

    Route::prefix('customer')
        ->middleware([
            ResolveTenant::class,
            EnsureTenantIsActive::class,
            'auth:sanctum',
            'realm:customer',
            'tenant.owns_user',
        ])
        ->group(function () {
            Route::post('/auth/logout', [CustomerAuthController::class, 'logout']);
            Route::get('/auth/me', [CustomerAuthController::class, 'me']);
            Route::get('/auth/password-policy', [CustomerAuthController::class, 'passwordPolicy']);
            Route::put('/auth/password', [CustomerAuthController::class, 'changePassword']);
            Route::get('/auth/tokens', [CustomerTokenController::class, 'index']);
            Route::delete('/auth/tokens/{id}', [CustomerTokenController::class, 'destroy']);

            Route::get('/devices', [CustomerDeviceController::class, 'index']);
            Route::post('/devices', [CustomerDeviceController::class, 'store']);
            Route::delete('/devices/{uuid}', [CustomerDeviceController::class, 'destroy']);

            Route::get('/branches', [CustomerBranchDirectoryController::class, 'index']);
            Route::get('/vehicles', [CustomerVehicleController::class, 'index']);
            Route::get('/appointments', [CustomerAppointmentController::class, 'index']);
            Route::post('/appointments', [CustomerAppointmentController::class, 'store']);
            Route::get('/work-orders', [CustomerWorkOrderController::class, 'index']);
            Route::get('/work-orders/{uuid}', [CustomerWorkOrderController::class, 'show']);
            Route::get('/invoices', [CustomerInvoiceController::class, 'index']);
            Route::get('/invoices/{uuid}', [CustomerInvoiceController::class, 'show']);
        });

    Route::prefix('platform')->group(function () {
        Route::post('/auth/login', [PlatformAuthController::class, 'login']);
    });

    Route::prefix('platform')
        ->middleware(['auth:sanctum', 'realm:platform'])
        ->group(function () {
            Route::post('/auth/logout', [PlatformAuthController::class, 'logout']);
            Route::get('/auth/me', [PlatformAuthController::class, 'me']);
            Route::get('/auth/password-policy', [PlatformAuthController::class, 'passwordPolicy']);
            Route::put('/auth/password', [PlatformAuthController::class, 'changePassword']);

            Route::get('/dashboard', PlatformDashboardController::class);
            Route::get('/analytics', PlatformAnalyticsController::class);
            Route::get('/revenue', PlatformRevenueController::class);
            Route::get('/reports/revenue', PlatformRevenueReportController::class);
            Route::get('/reports/subscriptions', PlatformSubscriptionReportController::class);
            Route::get('/reports/tenants', PlatformTenantReportController::class);
            Route::get('/reports/usage', PlatformUsageReportController::class);
            Route::get('/audit/logs', [PlatformAuditLogController::class, 'index']);
            Route::get('/audit/logs/{id}', [PlatformAuditLogController::class, 'show'])->whereNumber('id');
            Route::get('/audit/logins', [PlatformLoginHistoryController::class, 'index']);
            Route::get('/audit/logins/{id}', [PlatformLoginHistoryController::class, 'show'])->whereNumber('id');
            Route::get('/audit/activity', [PlatformActivityLogController::class, 'index']);
            Route::get('/audit/activity/{id}', [PlatformActivityLogController::class, 'show'])->whereNumber('id');
            Route::get('/settings', [PlatformGlobalSettingsController::class, 'show']);
            Route::put('/settings', [PlatformGlobalSettingsController::class, 'update']);
            Route::post('/settings/reset', [PlatformGlobalSettingsController::class, 'reset']);
            Route::get('/settings/security', [PlatformSecuritySettingsController::class, 'show']);
            Route::put('/settings/security', [PlatformSecuritySettingsController::class, 'update']);
            Route::post('/settings/security/reset', [PlatformSecuritySettingsController::class, 'reset']);
            Route::get('/settings/backup', [PlatformBackupSettingsController::class, 'show']);
            Route::put('/settings/backup', [PlatformBackupSettingsController::class, 'update']);
            Route::post('/settings/backup/reset', [PlatformBackupSettingsController::class, 'reset']);
            Route::post('/settings/backup/run', [PlatformBackupSettingsController::class, 'run']);
            Route::get('/settings/localization', [PlatformLocalizationSettingsController::class, 'show']);
            Route::put('/settings/localization', [PlatformLocalizationSettingsController::class, 'update']);
            Route::post('/settings/localization/reset', [PlatformLocalizationSettingsController::class, 'reset']);
            Route::get('/health', PlatformHealthController::class);
            Route::get('/plans', [PlanController::class, 'index']);
            Route::post('/plans', [PlanController::class, 'store']);
            Route::put('/plans/{uuid}', [PlanController::class, 'update']);
            Route::delete('/plans/{uuid}', [PlanController::class, 'destroy']);
            Route::get('/roles', [PlatformRoleController::class, 'index']);
            Route::put('/roles/{uuid}/permissions', [PlatformRoleController::class, 'syncPermissions']);
            Route::get('/users', [PlatformUserController::class, 'index']);
            Route::post('/users', [PlatformUserController::class, 'store']);
            Route::put('/users/{uuid}', [PlatformUserController::class, 'update']);
            Route::delete('/users/{uuid}', [PlatformUserController::class, 'destroy']);
            Route::get('/tenants', [TenantController::class, 'index']);
            Route::post('/tenants', [TenantController::class, 'store']);
            Route::get('/tenants/{uuid}', [TenantController::class, 'show']);
            Route::put('/tenants/{uuid}', [TenantController::class, 'update']);
            Route::delete('/tenants/{uuid}', [TenantController::class, 'destroy']);
            Route::patch('/tenants/{uuid}/status', [TenantController::class, 'updateStatus']);
            Route::post('/tenants/{uuid}/extend-trial', [TenantController::class, 'extendTrial']);

            Route::get('/subscriptions', [PlatformSubscriptionController::class, 'index']);
            Route::put('/subscriptions/{uuid}', [PlatformSubscriptionController::class, 'update']);
            Route::post('/subscriptions/{uuid}/extend-trial', [PlatformSubscriptionController::class, 'extendTrial']);

            Route::get('/billing/invoices', [PlatformSubscriptionInvoiceController::class, 'index']);
            Route::post('/billing/invoices', [PlatformSubscriptionInvoiceController::class, 'store']);
            Route::post('/billing/invoices/generate', [PlatformSubscriptionInvoiceController::class, 'generate']);
            Route::get('/billing/invoices/{uuid}', [PlatformSubscriptionInvoiceController::class, 'show']);
            Route::post('/billing/invoices/{uuid}/mark-paid', [PlatformSubscriptionInvoiceController::class, 'markPaid']);
            Route::post('/billing/invoices/{uuid}/void', [PlatformSubscriptionInvoiceController::class, 'voidInvoice']);

            Route::get('/billing/payments', [PlatformSubscriptionPaymentController::class, 'index']);
            Route::post('/billing/payments', [PlatformSubscriptionPaymentController::class, 'store']);
            Route::get('/billing/payments/{uuid}', [PlatformSubscriptionPaymentController::class, 'show']);
            Route::post('/billing/payments/{uuid}/refund', [PlatformSubscriptionPaymentController::class, 'refund']);

            Route::get('/billing/coupons', [PlatformSubscriptionCouponController::class, 'index']);
            Route::post('/billing/coupons', [PlatformSubscriptionCouponController::class, 'store']);
            Route::post('/billing/coupons/preview', [PlatformSubscriptionCouponController::class, 'preview']);
            Route::get('/billing/coupons/{uuid}', [PlatformSubscriptionCouponController::class, 'show']);
            Route::put('/billing/coupons/{uuid}', [PlatformSubscriptionCouponController::class, 'update']);
            Route::post('/billing/coupons/{uuid}/toggle', [PlatformSubscriptionCouponController::class, 'toggle']);
            Route::delete('/billing/coupons/{uuid}', [PlatformSubscriptionCouponController::class, 'destroy']);

            Route::get('/billing/taxes', [PlatformSubscriptionTaxRateController::class, 'index']);
            Route::post('/billing/taxes', [PlatformSubscriptionTaxRateController::class, 'store']);
            Route::post('/billing/taxes/calculate', [PlatformSubscriptionTaxRateController::class, 'calculate']);
            Route::get('/billing/taxes/{uuid}', [PlatformSubscriptionTaxRateController::class, 'show']);
            Route::put('/billing/taxes/{uuid}', [PlatformSubscriptionTaxRateController::class, 'update']);
            Route::post('/billing/taxes/{uuid}/toggle', [PlatformSubscriptionTaxRateController::class, 'toggle']);
            Route::post('/billing/taxes/{uuid}/set-default', [PlatformSubscriptionTaxRateController::class, 'setDefault']);
            Route::delete('/billing/taxes/{uuid}', [PlatformSubscriptionTaxRateController::class, 'destroy']);

            Route::get('/integrations/email', [PlatformEmailProviderController::class, 'index']);
            Route::post('/integrations/email', [PlatformEmailProviderController::class, 'store']);
            Route::get('/integrations/email/{uuid}', [PlatformEmailProviderController::class, 'show']);
            Route::put('/integrations/email/{uuid}', [PlatformEmailProviderController::class, 'update']);
            Route::post('/integrations/email/{uuid}/toggle', [PlatformEmailProviderController::class, 'toggle']);
            Route::post('/integrations/email/{uuid}/set-default', [PlatformEmailProviderController::class, 'setDefault']);
            Route::post('/integrations/email/{uuid}/test', [PlatformEmailProviderController::class, 'test']);
            Route::delete('/integrations/email/{uuid}', [PlatformEmailProviderController::class, 'destroy']);

            Route::get('/integrations/sms', [PlatformSmsProviderController::class, 'index']);
            Route::post('/integrations/sms', [PlatformSmsProviderController::class, 'store']);
            Route::get('/integrations/sms/{uuid}', [PlatformSmsProviderController::class, 'show']);
            Route::put('/integrations/sms/{uuid}', [PlatformSmsProviderController::class, 'update']);
            Route::post('/integrations/sms/{uuid}/toggle', [PlatformSmsProviderController::class, 'toggle']);
            Route::post('/integrations/sms/{uuid}/set-default', [PlatformSmsProviderController::class, 'setDefault']);
            Route::post('/integrations/sms/{uuid}/test', [PlatformSmsProviderController::class, 'test']);
            Route::delete('/integrations/sms/{uuid}', [PlatformSmsProviderController::class, 'destroy']);

            Route::get('/integrations/whatsapp', [PlatformWhatsAppProviderController::class, 'index']);
            Route::post('/integrations/whatsapp', [PlatformWhatsAppProviderController::class, 'store']);
            Route::get('/integrations/whatsapp/{uuid}', [PlatformWhatsAppProviderController::class, 'show']);
            Route::put('/integrations/whatsapp/{uuid}', [PlatformWhatsAppProviderController::class, 'update']);
            Route::post('/integrations/whatsapp/{uuid}/toggle', [PlatformWhatsAppProviderController::class, 'toggle']);
            Route::post('/integrations/whatsapp/{uuid}/set-default', [PlatformWhatsAppProviderController::class, 'setDefault']);
            Route::post('/integrations/whatsapp/{uuid}/test', [PlatformWhatsAppProviderController::class, 'test']);
            Route::delete('/integrations/whatsapp/{uuid}', [PlatformWhatsAppProviderController::class, 'destroy']);

            Route::get('/integrations/payments', [PlatformPaymentGatewayController::class, 'index']);
            Route::post('/integrations/payments', [PlatformPaymentGatewayController::class, 'store']);
            Route::get('/integrations/payments/{uuid}', [PlatformPaymentGatewayController::class, 'show']);
            Route::put('/integrations/payments/{uuid}', [PlatformPaymentGatewayController::class, 'update']);
            Route::post('/integrations/payments/{uuid}/toggle', [PlatformPaymentGatewayController::class, 'toggle']);
            Route::post('/integrations/payments/{uuid}/set-default', [PlatformPaymentGatewayController::class, 'setDefault']);
            Route::post('/integrations/payments/{uuid}/test', [PlatformPaymentGatewayController::class, 'test']);
            Route::delete('/integrations/payments/{uuid}', [PlatformPaymentGatewayController::class, 'destroy']);

            Route::get('/branches', [PlatformBranchController::class, 'index']);
            Route::post('/branches', [PlatformBranchController::class, 'store']);
            Route::put('/branches/{uuid}', [PlatformBranchController::class, 'update']);
            Route::delete('/branches/{uuid}', [PlatformBranchController::class, 'destroy']);
        });
});

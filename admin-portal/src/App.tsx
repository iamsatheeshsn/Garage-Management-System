import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { AppShell } from './layout/AppShell'
import { PlatformShell } from './layout/PlatformShell'
import { AppointmentsPage } from './pages/AppointmentsPage'
import { AppointmentCalendarPage } from './pages/AppointmentCalendarPage'
import { AuditLogsPage } from './pages/AuditLogsPage'
import { BranchesPage } from './pages/BranchesPage'
import { CatalogPage } from './pages/CatalogPage'
import { ServicePackagesPage } from './pages/ServicePackagesPage'
import { LaborChargesPage } from './pages/LaborChargesPage'
import { ServiceCategoriesPage } from './pages/ServiceCategoriesPage'
import { CustomerGroupsPage } from './pages/CustomerGroupsPage'
import { CustomerHistoryPage } from './pages/CustomerHistoryPage'
import { CustomersPage } from './pages/CustomersPage'
import { DashboardPage } from './pages/DashboardPage'
import { GarageProfilePage } from './pages/GarageProfilePage'
import { EstimatesPage } from './pages/EstimatesPage'
import { ExpensesPage } from './pages/ExpensesPage'
import { InvoicesPage } from './pages/InvoicesPage'
import { InspectionChecklistPage } from './pages/InspectionChecklistPage'
import { LoginPage } from './pages/LoginPage'
import { PartsPage } from './pages/PartsPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage'
import { PurchaseReturnsPage } from './pages/PurchaseReturnsPage'
import { SuppliersPage } from './pages/SuppliersPage'
import { SupplierPaymentsPage } from './pages/SupplierPaymentsPage'
import { PlatformAnalyticsPage } from './pages/platform/PlatformAnalyticsPage'
import { PlatformBillingCouponsPage } from './pages/platform/PlatformBillingCouponsPage'
import { PlatformBillingInvoicesPage } from './pages/platform/PlatformBillingInvoicesPage'
import { PlatformBillingPaymentsPage } from './pages/platform/PlatformBillingPaymentsPage'
import { PlatformBillingTaxesPage } from './pages/platform/PlatformBillingTaxesPage'
import { PlatformBranchesPage } from './pages/platform/PlatformBranchesPage'
import { PlatformEmailProvidersPage } from './pages/platform/PlatformEmailProvidersPage'
import { PlatformSmsProvidersPage } from './pages/platform/PlatformSmsProvidersPage'
import { PlatformWhatsAppProvidersPage } from './pages/platform/PlatformWhatsAppProvidersPage'
import { PlatformPaymentGatewaysPage } from './pages/platform/PlatformPaymentGatewaysPage'
import { PlatformHealthPage } from './pages/platform/PlatformHealthPage'
import { PlatformOverviewPage } from './pages/platform/PlatformOverviewPage'
import { PlatformPermissionsPage } from './pages/platform/PlatformPermissionsPage'
import { PlatformPlansPage } from './pages/platform/PlatformPlansPage'
import { PlatformRbacPage } from './pages/platform/PlatformRbacPage'
import { PlatformRevenuePage } from './pages/platform/PlatformRevenuePage'
import { PlatformRevenueReportsPage } from './pages/platform/PlatformRevenueReportsPage'
import { PlatformSubscriptionReportsPage } from './pages/platform/PlatformSubscriptionReportsPage'
import { PlatformRolesPage } from './pages/platform/PlatformRolesPage'
import { PlatformSubscriptionsPage } from './pages/platform/PlatformSubscriptionsPage'
import { PlatformTenantReportsPage } from './pages/platform/PlatformTenantReportsPage'
import { PlatformUsageReportsPage } from './pages/platform/PlatformUsageReportsPage'
import { PlatformAuditLogsPage } from './pages/platform/PlatformAuditLogsPage'
import { PlatformActivityLogsPage } from './pages/platform/PlatformActivityLogsPage'
import { PlatformGlobalSettingsPage } from './pages/platform/PlatformGlobalSettingsPage'
import { PlatformSecuritySettingsPage } from './pages/platform/PlatformSecuritySettingsPage'
import { PlatformBackupSettingsPage } from './pages/platform/PlatformBackupSettingsPage'
import { PlatformLocalizationSettingsPage } from './pages/platform/PlatformLocalizationSettingsPage'
import { PlatformLoginHistoryPage } from './pages/platform/PlatformLoginHistoryPage'
import { PlatformTenantsPage } from './pages/platform/PlatformTenantsPage'
import { PlatformTrialsPage } from './pages/platform/PlatformTrialsPage'
import { PlatformUsersPage } from './pages/platform/PlatformUsersPage'
import { ReportsPage } from './pages/ReportsPage'
import { ProfitLossPage } from './pages/ProfitLossPage'
import { RolesPage } from './pages/RolesPage'
import { SettingsPage } from './pages/SettingsPage'
import { StockPage } from './pages/StockPage'
import { ServiceBaysPage } from './pages/ServiceBaysPage'
import { AttendancePage } from './pages/AttendancePage'
import { ShiftsPage } from './pages/ShiftsPage'
import { TeamPage } from './pages/TeamPage'
import { VehicleDocumentsPage } from './pages/VehicleDocumentsPage'
import { VehicleHistoryPage } from './pages/VehicleHistoryPage'
import { VehiclesPage } from './pages/VehiclesPage'
import { WarrantyClaimsPage } from './pages/WarrantyClaimsPage'
import { WarrantyServicesPage } from './pages/WarrantyServicesPage'
import { FleetCustomersPage } from './pages/FleetCustomersPage'
import { FleetContractsPage } from './pages/FleetContractsPage'
import { FleetVehiclesPage } from './pages/FleetVehiclesPage'
import { MarketingCouponsPage } from './pages/MarketingCouponsPage'
import { MarketingPromotionsPage } from './pages/MarketingPromotionsPage'
import { MarketingLoyaltyPage } from './pages/MarketingLoyaltyPage'
import { WorkingHoursPage } from './pages/WorkingHoursPage'
import { WorkOrderDetailPage } from './pages/WorkOrderDetailPage'
import { WorkOrdersPage } from './pages/WorkOrdersPage'
import { WorkflowBoardPage } from './pages/WorkflowBoardPage'

function LoadingScreen() {
  return (
    <div className="surface-mesh flex min-h-screen items-center justify-center text-ink-muted">
      Restoring session…
    </div>
  )
}

function StaffProtected() {
  const { token, loading, realm } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingScreen />
  if (!token) return <Navigate to="/login" replace />
  if (realm === 'platform') {
    // Super Admin bookmarked staff garage profile → Tenant Management → Garages
    if (location.pathname === '/settings/garage') {
      return <Navigate to="/platform/tenants" replace />
    }
    return <Navigate to="/platform" replace />
  }
  return <Outlet />
}

function PlatformProtected() {
  const { token, loading, realm } = useAuth()
  if (loading) return <LoadingScreen />
  if (!token) return <Navigate to="/login" replace />
  if (realm !== 'platform') return <Navigate to="/" replace />
  return <Outlet />
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<PlatformProtected />}>
          <Route path="/platform" element={<PlatformShell />}>
            <Route index element={<PlatformOverviewPage />} />
            <Route path="analytics" element={<PlatformAnalyticsPage />} />
            <Route path="revenue" element={<PlatformRevenuePage />} />
            <Route path="health" element={<PlatformHealthPage />} />
            <Route path="tenants" element={<PlatformTenantsPage />} />
            <Route path="branches" element={<PlatformBranchesPage />} />
            <Route path="settings/garage" element={<Navigate to="/platform/tenants" replace />} />
            <Route path="plans" element={<PlatformPlansPage />} />
            <Route path="subscriptions" element={<PlatformSubscriptionsPage />} />
            <Route path="trials" element={<PlatformTrialsPage />} />
            <Route path="users" element={<PlatformUsersPage />} />
            <Route path="roles" element={<PlatformRolesPage />} />
            <Route path="permissions" element={<PlatformPermissionsPage />} />
            <Route path="billing/invoices" element={<PlatformBillingInvoicesPage />} />
            <Route path="billing/payments" element={<PlatformBillingPaymentsPage />} />
            <Route path="billing/coupons" element={<PlatformBillingCouponsPage />} />
            <Route path="billing/taxes" element={<PlatformBillingTaxesPage />} />
            <Route path="integrations/email" element={<PlatformEmailProvidersPage />} />
            <Route path="integrations/sms" element={<PlatformSmsProvidersPage />} />
            <Route path="integrations/whatsapp" element={<PlatformWhatsAppProvidersPage />} />
            <Route path="integrations/payments" element={<PlatformPaymentGatewaysPage />} />
            <Route path="reports/tenants" element={<PlatformTenantReportsPage />} />
            <Route path="reports/usage" element={<PlatformUsageReportsPage />} />
            <Route path="audit/logs" element={<PlatformAuditLogsPage />} />
            <Route path="audit/logins" element={<PlatformLoginHistoryPage />} />
            <Route path="audit/activity" element={<PlatformActivityLogsPage />} />
            <Route path="settings" element={<PlatformGlobalSettingsPage />} />
            <Route path="settings/security" element={<PlatformSecuritySettingsPage />} />
            <Route path="settings/backup" element={<PlatformBackupSettingsPage />} />
            <Route path="settings/localization" element={<PlatformLocalizationSettingsPage />} />
            <Route path="settings/rbac" element={<PlatformRbacPage />} />
            <Route path="settings/roles" element={<Navigate to="/platform/roles" replace />} />
            <Route path="settings/permissions" element={<Navigate to="/platform/permissions" replace />} />
            <Route path="reports/revenue" element={<PlatformRevenueReportsPage />} />
            <Route path="reports/subscriptions" element={<PlatformSubscriptionReportsPage />} />
            <Route
              path="*"
              element={
                <PlaceholderPage
                  homeTo="/platform"
                  title="Coming soon"
                  description="This module is reserved in the Super Admin sidebar and will be enabled in a later release."
                />
              }
            />
          </Route>
        </Route>

        <Route element={<StaffProtected />}>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/pnl" element={<ProfitLossPage />} />
            <Route path="garage-workflow" element={<WorkflowBoardPage variant="garage-workflow" />} />
            <Route path="service-progress" element={<WorkflowBoardPage variant="service-progress" />} />
            <Route path="vehicle-inspection" element={<WorkflowBoardPage variant="vehicle-inspection" />} />
            <Route path="inspection/checklist" element={<InspectionChecklistPage />} />
            <Route path="workflow" element={<Navigate to="/garage-workflow" replace />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="customers/groups" element={<CustomerGroupsPage />} />
            <Route path="customers/history" element={<CustomerHistoryPage />} />
            <Route path="vehicles" element={<VehiclesPage />} />
            <Route path="vehicles/history" element={<VehicleHistoryPage />} />
            <Route path="vehicles/documents" element={<VehicleDocumentsPage />} />
            <Route path="appointments/calendar" element={<AppointmentCalendarPage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="job-cards" element={<WorkOrdersPage variant="job-cards" />} />
            <Route path="work-orders" element={<WorkOrdersPage variant="work-orders" />} />
            <Route path="work-orders/:uuid" element={<WorkOrderDetailPage />} />
            <Route path="parts" element={<PartsPage />} />
            <Route path="stock/receipts" element={<StockPage variant="receipts" />} />
            <Route path="stock/adjustments" element={<StockPage variant="adjustments" />} />
            <Route path="stock" element={<StockPage variant="overview" />} />
            <Route path="purchase/orders" element={<PurchaseOrdersPage />} />
            <Route path="purchase/returns" element={<PurchaseReturnsPage />} />
            <Route path="suppliers/payments" element={<SupplierPaymentsPage />} />
            <Route path="suppliers" element={<SuppliersPage />} />
            <Route path="estimates" element={<EstimatesPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="finance/expenses" element={<ExpensesPage />} />
            <Route path="warranty/claims" element={<WarrantyClaimsPage />} />
            <Route path="warranty/services" element={<WarrantyServicesPage />} />
            <Route path="fleet/customers" element={<FleetCustomersPage />} />
            <Route path="fleet/contracts" element={<FleetContractsPage />} />
            <Route path="fleet/vehicles" element={<FleetVehiclesPage />} />
            <Route path="marketing/coupons" element={<MarketingCouponsPage />} />
            <Route path="marketing/promotions" element={<MarketingPromotionsPage />} />
            <Route path="marketing/loyalty" element={<MarketingLoyaltyPage />} />
            <Route path="catalog" element={<CatalogPage />} />
            <Route path="service-packages" element={<ServicePackagesPage />} />
            <Route path="labor-charges" element={<LaborChargesPage />} />
            <Route path="service-categories" element={<ServiceCategoriesPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="staff/attendance" element={<AttendancePage />} />
            <Route path="staff/shifts" element={<ShiftsPage />} />
            <Route path="roles" element={<RolesPage />} />
            <Route path="audit" element={<AuditLogsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="settings/garage" element={<GarageProfilePage />} />
            <Route path="settings/branches" element={<BranchesPage />} />
            <Route path="settings/hours" element={<WorkingHoursPage />} />
            <Route path="settings/bays" element={<ServiceBaysPage />} />
            <Route path="*" element={<PlaceholderPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthProvider>
  )
}

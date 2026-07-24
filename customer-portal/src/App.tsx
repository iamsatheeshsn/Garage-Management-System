import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom'
import { TenantAuthProvider, useTenantAuth } from './auth/AuthContext'
import { PortalShell } from './layout/PortalShell'
import { AppointmentsPage } from './pages/AppointmentsPage'
import { BookPage } from './pages/BookPage'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { HomePage } from './pages/HomePage'
import { InvoicesPage } from './pages/InvoicesPage'
import { JobDetailPage } from './pages/JobDetailPage'
import { JobsPage } from './pages/JobsPage'
import { LoginPage } from './pages/LoginPage'
import { VehiclesPage } from './pages/VehiclesPage'

function RootRedirect() {
  return (
    <div className="login-photo-bg flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-white/20 bg-panel/85 shadow-lg backdrop-blur-xl">
        <div className="bg-forest/80 px-8 py-10 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">GMS Customer</p>
          <h1 className="mt-3 font-display text-3xl font-semibold leading-tight">Choose your garage</h1>
          <p className="mt-3 text-sm text-white/75">
            Customer portals are tenant-specific. Open a URL that includes your garage slug.
          </p>
        </div>
        <div className="px-8 py-7 text-center">
          <p className="rounded-xl bg-white/70 px-4 py-3 font-mono text-sm text-ink">/demo/login</p>
          <a
            href="/demo/login"
            className="mt-5 inline-flex rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-deep"
          >
            Open demo garage
          </a>
        </div>
      </div>
    </div>
  )
}

function Protected() {
  const { token, loading, slug } = useTenantAuth()
  if (loading) {
    return <div className="portal-bg flex min-h-screen items-center justify-center text-ink-muted">Loading…</div>
  }
  if (!token) return <Navigate to={`/${slug}/login`} replace />
  return <Outlet />
}

function TenantRoutes() {
  const { slug } = useParams()
  if (!slug) return <Navigate to="/" replace />

  return (
    <TenantAuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<Protected />}>
          <Route element={<PortalShell />}>
            <Route index element={<HomePage />} />
            <Route path="vehicles" element={<VehiclesPage />} />
            <Route path="book" element={<BookPage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="jobs/:uuid" element={<JobDetailPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="account/password" element={<ChangePasswordPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to={`/${slug}`} replace />} />
      </Routes>
    </TenantAuthProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/:slug/*" element={<TenantRoutes />} />
    </Routes>
  )
}

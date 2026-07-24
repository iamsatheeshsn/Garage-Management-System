import { Link, useLocation } from 'react-router-dom'
import { Button, PageHeader, Panel } from '../components/ui'

const TITLES: Record<string, { title: string; blurb: string }> = {
  default: {
    title: 'Module coming soon',
    blurb: 'This screen is on the V1 roadmap. Navigation is enabled for RBAC planning; data APIs will land in a follow-up release.',
  },
}

export function PlaceholderPage({
  title,
  description,
  homeTo = '/',
}: {
  title?: string
  description?: string
  homeTo?: string
}) {
  const loc = useLocation()
  const meta = TITLES[loc.pathname] || TITLES.default

  return (
    <div>
      <PageHeader title={title || meta.title} subtitle={description || meta.blurb} />
      <Panel>
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <p className="font-display text-xl font-semibold text-ink">{title || 'Under construction'}</p>
          <p className="mx-auto mt-2 max-w-lg text-sm text-ink-muted">
            {description ||
              'Menus are role-gated via RBAC. Live modules (customers, work orders, inventory, invoices, reports) remain fully available from the sidebar.'}
          </p>
          <p className="mt-4 font-mono text-xs text-ink-muted">{loc.pathname}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to={homeTo}>
              <Button variant="secondary">Back to dashboard</Button>
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  )
}

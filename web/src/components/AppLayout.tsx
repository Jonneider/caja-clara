import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Calculator,
  ChevronRight,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  RotateCcw,
  ShoppingBasket,
  Users,
  X,
} from 'lucide-react'
import { BrandMark } from '@/components/icons'
import { cn } from '@/lib/cn'
import { formatLongDate } from '@/lib/format'
import { currentShift, actions, useDb } from '@/store/db'
import { useAuth } from '@/store/auth'
import { toast } from '@/store/toast'

const NAV_GROUPS = [
  {
    label: 'Operación',
    items: [
      { to: '/', label: 'Resumen', icon: LayoutDashboard, end: true },
      { to: '/caja', label: 'Caja', icon: ShoppingBasket },
      { to: '/comprobantes', label: 'Comprobantes', icon: ReceiptText },
      { to: '/cuadre', label: 'Cuadre de caja', icon: Calculator },
    ],
  },
  {
    label: 'Catálogo',
    items: [
      { to: '/productos', label: 'Productos', icon: Package },
      { to: '/clientes', label: 'Clientes', icon: Users },
    ],
  },
  {
    label: 'Arquitectura',
    items: [{ to: '/fiscal', label: 'Sandbox fiscal', icon: FlaskConical }],
  },
]

const TITLES: Array<{ prefix: string; label: string }> = [
  { prefix: '/caja', label: 'Caja' },
  { prefix: '/comprobantes', label: 'Comprobantes' },
  { prefix: '/cuadre', label: 'Cuadre de caja' },
  { prefix: '/productos', label: 'Productos' },
  { prefix: '/clientes', label: 'Clientes' },
  { prefix: '/fiscal', label: 'Sandbox fiscal' },
  { prefix: '/', label: 'Resumen' },
]

function titleFor(pathname: string): string {
  return TITLES.find((entry) => entry.prefix === '/' || pathname.startsWith(entry.prefix))?.label ?? 'Caja Clara'
}

export default function AppLayout() {
  const db = useDb()
  const auth = useAuth()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const shift = currentShift(db)
  const pending = db.outbox.filter((event) => event.status === 'pendiente').length
  const title = useMemo(() => titleFor(location.pathname), [location.pathname])
  const pendingLabel = pending === 0 ? 'Sin pendientes' : `${pending} pendiente${pending === 1 ? '' : 's'}`

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  const resetDemo = () => {
    actions.resetDemo()
    toast('Demo restablecida con datos de ejemplo.', 'info')
  }

  const logout = () => {
    auth.logout()
    toast('Sesión cerrada.', 'info')
  }

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[16.25rem_minmax(0,1fr)]">
      {drawerOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-ink/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Cerrar menú"
          tabIndex={-1}
        />
      ) : null}

      <aside
        className={cn(
          'app-sidebar fixed inset-y-0 left-0 z-50 flex w-[17rem] flex-col bg-night text-surface transition-transform duration-300 lg:sticky lg:top-0 lg:z-30 lg:h-dvh lg:w-auto lg:translate-x-0',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center gap-3 px-5 pb-5 pt-5">
          <BrandMark tone="light" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-[1.15rem] font-semibold leading-none tracking-tight">Caja Clara</p>
            <p className="mt-1 truncate text-[0.66rem] text-surface/45">Café Aurora · Caja 01</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm text-surface/60 hover:!bg-white/10 hover:!text-surface lg:hidden"
            onClick={() => setDrawerOpen(false)}
            aria-label="Cerrar menú"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mx-4 mb-5 rounded-xl border border-night-line bg-night-2/80 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[0.7rem] font-semibold text-surface/80">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  shift ? 'pulse-dot bg-mint' : 'bg-warn',
                )}
                aria-hidden
              />
              {shift ? 'Caja abierta' : 'Caja cerrada'}
            </span>
            <span className="font-mono text-[0.62rem] text-surface/35">{shift?.code ?? '—'}</span>
          </div>
          <p className="mt-1.5 truncate text-[0.64rem] text-surface/40">
            {shift ? `Abierta ${formatLongDate(new Date(shift.openedAt))}` : 'Abre la caja para cobrar'}
          </p>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" aria-label="Navegación principal">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-5 last:mb-0">
              <p className="px-2.5 pb-1.5 text-[0.6rem] font-bold uppercase tracking-[0.18em] text-surface/30">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          cn(
                            'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[0.82rem] font-medium transition-colors',
                            isActive
                              ? 'bg-surface text-ink shadow-sm'
                              : 'text-surface/65 hover:bg-white/7 hover:text-surface',
                          )
                        }
                      >
                        <Icon className="size-4 shrink-0" aria-hidden />
                        <span className="flex-1">{item.label}</span>
                        {item.to === '/fiscal' && pending > 0 ? (
                          <span className="rounded-full bg-accent px-1.5 py-0.5 text-[0.58rem] font-bold text-white">
                            {pending}
                          </span>
                        ) : null}
                        <ChevronRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-40" aria-hidden />
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-night-line p-3">
          <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-mint/15 font-display text-xs font-semibold text-mint">
              JA
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.76rem] font-semibold text-surface/90">{auth.user?.name ?? 'Jonneider Almeida'}</p>
              <p className="truncate text-[0.6rem] text-surface/35">{auth.user?.email}</p>
            </div>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={resetDemo}
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[0.66rem] font-medium text-surface/45 transition-colors hover:bg-white/7 hover:text-surface"
            >
              <RotateCcw className="size-3" aria-hidden />
              Reiniciar demo
            </button>
            <button
              type="button"
              onClick={logout}
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[0.66rem] font-medium text-surface/45 transition-colors hover:bg-white/7 hover:text-surface"
            >
              <LogOut className="size-3" aria-hidden />
              Salir
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="app-topbar sticky top-0 z-30 border-b border-line/80 bg-paper/85 backdrop-blur-md">
          <div className="flex h-[3.8rem] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              className="btn btn-outline btn-icon btn-sm lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu className="size-4" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{title}</p>
              <p className="hidden text-[0.66rem] text-muted sm:block">{formatLongDate(new Date())} · Tasa demo Bs 42,50 / $</p>
            </div>
            <div className="hidden items-center gap-2 md:flex">
              <span className="badge badge-muted font-mono text-[0.6rem]">DEMO</span>
              <span className={cn('badge', shift ? 'badge-ok' : 'badge-warn')}>
                <span className={cn('size-1.5 rounded-full', shift ? 'bg-ok' : 'bg-warn')} aria-hidden />
                {shift ? `Turno ${shift.code}` : 'Caja cerrada'}
              </span>
              <NavLink
                to="/fiscal"
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[0.68rem] font-medium text-ink-soft transition-colors hover:border-line-strong"
                title={pendingLabel}
              >
                <FlaskConical className="size-3 text-brand" aria-hidden />
                {pendingLabel}
              </NavLink>
            </div>
            <NavLink to="/caja" className="btn btn-primary btn-sm">
              <ShoppingBasket className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Nuevo cobro</span>
              <span className="sm:hidden">Cobrar</span>
            </NavLink>
          </div>
        </header>

        <main className="app-main min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-8">
          <Outlet />
        </main>

        <footer className="no-print border-t border-line/70 px-4 py-4 text-[0.66rem] text-muted sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Caja Clara · demo de portafolio. Los documentos fiscales son simulados y no tienen validez legal.
            </span>
            <span className="font-mono text-[0.6rem] uppercase tracking-[0.12em]">Local-first · sandbox</span>
          </div>
        </footer>
      </div>
    </div>
  )
}

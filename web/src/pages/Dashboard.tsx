import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Clock3,
  FlaskConical,
  ReceiptText,
  ShoppingBasket,
  TrendingUp,
} from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { MethodIcon } from '@/components/icons'
import { PaymentChips, SaleStatusBadge } from '@/components/sale-ui'
import { formatMoney, formatUsd, formatVes } from '@/domain/money'
import { METHOD_MAP } from '@/domain/payments'
import { cn } from '@/lib/cn'
import { formatLongDate, formatTime, greeting, relativeMinutes } from '@/lib/format'
import { lastSevenDays, todaySummary, type DayPoint } from '@/lib/metrics'
import { useDb } from '@/store/db'
import { useAuth } from '@/store/auth'

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: DayPoint }> }) {
  if (!active || !payload?.length) return null
  const point = payload[0]!.payload
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-lg">
      <p className="text-[0.68rem] font-semibold text-ink">{point.label}</p>
      <p className="mt-0.5 font-mono text-sm font-semibold text-brand">{formatUsd(point.totalUsdCents)}</p>
      <p className="text-[0.62rem] text-muted">
        {point.count} comprobante{point.count === 1 ? '' : 's'}
      </p>
    </div>
  )
}

export default function Dashboard() {
  const db = useDb()
  const auth = useAuth()
  const now = useMemo(() => new Date(), [db])
  const summary = useMemo(() => todaySummary(db, now), [db, now])
  const week = useMemo(() => lastSevenDays(db, now), [db, now])
  const recent = useMemo(
    () => [...db.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6),
    [db.sales],
  )
  const firstName = (auth.user?.name ?? 'Jonneider').split(' ')[0]
  const totalCashUsd = summary.expected
    ? Math.round(
        (summary.expected.efectivo_ves + summary.expected.pago_movil + summary.expected.punto + summary.expected.transferencia) /
          db.settings.rateVesPerUsd +
          summary.expected.efectivo_usd +
          summary.expected.zelle +
          summary.expected.usdt,
      )
    : 0
  const trendLabel =
    summary.trend === null
      ? 'Sin ventas ayer para comparar'
      : `${summary.trend >= 0 ? '+' : ''}${summary.trend.toLocaleString('es-VE', { maximumFractionDigits: 1 })} % vs ayer`
  const maxWeek = Math.max(1, ...week.map((point) => point.totalUsdCents))

  return (
    <div className="fade-in mx-auto max-w-[86rem]">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow text-brand">{formatLongDate(now)}</p>
          <h1 className="display mt-2 text-[clamp(2rem,3.6vw,2.9rem)] text-ink">
            {greeting(now)}, {firstName}.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Así va <strong className="font-semibold text-ink">Café Aurora</strong> hoy: ventas, métodos de cobro y
            el estado del sandbox fiscal, en una sola vista.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/cuadre" className="btn btn-outline">
            <Calculator className="size-4" aria-hidden />
            Cuadre de caja
          </Link>
          <Link to="/caja" className="btn btn-primary">
            <ShoppingBasket className="size-4" aria-hidden />
            Nuevo cobro
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className="relative overflow-hidden rounded-2xl bg-night p-5 text-surface shadow-[0_24px_50px_-30px_rgba(20,21,26,0.8)] sm:col-span-2 xl:col-span-1">
          <div className="paper-noise absolute inset-0 opacity-30" aria-hidden />
          <div className="absolute -right-10 -top-10 size-36 rounded-full bg-brand/40 blur-3xl" aria-hidden />
          <div className="relative">
            <div className="flex items-center justify-between">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-surface/45">Ventas de hoy</p>
              <TrendingUp className="size-4 text-mint" aria-hidden />
            </div>
            <p className="mt-4 font-display text-[2.1rem] font-semibold leading-none tracking-tight">
              {formatUsd(summary.totalToday)}
            </p>
            <p className="mt-2 text-[0.72rem] text-surface/50">
              {summary.countToday} comprobante{summary.countToday === 1 ? '' : 's'} pagado{summary.countToday === 1 ? '' : 's'}
            </p>
            <p
              className={cn(
                'mt-4 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.64rem] font-semibold',
                summary.trend !== null && summary.trend < 0 ? 'bg-danger/20 text-[#ffb3bd]' : 'bg-mint/15 text-mint',
              )}
            >
              {summary.trend !== null && summary.trend < 0 ? (
                <ArrowDownRight className="size-3" aria-hidden />
              ) : (
                <ArrowUpRight className="size-3" aria-hidden />
              )}
              {trendLabel}
            </p>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">Ticket promedio</p>
            <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
              <ReceiptText className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-4 font-display text-[2rem] font-semibold leading-none tracking-tight text-ink">
            {formatUsd(summary.averageTicket)}
          </p>
          <p className="mt-2 text-[0.72rem] text-muted">Por comprobante pagado hoy</p>
          <div className="mt-4 flex items-center gap-2 text-[0.66rem] text-ink-soft">
            <span className="rounded-full bg-paper px-2 py-0.5 font-medium">Ayer: {formatUsd(summary.totalYesterday)}</span>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">Efectivo y cobros del turno</p>
            <span className="grid size-8 place-items-center rounded-lg bg-ok-soft text-ok">
              <Calculator className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-4 font-display text-[2rem] font-semibold leading-none tracking-tight text-ink">
            {summary.expected ? formatVes(summary.expected.efectivo_ves) : 'Caja cerrada'}
          </p>
          <p className="mt-2 text-[0.72rem] text-muted">
            {summary.expected
              ? `Efectivo Bs esperado · ${formatUsd(summary.expected.efectivo_usd)} en efectivo USD`
              : 'Abre la caja para empezar a cobrar'}
          </p>
          <div className="mt-4 flex items-center gap-2 text-[0.66rem] text-ink-soft">
            <span className="rounded-full bg-paper px-2 py-0.5 font-medium">
              Total cobrado del turno: {formatUsd(totalCashUsd)}
            </span>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">Facturación sandbox</p>
            <span className="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent-deep">
              <FlaskConical className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-4 font-display text-[2rem] font-semibold leading-none tracking-tight text-ink">
            {summary.pending.length}
            <span className="ml-1.5 text-sm font-medium text-muted">en cola</span>
          </p>
          <p className="mt-2 text-[0.72rem] text-muted">
            {summary.fiscalDocsToday.length} documento{summary.fiscalDocsToday.length === 1 ? '' : 's'} fiscal{summary.fiscalDocsToday.length === 1 ? '' : 'es'} hoy ·{' '}
            {summary.acknowledged.length} con acuse
          </p>
          <Link
            to="/fiscal"
            className="mt-4 inline-flex items-center gap-1 text-[0.7rem] font-semibold text-brand hover:underline"
          >
            Abrir centro fiscal
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="card min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow text-muted">Últimos 7 días</p>
              <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight text-ink">Ritmo de ventas</h2>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-semibold text-ink">
                {formatUsd(week.reduce((sum, point) => sum + point.totalUsdCents, 0))}
              </p>
              <p className="text-[0.66rem] text-muted">acumulado de la semana</p>
            </div>
          </div>
          <div className="mt-5 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="28%">
                <XAxis
                  dataKey="short"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#85817a', fontSize: 11, fontWeight: 600 }}
                  dy={8}
                />
                <Tooltip cursor={{ fill: 'rgba(45,42,224,0.05)', radius: 8 }} content={<ChartTooltip />} />
                <Bar dataKey="totalUsdCents" radius={[8, 8, 4, 4]} maxBarSize={44}>
                  {week.map((point) => (
                    <Cell key={point.key} fill={point.isToday ? '#2d2ae0' : '#d9d4f7'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 hidden grid-cols-7 gap-2 text-center text-[0.62rem] sm:grid">
            {week.map((point) => (
              <div key={point.key}>
                <p className={cn('font-mono font-semibold', point.isToday ? 'text-brand' : 'text-ink-soft')}>
                  {formatUsd(point.totalUsdCents)}
                </p>
                <p className="text-muted">
                  {point.label} · {point.isToday ? 'hoy' : point.short}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between text-[0.62rem] text-muted sm:hidden">
            <span>Máximo: {formatUsd(maxWeek)}</span>
            <span>Hoy: {formatUsd(week[6]?.totalUsdCents ?? 0)}</span>
          </div>
        </section>

        <section className="card min-w-0 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow text-muted">Hoy</p>
              <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight text-ink">¿Con qué pagan?</h2>
            </div>
            <span className="badge badge-muted">{summary.breakdown.length} métodos</span>
          </div>
          {summary.breakdown.length === 0 ? (
            <p className="mt-8 text-sm text-muted">Aún no hay cobros hoy.</p>
          ) : (
            <ul className="mt-5 space-y-3.5">
              {summary.breakdown.map((entry) => (
                <li key={entry.method}>
                  <div className="flex items-center gap-2.5">
                    <MethodIcon icon={entry.icon} color={entry.color} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-[0.8rem] font-semibold text-ink">{entry.label}</p>
                        <p className="font-mono text-[0.72rem] font-semibold text-ink">
                          {formatMoney(entry.nativeCents, METHOD_MAP[entry.method].currency)}
                        </p>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-deep">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.max(3, entry.percent)}%`, backgroundColor: entry.color }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono text-[0.62rem] text-muted">
                          {entry.percent.toLocaleString('es-VE', { maximumFractionDigits: 0 })} %
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="card min-w-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 pb-3 pt-5 sm:px-6">
            <div>
              <p className="eyebrow text-muted">Movimientos</p>
              <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight text-ink">Últimos comprobantes</h2>
            </div>
            <Link to="/comprobantes" className="btn btn-ghost btn-sm">
              Ver todos
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Comprobante</th>
                  <th>Cliente</th>
                  <th>Pago</th>
                  <th className="text-right">Total</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((sale) => (
                  <tr key={sale.id}>
                    <td>
                      <Link to={`/comprobantes/${sale.id}`} className="group block">
                        <span className="font-mono text-[0.76rem] font-semibold text-ink group-hover:text-brand">
                          {sale.number}
                        </span>
                        <span className="mt-1 block text-[0.62rem] text-muted">
                          {formatTime(sale.createdAt)} · {sale.type === 'factura' ? 'Factura fiscal' : 'Recibo interno'}
                        </span>
                      </Link>
                    </td>
                    <td>
                      <p className="max-w-[11rem] truncate text-[0.78rem] font-medium text-ink">{sale.customer.name}</p>
                    </td>
                    <td>
                      <PaymentChips payments={sale.payments} max={1} />
                    </td>
                    <td className="text-right">
                      <p className="font-mono text-[0.78rem] font-semibold text-ink">{formatUsd(sale.totalUsdCents)}</p>
                      <p className="text-[0.62rem] text-muted">{formatVes(sale.totalVesCents)}</p>
                    </td>
                    <td>
                      <SaleStatusBadge sale={sale} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-5 pb-4 text-[0.66rem] text-muted sm:hidden">Desliza la tabla para ver todas las columnas.</p>
        </section>

        <section className="relative overflow-hidden rounded-2xl bg-night p-5 text-surface sm:p-6">
          <div className="paper-noise absolute inset-0 opacity-25" aria-hidden />
          <div className="absolute -right-16 top-10 size-48 rounded-full bg-accent/20 blur-3xl" aria-hidden />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-mint">Arquitectura fiscal</p>
                <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight">Sandbox fiscal</h2>
              </div>
              <span className="grid size-9 place-items-center rounded-xl border border-night-line bg-white/5 text-mint">
                <FlaskConical className="size-4" aria-hidden />
              </span>
            </div>
            <p className="mt-2.5 text-[0.78rem] leading-relaxed text-surface/55">
              Una réplica del flujo de facturación electrónica: emisión local, sello de integridad, cola
              outbox y acuse del proveedor. Nada de esto tiene validez legal.
            </p>

            <ol className="mt-5 space-y-2.5">
              {[
                { label: 'Emitida en la caja', detail: `${summary.fiscalDocsToday.length} documentos hoy`, done: true },
                { label: 'Encolada en outbox', detail: `${summary.pending.length} pendiente${summary.pending.length === 1 ? '' : 's'}`, done: summary.pending.length === 0 },
                { label: 'Acuse del proveedor', detail: `${summary.acknowledged.length} acuse${summary.acknowledged.length === 1 ? '' : 's'} recibido${summary.acknowledged.length === 1 ? '' : 's'}`, done: summary.acknowledged.length > 0 },
              ].map((step, index) => (
                <li key={step.label} className="flex items-center gap-3 rounded-xl border border-night-line bg-white/[0.03] px-3 py-2.5">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full font-mono text-[0.62rem] font-semibold',
                      step.done ? 'bg-mint text-ink' : 'bg-accent text-white',
                    )}
                  >
                    {step.done ? <CheckCircle2 className="size-3.5" aria-hidden /> : <Clock3 className="size-3.5" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.76rem] font-semibold text-surface/90">
                      {index + 1}. {step.label}
                    </p>
                    <p className="text-[0.64rem] text-surface/40">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>

            <Link
              to="/fiscal"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-surface px-4 py-2.5 text-[0.8rem] font-semibold text-ink transition-colors hover:bg-mint"
            >
              Abrir centro fiscal
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <p className="mt-3 text-center text-[0.6rem] text-surface/35">
              Último acuse: {db.settings.fiscal.lastSyncAt ? relativeMinutes(db.settings.fiscal.lastSyncAt, now) : 'sin acuses aún'}
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  FlaskConical,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBasket,
} from 'lucide-react'
import { PaymentChips, SaleStatusBadge, SaleTypeBadge, OutboxBadge } from '@/components/sale-ui'
import { formatUsd, formatVes } from '@/domain/money'
import type { SaleStatus, SaleType } from '@/domain/types'
import { dayKeyOf, daysAgo, formatDate, formatTime, localDayKey } from '@/lib/format'
import { useDb } from '@/store/db'
import { toast } from '@/store/toast'

type TypeFilter = 'todos' | SaleType
type StatusFilter = 'todos' | SaleStatus
type PeriodFilter = 'todo' | 'hoy' | '7d' | 'mes'

export default function Sales() {
  const db = useDb()
  const [searchParams] = useSearchParams()
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos')
  const [period, setPeriod] = useState<PeriodFilter>('todo')
  const [visible, setVisible] = useState(15)

  const docById = useMemo(() => new Map(db.fiscalDocs.map((doc) => [doc.id, doc])), [db.fiscalDocs])
  const eventByDoc = useMemo(() => new Map(db.outbox.map((event) => [event.docId, event])), [db.outbox])

  const stats = useMemo(() => {
    const active = db.sales.filter((sale) => sale.status === 'pagado')
    const invoices = db.sales.filter((sale) => sale.type === 'factura')
    const receipts = db.sales.filter((sale) => sale.type === 'recibo')
    const notes = db.sales.filter((sale) => sale.status === 'nota_credito')
    const voided = db.sales.filter((sale) => sale.status === 'anulado')
    const pending = db.outbox.filter((event) => event.status === 'pendiente').length
    return {
      total: active.reduce((sum, sale) => sum + sale.totalUsdCents, 0),
      active: active.length,
      invoices: invoices.length,
      receipts: receipts.length,
      notes: notes.length,
      voided: voided.length,
      pending,
    }
  }, [db])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    const now = new Date()
    const todayKey = localDayKey(now)
    const weekStart = daysAgo(now, 6).getTime()
    const month = now.getMonth()
    const year = now.getFullYear()

    return [...db.sales]
      .filter((sale) => {
        if (typeFilter !== 'todos' && sale.type !== typeFilter) return false
        if (statusFilter !== 'todos' && sale.status !== statusFilter) return false
        if (period !== 'todo') {
          const date = new Date(sale.createdAt)
          if (period === 'hoy' && dayKeyOf(sale.createdAt) !== todayKey) return false
          if (period === '7d' && date.getTime() < weekStart) return false
          if (period === 'mes' && (date.getMonth() !== month || date.getFullYear() !== year)) return false
        }
        if (!term) return true
        return (
          sale.number.toLowerCase().includes(term) ||
          sale.customer.name.toLowerCase().includes(term) ||
          (sale.customer.taxId ?? '').toLowerCase().includes(term)
        )
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [db.sales, query, typeFilter, statusFilter, period])

  const shown = filtered.slice(0, visible)
  const filteredTotal = filtered
    .filter((sale) => sale.status === 'pagado')
    .reduce((sum, sale) => sum + sale.totalUsdCents, 0)

  const exportCsv = () => {
    const rows: string[][] = [
      ['Comprobante', 'Tipo', 'Estado', 'Fecha', 'Cliente', 'RIF/Cédula', 'Base USD', 'IVA USD', 'Total USD', 'Total Bs', 'Métodos'],
    ]
    for (const sale of filtered) {
      rows.push([
        sale.number,
        sale.type === 'factura' ? 'Factura' : 'Recibo',
        sale.status,
        new Date(sale.createdAt).toISOString(),
        sale.customer.name,
        sale.customer.taxId ?? '',
        (sale.subtotalUsdCents / 100).toFixed(2),
        (sale.taxUsdCents / 100).toFixed(2),
        (sale.totalUsdCents / 100).toFixed(2),
        (sale.totalVesCents / 100).toFixed(2),
        sale.payments.map((payment) => payment.method).join(' + '),
      ])
    }
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `caja-clara-comprobantes-${localDayKey(new Date())}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast(`${filtered.length} comprobante${filtered.length === 1 ? '' : 's'} exportado${filtered.length === 1 ? '' : 's'}.`)
  }

  return (
    <div className="fade-in mx-auto max-w-[86rem]">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">Historial</p>
          <h1 className="display mt-1.5 text-[clamp(1.8rem,3vw,2.4rem)] text-ink">Comprobantes</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Recibos internos, facturas del sandbox y sus ajustes. Todo lo que pasó por la caja, con su trazabilidad.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="size-4" aria-hidden />
            Exportar CSV
          </button>
          <Link to="/caja" className="btn btn-primary">
            <ShoppingBasket className="size-4" aria-hidden />
            Nuevo cobro
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section className="relative overflow-hidden rounded-2xl bg-night p-4 text-surface">
          <div className="paper-noise absolute inset-0 opacity-25" aria-hidden />
          <div className="relative">
            <p className="text-[0.64rem] font-semibold uppercase tracking-[0.14em] text-surface/45">Cobrado y vigente</p>
            <p className="mt-2 font-display text-[1.8rem] font-semibold leading-none tracking-tight">{formatUsd(stats.total)}</p>
            <p className="mt-1.5 text-[0.66rem] text-surface/50">{stats.active} comprobantes activos</p>
          </div>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.64rem] font-semibold uppercase tracking-[0.14em] text-muted">Facturas sandbox</p>
            <FileText className="size-4 text-brand" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.8rem] font-semibold leading-none tracking-tight text-ink">{stats.invoices}</p>
          <p className="mt-1.5 text-[0.66rem] text-muted">{stats.pending} en cola de acuse</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.64rem] font-semibold uppercase tracking-[0.14em] text-muted">Recibos internos</p>
            <ReceiptText className="size-4 text-ink-soft" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.8rem] font-semibold leading-none tracking-tight text-ink">{stats.receipts}</p>
          <p className="mt-1.5 text-[0.66rem] text-muted">Sin documento fiscal</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.64rem] font-semibold uppercase tracking-[0.14em] text-muted">Ajustes</p>
            <RotateCcw className="size-4 text-accent" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.8rem] font-semibold leading-none tracking-tight text-ink">
            {stats.notes + stats.voided}
          </p>
          <p className="mt-1.5 text-[0.66rem] text-muted">
            {stats.notes} nota{stats.notes === 1 ? '' : 's'} de crédito · {stats.voided} anulado{stats.voided === 1 ? '' : 's'}
          </p>
        </section>
      </div>

      {stats.pending > 0 ? (
        <Link
          to="/fiscal"
          className="mt-3 flex items-center gap-2.5 rounded-xl border border-[#f3ddb0] bg-warn-soft/60 px-3.5 py-2.5 text-[0.74rem] text-[#7c4a06] transition-colors hover:bg-warn-soft"
        >
          <Clock3 className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            Hay <strong>{stats.pending}</strong> documento{stats.pending === 1 ? '' : 's'} fiscal{stats.pending === 1 ? '' : 'es'} esperando
            acuse del proveedor simulado.
          </span>
          <span className="flex shrink-0 items-center gap-1 font-semibold">
            Ir al centro fiscal <ArrowRight className="size-3.5" aria-hidden />
          </span>
        </Link>
      ) : null}

      <section className="card mt-4 overflow-hidden">
        <div className="border-b border-line px-4 py-3.5 sm:px-5">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_10rem_10rem_10rem]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                className="input pl-9"
                placeholder="Buscar por número, cliente o RIF…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setVisible(15)
                }}
                aria-label="Buscar comprobantes"
              />
            </div>
            <select
              className="select"
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value as TypeFilter)
                setVisible(15)
              }}
              aria-label="Filtrar por tipo"
            >
              <option value="todos">Todos los tipos</option>
              <option value="factura">Facturas</option>
              <option value="recibo">Recibos</option>
            </select>
            <select
              className="select"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as StatusFilter)
                setVisible(15)
              }}
              aria-label="Filtrar por estado"
            >
              <option value="todos">Todos los estados</option>
              <option value="pagado">Pagados</option>
              <option value="nota_credito">Con nota de crédito</option>
              <option value="anulado">Anulados</option>
            </select>
            <select
              className="select"
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value as PeriodFilter)
                setVisible(15)
              }}
              aria-label="Filtrar por fecha"
            >
              <option value="todo">Todo el historial</option>
              <option value="hoy">Hoy</option>
              <option value="7d">Últimos 7 días</option>
              <option value="mes">Este mes</option>
            </select>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[0.66rem] text-muted">
            <span>
              {filtered.length} comprobante{filtered.length === 1 ? '' : 's'} ·{' '}
              <span className="font-mono font-semibold text-ink-soft">{formatUsd(filteredTotal)}</span> activos
            </span>
            {query || typeFilter !== 'todos' || statusFilter !== 'todos' || period !== 'todo' ? (
              <button
                type="button"
                className="font-semibold text-brand hover:underline"
                onClick={() => {
                  setQuery('')
                  setTypeFilter('todos')
                  setStatusFilter('todos')
                  setPeriod('todo')
                  setVisible(15)
                }}
              >
                Limpiar filtros
              </button>
            ) : null}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-paper-deep text-ink-soft">
              <ReceiptText className="size-6" aria-hidden />
            </span>
            <h2 className="mt-4 font-display text-lg font-semibold text-ink">No hay comprobantes con esos filtros</h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
              Prueba con otro término, cambia el periodo o registra un cobro nuevo desde la caja.
            </p>
            <Link to="/caja" className="btn btn-primary mt-5">
              <ShoppingBasket className="size-4" aria-hidden />
              Ir a la caja
            </Link>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Comprobante</th>
                    <th>Cliente</th>
                    <th>Tipo</th>
                    <th>Pago</th>
                    <th className="text-right">Total</th>
                    <th>Fiscal</th>
                    <th>Estado</th>
                    <th aria-label="Abrir" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((sale) => {
                    const doc = sale.fiscalDocId ? docById.get(sale.fiscalDocId) : undefined
                    const event = doc ? eventByDoc.get(doc.id) : undefined
                    return (
                      <tr key={sale.id}>
                        <td>
                          <Link to={`/comprobantes/${sale.id}`} className="group block">
                            <span className="font-mono text-[0.76rem] font-semibold text-ink group-hover:text-brand">
                              {sale.number}
                            </span>
                            <span className="mt-0.5 block text-[0.62rem] text-muted">
                              {formatDate(sale.createdAt)} · {formatTime(sale.createdAt)}
                            </span>
                          </Link>
                        </td>
                        <td>
                          <p className="max-w-[13rem] truncate text-[0.78rem] font-medium text-ink">{sale.customer.name}</p>
                          <p className="font-mono text-[0.6rem] text-muted">{sale.customer.taxId ?? 'Consumidor final'}</p>
                        </td>
                        <td>
                          <SaleTypeBadge type={sale.type} />
                        </td>
                        <td>
                          <PaymentChips payments={sale.payments} max={2} />
                        </td>
                        <td className="text-right">
                          <p className="font-mono text-[0.78rem] font-semibold text-ink">{formatUsd(sale.totalUsdCents)}</p>
                          <p className="text-[0.6rem] text-muted">{formatVes(sale.totalVesCents)}</p>
                        </td>
                        <td>
                          {doc ? (
                            <div>
                              <p className="font-mono text-[0.66rem] font-semibold text-ink-soft">{doc.controlNumber}</p>
                              <div className="mt-1">
                                <OutboxBadge event={event} />
                              </div>
                            </div>
                          ) : (
                            <span className="badge badge-muted">
                              <FlaskConical className="size-2.5" aria-hidden />
                              No fiscal
                            </span>
                          )}
                        </td>
                        <td>
                          <SaleStatusBadge sale={sale} />
                        </td>
                        <td className="text-right">
                          <Link
                            to={`/comprobantes/${sale.id}`}
                            className="inline-grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-paper hover:text-brand"
                            aria-label={`Abrir ${sale.number}`}
                          >
                            <ArrowRight className="size-4" aria-hidden />
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[0.66rem] text-muted sm:px-5">
              <span>
                Mostrando {shown.length} de {filtered.length}
              </span>
              {visible < filtered.length ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setVisible((current) => current + 20)}>
                  Cargar más
                  <ArrowRight className="size-3.5 rotate-90" aria-hidden />
                </button>
              ) : (
                <span className="flex items-center gap-1 text-ok">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Fin del historial filtrado
                </span>
              )}
            </div>
          </>
        )}
      </section>

      <p className="mt-3 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <FlaskConical className="mt-0.5 size-3 shrink-0 text-accent" aria-hidden />
        Las facturas de esta demo son simulaciones: no se envían al SENIAT ni tienen validez fiscal. La exportación
        CSV incluye los datos tal como están guardados en este navegador.
      </p>
    </div>
  )
}

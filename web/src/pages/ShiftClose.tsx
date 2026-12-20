import { useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Clock3,
  History,
  LockKeyhole,
  Minus,
  Wallet,
} from 'lucide-react'
import { MethodIcon } from '@/components/icons'
import { OpenShiftForm } from '@/components/OpenShiftForm'
import { Modal } from '@/components/ui'
import { computeDifferences, computeShiftExpected, emptyMethodTotals } from '@/domain/charging'
import { centsToInput, formatMoney, formatUsd, formatVes, parseAmountToCents } from '@/domain/money'
import { METHOD_MAP, PAYMENT_METHODS } from '@/domain/payments'
import type { Currency, MethodTotals, PaymentMethod, Shift } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import { actions, currentShift, useDb } from '@/store/db'
import { toast } from '@/store/toast'

function toInputs(totals: MethodTotals): Record<PaymentMethod, string> {
  return Object.fromEntries(
    PAYMENT_METHODS.map((method) => [method.id, centsToInput(totals[method.id])]),
  ) as Record<PaymentMethod, string>
}

function sumMethods(totals: MethodTotals, methods: PaymentMethod[]): number {
  return methods.reduce((sum, method) => sum + totals[method], 0)
}

const VES_METHODS: PaymentMethod[] = ['efectivo_ves', 'pago_movil', 'punto', 'transferencia']
const USD_METHODS: PaymentMethod[] = ['efectivo_usd', 'zelle', 'usdt']

function DiffBadge({ value, currency, compact = false }: { value: number; currency: Currency; compact?: boolean }) {
  if (value === 0) {
    return (
      <span className={cn('badge badge-ok', compact && '!px-1.5 !py-0.5 !text-[0.58rem]')}>
        <CheckCircle2 className="size-2.5" aria-hidden />
        Cuadra
      </span>
    )
  }
  const negative = value < 0
  return (
    <span className={cn('badge', negative ? 'badge-danger' : 'badge-warn', compact && '!px-1.5 !py-0.5 !text-[0.58rem]')}>
      {negative ? <ArrowDownRight className="size-2.5" aria-hidden /> : <ArrowUpRight className="size-2.5" aria-hidden />}
      {negative ? 'Faltan' : 'Sobran'} {formatMoney(Math.abs(value), currency)}
    </span>
  )
}

function ShiftTotalsTable({ expected, counted, differences }: { expected: MethodTotals; counted: MethodTotals; differences: MethodTotals }) {
  return (
    <div className="table-wrap rounded-xl border border-line">
      <table className="data">
        <thead>
          <tr>
            <th>Método</th>
            <th className="text-right">Esperado</th>
            <th className="text-right">Contado</th>
            <th className="text-right">Diferencia</th>
          </tr>
        </thead>
        <tbody>
          {PAYMENT_METHODS.map((method) => (
            <tr key={method.id}>
              <td>
                <div className="flex items-center gap-2">
                  <MethodIcon icon={method.icon} color={method.color} size="sm" />
                  <span className="text-[0.74rem] font-medium text-ink">{method.label}</span>
                </div>
              </td>
              <td className="text-right font-mono text-[0.72rem] text-muted">{formatMoney(expected[method.id], method.currency)}</td>
              <td className="text-right font-mono text-[0.72rem] font-semibold text-ink">{formatMoney(counted[method.id], method.currency)}</td>
              <td className="text-right">
                <DiffBadge value={differences[method.id]} currency={method.currency} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ShiftHistory({
  shifts,
  counts,
  onDetail,
}: {
  shifts: Shift[]
  counts: Map<string, number>
  onDetail: (shift: Shift) => void
}) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2">
          <History className="size-4 text-brand" aria-hidden />
          <div>
            <p className="text-[0.8rem] font-semibold text-ink">Turnos cerrados</p>
            <p className="text-[0.64rem] text-muted">Historial de cuadres de esta demo</p>
          </div>
        </div>
        <span className="badge badge-muted">{shifts.length}</span>
      </div>
      {shifts.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm font-semibold text-ink">Aún no hay turnos cerrados</p>
          <p className="mt-1 text-[0.72rem] text-muted">Cuando cierres la caja, el cuadre aparecerá aquí.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {shifts.map((shift) => {
            const differences = shift.differences
            const nonZero = differences
              ? (Object.keys(differences) as PaymentMethod[]).filter((method) => differences[method] !== 0)
              : []
            return (
              <li key={shift.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-[0.78rem] font-semibold text-ink">{shift.code}</p>
                    <span className="badge badge-muted">{counts.get(shift.id) ?? 0} comprobantes</span>
                    {nonZero.length === 0 ? (
                      <span className="badge badge-ok">
                        <CheckCircle2 className="size-2.5" aria-hidden />
                        Sin diferencias
                      </span>
                    ) : (
                      <span className="badge badge-warn">
                        {nonZero.length} diferencia{nonZero.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[0.64rem] text-muted">
                    {shift.openedAt ? formatDateTime(shift.openedAt) : '—'}
                    {shift.closedAt ? ` → ${formatDateTime(shift.closedAt)}` : ''}
                  </p>
                  {shift.notes ? <p className="mt-1 max-w-xl truncate text-[0.64rem] text-ink-soft">{shift.notes}</p> : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {nonZero.slice(0, 2).map((method) => (
                    <DiffBadge key={method} value={differences![method]} currency={METHOD_MAP[method].currency} compact />
                  ))}
                  {nonZero.length > 2 ? <span className="text-[0.62rem] text-muted">+{nonZero.length - 2}</span> : null}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onDetail(shift)}>
                    Ver detalle
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ShiftCounter({ shift, onClosed }: { shift: Shift; onClosed: (shift: Shift) => void }) {
  const db = useDb()
  const expected = useMemo(() => computeShiftExpected(db, shift.id), [db, shift.id])
  const [counted, setCounted] = useState<Record<PaymentMethod, string>>(() => toInputs(expected))
  const [notes, setNotes] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const countedCents = useMemo(() => {
    const result = emptyMethodTotals()
    for (const method of PAYMENT_METHODS) result[method.id] = parseAmountToCents(counted[method.id])
    return result
  }, [counted])

  const differences = useMemo(() => computeDifferences(countedCents, expected), [countedCents, expected])
  const hasDifference = Object.values(differences).some((value) => value !== 0)
  const expectedVes = sumMethods(expected, VES_METHODS)
  const expectedUsd = sumMethods(expected, USD_METHODS)
  const countedVes = sumMethods(countedCents, VES_METHODS)
  const countedUsd = sumMethods(countedCents, USD_METHODS)
  const diffVes = countedVes - expectedVes
  const diffUsd = countedUsd - expectedUsd
  const diffUsdEquiv = Math.round(diffVes / db.settings.rateVesPerUsd) + diffUsd
  const sales = db.sales.filter((sale) => sale.shiftId === shift.id)
  const activeSales = sales.filter((sale) => sale.status === 'pagado')
  const totalSold = activeSales.reduce((sum, sale) => sum + sale.totalUsdCents, 0)

  const setCount = (method: PaymentMethod, value: string) => {
    setCounted((current) => ({ ...current, [method]: value }))
    setError('')
  }

  const close = () => {
    if (hasDifference && notes.trim().length < 4) {
      setError('Hay diferencias en el conteo. Agrega una observación de al menos 4 caracteres para poder cerrar.')
      return
    }
    setError('')
    setPending(true)
    window.setTimeout(() => {
      try {
        const result = actions.closeShift(countedCents, notes)
        toast(`Caja cerrada · turno ${result.code}`)
        onClosed(result)
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la caja.')
      } finally {
        setPending(false)
      }
    }, 320)
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Esperado en Bs</p>
            <Wallet className="size-4 text-ok" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.55rem] font-semibold leading-none tracking-tight text-ink">{formatVes(expectedVes)}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Fondo + cobros en bolívares</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Esperado en $</p>
            <Wallet className="size-4 text-brand" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.55rem] font-semibold leading-none tracking-tight text-ink">{formatUsd(expectedUsd)}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Efectivo USD, Zelle y USDT</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Diferencia estimada</p>
            {diffUsdEquiv === 0 ? (
              <CheckCircle2 className="size-4 text-ok" aria-hidden />
            ) : diffUsdEquiv < 0 ? (
              <ArrowDownRight className="size-4 text-danger" aria-hidden />
            ) : (
              <ArrowUpRight className="size-4 text-warn" aria-hidden />
            )}
          </div>
          <p
            className={cn(
              'mt-2 font-display text-[1.55rem] font-semibold leading-none tracking-tight',
              diffUsdEquiv === 0 ? 'text-ink' : diffUsdEquiv < 0 ? 'text-danger' : 'text-warn',
            )}
          >
            {formatUsd(diffUsdEquiv)}
          </p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Contado menos esperado, en USD</p>
        </section>
        <section className="relative overflow-hidden rounded-2xl bg-night p-4 text-surface">
          <div className="paper-noise absolute inset-0 opacity-25" aria-hidden />
          <div className="relative">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-surface/45">Ventas del turno</p>
            <p className="mt-2 font-display text-[1.55rem] font-semibold leading-none tracking-tight">{formatUsd(totalSold)}</p>
            <p className="mt-1.5 text-[0.64rem] text-surface/50">
              {activeSales.length} activas · {sales.length} registradas
            </p>
          </div>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-[0.8rem] font-semibold text-ink">Conteo por método</p>
            <p className="text-[0.64rem] text-muted">
              Escribe lo que hay físicamente en caja. Puedes empezar con el esperado y corregir.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setCounted(toInputs(expected))}>
            <Calculator className="size-3.5" aria-hidden />
            Contar exacto
          </button>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Método</th>
                <th className="text-right">Esperado</th>
                <th className="w-[11rem] text-right">Contado</th>
                <th className="text-right">Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {PAYMENT_METHODS.map((method) => (
                <tr key={method.id}>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <MethodIcon icon={method.icon} color={method.color} size="sm" />
                      <div>
                        <p className="text-[0.76rem] font-semibold text-ink">{method.label}</p>
                        <p className="text-[0.6rem] text-muted">
                          {method.cash ? 'Efectivo' : 'Electrónico'} · {method.currency === 'USD' ? 'USD' : 'Bs'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="text-right font-mono text-[0.74rem] text-muted">{formatMoney(expected[method.id], method.currency)}</td>
                  <td>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[0.62rem] text-muted">
                        {method.currency === 'USD' ? '$' : 'Bs'}
                      </span>
                      <input
                        className="input h-9 pl-8 text-right font-mono text-[0.74rem]"
                        inputMode="decimal"
                        value={counted[method.id]}
                        onChange={(event) => setCount(method.id, event.target.value)}
                        aria-label={`Contado en ${method.label}`}
                      />
                    </div>
                  </td>
                  <td className="text-right">
                    <DiffBadge value={differences[method.id]} currency={method.currency} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 border-t border-line bg-[#fbf9f3] px-5 py-4 sm:grid-cols-2">
          <div className="space-y-1 text-[0.7rem]">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Total esperado Bs</span>
              <span className="font-mono font-semibold text-ink">{formatVes(expectedVes)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Total contado Bs</span>
              <span className="font-mono font-semibold text-ink">{formatVes(countedVes)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Diferencia Bs</span>
              <span className={cn('font-mono font-semibold', diffVes === 0 ? 'text-ok' : 'text-danger')}>{formatVes(diffVes)}</span>
            </div>
          </div>
          <div className="space-y-1 text-[0.7rem]">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Total esperado $</span>
              <span className="font-mono font-semibold text-ink">{formatUsd(expectedUsd)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Total contado $</span>
              <span className="font-mono font-semibold text-ink">{formatUsd(countedUsd)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Diferencia $</span>
              <span className={cn('font-mono font-semibold', diffUsd === 0 ? 'text-ok' : 'text-danger')}>{formatUsd(diffUsd)}</span>
            </div>
          </div>
        </div>

        <div className="border-t border-line px-5 py-4">
          <label className="label" htmlFor="shift-notes">
            Observaciones del cierre {hasDifference ? <span className="font-normal text-danger">(obligatorias si hay diferencias)</span> : null}
          </label>
          <textarea
            id="shift-notes"
            className="textarea"
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value)
              setError('')
            }}
            placeholder="Ej. Faltante de Bs 15,00 en efectivo; se revisó con el cajero…"
            maxLength={280}
          />

          {error ? (
            <p role="alert" className="mt-3 rounded-lg border border-[#f1c6cc] bg-danger-soft px-3 py-2 text-[0.72rem] text-danger">
              {error}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-start gap-1.5 text-[0.64rem] leading-relaxed text-muted">
              <LockKeyhole className="mt-0.5 size-3 shrink-0" aria-hidden />
              Al cerrar, el turno queda bloqueado y se guarda el cuadre. Para seguir cobrando deberás abrir una caja nueva.
            </p>
            <button type="button" className="btn btn-primary" onClick={close} disabled={pending}>
              {pending ? (
                <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
              ) : (
                <LockKeyhole className="size-4" aria-hidden />
              )}
              {pending ? 'Cerrando caja…' : 'Cerrar caja y guardar cuadre'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default function ShiftClose() {
  const db = useDb()
  const shift = currentShift(db)
  const [closedShift, setClosedShift] = useState<Shift | null>(null)
  const [detailShift, setDetailShift] = useState<Shift | null>(null)

  const closedShifts = useMemo(
    () =>
      db.shifts
        .filter((entry) => entry.status === 'cerrada')
        .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? '')),
    [db.shifts],
  )
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const sale of db.sales) map.set(sale.shiftId, (map.get(sale.shiftId) ?? 0) + 1)
    return map
  }, [db.sales])

  return (
    <div className="fade-in mx-auto max-w-[86rem]">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">Cierre de turno</p>
          <h1 className="display mt-1.5 text-[clamp(1.8rem,3vw,2.4rem)] text-ink">Cuadre de caja</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">
            Compara lo que debería haber en cada método con lo que contaste. Si hay diferencias, deja una observación
            antes de cerrar.
          </p>
        </div>
        {shift ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-ok">
              <span className="size-1.5 rounded-full bg-ok" aria-hidden />
              {shift.code} abierto
            </span>
            <span className="badge badge-muted">{formatDateTime(shift.openedAt)}</span>
          </div>
        ) : (
          <span className="badge badge-warn">Caja cerrada</span>
        )}
      </div>

      {shift ? (
        <ShiftCounter shift={shift} onClosed={setClosedShift} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
          <OpenShiftForm
            title="Abre una caja nueva"
            description="El turno anterior está cerrado. Registra el fondo inicial para empezar un nuevo cuadre."
          />
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Calculator className="size-4 text-brand" aria-hidden />
              <p className="text-[0.8rem] font-semibold text-ink">Cómo funciona el cuadre</p>
            </div>
            <ol className="mt-3 space-y-3">
              {[
                { title: 'Fondo inicial', text: 'Al abrir, declaras el efectivo en Bs y USD que entra a la caja.' },
                { title: 'Cobros del turno', text: 'Cada pago aplicado se suma al esperado del método correspondiente.' },
                { title: 'Conteo físico', text: 'Al cerrar, escribes lo contado. Caja Clara calcula la diferencia por método y moneda.' },
                { title: 'Observación', text: 'Si falta o sobra dinero, el cierre exige una nota para dejar rastro.' },
              ].map((step, index) => (
                <li key={step.title} className="flex gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft font-mono text-[0.62rem] font-semibold text-brand">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[0.74rem] font-semibold text-ink">{step.title}</p>
                    <p className="mt-0.5 text-[0.68rem] leading-relaxed text-muted">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      <div className="mt-5">
        <ShiftHistory shifts={closedShifts} counts={counts} onDetail={setDetailShift} />
      </div>

      <Modal
        open={Boolean(closedShift)}
        onClose={() => setClosedShift(null)}
        title="Caja cerrada"
        description="El cuadre quedó guardado en este navegador."
        size="lg"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setClosedShift(null)}>
            Entendido
          </button>
        }
      >
        {closedShift ? (
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-ok-soft text-ok">
                <CheckCircle2 className="size-6" aria-hidden />
              </span>
              <div>
                <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-muted">Turno</p>
                <p className="font-display text-2xl font-semibold tracking-tight text-ink">{closedShift.code}</p>
              </div>
              <div className="ml-auto text-right text-[0.66rem] text-muted">
                <p className="flex items-center justify-end gap-1">
                  <Clock3 className="size-3" aria-hidden />
                  {closedShift.closedAt ? formatDateTime(closedShift.closedAt) : '—'}
                </p>
                <p>{closedShift.closedBy ?? 'Jonneider Almeida'}</p>
              </div>
            </div>

            {closedShift.expected && closedShift.counted && closedShift.differences ? (
              <div className="mt-4">
                <ShiftTotalsTable
                  expected={closedShift.expected}
                  counted={closedShift.counted}
                  differences={closedShift.differences}
                />
              </div>
            ) : null}

            {closedShift.notes ? (
              <div className="mt-3 rounded-xl border border-line bg-paper/60 px-3.5 py-3">
                <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted">Observación</p>
                <p className="mt-1 text-[0.74rem] leading-relaxed text-ink-soft">{closedShift.notes}</p>
              </div>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 text-[0.72rem] text-ok">
                <CheckCircle2 className="size-3.5" aria-hidden />
                Cierre sin diferencias ni observaciones.
              </p>
            )}

            <p className="mt-3 text-[0.66rem] leading-relaxed text-muted">
              Para volver a cobrar, abre una caja nueva con su fondo inicial. Los comprobantes del turno cerrado
              quedan solo para consulta.
            </p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(detailShift)}
        onClose={() => setDetailShift(null)}
        title={detailShift ? `Cuadre ${detailShift.code}` : 'Cuadre'}
        description={detailShift?.closedAt ? `Cerrado el ${formatDateTime(detailShift.closedAt)}` : undefined}
        size="lg"
        footer={
          <button type="button" className="btn btn-outline" onClick={() => setDetailShift(null)}>
            Cerrar
          </button>
        }
      >
        {detailShift?.expected && detailShift.counted && detailShift.differences ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[0.68rem] text-muted">
              <span className="badge badge-muted">{counts.get(detailShift.id) ?? 0} comprobantes</span>
              <span>Abierto {formatDateTime(detailShift.openedAt)}</span>
            </div>
            <ShiftTotalsTable
              expected={detailShift.expected}
              counted={detailShift.counted}
              differences={detailShift.differences}
            />
            {detailShift.notes ? (
              <div className="mt-3 rounded-xl border border-line bg-paper/60 px-3.5 py-3">
                <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted">Observación</p>
                <p className="mt-1 text-[0.74rem] leading-relaxed text-ink-soft">{detailShift.notes}</p>
              </div>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 text-[0.72rem] text-ok">
                <Minus className="size-3.5" aria-hidden />
                Sin diferencias registradas.
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

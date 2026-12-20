import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  FileText,
  FlaskConical,
  Printer,
  ReceiptText,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { BrandMark, MethodIcon } from '@/components/icons'
import { QrCode } from '@/components/QrCode'
import { OutboxBadge, SaleStatusBadge, SaleTypeBadge } from '@/components/sale-ui'
import { ConfirmDialog, EmptyState } from '@/components/ui'
import { buildVerificationUrl, docOutboxEvent, verificationBaseUrl } from '@/domain/fiscal'
import { formatMoney, formatUsd, formatVes, taxRateLabel } from '@/domain/money'
import { METHOD_MAP } from '@/domain/payments'
import type { Payment } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDateTime, relativeMinutes } from '@/lib/format'
import { actions, currentShift, useDb } from '@/store/db'
import { toast } from '@/store/toast'

function paymentMeta(payment: Payment): string {
  const config = METHOD_MAP[payment.method]
  const parts = config.fields
    .map((field) => {
      const value = payment.meta[field.key]?.trim()
      return value ? `${field.label}: ${value}` : null
    })
    .filter((entry): entry is string => Boolean(entry))
  return parts.length > 0 ? parts.join(' · ') : config.description
}

export default function SaleDetail() {
  const { id } = useParams<{ id: string }>()
  const db = useDb()
  const [searchParams] = useSearchParams()
  const sale = db.sales.find((entry) => entry.id === id)
  const doc = sale?.fiscalDocId ? db.fiscalDocs.find((entry) => entry.id === sale.fiscalDocId) : undefined
  const event = doc ? docOutboxEvent(db.outbox, doc) : undefined
  const shift = sale ? db.shifts.find((entry) => entry.id === sale.shiftId) : undefined
  const openShift = currentShift(db)
  const canAdjust = Boolean(sale && sale.status === 'pagado' && openShift?.id === sale.shiftId)
  const [dialog, setDialog] = useState<'credit' | 'void' | null>(null)
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const [transmitting, setTransmitting] = useState(false)

  const verifyUrl = doc ? buildVerificationUrl(verificationBaseUrl(), doc.verificationCode) : ''

  const taxGroups = useMemo(() => {
    const groups = new Map<number, { label: string; tax: number }>()
    for (const item of sale?.items ?? []) {
      if (item.lineTaxUsdCents <= 0) continue
      const current = groups.get(item.taxRateBps) ?? {
        label: taxRateLabel(item.taxRateBps, 'gravado'),
        tax: 0,
      }
      current.tax += item.lineTaxUsdCents
      groups.set(item.taxRateBps, current)
    }
    return [...groups.values()]
  }, [sale])

  useEffect(() => {
    if (searchParams.get('print') !== '1' || !sale) return
    const timer = window.setTimeout(() => window.print(), 650)
    return () => window.clearTimeout(timer)
  }, [searchParams, sale])

  if (!sale) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card">
          <EmptyState
            icon={<ReceiptText className="size-6" aria-hidden />}
            title="Comprobante no encontrado"
            description="El enlace no corresponde a un comprobante guardado en este navegador. La demo guarda los datos localmente."
            action={
              <Link to="/comprobantes" className="btn btn-primary">
                <ArrowLeft className="size-4" aria-hidden />
                Volver a comprobantes
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast(`${label} copiado.`)
    } catch {
      toast('No se pudo copiar al portapapeles.', 'error')
    }
  }

  const submitAdjust = () => {
    if (!dialog) return
    setPending(true)
    window.setTimeout(() => {
      try {
        if (dialog === 'credit') {
          const result = actions.creditSale(sale.id, reason)
          toast(`Nota de crédito ${result.doc.number} emitida y encolada.`)
        } else {
          actions.voidSale(sale.id, reason)
          toast(`Recibo ${sale.number} anulado.`)
        }
        setDialog(null)
        setReason('')
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'No se pudo completar el ajuste.', 'error')
      } finally {
        setPending(false)
      }
    }, 280)
  }

  const transmit = () => {
    if (!event) return
    setTransmitting(true)
    window.setTimeout(() => {
      try {
        actions.transmitEvent(event.id)
        toast('Acuse simulado recibido.')
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'No se pudo transmitir.', 'error')
      } finally {
        setTransmitting(false)
      }
    }, 650)
  }

  const isFactura = sale.type === 'factura'
  const business = db.settings.business

  return (
    <div className="fade-in mx-auto max-w-[82rem]">
      <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            to="/comprobantes"
            className="inline-flex items-center gap-1.5 text-[0.68rem] font-semibold text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Comprobantes
          </Link>
          <h1 className="display mt-2 text-[clamp(1.8rem,3vw,2.4rem)] text-ink">{sale.number}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
            <SaleTypeBadge type={sale.type} />
            <SaleStatusBadge sale={sale} />
            <span className="text-[0.72rem] text-muted">{formatDateTime(sale.createdAt)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-outline" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            Imprimir
          </button>
          <Link to="/caja" className="btn btn-primary">
            <ReceiptText className="size-4" aria-hidden />
            Nuevo cobro
          </Link>
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <article className="print-area card doc-paper overflow-hidden">
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[0.6rem] font-bold uppercase tracking-[0.12em]',
              isFactura ? 'fiscal-ribbon' : 'border-b border-line bg-paper-deep text-ink-soft',
            )}
          >
            <span className="flex items-center gap-1.5">
              {isFactura ? <FlaskConical className="size-3" aria-hidden /> : <ReceiptText className="size-3" aria-hidden />}
              {isFactura ? 'Factura fiscal · simulación' : 'Documento interno · no fiscal'}
            </span>
            <span>{isFactura ? 'Sin validez legal' : 'Control interno de caja'}</span>
          </div>

          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div className="flex items-start gap-3">
                <BrandMark />
                <div>
                  <p className="font-display text-xl font-semibold leading-none tracking-tight text-ink">
                    {business.tradeName}
                  </p>
                  <p className="mt-1 text-[0.68rem] text-muted">
                    {business.legalName} · RIF <span className="font-mono">{business.rif}</span>
                  </p>
                  <p className="text-[0.68rem] text-muted">{business.address}</p>
                  <p className="text-[0.68rem] text-muted">
                    {business.phone} · {business.email}
                  </p>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <p className="font-mono text-[0.64rem] font-bold uppercase tracking-[0.14em] text-muted">
                  {isFactura ? 'Factura' : 'Recibo'}
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-ink">{sale.number}</p>
                {doc ? (
                  <p className="text-[0.66rem] text-muted">
                    Nº control <span className="font-mono text-ink-soft">{doc.controlNumber}</span>
                  </p>
                ) : null}
                <p className="mt-1 text-[0.66rem] text-muted">{formatDateTime(sale.createdAt)}</p>
                <p className="text-[0.62rem] text-muted">
                  Tasa demo: Bs {sale.rateVesPerUsd.toLocaleString('es-VE', { minimumFractionDigits: 2 })} / $
                </p>
              </div>
            </div>

            <div className="receipt-dash my-5" />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="eyebrow text-muted">Receptor</p>
                <p className="mt-1.5 text-sm font-semibold text-ink">{sale.customer.name}</p>
                <p className="font-mono text-[0.7rem] text-ink-soft">{sale.customer.taxId ?? 'Consumidor final'}</p>
                {sale.customer.address ? <p className="mt-0.5 text-[0.7rem] text-muted">{sale.customer.address}</p> : null}
                {sale.customer.city ? <p className="text-[0.7rem] text-muted">{sale.customer.city}</p> : null}
              </div>
              <div className="sm:text-right">
                <p className="eyebrow text-muted">Control interno</p>
                <p className="mt-1.5 font-mono text-sm font-semibold text-ink">{shift?.code ?? 'Turno no disponible'}</p>
                <p className="text-[0.7rem] text-muted">Atendido por {shift?.openedBy ?? 'Jonneider Almeida'}</p>
                {sale.note ? <p className="mt-1 text-[0.7rem] text-muted">Nota: {sale.note}</p> : null}
              </div>
            </div>

            <div className="mt-5 table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Descripción</th>
                    <th className="text-center">Cant.</th>
                    <th className="text-right">P. unitario</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.items.map((item, index) => (
                    <tr key={`${item.sku}-${index}`}>
                      <td>
                        <p className="text-[0.78rem] font-medium text-ink">{item.name}</p>
                        <p className="text-[0.62rem] text-muted">
                          {item.sku} · {taxRateLabel(item.taxRateBps, item.taxTreatment)}
                        </p>
                      </td>
                      <td className="text-center font-mono text-[0.76rem]">{item.quantity}</td>
                      <td className="text-right font-mono text-[0.76rem]">{formatUsd(item.unitPriceUsdCents)}</td>
                      <td className="text-right font-mono text-[0.78rem] font-semibold">{formatUsd(item.lineTotalUsdCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_18rem]">
              <div>
                <p className="eyebrow text-muted">Pagos</p>
                <ul className="mt-2 space-y-2.5">
                  {sale.payments.map((payment) => {
                    const config = METHOD_MAP[payment.method]
                    return (
                      <li key={payment.id} className="flex items-start gap-2.5">
                        <MethodIcon icon={config.icon} color={config.color} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.74rem] font-semibold text-ink">{config.label}</p>
                          <p className="text-[0.62rem] leading-relaxed text-muted">{paymentMeta(payment)}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-[0.74rem] font-semibold text-ink">
                            {formatMoney(payment.appliedCents, payment.currency)}
                          </p>
                          {payment.changeCents > 0 ? (
                            <p className="text-[0.6rem] font-semibold text-ok">
                              Vuelto {formatMoney(payment.changeCents, payment.currency)}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>

              <div className="rounded-xl border border-line bg-paper/55 p-4">
                <div className="space-y-1.5 text-[0.74rem]">
                  <div className="flex justify-between text-ink-soft">
                    <span>Base imponible</span>
                    <span className="font-mono">{formatUsd(sale.subtotalUsdCents)}</span>
                  </div>
                  {taxGroups.map((group) => (
                    <div key={group.label} className="flex justify-between text-muted">
                      <span>{group.label} (incluido)</span>
                      <span className="font-mono">{formatUsd(group.tax)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-muted">
                    <span>IVA total</span>
                    <span className="font-mono">{formatUsd(sale.taxUsdCents)}</span>
                  </div>
                  <div className="receipt-dash my-1.5" />
                  <div className="flex items-end justify-between">
                    <span className="text-[0.7rem] font-semibold text-ink-soft">Total USD</span>
                    <span className="font-display text-xl font-semibold tracking-tight text-ink">
                      {formatUsd(sale.totalUsdCents)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>Total Bs</span>
                    <span className="font-mono">{formatVes(sale.totalVesCents)}</span>
                  </div>
                </div>
                <p className="mt-2 text-[0.6rem] leading-relaxed text-muted">
                  Precios de venta con IVA incluido. Desglose calculado por línea y redondeado al centavo.
                </p>
              </div>
            </div>

            {doc ? (
              <div className="mt-6 rounded-xl border border-dashed border-line-strong bg-surface/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="eyebrow text-muted">Verificación del documento</p>
                    <p className="mt-1.5 font-mono text-sm font-semibold tracking-[0.08em] text-ink">
                      {doc.verificationCode}
                    </p>
                    <p className="mt-1 break-all font-mono text-[0.6rem] leading-relaxed text-muted">
                      Sello: {doc.seal}
                    </p>
                    <p className="mt-2 max-w-md text-[0.62rem] leading-relaxed text-muted">
                      El QR abre la verificación en este navegador. El sello es demostrativo: no es una firma
                      digital ni un hash criptográfico.
                    </p>
                    <Link
                      to={`/verificar/${doc.verificationCode}`}
                      className="mt-2 inline-flex items-center gap-1 text-[0.68rem] font-semibold text-brand hover:underline"
                    >
                      Abrir página de verificación
                      <ExternalLink className="size-3" aria-hidden />
                    </Link>
                  </div>
                  <QrCode value={verifyUrl} size={116} />
                </div>
              </div>
            ) : null}

            {sale.creditNote ? (
              <div className="mt-5 rounded-xl border border-[#f3c9b8] bg-accent-soft/60 p-4">
                <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-[#8f351a]">
                  <RotateCcw className="size-3.5" aria-hidden />
                  Nota de crédito {sale.creditNote.number}
                </p>
                <p className="mt-1 text-[0.66rem] leading-relaxed text-[#8f351a]/80">
                  Emitida el {formatDateTime(sale.creditNote.issuedAt)} · control{' '}
                  <span className="font-mono">{sale.creditNote.controlNumber}</span> · total{' '}
                  <span className="font-mono">{formatUsd(sale.creditNote.totalUsdCents)}</span>.
                </p>
                <p className="mt-1 text-[0.66rem] text-[#8f351a]/80">Motivo: {sale.creditNote.reason}</p>
              </div>
            ) : null}

            {sale.status === 'anulado' ? (
              <div className="mt-5 rounded-xl border border-[#f1c6cc] bg-danger-soft p-4">
                <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-danger">
                  <RotateCcw className="size-3.5" aria-hidden />
                  Recibo anulado
                </p>
                <p className="mt-1 text-[0.66rem] leading-relaxed text-danger/80">
                  {sale.voidedAt ? `Anulado el ${formatDateTime(sale.voidedAt)}. ` : ''}
                  Motivo: {sale.voidReason ?? 'No indicado'}.
                </p>
              </div>
            ) : null}

            <div className="receipt-dash my-5" />
            <p className="text-center text-[0.66rem] text-muted">Gracias por tu compra · Caja Clara</p>
            <p
              className={cn(
                'mt-1 text-center text-[0.6rem] font-semibold uppercase tracking-[0.12em]',
                isFactura ? 'text-[#7c4a06]' : 'text-muted',
              )}
            >
              {isFactura ? 'Documento fiscal simulado · sin validez legal' : 'Documento interno de control'}
            </p>
          </div>
        </article>

        <aside className="no-print space-y-4">
          <section className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow text-muted">Estado</p>
              <SaleStatusBadge sale={sale} />
            </div>
            <dl className="mt-3 space-y-2 text-[0.72rem]">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Tipo</dt>
                <dd>
                  <SaleTypeBadge type={sale.type} />
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Total</dt>
                <dd className="text-right">
                  <p className="font-mono font-semibold text-ink">{formatUsd(sale.totalUsdCents)}</p>
                  <p className="text-[0.62rem] text-muted">{formatVes(sale.totalVesCents)}</p>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Turno</dt>
                <dd className="font-mono font-semibold text-ink">{shift?.code ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Cajero</dt>
                <dd className="text-right font-medium text-ink">{shift?.openedBy ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Registrado</dt>
                <dd className="text-right font-mono text-[0.66rem] text-ink-soft">{formatDateTime(sale.createdAt)}</dd>
              </div>
            </dl>
          </section>

          {doc ? (
            <section className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink">
                  <FlaskConical className="size-3.5 text-brand" aria-hidden />
                  Documento fiscal
                </p>
                <OutboxBadge event={event} />
              </div>
              <dl className="mt-3 space-y-2 text-[0.7rem]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Número</dt>
                  <dd className="font-mono font-semibold text-ink">{doc.number}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Control</dt>
                  <dd className="font-mono font-semibold text-ink">{doc.controlNumber}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Emitido</dt>
                  <dd className="font-mono text-[0.64rem] text-ink-soft">{formatDateTime(doc.issuedAt)}</dd>
                </div>
              </dl>

              <div className="mt-3 rounded-lg bg-paper/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[0.72rem] font-semibold tracking-[0.08em] text-ink">
                    {doc.verificationCode}
                  </p>
                  <button
                    type="button"
                    className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
                    onClick={() => copy(doc.verificationCode, 'Código de verificación')}
                    aria-label="Copiar código de verificación"
                  >
                    <Copy className="size-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-[0.6rem] leading-relaxed text-muted">
                  {event?.status === 'acuse'
                    ? `Acuse ${event.ackCode ?? ''} · ${event.ackAt ? relativeMinutes(event.ackAt) : ''}`
                    : 'Pendiente de acuse del proveedor simulado.'}
                </p>
              </div>

              <ol className="mt-3 space-y-2">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
                    <CheckCircle2 className="size-3" aria-hidden />
                  </span>
                  <div>
                    <p className="text-[0.68rem] font-semibold text-ink">Emitido localmente</p>
                    <p className="text-[0.6rem] text-muted">Sello demostrativo y QR generados.</p>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span
                    className={cn(
                      'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full',
                      event?.status === 'acuse' ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn',
                    )}
                  >
                    {event?.status === 'acuse' ? <CheckCircle2 className="size-3" aria-hidden /> : <Clock3 className="size-3" aria-hidden />}
                  </span>
                  <div>
                    <p className="text-[0.68rem] font-semibold text-ink">Outbox</p>
                    <p className="text-[0.6rem] text-muted">
                      {event?.sentAt ? `Enviado ${relativeMinutes(event.sentAt)}.` : 'En cola de transmisión.'}
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span
                    className={cn(
                      'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full',
                      event?.status === 'acuse' ? 'bg-ok-soft text-ok' : 'bg-paper-deep text-muted',
                    )}
                  >
                    {event?.status === 'acuse' ? <CheckCircle2 className="size-3" aria-hidden /> : <Clock3 className="size-3" aria-hidden />}
                  </span>
                  <div>
                    <p className="text-[0.68rem] font-semibold text-ink">Acuse del proveedor</p>
                    <p className="text-[0.6rem] text-muted">
                      {event?.ackAt ? formatDateTime(event.ackAt) : 'Aún no recibido.'}
                    </p>
                  </div>
                </li>
              </ol>

              {event?.status === 'pendiente' ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm mt-3 w-full"
                  onClick={transmit}
                  disabled={transmitting || !db.settings.fiscal.online}
                >
                  {transmitting ? (
                    <span className="size-3.5 animate-spin rounded-full border-2 border-ink/20 border-t-ink" aria-hidden />
                  ) : (
                    <Send className="size-3.5" aria-hidden />
                  )}
                  {db.settings.fiscal.online ? 'Transmitir ahora' : 'Contingencia activa'}
                </button>
              ) : null}

              <Link
                to={`/verificar/${doc.verificationCode}`}
                className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[0.68rem] font-semibold text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
              >
                <ShieldCheck className="size-3.5" aria-hidden />
                Verificar documento
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            </section>
          ) : (
            <section className="card p-4">
              <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink">
                <FileText className="size-3.5 text-muted" aria-hidden />
                Sin documento fiscal
              </p>
              <p className="mt-1.5 text-[0.68rem] leading-relaxed text-muted">
                Este recibo es de control interno. No genera número de control, sello ni QR fiscal. Puedes anularlo
                mientras el turno siga abierto.
              </p>
            </section>
          )}

          <section className="card p-4">
            <p className="text-[0.72rem] font-semibold text-ink">Acciones</p>
            <div className="mt-2.5 grid gap-1.5">
              <button type="button" className="btn btn-outline btn-sm justify-start" onClick={() => window.print()}>
                <Printer className="size-3.5" aria-hidden />
                Imprimir comprobante
              </button>
              {doc ? (
                <>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm justify-start"
                    onClick={() => copy(doc.verificationCode, 'Código de verificación')}
                  >
                    <Copy className="size-3.5" aria-hidden />
                    Copiar código
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm justify-start"
                    onClick={() => copy(verifyUrl, 'Enlace de verificación')}
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                    Copiar enlace de verificación
                  </button>
                </>
              ) : null}
              {sale.status === 'pagado' && sale.type === 'factura' ? (
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm justify-start"
                  onClick={() => {
                    setReason('')
                    setDialog('credit')
                  }}
                  disabled={!canAdjust}
                  title={canAdjust ? undefined : 'Solo puedes ajustar facturas del turno abierto.'}
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  Emitir nota de crédito
                </button>
              ) : null}
              {sale.status === 'pagado' && sale.type === 'recibo' ? (
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm justify-start"
                  onClick={() => {
                    setReason('')
                    setDialog('void')
                  }}
                  disabled={!canAdjust}
                  title={canAdjust ? undefined : 'Solo puedes anular recibos del turno abierto.'}
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  Anular recibo
                </button>
              ) : null}
            </div>
            {sale.status === 'pagado' && !canAdjust ? (
              <p className="mt-2 text-[0.62rem] leading-relaxed text-muted">
                Los ajustes solo están disponibles para comprobantes del turno abierto.
              </p>
            ) : null}
            {sale.status !== 'pagado' ? (
              <p className="mt-2 text-[0.62rem] leading-relaxed text-muted">
                Este comprobante ya tiene un ajuste registrado y no admite más cambios.
              </p>
            ) : null}
          </section>

          <p className="px-1 text-[0.6rem] leading-relaxed text-muted">
            Caja Clara es una demo local-first. Los documentos, sellos y acuses son simulados y no tienen validez
            legal ni conexión con el SENIAT.
          </p>
        </aside>
      </div>

      <ConfirmDialog
        open={dialog !== null}
        title={dialog === 'credit' ? 'Emitir nota de crédito' : 'Anular recibo'}
        message={
          dialog === 'credit'
            ? 'Se generará una nota de crédito simulada por el total de la factura y se encolará para acuse. La factura original quedará marcada con el ajuste.'
            : 'El recibo quedará anulado y dejará de contar para el cuadre del turno. Esta acción no se puede deshacer.'
        }
        confirmLabel={dialog === 'credit' ? 'Emitir nota de crédito' : 'Anular recibo'}
        tone="danger"
        onConfirm={submitAdjust}
        onClose={() => {
          if (pending) return
          setDialog(null)
          setReason('')
        }}
        isPending={pending}
      >
        <label className="label" htmlFor="adjust-reason">
          Motivo
        </label>
        <textarea
          id="adjust-reason"
          className="textarea"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Describe el motivo (mínimo 4 caracteres)…"
          maxLength={180}
        />
        <p className="field-hint">Quedará registrado en el comprobante y en la cola fiscal simulada.</p>
      </ConfirmDialog>
    </div>
  )
}

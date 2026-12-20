import { CheckCircle2, Clock3, FileText, ReceiptText, RotateCcw } from 'lucide-react'
import { MethodIcon } from '@/components/icons'
import { METHOD_MAP } from '@/domain/payments'
import type { OutboxEvent, Payment, Sale } from '@/domain/types'
import { cn } from '@/lib/cn'

export function SaleStatusBadge({ sale }: { sale: Sale }) {
  if (sale.status === 'anulado') {
    return (
      <span className="badge badge-danger">
        <RotateCcw className="size-2.5" aria-hidden />
        Anulado
      </span>
    )
  }
  if (sale.status === 'nota_credito') {
    return (
      <span className="badge badge-accent">
        <FileText className="size-2.5" aria-hidden />
        Nota de crédito
      </span>
    )
  }
  return (
    <span className="badge badge-ok">
      <CheckCircle2 className="size-2.5" aria-hidden />
      Pagado
    </span>
  )
}

export function SaleTypeBadge({ type }: { type: Sale['type'] }) {
  return (
    <span className={cn('badge', type === 'factura' ? 'badge-info' : 'badge-muted')}>
      {type === 'factura' ? <FileText className="size-2.5" aria-hidden /> : <ReceiptText className="size-2.5" aria-hidden />}
      {type === 'factura' ? 'Factura fiscal' : 'Recibo interno'}
    </span>
  )
}

export function OutboxBadge({ event }: { event?: OutboxEvent }) {
  if (!event) return <span className="badge badge-muted">—</span>
  if (event.status === 'pendiente') {
    return (
      <span className="badge badge-warn">
        <Clock3 className="size-2.5" aria-hidden />
        En cola
      </span>
    )
  }
  return (
    <span className="badge badge-ok">
      <CheckCircle2 className="size-2.5" aria-hidden />
      Acuse recibido
    </span>
  )
}

export function PaymentChips({ payments, max = 2 }: { payments: Payment[]; max?: number }) {
  const visible = payments.slice(0, max)
  const rest = payments.length - visible.length
  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((payment) => {
        const config = METHOD_MAP[payment.method]
        return (
          <span
            key={payment.id}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-0.5 text-[0.62rem] font-medium text-ink-soft"
            title={config.label}
          >
            <MethodIcon icon={config.icon} color={config.color} size="sm" className="!size-4 !rounded-full" />
            {config.shortLabel}
          </span>
        )
      })}
      {rest > 0 ? <span className="text-[0.62rem] text-muted">+{rest}</span> : null}
    </div>
  )
}

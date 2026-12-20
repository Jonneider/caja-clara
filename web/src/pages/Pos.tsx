import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FlaskConical,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { MethodIcon, ProductGlyph } from '@/components/icons'
import { OpenShiftForm } from '@/components/OpenShiftForm'
import { Modal } from '@/components/ui'
import { computePaymentSummary, newId, quoteFor } from '@/domain/charging'
import { isValidTaxId } from '@/domain/fiscal'
import { centsToInput, formatMoney, formatUsd, formatVes, fromUsdCents, parseAmountToCents, shortTaxLabel } from '@/domain/money'
import { METHOD_MAP, PAYMENT_METHODS } from '@/domain/payments'
import type { FiscalDoc, PaymentMethod, Sale } from '@/domain/types'
import { cn } from '@/lib/cn'
import { actions, currentShift, useDb } from '@/store/db'
import { toast } from '@/store/toast'

interface Draft {
  key: string
  method: PaymentMethod
  amount: string
  meta: Record<string, string>
}

function demoMeta(method: PaymentMethod): Record<string, string> {
  const n = Math.floor(100000 + Math.random() * 899999)
  switch (method) {
    case 'pago_movil':
      return { banco: 'Banesco', telefono: '04141234567', referencia: String(n).slice(0, 6) }
    case 'punto':
      return { banco: 'Mercantil', lote: '0001', referencia: String(n).slice(0, 6) }
    case 'transferencia':
      return { banco: 'Banco de Venezuela', referencia: `TRF${n}` }
    case 'zelle':
      return { confirmacion: `ZL${n}`, titular: 'Cliente demo' }
    case 'usdt':
      return { red: 'TRC20', txid: `demo${n}a1f4c9e2` }
    default:
      return {}
  }
}

function amountForRemaining(method: PaymentMethod, remainingUsdCents: number, rate: number): string {
  if (remainingUsdCents <= 0) return '0.00'
  return centsToInput(fromUsdCents(remainingUsdCents, METHOD_MAP[method].currency, rate))
}

export default function Pos() {
  const db = useDb()
  const navigate = useNavigate()
  const shift = currentShift(db)
  const rate = db.settings.rateVesPerUsd
  const [cart, setCart] = useState<Record<string, number>>({})
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Todos')
  const [customerId, setCustomerId] = useState('')
  const [type, setType] = useState<'recibo' | 'factura'>('recibo')
  const [note, setNote] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [error, setError] = useState('')
  const [charging, setCharging] = useState(false)
  const [result, setResult] = useState<{ sale: Sale; doc: FiscalDoc | null } | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const products = useMemo(
    () => db.products.filter((product) => product.active),
    [db.products],
  )
  const categories = useMemo(
    () => ['Todos', ...new Set(products.map((product) => product.category))],
    [products],
  )
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter((product) => {
      if (category !== 'Todos' && product.category !== category) return false
      if (!term) return true
      return (
        product.name.toLowerCase().includes(term) ||
        product.sku.toLowerCase().includes(term) ||
        product.category.toLowerCase().includes(term)
      )
    })
  }, [products, category, search])

  const items = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([productId, quantity]) => ({ productId, quantity })),
    [cart],
  )
  const quote = useMemo(() => quoteFor(db, items), [db, items])
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0)
  const selectedCustomer = db.customers.find((customer) => customer.id === customerId) ?? null
  const facturaReady = type !== 'factura' || Boolean(selectedCustomer && isValidTaxId(selectedCustomer.taxId))

  const summary = computePaymentSummary(
    quote?.totalUsdCents ?? 0,
    rate,
    drafts.map((draft) => ({
      method: draft.method,
      amountCents: parseAmountToCents(draft.amount),
      meta: draft.meta,
    })),
  )

  const paidPercent = quote ? Math.min(100, (summary.appliedUsdCents / quote.totalUsdCents) * 100) : 0
  const canCharge =
    Boolean(quote) &&
    summary.complete &&
    !summary.hasErrors &&
    facturaReady &&
    !charging &&
    drafts.some((draft) => parseAmountToCents(draft.amount) > 0)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase()
      if (event.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const addProduct = (productId: string) => {
    setCart((current) => ({ ...current, [productId]: (current[productId] ?? 0) + 1 }))
    setError('')
  }

  const setQuantity = (productId: string, quantity: number) => {
    setCart((current) => {
      const next = { ...current }
      if (quantity <= 0) delete next[productId]
      else next[productId] = quantity
      return next
    })
  }

  const clearCart = () => {
    setCart({})
    setDrafts([])
    setError('')
    setNote('')
  }

  const addPayment = (method: PaymentMethod) => {
    const remaining = computePaymentSummary(
      quote?.totalUsdCents ?? 0,
      rate,
      drafts.map((draft) => ({
        method: draft.method,
        amountCents: parseAmountToCents(draft.amount),
        meta: draft.meta,
      })),
    ).remainingUsdCents
    setDrafts((current) => [
      ...current,
      {
        key: newId('draft'),
        method,
        amount: amountForRemaining(method, remaining, rate),
        meta: demoMeta(method),
      },
    ])
    setError('')
  }

  const updateDraft = (key: string, patch: Partial<Draft>) => {
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)))
  }

  const setDraftMeta = (key: string, field: string, value: string) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? { ...draft, meta: { ...draft.meta, [field]: value } } : draft,
      ),
    )
  }

  const setDraftRest = (key: string, remainingUsdCents: number) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key
          ? { ...draft, amount: amountForRemaining(draft.method, remainingUsdCents, rate) }
          : draft,
      ),
    )
  }

  const charge = () => {
    if (!quote) {
      setError('Agrega al menos un producto al ticket.')
      return
    }
    if (type === 'factura' && !facturaReady) {
      setError('Para la factura fiscal simulada selecciona un cliente con RIF o cédula válidos.')
      return
    }
    setError('')
    setCharging(true)
    window.setTimeout(() => {
      try {
        const built = actions.charge({
          items,
          customerId: customerId || null,
          type,
          payments: drafts.map((draft) => ({
            method: draft.method,
            amountCents: parseAmountToCents(draft.amount),
            meta: draft.meta,
          })),
          note: note.trim() || null,
        })
        setResult({ sale: built.sale, doc: built.doc })
        toast(`Cobro ${built.sale.number} registrado.`)
        setCart({})
        setDrafts([])
        setNote('')
        setCustomerId('')
        setType('recibo')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo registrar el cobro.')
      } finally {
        setCharging(false)
      }
    }, 320)
  }

  if (!shift) {
    return (
      <div className="mx-auto max-w-3xl">
        <OpenShiftForm
          title="Abre la caja para cobrar"
          description="Caja Clara necesita un turno abierto para asociar ventas, pagos y el cuadre. Puedes abrirlo con el fondo demo que prefieras."
        />
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            { title: 'Cobros divididos', text: 'Combina efectivo, Pago Móvil, punto, Zelle o USDT en un mismo ticket.' },
            { title: 'Factura sandbox', text: 'Genera una factura simulada con número de control y QR demostrativo.' },
            { title: 'Cuadre real', text: 'Cierra el turno y compara lo contado con lo esperado por método.' },
          ].map((item) => (
            <div key={item.title} className="card p-4">
              <p className="text-[0.78rem] font-semibold text-ink">{item.title}</p>
              <p className="mt-1 text-[0.7rem] leading-relaxed text-muted">{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[90rem] pb-20 xl:pb-0">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">Punto de venta</p>
          <h1 className="display mt-1.5 text-[clamp(1.8rem,3vw,2.4rem)] text-ink">Nuevo cobro</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Turno <span className="font-mono font-semibold text-ink">{shift.code}</span> · Tasa demo Bs{' '}
            {rate.toLocaleString('es-VE', { minimumFractionDigits: 2 })} / $
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge badge-ok">
            <span className="size-1.5 rounded-full bg-ok" aria-hidden />
            Caja abierta
          </span>
          <span className="badge badge-muted">{products.length} productos activos</span>
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_25.5rem]">
        <section className="min-w-0">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[13rem] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  ref={searchRef}
                  className="input pl-9"
                  placeholder="Buscar producto, SKU o categoría…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Buscar productos"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-paper hover:text-ink"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[0.6rem] text-muted sm:block">
                    /
                  </kbd>
                )}
              </div>
              <span className="hidden text-[0.66rem] text-muted sm:block">
                {filtered.length} resultado{filtered.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              {categories.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => setCategory(entry)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1.5 text-[0.72rem] font-semibold transition-colors',
                    category === entry
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong',
                  )}
                >
                  {entry}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="card mt-4 flex flex-col items-center justify-center px-6 py-16 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-paper-deep text-ink-soft">
                <Search className="size-6" aria-hidden />
              </span>
              <h2 className="mt-4 font-display text-lg font-semibold text-ink">Sin resultados</h2>
              <p className="mt-1 max-w-sm text-sm text-muted">
                No hay productos que coincidan con “{search}”. Prueba con otra palabra o cambia de categoría.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
              {filtered.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addProduct(product.id)}
                  className="card group flex flex-col items-start gap-3 p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lg"
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <ProductGlyph icon={product.icon} color={product.color} size="md" />
                    <span className="rounded-full bg-paper px-2 py-0.5 text-[0.58rem] font-semibold uppercase tracking-[0.08em] text-muted">
                      {shortTaxLabel(product.taxRateBps, product.taxTreatment)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[0.82rem] font-semibold leading-snug text-ink">{product.name}</p>
                    <p className="mt-1 font-mono text-[0.6rem] text-muted">{product.sku}</p>
                  </div>
                  <div className="mt-auto flex w-full items-end justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-semibold text-ink">{formatUsd(product.priceUsdCents)}</p>
                      <p className="text-[0.62rem] text-muted">{formatVes(Math.round(product.priceUsdCents * rate))}</p>
                    </div>
                    <span className="grid size-7 place-items-center rounded-full bg-brand-soft text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                      <Plus className="size-3.5" aria-hidden />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section id="ticket" className="min-w-0 scroll-mt-24 xl:sticky xl:top-[4.8rem]">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-[#fbf9f3] px-4 py-3">
              <div className="flex items-center gap-2">
                <ReceiptText className="size-4 text-brand" aria-hidden />
                <div>
                  <p className="text-[0.78rem] font-semibold text-ink">Ticket actual</p>
                  <p className="text-[0.62rem] text-muted">
                    {totalItems === 0 ? 'Sin productos' : `${totalItems} artículo${totalItems === 1 ? '' : 's'}`}
                  </p>
                </div>
              </div>
              {totalItems > 0 ? (
                <button type="button" className="btn btn-ghost btn-sm text-muted" onClick={clearCart}>
                  <Trash2 className="size-3.5" aria-hidden />
                  Vaciar
                </button>
              ) : null}
            </div>

            <div className="border-b border-line px-4 py-3">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper-deep p-1">
                <button
                  type="button"
                  onClick={() => setType('recibo')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[0.72rem] font-semibold transition-colors',
                    type === 'recibo' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <ReceiptText className="size-3.5" aria-hidden />
                  Recibo interno
                </button>
                <button
                  type="button"
                  onClick={() => setType('factura')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[0.72rem] font-semibold transition-colors',
                    type === 'factura' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <FlaskConical className="size-3.5" aria-hidden />
                  Factura sandbox
                </button>
              </div>

              {type === 'factura' ? (
                <div className="mt-2.5 rounded-lg border border-[#f3ddb0] bg-warn-soft/60 px-2.5 py-2 text-[0.66rem] leading-relaxed text-[#7c4a06]">
                  <p className="flex items-start gap-1.5">
                    <FlaskConical className="mt-0.5 size-3 shrink-0" aria-hidden />
                    <span>
                      Documento fiscal <strong>simulado</strong>. Requiere cliente con RIF o cédula y no tiene
                      validez legal.
                    </span>
                  </p>
                </div>
              ) : null}

              <div className="mt-2.5">
                <label className="label" htmlFor="pos-customer">
                  Cliente
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
                  <select
                    id="pos-customer"
                    className="select pl-9"
                    value={customerId}
                    onChange={(event) => setCustomerId(event.target.value)}
                  >
                    <option value="">Consumidor final</option>
                    {db.customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                        {customer.taxId ? ` · ${customer.taxId}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {type === 'factura' && !facturaReady ? (
                  <p className="field-error">Selecciona un cliente con RIF o cédula para la factura simulada.</p>
                ) : null}
              </div>
            </div>

            <div className="max-h-[20rem] overflow-y-auto px-4 py-3">
              {!quote ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <span className="grid size-12 place-items-center rounded-2xl bg-paper-deep text-ink-soft">
                    <ShoppingBasket className="size-5" aria-hidden />
                  </span>
                  <p className="mt-3 text-[0.8rem] font-semibold text-ink">El ticket está vacío</p>
                  <p className="mt-1 max-w-[15rem] text-[0.7rem] leading-relaxed text-muted">
                    Toca un producto del catálogo para agregarlo. Puedes ajustar cantidades aquí.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {quote.lines.map((line) => (
                    <li key={line.product.id} className="flex items-start gap-2.5">
                      <ProductGlyph icon={line.product.icon} color={line.product.color} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[0.76rem] font-semibold text-ink">{line.product.name}</p>
                            <p className="text-[0.6rem] text-muted">
                              {formatUsd(line.product.priceUsdCents)} · {shortTaxLabel(line.product.taxRateBps, line.product.taxTreatment)}
                            </p>
                          </div>
                          <p className="shrink-0 font-mono text-[0.74rem] font-semibold text-ink">
                            {formatUsd(line.lineTotalUsdCents)}
                          </p>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            className="grid size-6 place-items-center rounded-md border border-line bg-surface text-ink-soft hover:border-line-strong"
                            onClick={() => setQuantity(line.product.id, line.quantity - 1)}
                            aria-label={`Quitar una unidad de ${line.product.name}`}
                          >
                            <Minus className="size-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-[0.72rem] font-semibold">{line.quantity}</span>
                          <button
                            type="button"
                            className="grid size-6 place-items-center rounded-md border border-line bg-surface text-ink-soft hover:border-line-strong"
                            onClick={() => setQuantity(line.product.id, line.quantity + 1)}
                            aria-label={`Agregar una unidad de ${line.product.name}`}
                          >
                            <Plus className="size-3" />
                          </button>
                          <button
                            type="button"
                            className="ml-auto text-[0.62rem] font-medium text-muted hover:text-danger"
                            onClick={() => setQuantity(line.product.id, 0)}
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {quote ? (
              <div className="border-t border-line bg-[#fbf9f3] px-4 py-3">
                <div className="space-y-1 text-[0.72rem]">
                  <div className="flex justify-between text-ink-soft">
                    <span>Base imponible</span>
                    <span className="font-mono">{formatUsd(quote.subtotalUsdCents)}</span>
                  </div>
                  {quote.taxGroups.map((group) => (
                    <div key={group.rateBps} className="flex justify-between text-muted">
                      <span>{group.label} (incluido)</span>
                      <span className="font-mono">{formatUsd(group.taxUsdCents)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-muted">
                    <span>IVA total</span>
                    <span className="font-mono">{formatUsd(quote.taxUsdCents)}</span>
                  </div>
                </div>
                <div className="mt-2.5 flex items-end justify-between border-t border-line pt-2.5">
                  <div>
                    <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted">Total</p>
                    <p className="font-display text-2xl font-semibold leading-none tracking-tight text-ink">
                      {formatUsd(quote.totalUsdCents)}
                    </p>
                  </div>
                  <p className="font-mono text-[0.74rem] font-semibold text-ink-soft">
                    {formatVes(Math.round(quote.totalUsdCents * rate))}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="card mt-4 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <Wallet className="size-4 text-brand" aria-hidden />
                <p className="text-[0.78rem] font-semibold text-ink">Cobros</p>
              </div>
              {drafts.length > 0 ? (
                <button type="button" className="text-[0.64rem] font-medium text-muted hover:text-danger" onClick={() => setDrafts([])}>
                  Limpiar
                </button>
              ) : null}
            </div>

            <div className="px-4 py-3">
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => addPayment(method.id)}
                    disabled={!quote}
                    className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1.5 text-left text-[0.68rem] font-semibold text-ink-soft transition-colors hover:border-line-strong hover:text-ink disabled:opacity-45"
                  >
                    <MethodIcon icon={method.icon} color={method.color} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{method.shortLabel}</span>
                    <span className="font-mono text-[0.56rem] text-muted">{method.currency === 'USD' ? '$' : 'Bs'}</span>
                  </button>
                ))}
              </div>

              {drafts.length === 0 ? (
                <p className="mt-3 flex items-start gap-1.5 text-[0.66rem] leading-relaxed text-muted">
                  <Sparkles className="mt-0.5 size-3 shrink-0 text-accent" aria-hidden />
                  Elige uno o varios métodos. El primero se completa con el total restante; puedes dividir el pago.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {drafts.map((draft, index) => {
                    const config = METHOD_MAP[draft.method]
                    const line = summary.lines[index]
                    const applied = line?.appliedCents ?? 0
                    return (
                      <div key={draft.key} className="rounded-xl border border-line bg-paper/45 p-2.5">
                        <div className="flex items-center gap-2">
                          <MethodIcon icon={config.icon} color={config.color} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[0.72rem] font-semibold text-ink">{config.label}</p>
                            <p className="truncate text-[0.58rem] text-muted">{config.description}</p>
                          </div>
                          <button
                            type="button"
                            className="grid size-6 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
                            onClick={() => setDrafts((current) => current.filter((entry) => entry.key !== draft.key))}
                            aria-label={`Quitar pago con ${config.label}`}
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>

                        <div className="mt-2 flex gap-1.5">
                          <div className="relative flex-1">
                            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[0.66rem] text-muted">
                              {config.currency === 'USD' ? '$' : 'Bs'}
                            </span>
                            <input
                              className="input h-9 pl-8 font-mono text-[0.78rem]"
                              inputMode="decimal"
                              value={draft.amount}
                              onChange={(event) => updateDraft(draft.key, { amount: event.target.value })}
                              aria-label={`Monto en ${config.label}`}
                            />
                          </div>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm px-2 text-[0.62rem]"
                            onClick={() => setDraftRest(draft.key, line?.remainingBeforeUsdCents ?? 0)}
                          >
                            Resto
                          </button>
                        </div>

                        {config.fields.length > 0 ? (
                          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                            {config.fields.map((field) => (
                              <div key={field.key}>
                                <label className="mb-0.5 block text-[0.58rem] font-semibold text-muted" htmlFor={`${draft.key}-${field.key}`}>
                                  {field.label}
                                </label>
                                {field.type === 'select' ? (
                                  <select
                                    id={`${draft.key}-${field.key}`}
                                    className="select h-8 text-[0.7rem]"
                                    value={draft.meta[field.key] ?? ''}
                                    onChange={(event) => setDraftMeta(draft.key, field.key, event.target.value)}
                                  >
                                    <option value="">Selecciona…</option>
                                    {field.options?.map((option) => (
                                      <option key={option} value={option}>
                                        {option}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    id={`${draft.key}-${field.key}`}
                                    className="input h-8 text-[0.7rem]"
                                    type={field.type === 'tel' ? 'tel' : 'text'}
                                    placeholder={field.placeholder}
                                    maxLength={field.maxLength}
                                    value={draft.meta[field.key] ?? ''}
                                    onChange={(event) => setDraftMeta(draft.key, field.key, event.target.value)}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {line?.error ? <p className="field-error">{line.error}</p> : null}
                        {line && applied > 0 ? (
                          <p className="mt-1.5 flex items-center justify-between text-[0.62rem] text-muted">
                            <span>
                              Aplicado: <span className="font-mono text-ink-soft">{formatMoney(applied, config.currency)}</span>
                            </span>
                            {line.changeCents > 0 ? (
                              <span className="font-semibold text-ok">
                                Vuelto: <span className="font-mono">{formatMoney(line.changeCents, config.currency)}</span>
                              </span>
                            ) : null}
                          </p>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              )}

              {quote ? (
                <div className="mt-3 rounded-xl border border-line bg-surface p-3">
                  <div className="h-1.5 overflow-hidden rounded-full bg-paper-deep">
                    <div
                      className={cn('h-full rounded-full transition-all', summary.complete ? 'bg-ok' : 'bg-brand')}
                      style={{ width: `${paidPercent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[0.68rem]">
                    <span className="text-muted">
                      Pagado <span className="font-mono font-semibold text-ink">{formatUsd(summary.appliedUsdCents)}</span>
                    </span>
                    {summary.remainingUsdCents > 0 ? (
                      <span className="font-semibold text-danger">
                        Falta <span className="font-mono">{formatUsd(summary.remainingUsdCents)}</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-semibold text-ok">
                        <Check className="size-3" aria-hidden /> Cobro completo
                      </span>
                    )}
                  </div>
                  {summary.changeVesCents > 0 || summary.changeUsdCents > 0 ? (
                    <p className="mt-1.5 text-right text-[0.66rem] text-ink-soft">
                      Vuelto:{' '}
                      {summary.changeUsdCents > 0 ? <span className="font-mono">{formatUsd(summary.changeUsdCents)}</span> : null}
                      {summary.changeUsdCents > 0 && summary.changeVesCents > 0 ? ' + ' : null}
                      {summary.changeVesCents > 0 ? <span className="font-mono">{formatVes(summary.changeVesCents)}</span> : null}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-3">
                <label className="label" htmlFor="pos-note">
                  Nota del comprobante <span className="font-normal text-muted">(opcional)</span>
                </label>
                <input
                  id="pos-note"
                  className="input"
                  placeholder="Ej. Mesa 4, pedido para llevar…"
                  maxLength={140}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>

              {error ? (
                <p role="alert" className="mt-3 rounded-lg border border-[#f1c6cc] bg-danger-soft px-3 py-2 text-[0.72rem] text-danger">
                  {error}
                </p>
              ) : null}

              <button type="button" className="btn btn-primary btn-lg mt-3 w-full" onClick={charge} disabled={!canCharge}>
                {charging ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
                ) : (
                  <Wallet className="size-4" aria-hidden />
                )}
                {charging
                  ? 'Registrando cobro…'
                  : quote
                    ? `Cobrar ${formatUsd(quote.totalUsdCents)}`
                    : 'Agrega productos para cobrar'}
              </button>
              <p className="mt-1.5 text-center text-[0.6rem] leading-relaxed text-muted">
                {type === 'factura'
                  ? 'Se emitirá una factura simulada y se encolará para acuse.'
                  : 'Se emitirá un recibo interno; no genera documento fiscal.'}
              </p>
            </div>
          </div>
        </section>
      </div>

      {quote && totalItems > 0 ? (
        <div className="no-print fixed inset-x-3 bottom-3 z-30 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-2.5 shadow-xl backdrop-blur xl:hidden">
          <div className="min-w-0">
            <p className="text-[0.62rem] text-muted">
              {totalItems} artículo{totalItems === 1 ? '' : 's'} · {summary.complete ? 'listo para cobrar' : 'pago incompleto'}
            </p>
            <p className="font-mono text-base font-semibold text-ink">{formatUsd(quote.totalUsdCents)}</p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => document.getElementById('ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            Ver ticket
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      ) : null}

      <Modal
        open={Boolean(result)}
        onClose={() => setResult(null)}
        title="Cobro registrado"
        description="El comprobante ya quedó guardado en este navegador."
        size="md"
        footer={
          result ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setResult(null)}>
                Seguir cobrando
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  const id = result.sale.id
                  setResult(null)
                  navigate(`/comprobantes/${id}?print=1`)
                }}
              >
                <Printer className="size-4" aria-hidden />
                Imprimir
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const id = result.sale.id
                  setResult(null)
                  navigate(`/comprobantes/${id}`)
                }}
              >
                Ver comprobante
                <ArrowRight className="size-4" aria-hidden />
              </button>
            </>
          ) : null
        }
      >
        {result ? (
          <div className="text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok-soft text-ok">
              <CheckCircle2 className="size-8" aria-hidden />
            </span>
            <p className="mt-3 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">
              {result.sale.type === 'factura' ? 'Factura fiscal simulada' : 'Recibo interno'}
            </p>
            <p className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">{result.sale.number}</p>
            <p className="mt-1 font-mono text-lg font-semibold text-brand">{formatUsd(result.sale.totalUsdCents)}</p>
            <p className="text-[0.72rem] text-muted">{formatVes(result.sale.totalVesCents)}</p>

            <div className="mt-4 rounded-xl border border-line bg-paper/60 p-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-muted">Cliente</span>
                <span className="text-[0.72rem] font-semibold text-ink">{result.sale.customer.name}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-muted">Métodos</span>
                <span className="text-[0.72rem] font-semibold text-ink">
                  {result.sale.payments.map((payment) => METHOD_MAP[payment.method].shortLabel).join(' + ')}
                </span>
              </div>
              {result.sale.payments.some((payment) => payment.changeCents > 0) ? (
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] text-muted">Vuelto</span>
                  <span className="font-mono text-[0.72rem] font-semibold text-ok">
                    {result.sale.payments
                      .filter((payment) => payment.changeCents > 0)
                      .map((payment) => formatMoney(payment.changeCents, payment.currency))
                      .join(' + ')}
                  </span>
                </div>
              ) : null}
              {result.doc ? (
                <div className="mt-2 border-t border-line pt-2">
                  <p className="text-[0.64rem] leading-relaxed text-muted">
                    Control <span className="font-mono text-ink-soft">{result.doc.controlNumber}</span> · código{' '}
                    <span className="font-mono text-ink-soft">{result.doc.verificationCode}</span>
                  </p>
                  <p className="mt-1 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-[#7c4a06]">
                    <FlaskConical className="mt-0.5 size-3 shrink-0" aria-hidden />
                    Documento sin validez fiscal, en cola para acuse simulado.
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

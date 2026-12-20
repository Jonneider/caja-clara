import {
  controlNumber,
  creditNoteNumber,
  demoSeal,
  findCustomer,
  invoiceNumber,
  isValidTaxId,
  receiptNumber,
  verificationCode,
} from './fiscal'
import {
  fromUsdCents,
  quoteCart,
  toUsdCents,
  usdToVes,
  vesToUsd,
} from './money'
import { METHOD_MAP, missingMetaFields } from './payments'
import type {
  CreditNoteInfo,
  Currency,
  Customer,
  Db,
  FiscalDoc,
  MethodTotals,
  OutboxEvent,
  Payment,
  PaymentMethod,
  Quote,
  QuoteItem,
  Sale,
  SaleType,
  Shift,
} from './types'

export function newId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 12)
  return `${prefix}_${random}`
}

export function emptyMethodTotals(): MethodTotals {
  return {
    efectivo_ves: 0,
    efectivo_usd: 0,
    pago_movil: 0,
    transferencia: 0,
    punto: 0,
    zelle: 0,
    usdt: 0,
  }
}

// ---------------------------------------------------------------------------
// Pagos y vueltos
// ---------------------------------------------------------------------------

export interface PaymentDraft {
  key?: string
  method: PaymentMethod
  amountCents: number
  meta?: Record<string, string>
}

export interface ComputedPayment {
  key: string
  method: PaymentMethod
  currency: Currency
  tenderedCents: number
  appliedUsdCents: number
  appliedCents: number
  changeCents: number
  remainingBeforeUsdCents: number
  error: string | null
}

export interface PaymentSummary {
  lines: ComputedPayment[]
  appliedUsdCents: number
  remainingUsdCents: number
  changeVesCents: number
  changeUsdCents: number
  complete: boolean
  hasErrors: boolean
}

/**
 * Para efectivo en VES, busca el mayor importe en USD cuya conversión de vuelta
 * no supere el efectivo recibido. Evita vueltos negativos por redondeo.
 */
function cashUsdCapacity(tenderedCents: number, currency: Currency, rateVesPerUsd: number): number {
  if (currency === 'USD') return tenderedCents
  let usd = vesToUsd(tenderedCents, rateVesPerUsd)
  while (usd > 0 && usdToVes(usd, rateVesPerUsd) > tenderedCents) usd -= 1
  return Math.max(0, usd)
}

/**
 * Aplica una lista ordenada de pagos contra un total en USD.
 * - Los pagos electrónicos no admiten sobrepago.
 * - Los pagos en efectivo admiten sobrepago y generan vuelto en su moneda.
 */
export function computePaymentSummary(
  totalUsdCents: number,
  rateVesPerUsd: number,
  drafts: PaymentDraft[],
): PaymentSummary {
  let remaining = totalUsdCents
  let applied = 0
  let changeVesCents = 0
  let changeUsdCents = 0
  let hasErrors = false

  const lines: ComputedPayment[] = drafts.map((draft, index) => {
    const config = METHOD_MAP[draft.method]
    const tendered = Math.max(0, Math.round(draft.amountCents))
    const remainingBefore = remaining
    const base: ComputedPayment = {
      key: draft.key ?? `${draft.method}-${index}`,
      method: draft.method,
      currency: config.currency,
      tenderedCents: tendered,
      appliedUsdCents: 0,
      appliedCents: 0,
      changeCents: 0,
      remainingBeforeUsdCents: remainingBefore,
      error: null,
    }

    if (tendered <= 0) return base

    if (remainingBefore <= 0) {
      hasErrors = true
      return { ...base, error: 'Ya no queda saldo pendiente por cubrir.' }
    }

    if (config.cash) {
      const capacity = cashUsdCapacity(tendered, config.currency, rateVesPerUsd)
      if (capacity <= 0) {
        hasErrors = true
        return { ...base, error: 'El monto es demasiado bajo para aplicarse al total.' }
      }
      const appliedUsd = Math.min(capacity, remainingBefore)
      const appliedCents = fromUsdCents(appliedUsd, config.currency, rateVesPerUsd)
      const changeCents = Math.max(0, tendered - appliedCents)
      remaining -= appliedUsd
      applied += appliedUsd
      if (config.currency === 'VES') changeVesCents += changeCents
      else changeUsdCents += changeCents
      return { ...base, appliedUsdCents: appliedUsd, appliedCents, changeCents }
    }

    const appliedUsd = toUsdCents(tendered, config.currency, rateVesPerUsd)
    if (appliedUsd > remainingBefore) {
      hasErrors = true
      return { ...base, error: `El pago supera el saldo pendiente (${config.currency === 'VES' ? 'Bs' : 'USD'}).` }
    }
    remaining -= appliedUsd
    applied += appliedUsd
    return { ...base, appliedUsdCents: appliedUsd, appliedCents: tendered, changeCents: 0 }
  })

  return {
    lines,
    appliedUsdCents: applied,
    remainingUsdCents: Math.max(0, remaining),
    changeVesCents,
    changeUsdCents,
    complete: remaining === 0 && !hasErrors,
    hasErrors,
  }
}

// ---------------------------------------------------------------------------
// Cotización y venta
// ---------------------------------------------------------------------------

export function quoteFor(db: Db, items: QuoteItem[]): Quote | null {
  return quoteCart(db.products, items)
}

export interface BuildSaleInput {
  items: QuoteItem[]
  customerId: string | null
  type: SaleType
  payments: PaymentDraft[]
  note?: string | null
}

export interface BuildSaleResult {
  db: Db
  sale: Sale
  doc: FiscalDoc | null
  event: OutboxEvent | null
  quote: Quote
}

function requireOpenShift(db: Db): Shift {
  const shift = db.shifts.find((entry) => entry.status === 'abierta')
  if (!shift) throw new Error('No hay una caja abierta. Abre la caja para poder cobrar.')
  return shift
}

function defaultCustomerSnapshot(): Sale['customer'] {
  return { id: null, name: 'Consumidor final', taxId: null, address: null, city: null }
}

function snapshotCustomer(customer: Customer): Sale['customer'] {
  return {
    id: customer.id,
    name: customer.name,
    taxId: customer.taxId,
    address: customer.address,
    city: customer.city,
  }
}

function appendPendingEvent(db: Db, doc: FiscalDoc, saleId: string, nowIso: string): { db: Db; event: OutboxEvent } {
  const event: OutboxEvent = {
    id: newId('evt'),
    docId: doc.id,
    saleId,
    kind: doc.kind,
    status: 'pendiente',
    attempts: 0,
    createdAt: nowIso,
    sentAt: null,
    ackAt: null,
    ackCode: null,
    lastError: null,
  }
  return { db: { ...db, outbox: [...db.outbox, event] }, event }
}

/**
 * Construye y registra una venta (recibo interno o factura fiscal sandbox).
 * Función pura sobre la base: valida, numera, calcula pagos y encola el evento fiscal.
 */
export function buildSale(
  db: Db,
  input: BuildSaleInput,
  now: Date = new Date(),
): BuildSaleResult {
  const iso = now.toISOString()
  let working = db
  const shift = requireOpenShift(working)

  const quote = quoteFor(working, input.items)
  if (!quote || quote.lines.length === 0) {
    throw new Error('Agrega al menos un producto al ticket.')
  }

  const existingCustomer = findCustomer(working, input.customerId)
  let customer = existingCustomer ? snapshotCustomer(existingCustomer) : defaultCustomerSnapshot()

  if (input.type === 'factura') {
    if (!existingCustomer) {
      throw new Error('Para la factura fiscal (simulación) selecciona un cliente con RIF o cédula.')
    }
    if (!isValidTaxId(existingCustomer.taxId)) {
      throw new Error('El cliente seleccionado no tiene un RIF o cédula con formato válido para factura fiscal.')
    }
    customer = snapshotCustomer(existingCustomer)
  }

  const rate = working.settings.rateVesPerUsd
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('La tasa de referencia demo no es válida.')

  if (input.payments.length === 0) throw new Error('Agrega al menos un método de pago.')

  for (const draft of input.payments) {
    if (draft.amountCents > 0) {
      const missing = missingMetaFields(draft.method, draft.meta ?? {})
      if (missing.length > 0) {
        throw new Error(`Completa los datos de ${METHOD_MAP[draft.method].label}: ${missing.join(', ')}.`)
      }
    }
  }

  const summary = computePaymentSummary(quote.totalUsdCents, rate, input.payments)
  if (summary.hasErrors) {
    throw new Error(summary.lines.find((line) => line.error)?.error ?? 'Revisa los montos de los pagos.')
  }
  if (!summary.complete) {
    throw new Error('Los pagos no cubren el total de la venta.')
  }
  const usedLines = summary.lines.filter((line) => line.tenderedCents > 0)
  if (usedLines.length === 0) throw new Error('Agrega al menos un pago con monto mayor que cero.')

  let number = ''
  if (input.type === 'recibo') {
    number = receiptNumber(working.settings.counters.receipt)
    working = {
      ...working,
      settings: {
        ...working.settings,
        counters: { ...working.settings.counters, receipt: working.settings.counters.receipt + 1 },
      },
    }
  }

  const saleId = newId('sale')
  const usedDrafts = input.payments.filter((draft) => draft.amountCents > 0)
  const payments: Payment[] = usedLines.map((line, index) => ({
    id: newId('pay'),
    method: line.method,
    currency: line.currency,
    tenderedCents: line.tenderedCents,
    appliedUsdCents: line.appliedUsdCents,
    appliedCents: line.appliedCents,
    changeCents: line.changeCents,
    meta: Object.fromEntries(
      Object.entries(usedDrafts[index]?.meta ?? {}).map(([key, value]) => [key, value.trim()]),
    ),
  }))

  const sale: Sale = {
    id: saleId,
    number,
    type: input.type,
    status: 'pagado',
    customer,
    items: quote.lines.map((line) => ({
      productId: line.product.id,
      sku: line.product.sku,
      name: line.product.name,
      quantity: line.quantity,
      unitPriceUsdCents: line.product.priceUsdCents,
      taxRateBps: line.product.taxRateBps,
      taxTreatment: line.product.taxTreatment,
      lineTotalUsdCents: line.lineTotalUsdCents,
      lineBaseUsdCents: line.lineBaseUsdCents,
      lineTaxUsdCents: line.lineTaxUsdCents,
    })),
    subtotalUsdCents: quote.subtotalUsdCents,
    taxUsdCents: quote.taxUsdCents,
    totalUsdCents: quote.totalUsdCents,
    totalVesCents: usdToVes(quote.totalUsdCents, rate),
    rateVesPerUsd: rate,
    payments,
    shiftId: shift.id,
    fiscalDocId: null,
    creditNote: null,
    voidReason: null,
    voidedAt: null,
    note: input.note?.trim() || null,
    createdAt: iso,
  }

  let doc: FiscalDoc | null = null
  let event: OutboxEvent | null = null

  if (input.type === 'factura') {
    const fiscal = buildFiscalDocForSale(working, sale, iso)
    working = fiscal.db
    doc = fiscal.doc
    sale.number = doc.number
    sale.fiscalDocId = doc.id
    const queued = appendPendingEvent(working, doc, sale.id, iso)
    working = queued.db
    event = queued.event
  }

  working = { ...working, sales: [...working.sales, sale] }
  return { db: working, sale, doc, event, quote }
}

function buildFiscalDocForSale(
  db: Db,
  sale: Sale,
  issuedAt: string,
): { db: Db; doc: FiscalDoc } {
  const counters = { ...db.settings.counters }
  const number = invoiceNumber(counters.invoice)
  const control = controlNumber(db.settings.fiscal.seriesFactura, counters.facturaControl)
  counters.invoice += 1
  counters.facturaControl += 1

  const sealPayload = [
    'factura',
    number,
    control,
    issuedAt,
    db.settings.business.rif,
    sale.customer.taxId ?? 'CF',
    sale.subtotalUsdCents,
    sale.taxUsdCents,
    sale.totalUsdCents,
  ].join('|')
  const codePayload = ['factura', number, control, issuedAt, sale.totalUsdCents, sale.customer.taxId ?? 'CF'].join('|')

  const doc: FiscalDoc = {
    id: newId('fdoc'),
    saleId: sale.id,
    kind: 'factura',
    number,
    controlNumber: control,
    issuedAt,
    verificationCode: verificationCode(codePayload),
    seal: demoSeal(sealPayload),
    baseUsdCents: sale.subtotalUsdCents,
    taxUsdCents: sale.taxUsdCents,
    totalUsdCents: sale.totalUsdCents,
    totalVesCents: usdToVes(sale.totalUsdCents, sale.rateVesPerUsd),
    rateVesPerUsd: sale.rateVesPerUsd,
    issuerName: db.settings.business.legalName,
    issuerRif: db.settings.business.rif,
    customerName: sale.customer.name,
    customerTaxId: sale.customer.taxId ?? '',
  }

  return {
    db: { ...db, settings: { ...db.settings, counters }, fiscalDocs: [...db.fiscalDocs, doc] },
    doc,
  }
}

// ---------------------------------------------------------------------------
// Notas de crédito y anulaciones (solo dentro del turno abierto)
// ---------------------------------------------------------------------------

export interface CreditNoteResult {
  db: Db
  sale: Sale
  doc: FiscalDoc
  event: OutboxEvent
}

export function buildCreditNote(
  db: Db,
  saleId: string,
  reason: string,
  now: Date = new Date(),
): CreditNoteResult {
  const cleanReason = reason.trim()
  if (cleanReason.length < 4) throw new Error('Indica el motivo de la nota de crédito.')
  const shift = requireOpenShift(db)
  const sale = db.sales.find((entry) => entry.id === saleId)
  if (!sale) throw new Error('Comprobante no encontrado.')
  if (sale.type !== 'factura') throw new Error('Solo las facturas fiscales generan nota de crédito.')
  if (sale.status !== 'pagado') throw new Error('El comprobante ya no está activo.')
  if (sale.shiftId !== shift.id) {
    throw new Error('Solo puedes emitir notas de crédito de ventas del turno abierto.')
  }
  const original = db.fiscalDocs.find((doc) => doc.id === sale.fiscalDocId)
  if (!original) throw new Error('No se encontró el documento fiscal original.')

  const iso = now.toISOString()
  const counters = { ...db.settings.counters }
  const number = creditNoteNumber(counters.creditNote)
  const control = controlNumber(db.settings.fiscal.seriesNota, counters.notaControl)
  counters.creditNote += 1
  counters.notaControl += 1

  const sealPayload = [
    'nota_credito',
    number,
    control,
    iso,
    db.settings.business.rif,
    sale.customer.taxId ?? 'CF',
    original.baseUsdCents,
    original.taxUsdCents,
    original.totalUsdCents,
    original.number,
  ].join('|')
  const codePayload = ['nota_credito', number, control, iso, original.totalUsdCents, original.customerTaxId].join('|')

  const doc: FiscalDoc = {
    id: newId('fdoc'),
    saleId: sale.id,
    kind: 'nota_credito',
    number,
    controlNumber: control,
    issuedAt: iso,
    verificationCode: verificationCode(codePayload),
    seal: demoSeal(sealPayload),
    baseUsdCents: original.baseUsdCents,
    taxUsdCents: original.taxUsdCents,
    totalUsdCents: original.totalUsdCents,
    totalVesCents: original.totalVesCents,
    rateVesPerUsd: original.rateVesPerUsd,
    issuerName: db.settings.business.legalName,
    issuerRif: db.settings.business.rif,
    customerName: original.customerName,
    customerTaxId: original.customerTaxId,
  }

  const info: CreditNoteInfo = {
    docId: doc.id,
    number,
    controlNumber: control,
    issuedAt: iso,
    reason: cleanReason,
    totalUsdCents: doc.totalUsdCents,
    totalVesCents: doc.totalVesCents,
  }

  let working: Db = {
    ...db,
    settings: { ...db.settings, counters },
    fiscalDocs: [...db.fiscalDocs, doc],
  }
  const queued = appendPendingEvent(working, doc, sale.id, iso)
  working = queued.db
  working = {
    ...working,
    sales: working.sales.map((entry) =>
      entry.id === sale.id ? { ...entry, status: 'nota_credito', creditNote: info } : entry,
    ),
  }
  const updatedSale = working.sales.find((entry) => entry.id === sale.id)!
  return { db: working, sale: updatedSale, doc, event: queued.event }
}

export function voidSale(
  db: Db,
  saleId: string,
  reason: string,
  now: Date = new Date(),
): { db: Db; sale: Sale } {
  const cleanReason = reason.trim()
  if (cleanReason.length < 4) throw new Error('Indica el motivo de la anulación.')
  const shift = requireOpenShift(db)
  const sale = db.sales.find((entry) => entry.id === saleId)
  if (!sale) throw new Error('Comprobante no encontrado.')
  if (sale.type !== 'recibo') throw new Error('Las facturas fiscales no se anulan: se corrigen con nota de crédito.')
  if (sale.status !== 'pagado') throw new Error('El comprobante ya no está activo.')
  if (sale.shiftId !== shift.id) throw new Error('Solo puedes anular recibos del turno abierto.')

  const updated: Sale = {
    ...sale,
    status: 'anulado',
    voidReason: cleanReason,
    voidedAt: now.toISOString(),
  }
  return {
    db: { ...db, sales: db.sales.map((entry) => (entry.id === saleId ? updated : entry)) },
    sale: updated,
  }
}

// ---------------------------------------------------------------------------
// Outbox fiscal (simulación)
// ---------------------------------------------------------------------------

export function transmitEvent(db: Db, eventId: string, now: Date = new Date()): Db {
  const event = db.outbox.find((entry) => entry.id === eventId)
  if (!event) throw new Error('Evento fiscal no encontrado.')
  if (event.status === 'acuse') return db
  if (!db.settings.fiscal.online) {
    throw new Error('La conexión está en contingencia. Los documentos seguirán encolados.')
  }
  const iso = now.toISOString()
  const ackAt = new Date(now.getTime() + 700).toISOString()
  const ackCode = `ACK-${demoSeal(`${event.id}|${iso}|${event.attempts + 1}`).slice(2, 10)}`
  return {
    ...db,
    settings: {
      ...db.settings,
      fiscal: { ...db.settings.fiscal, lastSyncAt: ackAt },
    },
    outbox: db.outbox.map((entry) =>
      entry.id === eventId
        ? {
            ...entry,
            status: 'acuse',
            attempts: entry.attempts + 1,
            sentAt: iso,
            ackAt,
            ackCode,
            lastError: null,
          }
        : entry,
    ),
  }
}

export function processOutbox(db: Db, now: Date = new Date(), ids?: string[]): Db {
  const pending = db.outbox.filter(
    (event) => event.status === 'pendiente' && (!ids || ids.includes(event.id)),
  )
  if (pending.length === 0) return db
  if (!db.settings.fiscal.online) {
    throw new Error('La conexión está en contingencia. Actívala para transmitir la cola.')
  }
  let working = db
  pending.forEach((event, index) => {
    working = transmitEvent(working, event.id, new Date(now.getTime() + index))
  })
  return working
}

/** Marca un evento como aceptado (usado por la semilla para días anteriores). */
export function markEventAcknowledged(db: Db, eventId: string, now: Date): Db {
  const iso = now.toISOString()
  const ackAt = new Date(now.getTime() + 700).toISOString()
  return {
    ...db,
    settings: { ...db.settings, fiscal: { ...db.settings.fiscal, lastSyncAt: ackAt } },
    outbox: db.outbox.map((event) =>
      event.id === eventId
        ? {
            ...event,
            status: 'acuse',
            attempts: 1,
            sentAt: iso,
            ackAt,
            ackCode: `ACK-${demoSeal(`${event.id}|${iso}|1`).slice(2, 10)}`,
          }
        : event,
    ),
  }
}

// ---------------------------------------------------------------------------
// Turnos y cuadre
// ---------------------------------------------------------------------------

export function countSalesInShift(db: Db, shiftId: string): number {
  return db.sales.filter((sale) => sale.shiftId === shiftId).length
}

/**
 * Esperado por método en moneda nativa:
 * fondo de apertura (solo efectivo) + pagos aplicados de ventas activas del turno.
 */
export function computeShiftExpected(db: Db, shiftId: string): MethodTotals {
  const expected = emptyMethodTotals()
  const shift = db.shifts.find((entry) => entry.id === shiftId)
  if (!shift) throw new Error('Turno no encontrado.')
  expected.efectivo_ves += shift.openingCashVesCents
  expected.efectivo_usd += shift.openingCashUsdCents
  for (const sale of db.sales) {
    if (sale.shiftId !== shiftId || sale.status !== 'pagado') continue
    for (const payment of sale.payments) expected[payment.method] += payment.appliedCents
  }
  return expected
}

export function openShift(
  db: Db,
  input: { openingCashVesCents: number; openingCashUsdCents: number },
  now: Date = new Date(),
  actor = 'Jonneider Almeida',
): { db: Db; shift: Shift } {
  if (db.shifts.some((shift) => shift.status === 'abierta')) {
    throw new Error('Ya existe una caja abierta. Ciérrala antes de abrir otra.')
  }
  const ves = Math.round(input.openingCashVesCents)
  const usd = Math.round(input.openingCashUsdCents)
  if (!Number.isFinite(ves) || !Number.isFinite(usd) || ves < 0 || usd < 0) {
    throw new Error('El fondo de apertura no puede ser negativo.')
  }
  const shift: Shift = {
    id: newId('shift'),
    code: `T-${String(db.shifts.length + 1).padStart(4, '0')}`,
    status: 'abierta',
    openedAt: now.toISOString(),
    openedBy: actor,
    openingCashVesCents: ves,
    openingCashUsdCents: usd,
    closedAt: null,
    closedBy: null,
    counted: null,
    expected: null,
    differences: null,
    notes: null,
  }
  return { db: { ...db, shifts: [...db.shifts, shift] }, shift }
}

export function computeDifferences(counted: MethodTotals, expected: MethodTotals): MethodTotals {
  const result = emptyMethodTotals()
  for (const method of Object.keys(result) as PaymentMethod[]) {
    result[method] = Math.round(counted[method]) - expected[method]
  }
  return result
}

export function closeShift(
  db: Db,
  shiftId: string,
  countedInput: MethodTotals,
  notes: string,
  now: Date = new Date(),
  actor = 'Jonneider Almeida',
): { db: Db; shift: Shift } {
  const shift = db.shifts.find((entry) => entry.id === shiftId)
  if (!shift) throw new Error('Turno no encontrado.')
  if (shift.status !== 'abierta') throw new Error('El turno ya está cerrado.')

  const counted = emptyMethodTotals()
  for (const method of Object.keys(counted) as PaymentMethod[]) {
    const value = Math.round(countedInput[method] ?? 0)
    if (!Number.isFinite(value) || value < 0) throw new Error('Los montos contados no pueden ser negativos.')
    counted[method] = value
  }
  const expected = computeShiftExpected(db, shiftId)
  const differences = computeDifferences(counted, expected)
  const hasDifference = Object.values(differences).some((value) => value !== 0)
  const cleanNotes = notes.trim()
  if (hasDifference && cleanNotes.length < 4) {
    throw new Error('Hay diferencias en el cuadre: agrega una observación para poder cerrar la caja.')
  }

  const updated: Shift = {
    ...shift,
    status: 'cerrada',
    closedAt: now.toISOString(),
    closedBy: actor,
    counted,
    expected,
    differences,
    notes: cleanNotes || null,
  }
  return { db: { ...db, shifts: db.shifts.map((entry) => (entry.id === shiftId ? updated : entry)) }, shift: updated }
}

export function currentShift(db: Db): Shift | null {
  return db.shifts.find((shift) => shift.status === 'abierta') ?? null
}

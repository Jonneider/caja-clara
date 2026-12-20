import { describe, expect, it } from 'vitest'
import {
  buildCreditNote,
  buildSale,
  closeShift,
  computePaymentSummary,
  computeShiftExpected,
  currentShift,
  emptyMethodTotals,
  processOutbox,
  quoteFor,
  voidSale,
} from './charging'
import { fromUsdCents } from './money'
import { DB_VERSION, seedDatabase } from './seed'
import type { Db } from './types'

function freshDb(now = new Date('2026-12-18T15:00:00')): Db {
  const db = seedDatabase(now)
  return db
}

const NOW = new Date('2026-12-18T15:00:00')

describe('seed', () => {
  it('genera un historial coherente con un solo turno abierto', () => {
    const db = freshDb()
    const open = db.shifts.filter((shift) => shift.status === 'abierta')
    expect(open).toHaveLength(1)
    expect(db.shifts.length).toBe(7)
    expect(db.products).toHaveLength(16)
    expect(db.customers).toHaveLength(6)
    expect(db.version).toBe(DB_VERSION)

    const todaySales = db.sales.filter((sale) => sale.shiftId === open[0]!.id)
    expect(todaySales).toHaveLength(12)
    expect(todaySales.filter((sale) => sale.status === 'pagado')).toHaveLength(10)
    expect(todaySales.filter((sale) => sale.status === 'nota_credito')).toHaveLength(1)
    expect(todaySales.filter((sale) => sale.status === 'anulado')).toHaveLength(1)
  })

  it('deja exactamente una factura con evento fiscal pendiente', () => {
    const db = freshDb()
    const pending = db.outbox.filter((event) => event.status === 'pendiente')
    expect(pending).toHaveLength(1)
    expect(pending[0]!.kind).toBe('factura')
    expect(db.fiscalDocs.length).toBeGreaterThanOrEqual(6)
    expect(db.fiscalDocs.some((doc) => doc.kind === 'nota_credito')).toBe(true)
  })

  it('cuadra cada pago con el total de su venta', () => {
    const db = freshDb()
    for (const sale of db.sales) {
      const applied = sale.payments.reduce((sum, payment) => sum + payment.appliedUsdCents, 0)
      expect(applied).toBe(sale.totalUsdCents)
    }
  })
})

describe('buildSale', () => {
  it('emite un recibo interno con numeración y pagos divididos', () => {
    const db = freshDb()
    const item = [{ productId: 'prd-latte', quantity: 2 }]
    const total = quoteFor(db, item)!.totalUsdCents
    const next = buildSale(
      db,
      {
        items: item,
        customerId: null,
        type: 'recibo',
        payments: [{ method: 'efectivo_usd', amountCents: 2000, meta: {} }],
      },
      NOW,
    )
    expect(next.sale.number).toBe('REC-000147')
    expect(next.sale.totalUsdCents).toBe(total)
    expect(next.sale.customer.name).toBe('Consumidor final')
    expect(next.sale.payments[0]!.changeCents).toBe(2000 - total)
    expect(next.doc).toBeNull()
    expect(next.event).toBeNull()
  })

  it('emite factura fiscal sandbox con número, control, sello y evento pendiente', () => {
    const db = freshDb()
    const before = db.settings.counters
    const next = buildSale(
      db,
      {
        items: [{ productId: 'prd-cafe-molido', quantity: 2 }],
        customerId: 'cli-aurora',
        type: 'factura',
        payments: [{ method: 'zelle', amountCents: 1440, meta: { confirmacion: 'ZL999' } }],
      },
      NOW,
    )
    expect(next.sale.number).toBe('FACT-000054')
    expect(next.doc?.number).toBe(next.sale.number)
    expect(next.doc?.controlNumber).toBe('00-000137')
    expect(next.doc?.seal).toMatch(/^S-[0-9A-F]{16}$/)
    expect(next.doc?.verificationCode).toHaveLength(8)
    expect(next.event?.status).toBe('pendiente')
    expect(next.db.settings.counters.invoice).toBe(before.invoice + 1)
    expect(next.db.settings.counters.facturaControl).toBe(before.facturaControl + 1)
    expect(next.db.settings.counters.receipt).toBe(before.receipt)
    const tax = next.sale.items[0]!
    expect(tax.lineBaseUsdCents + tax.lineTaxUsdCents).toBe(tax.lineTotalUsdCents)
  })

  it('exige cliente con RIF o cédula para factura fiscal', () => {
    const db = freshDb()
    expect(() =>
      buildSale(
        db,
        {
          items: [{ productId: 'prd-latte', quantity: 1 }],
          customerId: null,
          type: 'factura',
          payments: [{ method: 'zelle', amountCents: 320, meta: { confirmacion: 'ZL1' } }],
        },
        NOW,
      ),
    ).toThrow(/cliente con RIF o cédula/i)
  })

  it('exige datos de referencia en pagos electrónicos', () => {
    const db = freshDb()
    expect(() =>
      buildSale(
        db,
        {
          items: [{ productId: 'prd-latte', quantity: 1 }],
          customerId: null,
          type: 'recibo',
          payments: [{ method: 'pago_movil', amountCents: 13600, meta: { banco: 'Banesco' } }],
        },
        NOW,
      ),
    ).toThrow(/Teléfono emisor/)
  })

  it('exige que los pagos cubran el total', () => {
    const db = freshDb()
    expect(() =>
      buildSale(
        db,
        {
          items: [{ productId: 'prd-latte', quantity: 1 }],
          customerId: null,
          type: 'recibo',
          payments: [{ method: 'zelle', amountCents: 100, meta: { confirmacion: 'ZL1' } }],
        },
        NOW,
      ),
    ).toThrow(/no cubren el total/i)
  })
})

describe('turnos, notas de crédito y outbox', () => {
  it('calcula el esperado del turno abierto incluyendo fondo y pagos aplicados', () => {
    const db = freshDb()
    const shift = currentShift(db)!
    const expected = computeShiftExpected(db, shift.id)
    expect(expected.efectivo_ves).toBeGreaterThan(shift.openingCashVesCents)
    expect(expected.efectivo_usd).toBeGreaterThan(shift.openingCashUsdCents)
    expect(expected.zelle).toBeGreaterThan(0)
    expect(expected.usdt).toBeGreaterThan(0)
  })

  it('emite nota de crédito y revierte la venta del turno', () => {
    const db = freshDb()
    const shift = currentShift(db)!
    const sale = db.sales.find(
      (entry) => entry.shiftId === shift.id && entry.type === 'factura' && entry.status === 'pagado',
    )!
    const before = computeShiftExpected(db, shift.id)
    const result = buildCreditNote(db, sale.id, 'Devolución parcial acordada con el cliente', NOW)
    expect(result.sale.status).toBe('nota_credito')
    expect(result.doc.kind).toBe('nota_credito')
    expect(result.doc.number).toBe('NC-000002')
    expect(result.doc.controlNumber).toBe('01-000002')
    expect(result.event.status).toBe('pendiente')
    const after = computeShiftExpected(result.db, shift.id)
    for (const method of Object.keys(after) as Array<keyof typeof after>) {
      expect(after[method]).toBeLessThanOrEqual(before[method])
    }
  })

  it('no permite anular una factura fiscal', () => {
    const db = freshDb()
    const fiscal = db.sales.find((sale) => sale.type === 'factura' && sale.status === 'pagado')!
    expect(() => voidSale(db, fiscal.id, 'Motivo de prueba', NOW)).toThrow(/nota de crédito/i)
  })

  it('anula un recibo del turno abierto y lo excluye del esperado', () => {
    const db = freshDb()
    const shift = currentShift(db)!
    const sale = db.sales.find(
      (entry) => entry.shiftId === shift.id && entry.type === 'recibo' && entry.status === 'pagado',
    )!
    const before = computeShiftExpected(db, shift.id)
    const result = voidSale(db, sale.id, 'Cobro duplicado', NOW)
    expect(result.sale.status).toBe('anulado')
    const after = computeShiftExpected(result.db, shift.id)
    expect(after).not.toEqual(before)
  })

  it('procesa la cola pendiente y genera acuse', () => {
    const db = freshDb()
    const pending = db.outbox.find((event) => event.status === 'pendiente')!
    const processed = processOutbox(db, NOW)
    const event = processed.outbox.find((entry) => entry.id === pending.id)!
    expect(event.status).toBe('acuse')
    expect(event.attempts).toBe(1)
    expect(event.ackCode).toMatch(/^ACK-[0-9A-F]{8}$/)
    expect(processed.settings.fiscal.lastSyncAt).not.toBeNull()
  })

  it('mantiene la cola en contingencia si la conexión está desactivada', () => {
    const db = freshDb()
    const offline: Db = { ...db, settings: { ...db.settings, fiscal: { ...db.settings.fiscal, online: false } } }
    expect(() => processOutbox(offline, NOW)).toThrow(/contingencia/i)
  })

  it('cierra la caja exigiendo observación cuando hay diferencias', () => {
    const db = freshDb()
    const shift = currentShift(db)!
    const expected = computeShiftExpected(db, shift.id)
    const counted = { ...expected, efectivo_ves: expected.efectivo_ves - 1000 }
    expect(() => closeShift(db, shift.id, counted, '', NOW)).toThrow(/observación/i)
    const closed = closeShift(db, shift.id, counted, 'Faltante de Bs 10,00 en efectivo', NOW)
    expect(closed.shift.status).toBe('cerrada')
    expect(closed.shift.differences?.efectivo_ves).toBe(-1000)
    expect(currentShift(closed.db)).toBeNull()
  })

  it('cierra sin observación cuando el cuadre es exacto', () => {
    const db = freshDb()
    const shift = currentShift(db)!
    const counted = computeShiftExpected(db, shift.id)
    const closed = closeShift(db, shift.id, counted, '', NOW)
    expect(closed.shift.differences).toEqual(emptyMethodTotals())
    expect(closed.shift.notes).toBeNull()
  })
})

describe('pago con efectivo y restante', () => {
  it('permite completar el restante exacto en VES sin diferencias', () => {
    const total = 4140
    const rate = 42.5
    const first = 80000
    const firstUsd = computePaymentSummary(total, rate, [{ method: 'pago_movil', amountCents: first, meta: {} }]).appliedUsdCents
    const second = 2000
    const restUsd = total - firstUsd - second
    const restVes = fromUsdCents(restUsd, 'VES', rate)
    const summary = computePaymentSummary(total, rate, [
      { method: 'pago_movil', amountCents: first, meta: {} },
      { method: 'zelle', amountCents: second, meta: {} },
      { method: 'efectivo_ves', amountCents: restVes, meta: {} },
    ])
    expect(summary.complete).toBe(true)
    expect(summary.appliedUsdCents).toBe(total)
  })
})

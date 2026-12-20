import {
  buildCreditNote,
  buildSale,
  closeShift,
  computeShiftExpected,
  markEventAcknowledged,
  openShift,
  quoteFor,
  voidSale,
  type PaymentDraft,
} from './charging'
import { fromUsdCents } from './money'
import { METHOD_MAP } from './payments'
import type { Customer, Db, PaymentMethod, Product, Sale } from './types'

export const DB_VERSION = 1
export const DB_STORAGE_KEY = 'cajaclara:db:v1'
export const SESSION_STORAGE_KEY = 'cajaclara:session:v1'
export const DEMO_EMAIL = 'demo@cajaclara.app'
export const DEMO_PASSWORD = 'demo1234'
export const DEMO_USER_NAME = 'Jonneider Almeida'

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function atTime(day: Date, hours: number, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes, 0, 0)
}

function makeProducts(base: Date): Product[] {
  const stamp = base.toISOString()
  const entries: Array<
    Pick<Product, 'id' | 'sku' | 'name' | 'category' | 'priceUsdCents' | 'taxRateBps' | 'taxTreatment' | 'icon' | 'color'>
  > = [
    { id: 'prd-latte', sku: 'CAF-001', name: 'Café latte', category: 'Café', priceUsdCents: 320, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'coffee', color: 'amber' },
    { id: 'prd-capuchino', sku: 'CAF-002', name: 'Capuchino', category: 'Café', priceUsdCents: 300, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'coffee', color: 'amber' },
    { id: 'prd-espresso', sku: 'CAF-003', name: 'Espresso doble', category: 'Café', priceUsdCents: 220, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'coffee', color: 'amber' },
    { id: 'prd-cafe-molido', sku: 'TIE-001', name: 'Café en grano 250 g', category: 'Tienda', priceUsdCents: 720, taxRateBps: 800, taxTreatment: 'gravado', icon: 'package', color: 'orange' },
    { id: 'prd-croissant', sku: 'PAN-001', name: 'Croissant de mantequilla', category: 'Panadería', priceUsdCents: 240, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'croissant', color: 'orange' },
    { id: 'prd-pan-jamon', sku: 'PAN-002', name: 'Pan de jamón (porción)', category: 'Panadería', priceUsdCents: 380, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'sandwich', color: 'orange' },
    { id: 'prd-torta', sku: 'REP-001', name: 'Torta de zanahoria', category: 'Repostería', priceUsdCents: 350, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'cake', color: 'rose' },
    { id: 'prd-brownie', sku: 'REP-002', name: 'Brownie', category: 'Repostería', priceUsdCents: 280, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'cookie', color: 'rose' },
    { id: 'prd-galleta', sku: 'REP-003', name: 'Galleta de avena', category: 'Repostería', priceUsdCents: 120, taxRateBps: 0, taxTreatment: 'exento', icon: 'cookie', color: 'rose' },
    { id: 'prd-helado', sku: 'REP-004', name: 'Helado artesanal', category: 'Repostería', priceUsdCents: 290, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'icecream', color: 'rose' },
    { id: 'prd-sandwich', sku: 'COM-001', name: 'Sándwich de pollo', category: 'Comida', priceUsdCents: 550, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'sandwich', color: 'emerald' },
    { id: 'prd-ensalada', sku: 'COM-002', name: 'Ensalada César', category: 'Comida', priceUsdCents: 620, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'salad', color: 'emerald' },
    { id: 'prd-sopa', sku: 'COM-003', name: 'Sopa del día', category: 'Comida', priceUsdCents: 480, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'soup', color: 'emerald' },
    { id: 'prd-jugo', sku: 'BEB-001', name: 'Jugo natural', category: 'Bebidas', priceUsdCents: 280, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'cup', color: 'sky' },
    { id: 'prd-agua', sku: 'BEB-002', name: 'Agua mineral', category: 'Bebidas', priceUsdCents: 150, taxRateBps: 0, taxTreatment: 'exento', icon: 'water', color: 'sky' },
    { id: 'prd-chocolate', sku: 'BEB-003', name: 'Chocolate caliente', category: 'Bebidas', priceUsdCents: 340, taxRateBps: 1600, taxTreatment: 'gravado', icon: 'cup', color: 'sky' },
  ]
  return entries.map((entry) => ({
    ...entry,
    active: true,
    createdAt: stamp,
    updatedAt: stamp,
  }))
}

function makeCustomers(base: Date): Customer[] {
  const stamp = base.toISOString()
  const entries: Array<Pick<Customer, 'id' | 'name' | 'taxId' | 'email' | 'phone' | 'address' | 'city'>> = [
    { id: 'cli-aurora', name: 'Estudio Aurora C.A.', taxId: 'J-40112233-4', email: 'compras@aurora.ejemplo.com', phone: '+58 212 555-1201', address: 'Torre Delta, piso 6, Chacao', city: 'Caracas' },
    { id: 'cli-technorte', name: 'TechNorte S.A.', taxId: 'J-41223344-5', email: 'finanzas@technorte.ejemplo.com', phone: '+58 261 555-8810', address: 'Calle 77 con Av. 5, local 4', city: 'Maracaibo' },
    { id: 'cli-semilla', name: 'Fundación Semilla', taxId: 'J-29887766-0', email: 'proyectos@semilla.ejemplo.org', phone: '+58 241 555-4477', address: 'Av. Bolívar Norte, galpón 12', city: 'Valencia' },
    { id: 'cli-sanrafael', name: 'Clínica San Rafael', taxId: 'J-40556677-8', email: 'gerencia@sanrafael.ejemplo.com', phone: '+58 251 555-9020', address: 'Carrera 19, entre calles 8 y 9', city: 'Barquisimeto' },
    { id: 'cli-merida', name: 'Transporte Los Andes C.A.', taxId: 'J-30998877-1', email: 'admin@losandes.ejemplo.com', phone: '+58 274 555-3302', address: 'Av. Las Américas, edificio Centro', city: 'Mérida' },
    { id: 'cli-laura', name: 'Laura Medina', taxId: 'V-18765432-6', email: 'laura.medina@ejemplo.com', phone: '+58 414 555-7711', address: 'Res. Los Olivos, torre B, apto 3C', city: 'Guatire' },
  ]
  return entries.map((entry) => ({ ...entry, createdAt: stamp, updatedAt: stamp }))
}

function phoneFor(n: number): string {
  return `0414${String(1000000 + (n % 8999999)).padStart(7, '0')}`
}

function metaFor(method: PaymentMethod, n: number): Record<string, string> {
  switch (method) {
    case 'pago_movil':
      return { banco: 'Banesco', telefono: phoneFor(n * 7 + 3), referencia: String(480120 + n) }
    case 'punto':
      return { banco: 'Mercantil', lote: '0001', referencia: String(884200 + n) }
    case 'transferencia':
      return { banco: 'Banco de Venezuela', referencia: `TRF${String(7100200 + n)}` }
    case 'zelle':
      return { confirmacion: `ZL${String(520400 + n)}`, titular: n % 2 === 0 ? 'A. Peterson' : 'M. Rodríguez' }
    case 'usdt':
      return { red: 'TRC20', txid: `a1f4c9e27b60d3${String(100000 + n).slice(-6)}` }
    default:
      return {}
  }
}

interface SaleSpec {
  items: Array<{ productId: string; quantity: number }>
  type: 'recibo' | 'factura'
  customerId: string | null
  payments: (totalUsdCents: number, rate: number, n: number) => PaymentDraft[]
}

export function seedDatabase(now: Date = new Date()): Db {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const base = addDays(today, -45)

  let db: Db = {
    version: DB_VERSION,
    products: makeProducts(base),
    customers: makeCustomers(base),
    sales: [],
    shifts: [],
    fiscalDocs: [],
    outbox: [],
    settings: {
      rateVesPerUsd: 42.5,
      business: {
        tradeName: 'Café Aurora',
        legalName: 'Café Aurora, C.A.',
        rif: 'J-40123456-7',
        address: 'Av. Intercomunal de Guatire, Local 4, Miranda',
        city: 'Guatire',
        phone: '+58 212 555-0142',
        email: 'hola@cafeaurora.ejemplo.com',
      },
      fiscal: {
        provider: 'Sandbox local (simulado)',
        environment: 'sandbox',
        online: true,
        lastSyncAt: null,
        seriesFactura: '00',
        seriesNota: '01',
      },
      counters: {
        receipt: 118,
        invoice: 38,
        facturaControl: 121,
        creditNote: 1,
        notaControl: 1,
      },
    },
  }

  // -------------------------------------------------------------------------
  // Días anteriores: turnos cerrados con historial para el panel y el cuadre
  // -------------------------------------------------------------------------
  const pastPattern: SaleSpec[] = [
    {
      items: [{ productId: 'prd-latte', quantity: 2 }, { productId: 'prd-croissant', quantity: 2 }],
      type: 'recibo',
      customerId: null,
      payments: (total, rate) => [{ method: 'efectivo_ves', amountCents: Math.ceil((total * rate) / 10000) * 10000, meta: {} }],
    },
    {
      items: [{ productId: 'prd-sandwich', quantity: 2 }, { productId: 'prd-jugo', quantity: 2 }],
      type: 'factura',
      customerId: 'cli-aurora',
      payments: (total, rate, n) => [{ method: 'pago_movil', amountCents: fromUsdCents(total, 'VES', rate), meta: metaFor('pago_movil', n) }],
    },
    {
      items: [{ productId: 'prd-capuchino', quantity: 2 }, { productId: 'prd-torta', quantity: 1 }],
      type: 'recibo',
      customerId: 'cli-laura',
      payments: (total, rate, n) => [{ method: 'punto', amountCents: fromUsdCents(total, 'VES', rate), meta: metaFor('punto', n) }],
    },
    {
      items: [{ productId: 'prd-ensalada', quantity: 1 }, { productId: 'prd-agua', quantity: 1 }, { productId: 'prd-brownie', quantity: 1 }],
      type: 'recibo',
      customerId: null,
      payments: (total, _rate, _n) => [{ method: 'efectivo_usd', amountCents: Math.ceil(total / 500) * 500, meta: {} }],
    },
    {
      items: [{ productId: 'prd-cafe-molido', quantity: 1 }, { productId: 'prd-latte', quantity: 1 }],
      type: 'factura',
      customerId: 'cli-technorte',
      payments: (total, rate, n) => [{ method: 'transferencia', amountCents: fromUsdCents(total, 'VES', rate), meta: metaFor('transferencia', n) }],
    },
    {
      items: [{ productId: 'prd-chocolate', quantity: 2 }, { productId: 'prd-croissant', quantity: 2 }],
      type: 'recibo',
      customerId: null,
      payments: (total, _rate, n) => [{ method: 'zelle', amountCents: total, meta: metaFor('zelle', n) }],
    },
    {
      items: [{ productId: 'prd-latte', quantity: 4 }, { productId: 'prd-sandwich', quantity: 3 }, { productId: 'prd-agua', quantity: 3 }],
      type: 'factura',
      customerId: 'cli-sanrafael',
      payments: (total, _rate, n) => [{ method: 'usdt', amountCents: total, meta: metaFor('usdt', n) }],
    },
    {
      items: [{ productId: 'prd-sopa', quantity: 2 }, { productId: 'prd-pan-jamon', quantity: 1 }],
      type: 'recibo',
      customerId: null,
      payments: (total, rate, _n) => [{ method: 'efectivo_ves', amountCents: Math.ceil((total * rate) / 10000) * 10000, meta: {} }],
    },
  ]

  const pastMethods: PaymentMethod[] = ['efectivo_ves', 'pago_movil', 'punto', 'efectivo_usd', 'transferencia', 'zelle', 'usdt']
  const fiscalCustomerIds = ['cli-aurora', 'cli-technorte', 'cli-semilla', 'cli-sanrafael', 'cli-merida']
  const salesPerDay = [5, 6, 4, 7, 5, 6]

  salesPerDay.forEach((count, dayIndex) => {
    const dayOffset = 6 - dayIndex
    const day = addDays(today, -dayOffset)
    const opened = openShift(
      db,
      { openingCashVesCents: 250000, openingCashUsdCents: 2000 },
      atTime(day, 8, 30),
    )
    db = opened.db
    const shiftId = opened.shift.id
    const times = [550, 640, 725, 805, 915, 1010, 1090]
    const methodsForDay = dayOffset === 3 || dayOffset === 5 ? pastMethods : [...pastMethods.slice(0, 6)]

    for (let index = 0; index < count; index += 1) {
      const pattern = pastPattern[(dayIndex * 3 + index) % pastPattern.length]!
      const isFactura = (dayIndex + index) % 3 === 0
      const customerId = isFactura
        ? fiscalCustomerIds[(dayIndex + index) % fiscalCustomerIds.length]!
        : index % 2 === 0
          ? pattern.customerId
          : null
      const method = methodsForDay[(dayIndex * 2 + index) % methodsForDay.length]!
      const saleAt = atTime(day, 0, times[index]!)
      const quote = quoteFor(db, pattern.items)!
      let amountCents: number
      if (method === 'efectivo_ves') {
        amountCents = Math.ceil((quote.totalUsdCents * db.settings.rateVesPerUsd) / 10000) * 10000
      } else if (method === 'efectivo_usd') {
        amountCents = Math.ceil(quote.totalUsdCents / 500) * 500
      } else {
        amountCents = fromUsdCents(quote.totalUsdCents, METHOD_MAP[method].currency, db.settings.rateVesPerUsd)
      }

      const built = buildSale(
        db,
        {
          items: pattern.items,
          customerId,
          type: isFactura ? 'factura' : 'recibo',
          payments: [{ method, amountCents, meta: metaFor(method, dayIndex * 11 + index) }],
        },
        saleAt,
      )
      db = built.db
      if (built.event) {
        db = markEventAcknowledged(db, built.event.id, new Date(saleAt.getTime() + 2500))
      }
    }

    const expected = computeShiftExpected(db, shiftId)
    const counted = { ...expected }
    let notes = ''
    if (dayOffset === 3) {
      counted.efectivo_ves = Math.max(0, expected.efectivo_ves - 1500)
      notes = 'Faltante de Bs 15,00 en efectivo tras el conteo.'
    }
    if (dayOffset === 5) {
      counted.efectivo_usd = expected.efectivo_usd + 100
      notes = 'Sobrante de $1,00 al contar el efectivo.'
    }
    const closed = closeShift(db, shiftId, counted, notes, atTime(day, 20, 0))
    db = closed.db
  })

  // -------------------------------------------------------------------------
  // Hoy: turno abierto con 12 comprobantes (10 activos, 1 con nota de crédito
  // y 1 recibo anulado). Una factura queda con su evento fiscal pendiente.
  // -------------------------------------------------------------------------
  const elapsedMinutes = Math.max(0, (now.getTime() - today.getTime()) / 60000 - 4)
  const gapMinutes = Math.min(42, elapsedMinutes / 13)
  const firstSaleMs = now.getTime() - 12 * gapMinutes * 60000
  const openedAt = new Date(
    Math.min(now.getTime(), Math.max(today.getTime(), firstSaleMs - 12 * 60000)),
  )
  const openedToday = openShift(
    db,
    { openingCashVesCents: 200000, openingCashUsdCents: 2000 },
    openedAt,
  )
  db = openedToday.db
  const todayShiftId = openedToday.shift.id

  const pm = (amountCents: number, n: number): PaymentDraft => ({ method: 'pago_movil', amountCents, meta: metaFor('pago_movil', n) })
  const punto = (amountCents: number, n: number): PaymentDraft => ({ method: 'punto', amountCents, meta: metaFor('punto', n) })
  const transfer = (amountCents: number, n: number): PaymentDraft => ({ method: 'transferencia', amountCents, meta: metaFor('transferencia', n) })
  const zelle = (amountCents: number, n: number): PaymentDraft => ({ method: 'zelle', amountCents, meta: metaFor('zelle', n) })
  const usdt = (amountCents: number, n: number): PaymentDraft => ({ method: 'usdt', amountCents, meta: metaFor('usdt', n) })
  const cashUsd = (amountCents: number): PaymentDraft => ({ method: 'efectivo_usd', amountCents, meta: {} })
  const cashVes = (amountCents: number): PaymentDraft => ({ method: 'efectivo_ves', amountCents, meta: {} })
  const restVes = (total: number, rate: number, paidUsd: number): number => fromUsdCents(total - paidUsd, 'VES', rate)

  const todaySpecs: SaleSpec[] = [
    {
      items: [{ productId: 'prd-latte', quantity: 2 }, { productId: 'prd-croissant', quantity: 2 }],
      type: 'recibo',
      customerId: null,
      payments: () => [cashUsd(2000)],
    },
    {
      items: [{ productId: 'prd-latte', quantity: 1 }, { productId: 'prd-brownie', quantity: 1 }, { productId: 'prd-agua', quantity: 1 }],
      type: 'recibo',
      customerId: 'cli-laura',
      payments: (total, rate, n) => [pm(fromUsdCents(total, 'VES', rate), n)],
    },
    {
      items: [{ productId: 'prd-capuchino', quantity: 6 }, { productId: 'prd-sandwich', quantity: 4 }, { productId: 'prd-agua', quantity: 2 }],
      type: 'factura',
      customerId: 'cli-aurora',
      payments: (total, rate, n) => [zelle(2000, n), punto(restVes(total, rate, 2000), n + 1)],
    },
    {
      items: [{ productId: 'prd-espresso', quantity: 2 }, { productId: 'prd-galleta', quantity: 2 }],
      type: 'recibo',
      customerId: null,
      payments: () => [cashVes(35000)],
    },
    {
      items: [{ productId: 'prd-ensalada', quantity: 3 }, { productId: 'prd-jugo', quantity: 3 }, { productId: 'prd-cafe-molido', quantity: 2 }],
      type: 'factura',
      customerId: 'cli-technorte',
      payments: (total, rate, n) => {
        const pmUsd = Math.round(80000 / rate)
        return [pm(80000, n), zelle(2000, n + 1), cashVes(restVes(total, rate, pmUsd + 2000))]
      },
    },
    {
      items: [{ productId: 'prd-sopa', quantity: 1 }, { productId: 'prd-jugo', quantity: 1 }, { productId: 'prd-brownie', quantity: 1 }],
      type: 'recibo',
      customerId: null,
      payments: (total, _rate, n) => [usdt(total, n)],
    },
    {
      items: [{ productId: 'prd-latte', quantity: 8 }, { productId: 'prd-croissant', quantity: 6 }, { productId: 'prd-jugo', quantity: 4 }],
      type: 'factura',
      customerId: 'cli-sanrafael',
      payments: (total, rate, n) => [transfer(fromUsdCents(total, 'VES', rate), n)],
    },
    {
      items: [{ productId: 'prd-capuchino', quantity: 2 }, { productId: 'prd-torta', quantity: 2 }],
      type: 'recibo',
      customerId: null,
      payments: () => [cashUsd(1500)],
    },
    {
      items: [{ productId: 'prd-sandwich', quantity: 4 }, { productId: 'prd-agua', quantity: 4 }, { productId: 'prd-brownie', quantity: 2 }],
      type: 'factura',
      customerId: 'cli-semilla',
      payments: (total, rate, n) => [zelle(2000, n), punto(restVes(total, rate, 2000), n + 1)],
    },
    {
      items: [{ productId: 'prd-cafe-molido', quantity: 3 }],
      type: 'recibo',
      customerId: 'cli-laura',
      payments: (total, rate, n) => [punto(fromUsdCents(total, 'VES', rate), n)],
    },
    {
      items: [{ productId: 'prd-capuchino', quantity: 2 }, { productId: 'prd-brownie', quantity: 2 }],
      type: 'factura',
      customerId: 'cli-aurora',
      payments: (total, rate, n) => [pm(fromUsdCents(total, 'VES', rate), n)],
    },
    {
      items: [{ productId: 'prd-agua', quantity: 1 }, { productId: 'prd-galleta', quantity: 1 }],
      type: 'recibo',
      customerId: null,
      payments: (total, rate) => [cashVes(fromUsdCents(total, 'VES', rate))],
    },
  ]

  const todaySaleIds: string[] = []
  todaySpecs.forEach((spec, index) => {
    const saleAt = new Date(firstSaleMs + index * gapMinutes * 60000)
    const built = buildSale(
      db,
      {
        items: spec.items,
        customerId: spec.customerId,
        type: spec.type,
        payments: spec.payments(quoteFor(db, spec.items)!.totalUsdCents, db.settings.rateVesPerUsd, 500 + index),
      },
      saleAt,
    )
    db = built.db
    todaySaleIds.push(built.sale.id)

    if (index === 10) {
      const extraAt = new Date(Math.min(now.getTime(), saleAt.getTime() + 15000))
      db = buildCreditNote(db, built.sale.id, 'Error en los datos del receptor.', extraAt).db
    }
    if (index === 11) {
      const extraAt = new Date(Math.min(now.getTime(), saleAt.getTime() + 15000))
      db = voidSale(db, built.sale.id, 'Cobro duplicado (prueba de anulación).', extraAt).db
    }
  })

  // Todos los eventos de hoy quedan con acuse, salvo la factura de Fundación Semilla (índice 8).
  const pendingSaleId = todaySaleIds[8]
  const eventsToAcknowledge = db.outbox.filter(
    (event) => event.status === 'pendiente' && !(event.saleId === pendingSaleId && event.kind === 'factura'),
  )
  for (const event of eventsToAcknowledge) {
    const created = new Date(event.createdAt)
    db = markEventAcknowledged(db, event.id, new Date(created.getTime() + 2000))
  }

  // Asegurar que el turno de hoy siga siendo el único abierto.
  db = {
    ...db,
    shifts: db.shifts.map((shift) =>
      shift.id === todayShiftId ? { ...shift, status: 'abierta', closedAt: null, counted: null, expected: null, differences: null, notes: null } : shift,
    ),
  }

  return db
}

export function activeSalesToday(db: Db, now: Date = new Date()): Sale[] {
  const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  return db.sales.filter((sale) => {
    const date = new Date(sale.createdAt)
    return sale.status === 'pagado' && `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` === key
  })
}

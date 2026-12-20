export type PaymentMethod =
  | 'efectivo_ves'
  | 'efectivo_usd'
  | 'pago_movil'
  | 'transferencia'
  | 'punto'
  | 'zelle'
  | 'usdt'

export type Currency = 'USD' | 'VES'

export type TaxTreatment = 'gravado' | 'exento' | 'exonerado'

export type ProductColor = 'blue' | 'amber' | 'rose' | 'emerald' | 'violet' | 'sky' | 'orange' | 'slate'

export type ProductIconName =
  | 'coffee'
  | 'cup'
  | 'croissant'
  | 'cookie'
  | 'cake'
  | 'sandwich'
  | 'salad'
  | 'soup'
  | 'water'
  | 'icecream'
  | 'package'

export interface Product {
  id: string
  sku: string
  name: string
  category: string
  priceUsdCents: number
  /** Puntos base: 1600 = 16 %, 800 = 8 %, 0 = exento/exonerado. */
  taxRateBps: number
  taxTreatment: TaxTreatment
  icon: ProductIconName
  color: ProductColor
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductInput {
  sku: string
  name: string
  category: string
  priceUsdCents: number
  taxRateBps: number
  taxTreatment: TaxTreatment
  icon: ProductIconName
  color: ProductColor
  active: boolean
}

export interface Customer {
  id: string
  name: string
  taxId: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  createdAt: string
  updatedAt: string
}

export interface CustomerInput {
  name: string
  taxId: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
}

export interface PaymentInput {
  method: PaymentMethod
  amountCents: number
  meta: Record<string, string>
}

export interface Payment {
  id: string
  method: PaymentMethod
  currency: Currency
  tenderedCents: number
  appliedUsdCents: number
  appliedCents: number
  changeCents: number
  meta: Record<string, string>
}

export interface SaleItem {
  productId: string | null
  sku: string
  name: string
  quantity: number
  unitPriceUsdCents: number
  taxRateBps: number
  taxTreatment: TaxTreatment
  lineTotalUsdCents: number
  lineBaseUsdCents: number
  lineTaxUsdCents: number
}

export type SaleType = 'recibo' | 'factura'
export type SaleStatus = 'pagado' | 'anulado' | 'nota_credito'

export interface CustomerSnapshot {
  id: string | null
  name: string
  taxId: string | null
  address: string | null
  city: string | null
}

export interface CreditNoteInfo {
  docId: string
  number: string
  controlNumber: string
  issuedAt: string
  reason: string
  totalUsdCents: number
  totalVesCents: number
}

export interface Sale {
  id: string
  number: string
  type: SaleType
  status: SaleStatus
  customer: CustomerSnapshot
  items: SaleItem[]
  subtotalUsdCents: number
  taxUsdCents: number
  totalUsdCents: number
  totalVesCents: number
  rateVesPerUsd: number
  payments: Payment[]
  shiftId: string
  fiscalDocId: string | null
  creditNote: CreditNoteInfo | null
  voidReason: string | null
  voidedAt: string | null
  note: string | null
  createdAt: string
}

export type FiscalDocKind = 'factura' | 'nota_credito'

export interface FiscalDoc {
  id: string
  saleId: string
  kind: FiscalDocKind
  number: string
  controlNumber: string
  issuedAt: string
  verificationCode: string
  seal: string
  baseUsdCents: number
  taxUsdCents: number
  totalUsdCents: number
  totalVesCents: number
  rateVesPerUsd: number
  issuerName: string
  issuerRif: string
  customerName: string
  customerTaxId: string
}

export type OutboxStatus = 'pendiente' | 'acuse'

export interface OutboxEvent {
  id: string
  docId: string
  saleId: string
  kind: FiscalDocKind
  status: OutboxStatus
  attempts: number
  createdAt: string
  sentAt: string | null
  ackAt: string | null
  ackCode: string | null
  lastError: string | null
}

export type ShiftStatus = 'abierta' | 'cerrada'

export type MethodTotals = Record<PaymentMethod, number>

export interface Shift {
  id: string
  code: string
  status: ShiftStatus
  openedAt: string
  openedBy: string
  openingCashVesCents: number
  openingCashUsdCents: number
  closedAt: string | null
  closedBy: string | null
  /** Importes contados por método, en la moneda nativa del método. */
  counted: MethodTotals | null
  /** Importes esperados por método, en la moneda nativa del método. */
  expected: MethodTotals | null
  /** Contado - esperado, en la moneda nativa del método. */
  differences: MethodTotals | null
  notes: string | null
}

export interface BusinessSettings {
  tradeName: string
  legalName: string
  rif: string
  address: string
  city: string
  phone: string
  email: string
}

export interface FiscalSettings {
  provider: string
  environment: 'sandbox'
  online: boolean
  lastSyncAt: string | null
  seriesFactura: string
  seriesNota: string
}

export interface Counters {
  receipt: number
  invoice: number
  creditNote: number
  facturaControl: number
  notaControl: number
}

export interface Settings {
  /** Tasa de referencia DEMO: bolívares por dólar. */
  rateVesPerUsd: number
  business: BusinessSettings
  fiscal: FiscalSettings
  counters: Counters
}

export interface Db {
  version: number
  products: Product[]
  customers: Customer[]
  sales: Sale[]
  shifts: Shift[]
  fiscalDocs: FiscalDoc[]
  outbox: OutboxEvent[]
  settings: Settings
}

export interface QuoteItem {
  productId: string
  quantity: number
}

export interface QuoteLine {
  product: Product
  quantity: number
  lineTotalUsdCents: number
  lineBaseUsdCents: number
  lineTaxUsdCents: number
}

export interface TaxGroup {
  rateBps: number
  label: string
  baseUsdCents: number
  taxUsdCents: number
  totalUsdCents: number
}

export interface Quote {
  lines: QuoteLine[]
  subtotalUsdCents: number
  taxUsdCents: number
  totalUsdCents: number
  taxGroups: TaxGroup[]
}

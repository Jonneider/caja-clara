import type { Currency, Quote, QuoteItem, QuoteLine, TaxGroup, TaxTreatment } from './types'

const usdFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const vesFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatUsd(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${usdFormatter.format(Math.abs(cents) / 100)}`
}

export function formatVes(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  return `${sign}Bs ${vesFormatter.format(Math.abs(cents) / 100)}`
}

export function formatMoney(cents: number, currency: Currency): string {
  return currency === 'USD' ? formatUsd(cents) : formatVes(cents)
}

/** Convierte centavos de USD a centavos de VES usando una tasa VES/USD. */
export function usdToVes(usdCents: number, rateVesPerUsd: number): number {
  return Math.round(usdCents * rateVesPerUsd)
}

/** Convierte centavos de VES a centavos de USD usando una tasa VES/USD. */
export function vesToUsd(vesCents: number, rateVesPerUsd: number): number {
  return Math.round(vesCents / rateVesPerUsd)
}

/**
 * Convierte un importe en la moneda indicada a centavos de USD.
 * La tasa debe ser mayor que cero.
 */
export function toUsdCents(amountCents: number, currency: Currency, rateVesPerUsd: number): number {
  return currency === 'USD' ? amountCents : vesToUsd(amountCents, rateVesPerUsd)
}

/** Convierte centavos de USD a la moneda indicada. */
export function fromUsdCents(usdCents: number, currency: Currency, rateVesPerUsd: number): number {
  return currency === 'USD' ? usdCents : usdToVes(usdCents, rateVesPerUsd)
}

/**
 * Convierte texto escrito por una persona a centavos.
 * Acepta "1.234,56", "1,234.56", "12,5" y "12.50".
 */
export function parseAmountToCents(raw: string): number {
  if (raw.includes('-')) return 0
  let clean = raw.replace(/[^\d.,]/g, '')
  if (!clean) return 0
  const lastComma = clean.lastIndexOf(',')
  const lastDot = clean.lastIndexOf('.')

  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      clean = clean.replace(/\./g, '').replace(/,/g, '.')
    } else {
      clean = clean.replace(/,/g, '')
    }
  } else if (lastComma >= 0) {
    const parts = clean.split(',')
    clean = parts.length === 2 && parts[1]!.length <= 2 ? `${parts[0]}.${parts[1]}` : clean.replace(/,/g, '')
  } else if ((clean.match(/\./g) ?? []).length > 1) {
    clean = clean.replace(/\./g, '')
  }

  const value = Number(clean)
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value * 100)
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2)
}

export function formatRate(rate: number): string {
  return new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(rate)
}

export interface LineBreakdown {
  totalUsdCents: number
  baseUsdCents: number
  taxUsdCents: number
}

/**
 * Desglosa una línea con precio de venta al público (IVA incluido).
 * El IVA se redondea por línea para que el documento cuadre con el ticket.
 */
export function computeLineBreakdown(
  lineTotalUsdCents: number,
  taxRateBps: number,
  taxTreatment: TaxTreatment,
): LineBreakdown {
  if (taxTreatment !== 'gravado' || taxRateBps <= 0) {
    return { totalUsdCents: lineTotalUsdCents, baseUsdCents: lineTotalUsdCents, taxUsdCents: 0 }
  }
  const taxUsdCents = Math.round((lineTotalUsdCents * taxRateBps) / (10_000 + taxRateBps))
  return {
    totalUsdCents: lineTotalUsdCents,
    baseUsdCents: lineTotalUsdCents - taxUsdCents,
    taxUsdCents,
  }
}

export function taxRateLabel(taxRateBps: number, taxTreatment: TaxTreatment): string {
  if (taxTreatment === 'exento') return 'Exento'
  if (taxTreatment === 'exonerado') return 'Exonerado'
  return `IVA ${(taxRateBps / 100).toLocaleString('es-VE', { maximumFractionDigits: 1 })} %`
}

export function shortTaxLabel(taxRateBps: number, taxTreatment: TaxTreatment): string {
  if (taxTreatment === 'exento') return 'Exento'
  if (taxTreatment === 'exonerado') return 'Exonerado'
  return `${(taxRateBps / 100).toLocaleString('es-VE', { maximumFractionDigits: 1 })} %`
}

interface ProductLike {
  id: string
  sku: string
  name: string
  priceUsdCents: number
  taxRateBps: number
  taxTreatment: TaxTreatment
}

/** Cotiza un carrito con precios finales (IVA incluido). */
export function quoteCart<T extends ProductLike>(
  products: T[],
  items: QuoteItem[],
  taxesEnabled = true,
): (Omit<Quote, 'lines'> & { lines: Array<Omit<QuoteLine, 'product'> & { product: T }> }) | null {
  const lines = items
    .map((item) => {
      const product = products.find((entry) => entry.id === item.productId)
      if (!product || item.quantity <= 0) return null
      const lineTotalUsdCents = product.priceUsdCents * item.quantity
      const breakdown = taxesEnabled
        ? computeLineBreakdown(lineTotalUsdCents, product.taxRateBps, product.taxTreatment)
        : { totalUsdCents: lineTotalUsdCents, baseUsdCents: lineTotalUsdCents, taxUsdCents: 0 }
      return { product, quantity: item.quantity, lineTotalUsdCents, lineBaseUsdCents: breakdown.baseUsdCents, lineTaxUsdCents: breakdown.taxUsdCents }
    })
    .filter((line): line is NonNullable<typeof line> => line !== null)

  if (lines.length === 0) return null

  const groups = new Map<number, TaxGroup>()
  let subtotalUsdCents = 0
  let taxUsdCents = 0
  let totalUsdCents = 0

  for (const line of lines) {
    subtotalUsdCents += line.lineBaseUsdCents
    taxUsdCents += line.lineTaxUsdCents
    totalUsdCents += line.lineTotalUsdCents
    if (line.lineTaxUsdCents > 0) {
      const rate = line.product.taxRateBps
      const group = groups.get(rate) ?? {
        rateBps: rate,
        label: taxRateLabel(rate, 'gravado'),
        baseUsdCents: 0,
        taxUsdCents: 0,
        totalUsdCents: 0,
      }
      group.baseUsdCents += line.lineBaseUsdCents
      group.taxUsdCents += line.lineTaxUsdCents
      group.totalUsdCents += line.lineTotalUsdCents
      groups.set(rate, group)
    }
  }

  return {
    lines,
    subtotalUsdCents,
    taxUsdCents,
    totalUsdCents,
    taxGroups: [...groups.values()].sort((a, b) => b.rateBps - a.rateBps),
  }
}

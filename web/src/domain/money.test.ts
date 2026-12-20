import { describe, expect, it } from 'vitest'
import {
  centsToInput,
  computeLineBreakdown,
  formatUsd,
  formatVes,
  fromUsdCents,
  parseAmountToCents,
  quoteCart,
  toUsdCents,
  usdToVes,
  vesToUsd,
} from './money'

describe('money', () => {
  it('convierte entre USD y VES redondeando a centavos', () => {
    expect(usdToVes(100, 42.5)).toBe(4250)
    expect(vesToUsd(4250, 42.5)).toBe(100)
    expect(usdToVes(4300, 42.5)).toBe(182750)
    expect(fromUsdCents(1947, 'VES', 42.5)).toBe(82748)
    expect(toUsdCents(100000, 'VES', 42.5)).toBe(2353)
  })

  it('interpreta montos con coma o punto decimal', () => {
    expect(parseAmountToCents('12.50')).toBe(1250)
    expect(parseAmountToCents('12,5')).toBe(1250)
    expect(parseAmountToCents('1.234,56')).toBe(123456)
    expect(parseAmountToCents('1,234.56')).toBe(123456)
    expect(parseAmountToCents('1.234.567')).toBe(123456700)
    expect(parseAmountToCents('Bs 350,00')).toBe(35000)
    expect(parseAmountToCents('')).toBe(0)
    expect(parseAmountToCents('-5')).toBe(0)
    expect(centsToInput(1250)).toBe('12.50')
  })

  it('formatea USD y VES', () => {
    expect(formatUsd(123456)).toBe('$1,234.56')
    expect(formatUsd(-50)).toBe('-$0.50')
    expect(formatVes(35000).replace(/\s/g, ' ')).toMatch(/^Bs 350,00$/)
  })

  it('desglosa el IVA incluido por línea', () => {
    expect(computeLineBreakdown(1160, 1600, 'gravado')).toEqual({
      totalUsdCents: 1160,
      baseUsdCents: 1000,
      taxUsdCents: 160,
    })
    expect(computeLineBreakdown(500, 1600, 'exento')).toEqual({
      totalUsdCents: 500,
      baseUsdCents: 500,
      taxUsdCents: 0,
    })
    expect(computeLineBreakdown(500, 0, 'exonerado').taxUsdCents).toBe(0)
  })

  it('cotiza un carrito agrupando IVA por tasa', () => {
    const products = [
      { id: 'a', sku: 'A', name: 'Café', priceUsdCents: 320, taxRateBps: 1600, taxTreatment: 'gravado' as const },
      { id: 'b', sku: 'B', name: 'Agua', priceUsdCents: 150, taxRateBps: 0, taxTreatment: 'exento' as const },
      { id: 'c', sku: 'C', name: 'Grano', priceUsdCents: 720, taxRateBps: 800, taxTreatment: 'gravado' as const },
    ]
    const quote = quoteCart(products, [
      { productId: 'a', quantity: 2 },
      { productId: 'b', quantity: 1 },
      { productId: 'c', quantity: 1 },
    ])!
    expect(quote.totalUsdCents).toBe(1510)
    expect(quote.subtotalUsdCents + quote.taxUsdCents).toBe(quote.totalUsdCents)
    expect(quote.taxGroups).toHaveLength(2)
    expect(quote.taxGroups[0]!.rateBps).toBe(1600)
    expect(quote.lines).toHaveLength(3)
    expect(quoteCart(products, [])).toBeNull()
  })
})

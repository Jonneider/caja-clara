import { describe, expect, it } from 'vitest'
import { computePaymentSummary } from './charging'

const RATE = 42.5

describe('computePaymentSummary', () => {
  it('cubre un total con un pago electrónico exacto en VES', () => {
    const summary = computePaymentSummary(1160, RATE, [
      { method: 'pago_movil', amountCents: 49300, meta: {} },
    ])
    expect(summary.complete).toBe(true)
    expect(summary.hasErrors).toBe(false)
    expect(summary.lines[0]!.appliedUsdCents).toBe(1160)
    expect(summary.lines[0]!.changeCents).toBe(0)
    expect(summary.changeVesCents).toBe(0)
  })

  it('calcula vuelto en efectivo en bolívares', () => {
    const summary = computePaymentSummary(680, RATE, [
      { method: 'efectivo_ves', amountCents: 35000, meta: {} },
    ])
    expect(summary.complete).toBe(true)
    expect(summary.lines[0]!.appliedUsdCents).toBe(680)
    expect(summary.lines[0]!.appliedCents).toBe(28900)
    expect(summary.lines[0]!.changeCents).toBe(6100)
    expect(summary.changeVesCents).toBe(6100)
  })

  it('calcula vuelto en efectivo en dólares', () => {
    const summary = computePaymentSummary(1120, RATE, [
      { method: 'efectivo_usd', amountCents: 2000, meta: {} },
    ])
    expect(summary.complete).toBe(true)
    expect(summary.lines[0]!.changeCents).toBe(880)
    expect(summary.changeUsdCents).toBe(880)
  })

  it('divide el pago en varios métodos y aplica el restante', () => {
    const summary = computePaymentSummary(4300, RATE, [
      { method: 'zelle', amountCents: 2000, meta: {} },
      { method: 'punto', amountCents: 97750, meta: {} },
    ])
    expect(summary.complete).toBe(true)
    expect(summary.lines[0]!.remainingBeforeUsdCents).toBe(4300)
    expect(summary.lines[1]!.remainingBeforeUsdCents).toBe(2300)
    expect(summary.lines[1]!.appliedUsdCents).toBe(2300)
    expect(summary.remainingUsdCents).toBe(0)
  })

  it('rechaza sobrepago en métodos electrónicos', () => {
    const summary = computePaymentSummary(1000, RATE, [
      { method: 'zelle', amountCents: 1200, meta: {} },
    ])
    expect(summary.complete).toBe(false)
    expect(summary.hasErrors).toBe(true)
    expect(summary.lines[0]!.error).toContain('supera el saldo')
  })

  it('rechaza pagos después de cubrir el total', () => {
    const summary = computePaymentSummary(1000, RATE, [
      { method: 'zelle', amountCents: 1000, meta: {} },
      { method: 'efectivo_usd', amountCents: 500, meta: {} },
    ])
    expect(summary.hasErrors).toBe(true)
    expect(summary.lines[1]!.error).toContain('Ya no queda saldo')
  })

  it('no genera vueltos negativos por redondeo en efectivo VES', () => {
    const summary = computePaymentSummary(107, RATE, [
      { method: 'efectivo_ves', amountCents: 107, meta: {} },
    ])
    for (const line of summary.lines) {
      expect(line.changeCents).toBeGreaterThanOrEqual(0)
      expect(line.appliedCents).toBeLessThanOrEqual(line.tenderedCents)
    }
  })

  it('ignora pagos en cero mientras se completa el formulario', () => {
    const summary = computePaymentSummary(500, RATE, [
      { method: 'efectivo_usd', amountCents: 0, meta: {} },
    ])
    expect(summary.complete).toBe(false)
    expect(summary.hasErrors).toBe(false)
    expect(summary.remainingUsdCents).toBe(500)
  })
})

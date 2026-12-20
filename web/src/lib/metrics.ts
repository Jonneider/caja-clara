import { computeShiftExpected, currentShift } from '@/domain/charging'
import { METHOD_MAP, PAYMENT_METHODS } from '@/domain/payments'
import type { Db, PaymentMethod, Sale } from '@/domain/types'
import { dayKeyOf, daysAgo, localDayKey, shortDayMonth, shortWeekday } from '@/lib/format'

export function activeSales(db: Db): Sale[] {
  return db.sales.filter((sale) => sale.status === 'pagado')
}

export function salesOnDay(db: Db, date: Date): Sale[] {
  const key = localDayKey(date)
  return activeSales(db).filter((sale) => dayKeyOf(sale.createdAt) === key)
}

export interface DayPoint {
  key: string
  label: string
  short: string
  totalUsdCents: number
  count: number
  isToday: boolean
}

export function lastSevenDays(db: Db, now: Date = new Date()): DayPoint[] {
  const todayKey = localDayKey(now)
  return Array.from({ length: 7 }, (_, index) => {
    const date = daysAgo(now, 6 - index)
    const key = localDayKey(date)
    const sales = salesOnDay(db, date)
    return {
      key,
      label: shortDayMonth(date),
      short: shortWeekday(date),
      totalUsdCents: sales.reduce((sum, sale) => sum + sale.totalUsdCents, 0),
      count: sales.length,
      isToday: key === todayKey,
    }
  })
}

export interface MethodBreakdown {
  method: PaymentMethod
  label: string
  color: string
  icon: (typeof PAYMENT_METHODS)[number]['icon']
  nativeCents: number
  usdCents: number
  percent: number
}

export function paymentBreakdown(sales: Sale[]): MethodBreakdown[] {
  const totals = new Map<PaymentMethod, { native: number; usd: number }>()
  for (const sale of sales) {
    for (const payment of sale.payments) {
      const current = totals.get(payment.method) ?? { native: 0, usd: 0 }
      current.native += payment.appliedCents
      current.usd += payment.appliedUsdCents
      totals.set(payment.method, current)
    }
  }
  const totalUsd = [...totals.values()].reduce((sum, entry) => sum + entry.usd, 0)
  return [...totals.entries()]
    .map(([method, value]) => {
      const config = METHOD_MAP[method]
      return {
        method,
        label: config.shortLabel,
        color: config.color,
        icon: config.icon,
        nativeCents: value.native,
        usdCents: value.usd,
        percent: totalUsd > 0 ? (value.usd / totalUsd) * 100 : 0,
      }
    })
    .sort((a, b) => b.usdCents - a.usdCents)
}

export function todaySummary(db: Db, now: Date = new Date()) {
  const today = salesOnDay(db, now)
  const yesterday = salesOnDay(db, daysAgo(now, 1))
  const totalToday = today.reduce((sum, sale) => sum + sale.totalUsdCents, 0)
  const totalYesterday = yesterday.reduce((sum, sale) => sum + sale.totalUsdCents, 0)
  const shift = currentShift(db)
  const expected = shift ? computeShiftExpected(db, shift.id) : null
  const fiscalDocsToday = db.fiscalDocs.filter((doc) => dayKeyOf(doc.issuedAt) === localDayKey(now))
  const pending = db.outbox.filter((event) => event.status === 'pendiente')
  const acknowledged = db.outbox.filter((event) => event.status === 'acuse')

  return {
    today,
    totalToday,
    totalYesterday,
    countToday: today.length,
    averageTicket: today.length > 0 ? Math.round(totalToday / today.length) : 0,
    trend: totalYesterday > 0 ? ((totalToday - totalYesterday) / totalYesterday) * 100 : null,
    shift,
    expected,
    fiscalDocsToday,
    pending,
    acknowledged,
    breakdown: paymentBreakdown(today),
  }
}

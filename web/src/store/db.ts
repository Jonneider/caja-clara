import { useSyncExternalStore } from 'react'
import {
  buildCreditNote,
  buildSale,
  closeShift,
  currentShift,
  openShift,
  processOutbox,
  transmitEvent,
  voidSale,
  type BuildSaleInput,
  type BuildSaleResult,
} from '@/domain/charging'
import { isValidTaxId, normalizeTaxId } from '@/domain/fiscal'
import { DB_STORAGE_KEY, DB_VERSION, seedDatabase } from '@/domain/seed'
import type { Customer, CustomerInput, Db, FiscalDoc, OutboxEvent, PaymentMethod, Product, ProductInput, Sale, Shift } from '@/domain/types'

let state: Db = load()
const listeners = new Set<() => void>()

function load(): Db {
  if (typeof window === 'undefined') return seedDatabase()
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Db>
      if (
        parsed.version === DB_VERSION &&
        Array.isArray(parsed.products) &&
        Array.isArray(parsed.customers) &&
        Array.isArray(parsed.sales) &&
        Array.isArray(parsed.shifts) &&
        Array.isArray(parsed.fiscalDocs) &&
        Array.isArray(parsed.outbox) &&
        parsed.settings?.counters
      ) {
        return parsed as Db
      }
    }
  } catch {
    // almacenamiento corrupto o no disponible: se regenera la demo
  }
  return seedDatabase()
}

function persist(): void {
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // modo privado o cuota llena: la demo sigue en memoria
  }
}

function emit(): void {
  for (const listener of listeners) listener()
}

function commit(next: Db): void {
  state = next
  persist()
  emit()
}

export function subscribeDb(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getDb(): Db {
  return state
}

export function useDb(): Db {
  return useSyncExternalStore(subscribeDb, getDb, getDb)
}

function nowIso(): string {
  return new Date().toISOString()
}

function newId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 12)
  return `${prefix}_${random}`
}

function cleanTaxId(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed ? normalizeTaxId(trimmed) : null
}

function validateProductInput(input: ProductInput, products: Product[], editingId?: string): void {
  if (!input.name.trim()) throw new Error('El nombre del producto es obligatorio.')
  if (!input.sku.trim()) throw new Error('El SKU es obligatorio.')
  if (!input.category.trim()) throw new Error('La categoría es obligatoria.')
  if (!Number.isInteger(input.priceUsdCents) || input.priceUsdCents <= 0) {
    throw new Error('El precio debe ser mayor que cero.')
  }
  if (input.taxTreatment === 'gravado' && input.taxRateBps <= 0) {
    throw new Error('Un producto gravado debe tener una alícuota mayor que cero.')
  }
  const sku = input.sku.trim().toUpperCase()
  if (products.some((product) => product.id !== editingId && product.sku.toUpperCase() === sku)) {
    throw new Error(`Ya existe un producto con el SKU ${sku}.`)
  }
}

export const actions = {
  resetDemo(): void {
    commit(seedDatabase(new Date()))
  },

  saveProduct(input: ProductInput, editingId?: string): Product {
    const normalized: ProductInput = {
      ...input,
      name: input.name.trim(),
      sku: input.sku.trim().toUpperCase(),
      category: input.category.trim(),
      taxRateBps: input.taxTreatment === 'gravado' ? input.taxRateBps : 0,
    }
    validateProductInput(normalized, state.products, editingId)
    const stamp = nowIso()
    if (editingId) {
      const existing = state.products.find((product) => product.id === editingId)
      if (!existing) throw new Error('Producto no encontrado.')
      const updated: Product = { ...existing, ...normalized, updatedAt: stamp }
      commit({ ...state, products: state.products.map((product) => (product.id === editingId ? updated : product)) })
      return updated
    }
    const created: Product = { ...normalized, id: newId('prd'), createdAt: stamp, updatedAt: stamp }
    commit({ ...state, products: [...state.products, created] })
    return created
  },

  setProductActive(id: string, active: boolean): void {
    commit({
      ...state,
      products: state.products.map((product) =>
        product.id === id ? { ...product, active, updatedAt: nowIso() } : product,
      ),
    })
  },

  saveCustomer(input: CustomerInput, editingId?: string): Customer {
    if (!input.name.trim()) throw new Error('El nombre del cliente es obligatorio.')
    const taxId = cleanTaxId(input.taxId)
    if (taxId && !isValidTaxId(taxId)) {
      throw new Error('El RIF o cédula no tiene un formato válido (ej. J-12345678-9 o V-12345678).')
    }
    const email = input.email?.trim() || null
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El correo no tiene un formato válido.')
    const stamp = nowIso()
    const normalized: CustomerInput = {
      name: input.name.trim(),
      taxId,
      email,
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
      city: input.city?.trim() || null,
    }
    if (editingId) {
      const existing = state.customers.find((customer) => customer.id === editingId)
      if (!existing) throw new Error('Cliente no encontrado.')
      const updated: Customer = { ...existing, ...normalized, updatedAt: stamp }
      commit({ ...state, customers: state.customers.map((customer) => (customer.id === editingId ? updated : customer)) })
      return updated
    }
    const created: Customer = { ...normalized, id: newId('cli'), createdAt: stamp, updatedAt: stamp }
    commit({ ...state, customers: [...state.customers, created] })
    return created
  },

  deleteCustomer(id: string): void {
    const used = state.sales.some((sale) => sale.customer.id === id)
    if (used) throw new Error('No se puede eliminar: el cliente tiene comprobantes asociados.')
    commit({ ...state, customers: state.customers.filter((customer) => customer.id !== id) })
  },

  openShift(input: { openingCashVesCents: number; openingCashUsdCents: number }): Shift {
    if (currentShift(state)) throw new Error('Ya existe una caja abierta.')
    const result = openShift(state, input, new Date())
    commit(result.db)
    return result.shift
  },

  closeShift(counted: Record<PaymentMethod, number>, notes: string): Shift {
    const shift = currentShift(state)
    if (!shift) throw new Error('No hay una caja abierta.')
    const result = closeShift(state, shift.id, counted, notes, new Date())
    commit(result.db)
    return result.shift
  },

  charge(input: BuildSaleInput): BuildSaleResult {
    const result = buildSale(state, input, new Date())
    commit(result.db)
    return result
  },

  processOutbox(ids?: string[]): { processed: number; db: Db } {
    const pending = state.outbox.filter(
      (event) => event.status === 'pendiente' && (!ids || ids.includes(event.id)),
    )
    const next = processOutbox(state, new Date(), ids)
    commit(next)
    return { processed: pending.length, db: next }
  },

  transmitEvent(id: string): void {
    commit(transmitEvent(state, id, new Date()))
  },

  setFiscalOnline(online: boolean): void {
    commit({
      ...state,
      settings: { ...state.settings, fiscal: { ...state.settings.fiscal, online } },
    })
  },

  updateRate(rate: number): void {
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1_000_000) {
      throw new Error('La tasa debe ser un número mayor que cero.')
    }
    const rounded = Math.round(rate * 10000) / 10000
    commit({ ...state, settings: { ...state.settings, rateVesPerUsd: rounded } })
  },

  creditSale(saleId: string, reason: string): { sale: Sale; doc: FiscalDoc; event: OutboxEvent } {
    const result = buildCreditNote(state, saleId, reason, new Date())
    commit(result.db)
    return { sale: result.sale, doc: result.doc, event: result.event }
  },

  voidSale(saleId: string, reason: string): Sale {
    const result = voidSale(state, saleId, reason, new Date())
    commit(result.db)
    return result.sale
  },
}

export { currentShift }

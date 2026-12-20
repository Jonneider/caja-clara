import type { Customer, FiscalDoc, OutboxEvent } from './types'

const RIF_PATTERN = /^[JVEPG]-\d{8}-\d$/
const CI_PATTERN = /^[VE]-\d{6,9}$/
const BASE32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function normalizeTaxId(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '')
}

/** Formato de RIF venezolano: J-12345678-9. Validación de formato, no consulta al SENIAT. */
export function isValidRif(value: string | null | undefined): boolean {
  if (!value) return false
  return RIF_PATTERN.test(normalizeTaxId(value))
}

/** Acepta RIF o cédula (V-12345678) para datos del receptor. */
export function isValidTaxId(value: string | null | undefined): boolean {
  if (!value) return false
  const normalized = normalizeTaxId(value)
  return RIF_PATTERN.test(normalized) || CI_PATTERN.test(normalized)
}

export function pad(value: number, length = 6): string {
  return String(value).padStart(length, '0')
}

export function receiptNumber(sequence: number): string {
  return `REC-${pad(sequence)}`
}

export function invoiceNumber(sequence: number): string {
  return `FACT-${pad(sequence)}`
}

export function creditNoteNumber(sequence: number): string {
  return `NC-${pad(sequence)}`
}

export function controlNumber(series: string, sequence: number): string {
  return `${series}-${pad(sequence)}`
}

function fnv1a(input: string, seed: number): number {
  let hash = seed >>> 0
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

function hex32(value: number): string {
  return value.toString(16).padStart(8, '0')
}

/**
 * Sello de integridad demostrativo (FNV-1a de 64 bits simulado con dos semillas).
 * NO es una firma digital ni un hash criptográfico: sirve para mostrar dónde viviría
 * el sello del proveedor en un documento real.
 */
export function demoSeal(payload: string): string {
  const left = fnv1a(payload, 0x811c9dc5)
  const right = fnv1a(payload, 0x9e3779b9)
  return `S-${hex32(left)}${hex32(right)}`.toUpperCase()
}

export function verificationCode(payload: string): string {
  const left = fnv1a(payload, 0x1234abcd)
  const right = fnv1a(payload, 0x7f4a7c15)
  let code = ''
  let state = left
  for (let index = 0; index < 8; index += 1) {
    if (index === 4) state = right
    code += BASE32[state % BASE32.length]
    state = Math.floor(state / BASE32.length) || right
  }
  return code
}

export function buildVerificationUrl(baseUrl: string, code: string): string {
  return `${baseUrl}#/verificar/${code}`
}

export function findCustomer(db: { customers: Customer[] }, id: string | null): Customer | null {
  if (!id) return null
  return db.customers.find((customer) => customer.id === id) ?? null
}

export function docEvent(
  outbox: OutboxEvent[],
  docId: string | null,
): OutboxEvent | undefined {
  if (!docId) return undefined
  return outbox.find((event) => event.docId === docId)
}

export function docOutboxEvent(outbox: OutboxEvent[], doc: FiscalDoc | undefined): OutboxEvent | undefined {
  if (!doc) return undefined
  return outbox.find((event) => event.docId === doc.id)
}

export function verificationBaseUrl(): string {
  if (typeof window === 'undefined') return 'https://jonneider.github.io/caja-clara/'
  return `${window.location.origin}${window.location.pathname}`
}

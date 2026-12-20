import type { FiscalDocKind } from '../schemas.js'

const BASE32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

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
 * Réplica del sello demostrativo del cliente (FNV-1a de 64 bits simulado con dos semillas).
 * NO es una firma digital ni un hash criptográfico. El simulador lo recalcula únicamente para
 * comprobar que el documento recibido no fue alterado en el contrato de la demo.
 */
export function demoSeal(payload: string): string {
  const left = fnv1a(payload, 0x811c9dc5)
  const right = fnv1a(payload, 0x9e3779b9)
  return `S-${hex32(left)}${hex32(right)}`.toUpperCase()
}

/** Mismo generador de código de verificación que usa la caja para sus documentos. */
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

export function generateVerificationCode(input: {
  kind: FiscalDocKind
  number: string
  controlNumber: string
  issuedAt: string
  totalUsdCents: number
  customerTaxId: string
}): string {
  const payload = [
    input.kind,
    input.number,
    input.controlNumber,
    input.issuedAt,
    input.totalUsdCents,
    input.customerTaxId || 'CF',
  ].join('|')
  return verificationCode(payload)
}

export interface SealPayloadInput {
  kind: FiscalDocKind
  number: string
  controlNumber: string
  issuedAt: string
  issuerRif: string
  customerTaxId: string
  baseUsdCents: number
  taxUsdCents: number
  totalUsdCents: number
  relatedInvoiceNumber?: string | undefined
}

/** Reconstruye el payload que la caja firma con el sello demostrativo. */
export function sealPayload(input: SealPayloadInput): string {
  const parts = [
    input.kind,
    input.number,
    input.controlNumber,
    input.issuedAt,
    input.issuerRif,
    input.customerTaxId || 'CF',
    String(input.baseUsdCents),
    String(input.taxUsdCents),
    String(input.totalUsdCents),
  ]
  if (input.kind === 'nota_credito') parts.push(input.relatedInvoiceNumber ?? '')
  return parts.join('|')
}

export function expectedSeal(input: SealPayloadInput): string {
  return demoSeal(sealPayload(input))
}

/**
 * Código de acuse determinista por documento: reintentar el mismo documento devuelve
 * el mismo acuse, lo que permite que el outbox sea idempotente.
 */
export function ackCode(controlNumber: string, code: string): string {
  const payload = `${controlNumber}|${code}`
  const left = fnv1a(payload, 0x243f6a88)
  const right = fnv1a(payload, 0x85a308d3)
  return `ACK-${hex32(left)}${hex32(right)}`.slice(0, 12).toUpperCase()
}

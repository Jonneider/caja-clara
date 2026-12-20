import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app.js'
import { demoSeal, generateVerificationCode, sealPayload, type SealPayloadInput } from '../domain/seal.js'

let app: FastifyInstance

interface FacturaOverrides {
  kind?: 'factura' | 'nota_credito'
  number?: string
  controlNumber?: string
  issuedAt?: string
  baseUsdCents?: number
  taxUsdCents?: number
  totalUsdCents?: number
  totalVesCents?: number
  rateVesPerUsd?: number
  issuerName?: string
  issuerRif?: string
  customerName?: string
  customerTaxId?: string
  relatedInvoiceNumber?: string
  seal?: string
  verificationCode?: string
}

function buildDocument(overrides: FacturaOverrides = {}) {
  const base = {
    kind: 'factura' as const,
    number: 'FACT-000001',
    controlNumber: '00-000001',
    issuedAt: '2026-12-20T10:00:00.000Z',
    baseUsdCents: 1000,
    taxUsdCents: 160,
    totalUsdCents: 1160,
    totalVesCents: 49_300,
    rateVesPerUsd: 42.5,
    issuerName: 'Café Aurora, C.A.',
    issuerRif: 'J-40123456-7',
    customerName: 'Estudio Aurora C.A.',
    customerTaxId: 'J-40112233-4',
    ...overrides,
  }
  const sealFields: SealPayloadInput = {
    kind: base.kind,
    number: base.number,
    controlNumber: base.controlNumber,
    issuedAt: base.issuedAt,
    issuerRif: base.issuerRif,
    customerTaxId: base.customerTaxId,
    baseUsdCents: base.baseUsdCents,
    taxUsdCents: base.taxUsdCents,
    totalUsdCents: base.totalUsdCents,
    ...(base.relatedInvoiceNumber ? { relatedInvoiceNumber: base.relatedInvoiceNumber } : {}),
  }
  const verificationCode = generateVerificationCode({
    kind: base.kind,
    number: base.number,
    controlNumber: base.controlNumber,
    issuedAt: base.issuedAt,
    totalUsdCents: base.totalUsdCents,
    customerTaxId: base.customerTaxId,
  })
  const seal = demoSeal(sealPayload(sealFields))
  return {
    ...base,
    verificationCode: overrides.verificationCode ?? verificationCode,
    seal: overrides.seal ?? seal,
  }
}

function buildCreditNote(overrides: FacturaOverrides = {}) {
  return buildDocument({
    kind: 'nota_credito',
    number: 'NC-000001',
    controlNumber: '01-000001',
    relatedInvoiceNumber: 'FACT-000001',
    ...overrides,
  })
}

async function post(url: string, payload: unknown) {
  const response = await app.inject({ method: 'POST', url, payload: payload as never })
  return { status: response.statusCode, body: response.json() }
}

async function get(url: string) {
  const response = await app.inject({ method: 'GET', url })
  return { status: response.statusCode, body: response.json() }
}

beforeAll(async () => {
  app = await buildApp()
  await app.ready()
})

beforeEach(async () => {
  await app.inject({ method: 'POST', url: '/api/v1/reset' })
})

afterAll(async () => {
  await app.close()
})

describe('proveedor fiscal sandbox', () => {
  it('expone salud e información del servicio', async () => {
    const health = await get('/health')
    expect(health.status).toBe(200)
    expect(health.body.status).toBe('ok')
    expect(health.body.environment).toBe('sandbox')
    expect(health.body.simulated).toBe(true)
    expect(health.body.stats).toEqual({ documents: 0, facturas: 0, notasCredito: 0 })

    const root = await get('/')
    expect(root.status).toBe(200)
    expect(root.body.endpoints).toContain('POST /api/v1/documents')
  })

  it('recibe una factura, valida el sello y emite un acuse', async () => {
    const document = buildDocument()
    const response = await post('/api/v1/documents', document)
    expect(response.status).toBe(201)
    expect(response.body.status).toBe('acuse')
    expect(response.body.idempotent).toBe(false)
    expect(response.body.ackCode).toMatch(/^ACK-[0-9A-F]{8}$/)
    expect(response.body.document.controlNumber).toBe('00-000001')
    expect(response.body.document.id).toMatch(/^doc_/)

    const found = await get(`/api/v1/documents/${document.verificationCode}`)
    expect(found.status).toBe(200)
    expect(found.body.found).toBe(true)
    expect(found.body.document.number).toBe('FACT-000001')
    expect(found.body.ack.ackCode).toBe(response.body.ackCode)
    expect(found.body.ack.status).toBe('acuse')
  })

  it('normaliza el código de verificación en la consulta', async () => {
    const document = buildDocument()
    await post('/api/v1/documents', document)
    const found = await get(`/api/v1/documents/${document.verificationCode.toLowerCase()}`)
    expect(found.status).toBe(200)
    expect(found.body.found).toBe(true)
  })

  it('es idempotente ante el reintento del mismo documento', async () => {
    const document = buildDocument()
    const first = await post('/api/v1/documents', document)
    const second = await post('/api/v1/documents', document)
    expect(first.status).toBe(201)
    expect(second.status).toBe(200)
    expect(second.body.idempotent).toBe(true)
    expect(second.body.ackCode).toBe(first.body.ackCode)
    expect(second.body.receivedAt).toBe(first.body.receivedAt)

    const list = await get('/api/v1/documents')
    expect(list.body.total).toBe(1)
  })

  it('acepta notas de crédito con factura relacionada', async () => {
    const note = buildCreditNote()
    const response = await post('/api/v1/documents', note)
    expect(response.status).toBe(201)
    expect(response.body.document.kind).toBe('nota_credito')
    expect(response.body.document.relatedInvoiceNumber).toBe('FACT-000001')
  })

  it('rechaza notas de crédito sin factura relacionada', async () => {
    const note = buildCreditNote()
    delete (note as Partial<typeof note>).relatedInvoiceNumber
    const response = await post('/api/v1/documents', note)
    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
    expect(response.body.error.details.some((detail: { path: string }) => detail.path === 'relatedInvoiceNumber')).toBe(
      true,
    )
  })

  it('rechaza documentos que no cumplen el contrato', async () => {
    const response = await post('/api/v1/documents', {
      kind: 'factura',
      number: 'FACT-1',
      controlNumber: '00-1',
      baseUsdCents: -10,
    })
    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
    expect(Array.isArray(response.body.error.details)).toBe(true)
    expect(response.body.error.details.length).toBeGreaterThan(0)
  })

  it('rechaza importes inconsistentes', async () => {
    const base = buildDocument()
    const badTotal = await post('/api/v1/documents', {
      ...base,
      totalUsdCents: base.totalUsdCents + 1,
      seal: demoSeal(
        sealPayload({
          ...base,
          totalUsdCents: base.totalUsdCents + 1,
        }),
      ),
    })
    expect(badTotal.status).toBe(422)
    expect(badTotal.body.error.code).toBe('AMOUNTS_MISMATCH')

    const vesDocument = buildDocument({
      number: 'FACT-000002',
      controlNumber: '00-000002',
      totalVesCents: 1,
    })
    const badVes = await post('/api/v1/documents', vesDocument)
    expect(badVes.status).toBe(422)
    expect(badVes.body.error.code).toBe('VES_MISMATCH')
  })

  it('rechaza un sello que no corresponde a los datos', async () => {
    const document = buildDocument()
    const tampered = { ...document, seal: document.seal.replace(/.$/, (char) => (char === '0' ? '1' : '0')) }
    const response = await post('/api/v1/documents', tampered)
    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('SEAL_MISMATCH')
  })

  it('detecta un número de control duplicado con otro contenido', async () => {
    const first = buildDocument()
    const second = buildDocument({
      number: 'FACT-000002',
      issuedAt: '2026-12-20T11:00:00.000Z',
    })
    expect((await post('/api/v1/documents', first)).status).toBe(201)
    const duplicated = await post('/api/v1/documents', second)
    expect(duplicated.status).toBe(409)
    expect(duplicated.body.error.code).toBe('DUPLICATE_CONTROL')
  })

  it('detecta un código de verificación duplicado', async () => {
    const first = buildDocument()
    const second = buildDocument({
      number: 'FACT-000002',
      controlNumber: '00-000002',
      verificationCode: first.verificationCode,
    })
    expect((await post('/api/v1/documents', first)).status).toBe(201)
    const duplicated = await post('/api/v1/documents', second)
    expect(duplicated.status).toBe(409)
    expect(duplicated.body.error.code).toBe('DUPLICATE_VERIFICATION_CODE')
  })

  it('lista documentos con filtros y paginación', async () => {
    await post('/api/v1/documents', buildDocument({ issuedAt: '2026-12-20T08:00:00.000Z' }))
    await post(
      '/api/v1/documents',
      buildDocument({ number: 'FACT-000002', controlNumber: '00-000002', issuedAt: '2026-12-20T09:00:00.000Z' }),
    )
    await post('/api/v1/documents', buildCreditNote())

    const all = await get('/api/v1/documents')
    expect(all.status).toBe(200)
    expect(all.body.total).toBe(3)
    expect(all.body.items).toHaveLength(3)

    const facturas = await get('/api/v1/documents?kind=factura')
    expect(facturas.body.total).toBe(2)
    expect(facturas.body.items.every((item: { kind: string }) => item.kind === 'factura')).toBe(true)

    const page = await get('/api/v1/documents?kind=factura&limit=1&offset=1')
    expect(page.body.items).toHaveLength(1)
    expect(page.body.total).toBe(2)
    expect(page.body.limit).toBe(1)
    expect(page.body.offset).toBe(1)

    const invalid = await get('/api/v1/documents?limit=999')
    expect(invalid.status).toBe(400)
    expect(invalid.body.error.code).toBe('INVALID_QUERY')
  })

  it('responde con errores estructurados para códigos y rutas desconocidas', async () => {
    const malformed = await get('/api/v1/documents/no-es-un-codigo')
    expect(malformed.status).toBe(400)
    expect(malformed.body.error.code).toBe('INVALID_CODE')

    const missing = await get('/api/v1/documents/ABCDEFGH')
    expect(missing.status).toBe(404)
    expect(missing.body.error.code).toBe('NOT_FOUND')

    const route = await get('/api/v1/no-existe')
    expect(route.status).toBe(404)
    expect(route.body.error.code).toBe('ROUTE_NOT_FOUND')
  })

  it('reinicia el sandbox con POST /api/v1/reset', async () => {
    await post('/api/v1/documents', buildDocument())
    const reset = await post('/api/v1/reset', {})
    expect(reset.status).toBe(200)
    expect(reset.body.reset).toBe(true)
    expect(reset.body.stats.documents).toBe(0)

    const list = await get('/api/v1/documents')
    expect(list.body.total).toBe(0)
  })

  it('habilita CORS para la demo', async () => {
    const response = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/documents',
      headers: { origin: 'http://localhost:5176', 'access-control-request-method': 'POST' },
    })
    expect(response.statusCode).toBeLessThan(300)
    expect(response.headers['access-control-allow-origin']).toBeDefined()
  })
})

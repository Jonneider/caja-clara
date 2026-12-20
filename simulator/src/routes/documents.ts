import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { ackCode, expectedSeal } from '../domain/seal.js'
import { badRequest, conflict, notFound, unprocessable } from '../lib/errors.js'
import {
  fiscalDocumentSchema,
  listQuerySchema,
  validationDetails,
  verificationCodeParamSchema,
  type FiscalDocumentInput,
} from '../schemas.js'
import type { DocumentStore, StoredDocument } from '../store.js'

function assertAmounts(input: FiscalDocumentInput): void {
  if (input.baseUsdCents + input.taxUsdCents !== input.totalUsdCents) {
    throw unprocessable(
      'AMOUNTS_MISMATCH',
      'La base imponible más el IVA no coincide con el total en USD.',
      {
        baseUsdCents: input.baseUsdCents,
        taxUsdCents: input.taxUsdCents,
        totalUsdCents: input.totalUsdCents,
      },
    )
  }
  const expectedVes = Math.round(input.totalUsdCents * input.rateVesPerUsd)
  if (expectedVes !== input.totalVesCents) {
    throw unprocessable(
      'VES_MISMATCH',
      'El total en bolívares no coincide con el total en USD a la tasa indicada.',
      { expectedTotalVesCents: expectedVes, totalVesCents: input.totalVesCents },
    )
  }
}

function assertSeal(input: FiscalDocumentInput): void {
  const expected = expectedSeal({
    kind: input.kind,
    number: input.number,
    controlNumber: input.controlNumber,
    issuedAt: input.issuedAt,
    issuerRif: input.issuerRif,
    customerTaxId: input.customerTaxId,
    baseUsdCents: input.baseUsdCents,
    taxUsdCents: input.taxUsdCents,
    totalUsdCents: input.totalUsdCents,
    relatedInvoiceNumber: input.relatedInvoiceNumber,
  })
  if (expected !== input.seal) {
    throw unprocessable(
      'SEAL_MISMATCH',
      'El sello demostrativo no corresponde a los datos del documento. Puede haber sido alterado o generado con otro algoritmo.',
      { algorithm: 'FNV-1a-64-demo', note: 'Sello demostrativo: no es una firma digital.' },
    )
  }
}

function ackOf(document: StoredDocument) {
  return {
    status: 'acuse' as const,
    ackCode: document.ackCode,
    receivedAt: document.receivedAt,
  }
}

export function registerDocumentRoutes(app: FastifyInstance, store: DocumentStore): void {
  app.get('/health', async () => ({
    status: 'ok',
    service: 'caja-clara-simulator',
    version: '1.0.0',
    environment: 'sandbox',
    simulated: true,
    disclaimer:
      'Proveedor fiscal simulado con fines de portafolio. Sin validez fiscal ni conexión con el SENIAT.',
    time: new Date().toISOString(),
    stats: store.stats(),
  }))

  app.get('/', async () => ({
    service: 'caja-clara-simulator',
    environment: 'sandbox',
    simulated: true,
    disclaimer:
      'Simulación con fines de portafolio. Los acuses no tienen validez fiscal ni conexión con el SENIAT.',
    endpoints: [
      'GET /health',
      'POST /api/v1/documents',
      'GET /api/v1/documents?kind=factura|nota_credito&limit=20&offset=0',
      'GET /api/v1/documents/:verificationCode',
      'POST /api/v1/reset',
    ],
  }))

  app.post('/api/v1/documents', async (request, reply) => {
    const parsed = fiscalDocumentSchema.safeParse(request.body)
    if (!parsed.success) {
      throw badRequest(
        'VALIDATION_ERROR',
        'El documento no cumple el contrato del proveedor simulado.',
        validationDetails(parsed.error),
      )
    }
    const input = parsed.data
    assertAmounts(input)
    assertSeal(input)

    const existing = store.findByControlNumber(input.controlNumber)
    if (existing) {
      if (existing.verificationCode === input.verificationCode && existing.seal === input.seal) {
        return reply.code(200).send({
          status: 'acuse',
          ackCode: existing.ackCode,
          receivedAt: existing.receivedAt,
          idempotent: true,
          document: existing,
        })
      }
      throw conflict(
        'DUPLICATE_CONTROL',
        `El número de control ${input.controlNumber} ya fue recibido con otro contenido.`,
        { controlNumber: input.controlNumber, existingNumber: existing.number },
      )
    }

    const codeOwner = store.findByVerificationCode(input.verificationCode)
    if (codeOwner) {
      throw conflict(
        'DUPLICATE_VERIFICATION_CODE',
        `El código de verificación ${input.verificationCode} ya está asociado a otro documento.`,
        { verificationCode: input.verificationCode, existingNumber: codeOwner.number },
      )
    }

    const stored: StoredDocument = {
      ...input,
      id: `doc_${randomUUID()}`,
      receivedAt: new Date().toISOString(),
      ackCode: ackCode(input.controlNumber, input.verificationCode),
    }
    store.insert(stored)

    return reply.code(201).send({
      status: 'acuse',
      ackCode: stored.ackCode,
      receivedAt: stored.receivedAt,
      idempotent: false,
      document: stored,
    })
  })

  app.get('/api/v1/documents', async (request) => {
    const parsed = listQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      throw badRequest('INVALID_QUERY', 'Los parámetros de consulta no son válidos.', validationDetails(parsed.error))
    }
    const { kind, limit, offset } = parsed.data
    const all = store.list({ kind })
    const items = all.slice(offset, offset + limit).map((document) => ({
      ...document,
      ack: ackOf(document),
    }))
    return {
      items,
      total: all.length,
      limit,
      offset,
      simulated: true,
    }
  })

  app.get<{ Params: { code: string } }>('/api/v1/documents/:code', async (request) => {
    const parsed = verificationCodeParamSchema.safeParse(request.params.code)
    if (!parsed.success) {
      throw badRequest('INVALID_CODE', 'El código de verificación no es válido.', validationDetails(parsed.error))
    }
    const document = store.findByVerificationCode(parsed.data)
    if (!document) {
      throw notFound(
        'NOT_FOUND',
        `No hay ningún documento recibido con el código ${parsed.data} en este sandbox.`,
      )
    }
    return {
      found: true,
      simulated: true,
      document,
      ack: ackOf(document),
    }
  })

  app.post('/api/v1/reset', async () => {
    store.reset()
    return { reset: true, simulated: true, stats: store.stats() }
  })
}

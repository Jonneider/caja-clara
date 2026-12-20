import { z } from 'zod'

export const documentKindSchema = z.enum(['factura', 'nota_credito'])

export type FiscalDocKind = z.infer<typeof documentKindSchema>

const cents = z
  .number()
  .int('Debe ser un monto entero en centavos')
  .min(0, 'El monto no puede ser negativo')
  .max(9_999_999_999, 'El monto excede el límite de la demo')

const isoDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'Usa una fecha ISO 8601 generada con toISOString()')

/**
 * Contrato de un documento fiscal simulado tal como lo emite la caja:
 * los importes están en centavos y el sello es demostrativo (FNV-1a, no firma digital).
 */
export const fiscalDocumentSchema = z
  .object({
    kind: documentKindSchema,
    number: z
      .string()
      .regex(/^(FACT|NC)-\d{6}$/, 'Número inválido: usa FACT-000000 o NC-000000')
      .refine((value) => value.startsWith('FACT-') || value.startsWith('NC-'), 'Número inválido'),
    controlNumber: z.string().regex(/^\d{2}-\d{6}$/, 'Número de control inválido: usa 00-000000'),
    issuedAt: isoDateTime,
    verificationCode: z
      .string()
      .regex(/^[A-HJ-NP-Z2-9]{8}$/, 'Código de verificación inválido: 8 caracteres del alfabeto Base32'),
    seal: z.string().regex(/^S-[0-9A-F]{16}$/, 'Sello inválido: usa S- seguido de 16 hexagesimales'),
    baseUsdCents: cents,
    taxUsdCents: cents,
    totalUsdCents: cents,
    totalVesCents: cents,
    rateVesPerUsd: z
      .number()
      .positive('La tasa debe ser mayor que cero')
      .max(10_000_000, 'La tasa excede el límite de la demo'),
    issuerName: z.string().trim().min(2, 'Indica la razón social del emisor').max(120),
    issuerRif: z.string().regex(/^[JVEPG]-\d{8}-\d$/, 'RIF del emisor inválido: usa J-12345678-9'),
    customerName: z.string().trim().min(1, 'Indica el nombre del receptor').max(120),
    customerTaxId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^([JVEPG]-\d{8}-\d|[VE]-\d{6,9})?$/, 'RIF o cédula del receptor inválido'),
    relatedInvoiceNumber: z
      .string()
      .regex(/^FACT-\d{6}$/, 'Factura relacionada inválida: usa FACT-000000')
      .optional(),
  })
  .superRefine((value, context) => {
    if (value.kind === 'factura' && !value.number.startsWith('FACT-')) {
      context.addIssue({
        code: 'custom',
        path: ['number'],
        message: 'Una factura debe numerarse como FACT-000000',
      })
    }
    if (value.kind === 'nota_credito' && !value.number.startsWith('NC-')) {
      context.addIssue({
        code: 'custom',
        path: ['number'],
        message: 'Una nota de crédito debe numerarse como NC-000000',
      })
    }
    if (value.kind === 'nota_credito' && !value.relatedInvoiceNumber) {
      context.addIssue({
        code: 'custom',
        path: ['relatedInvoiceNumber'],
        message: 'Una nota de crédito debe indicar la factura relacionada',
      })
    }
  })

export type FiscalDocumentInput = z.infer<typeof fiscalDocumentSchema>

export const verificationCodeParamSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z2-9]{8}$/, 'Código de verificación inválido')

export const listQuerySchema = z.object({
  kind: documentKindSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
})

export function validationDetails(error: z.ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || '(documento)',
    message: issue.message,
  }))
}

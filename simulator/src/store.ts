import type { FiscalDocKind, FiscalDocumentInput } from './schemas.js'

export interface StoredDocument extends FiscalDocumentInput {
  id: string
  receivedAt: string
  ackCode: string
}

export interface StoreStats {
  documents: number
  facturas: number
  notasCredito: number
}

export interface DocumentStore {
  insert(document: StoredDocument): void
  findByControlNumber(controlNumber: string): StoredDocument | undefined
  findByVerificationCode(code: string): StoredDocument | undefined
  list(filter: { kind?: FiscalDocKind | undefined }): StoredDocument[]
  stats(): StoreStats
  reset(): void
}

/** Almacén en memoria: el sandbox es efímero y se reinicia con cada proceso. */
export function createMemoryStore(): DocumentStore {
  let documents: StoredDocument[] = []
  let byControl = new Map<string, StoredDocument>()
  let byCode = new Map<string, StoredDocument>()

  const rebuild = () => {
    byControl = new Map(documents.map((document) => [document.controlNumber, document]))
    byCode = new Map(documents.map((document) => [document.verificationCode, document]))
  }

  return {
    insert(document) {
      documents = [...documents, document]
      rebuild()
    },
    findByControlNumber(controlNumber) {
      return byControl.get(controlNumber)
    },
    findByVerificationCode(code) {
      return byCode.get(code)
    },
    list(filter) {
      return documents
        .filter((document) => !filter.kind || document.kind === filter.kind)
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id))
    },
    stats() {
      const facturas = documents.filter((document) => document.kind === 'factura').length
      return {
        documents: documents.length,
        facturas,
        notasCredito: documents.length - facturas,
      }
    },
    reset() {
      documents = []
      byControl = new Map()
      byCode = new Map()
    },
  }
}

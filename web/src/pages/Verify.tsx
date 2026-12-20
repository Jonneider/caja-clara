import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FlaskConical,
  Search,
  SearchX,
  ShieldAlert,
} from 'lucide-react'
import { BrandMark } from '@/components/icons'
import { QrCode } from '@/components/QrCode'
import { OutboxBadge } from '@/components/sale-ui'
import { buildVerificationUrl, verificationBaseUrl } from '@/domain/fiscal'
import { formatUsd, formatVes } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { useDb } from '@/store/db'

export default function Verify() {
  const { code: rawCode } = useParams<{ code: string }>()
  const db = useDb()
  const navigate = useNavigate()
  const code = (rawCode ?? '').trim().toUpperCase()
  const [input, setInput] = useState(code)

  useEffect(() => {
    setInput(code)
  }, [code])

  const doc = db.fiscalDocs.find((entry) => entry.verificationCode.toUpperCase() === code)
  const event = doc ? db.outbox.find((entry) => entry.docId === doc.id) : undefined
  const sale = doc ? db.sales.find((entry) => entry.id === doc.saleId) : undefined
  const verifyUrl = doc ? buildVerificationUrl(verificationBaseUrl(), doc.verificationCode) : ''
  const recentDocs = [...db.fiscalDocs].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).slice(0, 5)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const next = input.trim().toUpperCase()
    if (!next) return
    navigate(`/verificar/${next}`)
  }

  return (
    <div className="relative min-h-dvh bg-paper">
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden />

      <header className="relative border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark />
            <div>
              <p className="font-display text-lg font-semibold leading-none tracking-tight text-ink">Caja Clara</p>
              <p className="mt-1 text-[0.6rem] uppercase tracking-[0.16em] text-muted">Verificación · demo</p>
            </div>
          </Link>
          <Link to="/" className="btn btn-outline btn-sm">
            Ir a la demo
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      <main className="relative mx-auto max-w-4xl px-5 py-9 sm:py-12">
        <div className="text-center">
          <span className="badge badge-warn">
            <FlaskConical className="size-3" aria-hidden />
            Verificación simulada
          </span>
          <h1 className="display mt-3 text-[clamp(2rem,4.5vw,3rem)] text-ink">Verificar documento</h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Comprueba si un código corresponde a un documento emitido en esta demo de Caja Clara. La consulta se
            resuelve contra los datos guardados en este navegador.
          </p>
        </div>

        <form onSubmit={submit} className="mx-auto mt-6 flex max-w-xl flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              className="input h-11 pl-9 font-mono uppercase tracking-[0.12em]"
              placeholder="Código de verificación (8 caracteres)"
              value={input}
              onChange={(event) => setInput(event.target.value.toUpperCase())}
              maxLength={12}
              aria-label="Código de verificación"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={!input.trim()}>
            Verificar
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </form>

        {doc ? (
          <article className="rise-in card mt-7 overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#bfe8d5] bg-[#f2fbf7] px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
                  <CheckCircle2 className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-[#076746]">
                    Documento simulado encontrado
                  </p>
                  <p className="mt-0.5 font-mono text-[0.7rem] text-[#075c3f]">
                    Código <span className="font-semibold">{doc.verificationCode}</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={doc.kind === 'factura' ? 'badge badge-info' : 'badge badge-accent'}>
                  {doc.kind === 'factura' ? 'Factura' : 'Nota de crédito'}
                </span>
                <OutboxBadge event={event} />
              </div>
            </div>

            <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_11rem]">
              <div>
                <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Emisor</dt>
                    <dd className="mt-1 text-[0.8rem] font-semibold text-ink">{doc.issuerName}</dd>
                    <dd className="font-mono text-[0.68rem] text-ink-soft">RIF {doc.issuerRif}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Receptor</dt>
                    <dd className="mt-1 text-[0.8rem] font-semibold text-ink">{doc.customerName}</dd>
                    <dd className="font-mono text-[0.68rem] text-ink-soft">{doc.customerTaxId || 'Consumidor final'}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Número</dt>
                    <dd className="mt-1 font-mono text-[0.8rem] font-semibold text-ink">{doc.number}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Número de control</dt>
                    <dd className="mt-1 font-mono text-[0.8rem] font-semibold text-ink">{doc.controlNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Fecha de emisión</dt>
                    <dd className="mt-1 text-[0.76rem] font-medium text-ink">{formatDateTime(doc.issuedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Tasa demo</dt>
                    <dd className="mt-1 font-mono text-[0.76rem] font-medium text-ink">
                      Bs {doc.rateVesPerUsd.toLocaleString('es-VE', { minimumFractionDigits: 2 })} / $
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 rounded-xl border border-line bg-paper/55 p-4">
                  <div className="flex items-center justify-between gap-3 text-[0.74rem]">
                    <span className="text-muted">Base imponible</span>
                    <span className="font-mono font-medium text-ink">{formatUsd(doc.baseUsdCents)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-3 text-[0.74rem]">
                    <span className="text-muted">IVA</span>
                    <span className="font-mono font-medium text-ink">{formatUsd(doc.taxUsdCents)}</span>
                  </div>
                  <div className="receipt-dash my-2.5" />
                  <div className="flex items-end justify-between gap-3">
                    <span className="text-[0.7rem] font-semibold text-ink-soft">Total USD</span>
                    <span className="font-display text-2xl font-semibold tracking-tight text-ink">{formatUsd(doc.totalUsdCents)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-[0.74rem]">
                    <span className="text-muted">Total Bs</span>
                    <span className="font-mono font-medium text-ink">{formatVes(doc.totalVesCents)}</span>
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-muted">Sello demostrativo</p>
                  <p className="mt-1 break-all rounded-lg bg-paper px-3 py-2 font-mono text-[0.64rem] leading-relaxed text-ink-soft">
                    {doc.seal}
                  </p>
                  <p className="mt-1.5 text-[0.62rem] leading-relaxed text-muted">
                    Sello FNV-1a de 64 bits con fines demostrativos. No es una firma digital ni un hash criptográfico.
                  </p>
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
                  {event?.status === 'acuse' ? (
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-ok" aria-hidden />
                  ) : (
                    <Clock3 className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden />
                  )}
                  <div className="min-w-0 text-[0.66rem] leading-relaxed text-ink-soft">
                    {event?.status === 'acuse' ? (
                      <>
                        Acuse simulado <span className="font-mono font-semibold text-ok">{event.ackCode ?? 'ACK'}</span>
                        {event.ackAt ? ` · ${formatDateTime(event.ackAt)}` : ''}
                      </>
                    ) : (
                      'Documento emitido localmente; todavía no tiene acuse del proveedor simulado.'
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center gap-3 lg:items-end">
                <QrCode value={verifyUrl} size={144} alt={`QR de verificación ${doc.verificationCode}`} />
                <p className="text-center font-mono text-[0.64rem] font-semibold tracking-[0.12em] text-ink-soft lg:text-right">
                  {doc.verificationCode}
                </p>
                {sale ? (
                  <Link to={`/comprobantes/${sale.id}`} className="btn btn-primary btn-sm w-full">
                    Ver comprobante
                    <ExternalLink className="size-3.5" aria-hidden />
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="flex items-start gap-2.5 border-t border-line bg-warn-soft/50 px-5 py-3.5 sm:px-6">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-[#8a4307]" aria-hidden />
              <p className="text-[0.66rem] leading-relaxed text-[#7c4a06]">
                Este documento fue generado por la demo de portafolio Caja Clara. Es una <strong>simulación</strong>:
                no fue emitido ante el SENIAT, no tiene validez fiscal y no acredita una operación real.
              </p>
            </div>
          </article>
        ) : (
          <div className="rise-in card mt-7 overflow-hidden">
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-danger-soft text-danger">
                <SearchX className="size-6" aria-hidden />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold tracking-tight text-ink">Código no encontrado</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
                No hay ningún documento con el código <span className="font-mono font-semibold text-ink">{code || '—'}</span> en
                este navegador.
              </p>
              <p className="mt-2 max-w-md text-[0.72rem] leading-relaxed text-muted">
                Caja Clara es una demo local-first: los documentos viven en el almacenamiento del navegador donde se
                emitieron. Si abriste este enlace en otro dispositivo o navegador, no habrá coincidencia.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Link to="/" className="btn btn-primary">
                  Ir a la demo
                </Link>
                <Link to="/fiscal" className="btn btn-outline">
                  Abrir centro fiscal
                </Link>
              </div>
            </div>

            {recentDocs.length > 0 ? (
              <div className="border-t border-line bg-paper/45 px-5 py-4 sm:px-6">
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-muted">
                  Códigos disponibles en este navegador
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recentDocs.map((entry) => (
                    <Link
                      key={entry.id}
                      to={`/verificar/${entry.verificationCode}`}
                      className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-mono text-[0.66rem] font-semibold text-ink-soft transition-colors hover:border-brand hover:text-brand"
                    >
                      {entry.verificationCode}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        <p className="mx-auto mt-8 max-w-2xl text-center text-[0.62rem] leading-relaxed text-muted">
          Caja Clara · demo de portafolio de Jonneider Almeida. Sin validez fiscal. Los datos se guardan solo en el
          navegador donde se usa la demo.
        </p>
      </main>
    </div>
  )
}

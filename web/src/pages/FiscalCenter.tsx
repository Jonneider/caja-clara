import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  FlaskConical,
  Hash,
  Percent,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { OutboxBadge } from '@/components/sale-ui'
import { PageHeader } from '@/components/ui'
import { creditNoteNumber, invoiceNumber, receiptNumber } from '@/domain/fiscal'
import { formatUsd } from '@/domain/money'
import { cn } from '@/lib/cn'
import { formatDateTime, relativeMinutes } from '@/lib/format'
import { actions, useDb } from '@/store/db'
import { toast } from '@/store/toast'

export default function FiscalCenter() {
  const db = useDb()
  const navigate = useNavigate()
  const [rateInput, setRateInput] = useState(String(db.settings.rateVesPerUsd))
  const [processing, setProcessing] = useState(false)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [codeInput, setCodeInput] = useState('')

  const fiscal = db.settings.fiscal
  const pending = useMemo(() => db.outbox.filter((event) => event.status === 'pendiente'), [db.outbox])
  const acknowledged = useMemo(() => db.outbox.filter((event) => event.status === 'acuse'), [db.outbox])
  const docById = useMemo(() => new Map(db.fiscalDocs.map((doc) => [doc.id, doc])), [db.fiscalDocs])
  const outbox = useMemo(
    () =>
      [...db.outbox].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pendiente' ? -1 : 1
        return b.createdAt.localeCompare(a.createdAt)
      }),
    [db.outbox],
  )
  const docs = useMemo(
    () => [...db.fiscalDocs].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    [db.fiscalDocs],
  )
  const invoiceDocs = docs.filter((doc) => doc.kind === 'factura').length
  const noteDocs = docs.length - invoiceDocs
  const latestDoc = docs[0]
  const counters = db.settings.counters

  const saveRate = (event: React.FormEvent) => {
    event.preventDefault()
    const value = Number(rateInput.replace(',', '.'))
    try {
      actions.updateRate(value)
      toast(`Tasa demo actualizada a Bs ${value.toLocaleString('es-VE', { maximumFractionDigits: 4 })} / $.`)
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : 'No se pudo actualizar la tasa.', 'error')
    }
  }

  const toggleOnline = () => {
    const next = !fiscal.online
    actions.setFiscalOnline(next)
    toast(
      next
        ? 'Conexión del sandbox activada. Ya puedes transmitir la cola.'
        : 'Modo contingencia activado: la caja seguirá encolando documentos sin transmitirlos.',
      next ? 'success' : 'info',
    )
  }

  const processAll = () => {
    if (pending.length === 0 || processing || !fiscal.online) return
    setProcessing(true)
    window.setTimeout(() => {
      try {
        const result = actions.processOutbox()
        toast(
          `${result.processed} evento${result.processed === 1 ? '' : 's'} transmitido${result.processed === 1 ? '' : 's'} con acuse simulado.`,
        )
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'No se pudo procesar la cola.', 'error')
      } finally {
        setProcessing(false)
      }
    }, 800)
  }

  const transmitOne = (id: string) => {
    if (sendingId || processing || !fiscal.online) return
    setSendingId(id)
    window.setTimeout(() => {
      try {
        actions.transmitEvent(id)
        toast('Evento transmitido · acuse simulado recibido.')
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'No se pudo transmitir el evento.', 'error')
      } finally {
        setSendingId(null)
      }
    }, 600)
  }

  const verify = (event: React.FormEvent) => {
    event.preventDefault()
    const code = codeInput.trim().toUpperCase()
    if (!code) return
    navigate(`/verificar/${code}`)
  }

  return (
    <div className="fade-in mx-auto max-w-[86rem]">
      <PageHeader
        eyebrow="Arquitectura"
        title="Sandbox fiscal"
        subtitle="Una réplica del flujo de facturación: emisión local, sello de integridad, cola outbox y acuse del proveedor simulado. Todo corre en tu navegador."
        actions={
          <>
            {latestDoc ? (
              <Link to={`/verificar/${latestDoc.verificationCode}`} className="btn btn-outline">
                <ShieldCheck className="size-4" aria-hidden />
                Probar verificación
              </Link>
            ) : null}
            <button
              type="button"
              className={cn('btn', pending.length > 0 ? 'btn-primary' : 'btn-outline')}
              onClick={processAll}
              disabled={pending.length === 0 || processing || !fiscal.online}
              title={!fiscal.online ? 'Activa la conexión para transmitir' : undefined}
            >
              {processing ? (
                <RefreshCw className="size-4 animate-spin" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
              {processing ? 'Procesando cola…' : pending.length > 0 ? `Procesar cola (${pending.length})` : 'Cola al día'}
            </button>
          </>
        }
      />

      <div className="mb-4 flex items-start gap-3 rounded-2xl border border-[#f3ddb0] bg-warn-soft/60 px-4 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-[#8a4307]">
          <ShieldAlert className="size-4" aria-hidden />
        </span>
        <div>
          <p className="text-[0.8rem] font-semibold text-[#6f3b05]">Simulación con fines de portafolio</p>
          <p className="mt-0.5 max-w-4xl text-[0.7rem] leading-relaxed text-[#7c4a06]">
            Caja Clara no está conectada al SENIAT ni a un proveedor de facturación autorizado. Los números de
            control, sellos, QR y acuses son demostrativos y <strong>no tienen validez fiscal</strong>. El sello usa
            una función de integridad no criptográfica; no es una firma digital.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Documentos fiscales</p>
            <FileText className="size-4 text-brand" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{docs.length}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">{invoiceDocs} facturas · {noteDocs} notas de crédito</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">En cola</p>
            <Clock3 className={cn('size-4', pending.length > 0 ? 'text-warn' : 'text-muted')} aria-hidden />
          </div>
          <p className={cn('mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight', pending.length > 0 ? 'text-warn' : 'text-ink')}>
            {pending.length}
          </p>
          <p className="mt-1.5 text-[0.64rem] text-muted">
            {pending.length === 0 ? 'Sin eventos pendientes' : 'Esperando transmisión o acuse'}
          </p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Acuses recibidos</p>
            <CheckCircle2 className="size-4 text-ok" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{acknowledged.length}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Respuestas simuladas del proveedor</p>
        </section>
        <section className="relative overflow-hidden rounded-2xl bg-night p-4 text-surface">
          <div className="paper-noise absolute inset-0 opacity-25" aria-hidden />
          <div className="relative">
            <div className="flex items-center justify-between">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-surface/45">Conexión</p>
              {fiscal.online ? <Wifi className="size-4 text-mint" aria-hidden /> : <WifiOff className="size-4 text-[#ffb3bd]" aria-hidden />}
            </div>
            <p className={cn('mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight', fiscal.online ? 'text-mint' : 'text-[#ffb3bd]')}>
              {fiscal.online ? 'En línea' : 'Contingencia'}
            </p>
            <p className="mt-1.5 text-[0.64rem] text-surface/50">
              {fiscal.lastSyncAt ? `Último acuse ${relativeMinutes(fiscal.lastSyncAt)}` : 'Aún sin acuses'}
            </p>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="card min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <Send className="size-4 text-brand" aria-hidden />
                <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Cola de salida · outbox</h2>
                {pending.length > 0 ? <span className="badge badge-warn">{pending.length} pendiente{pending.length === 1 ? '' : 's'}</span> : <span className="badge badge-ok">Al día</span>}
              </div>
              <p className="mt-1 max-w-2xl text-[0.7rem] leading-relaxed text-muted">
                Cada factura o nota de crédito encola un evento. Al transmitirlo, el simulador responde con un código
                de acuse. En contingencia, los eventos esperan sin bloquear la caja.
              </p>
            </div>
          </div>

          {!fiscal.online ? (
            <div className="flex flex-wrap items-center gap-2 border-b border-[#f3ddb0] bg-warn-soft/60 px-5 py-2.5 text-[0.7rem] text-[#7c4a06]">
              <WifiOff className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                Modo contingencia activo. Los cobros siguen funcionando y los documentos quedan encolados.
              </span>
              <button type="button" className="font-semibold underline underline-offset-2" onClick={toggleOnline}>
                Reactivar conexión
              </button>
            </div>
          ) : null}

          {outbox.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">Aún no hay eventos fiscales en la cola.</p>
          ) : (
            <div className="table-wrap max-h-[27rem] overflow-y-auto">
              <table className="data [&_td]:px-3 [&_th]:px-3">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>Documento</th>
                    <th>Estado</th>
                    <th className="text-center">Intentos</th>
                    <th>Creado</th>
                    <th>Acuse</th>
                    <th className="text-right">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {outbox.map((event) => {
                    const doc = docById.get(event.docId)
                    const isSending = sendingId === event.id
                    return (
                      <tr key={event.id}>
                        <td>
                          <p className="font-mono text-[0.74rem] font-semibold text-ink">{doc?.number ?? '—'}</p>
                          <p className="text-[0.6rem] text-muted">
                            {event.kind === 'factura' ? 'Factura' : 'Nota de crédito'}
                            {doc ? (
                              <>
                                {' · '}
                                <span className="whitespace-nowrap">{doc.controlNumber}</span>
                              </>
                            ) : null}
                          </p>
                        </td>
                        <td>
                          <OutboxBadge event={event} />
                        </td>
                        <td className="text-center font-mono text-[0.72rem] text-ink-soft">{event.attempts}</td>
                        <td className="whitespace-nowrap text-[0.64rem] text-muted">{formatDateTime(event.createdAt)}</td>
                        <td>
                          {event.status === 'acuse' ? (
                            <>
                              <p className="whitespace-nowrap font-mono text-[0.66rem] font-semibold text-ok">{event.ackCode ?? 'ACK'}</p>
                              <p className="whitespace-nowrap text-[0.6rem] text-muted">{event.ackAt ? formatDateTime(event.ackAt) : ''}</p>
                            </>
                          ) : (
                            <span className="text-[0.64rem] text-muted">{event.lastError ?? 'Sin respuesta aún'}</span>
                          )}
                        </td>
                        <td className="text-right">
                          {event.status === 'pendiente' ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => transmitOne(event.id)}
                              disabled={!fiscal.online || isSending || processing}
                              title={!fiscal.online ? 'Activa la conexión para transmitir' : undefined}
                            >
                              {isSending ? (
                                <RefreshCw className="size-3.5 animate-spin" aria-hidden />
                              ) : (
                                <Send className="size-3.5" aria-hidden />
                              )}
                              {isSending ? 'Enviando…' : 'Transmitir'}
                            </button>
                          ) : (
                            <span className="text-[0.64rem] text-muted">Completado</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card min-w-0 p-5">
          <div className="flex items-center gap-2">
            <Wifi className="size-4 text-brand" aria-hidden />
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Conexión y parámetros</h2>
          </div>

          <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-line bg-paper/55 px-3.5 py-3">
            <div>
              <p className="text-[0.76rem] font-semibold text-ink">Conexión del sandbox</p>
              <p className="mt-0.5 text-[0.66rem] leading-relaxed text-muted">
                {fiscal.online
                  ? 'Activa: los eventos pendientes pueden transmitirse y recibir acuse.'
                  : 'Contingencia: se encolan documentos, pero no se transmiten acuses.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={fiscal.online}
              aria-label="Conexión del sandbox"
              onClick={toggleOnline}
              className={cn(
                'relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors',
                fiscal.online ? 'bg-ok' : 'bg-muted/60',
              )}
            >
              <span
                className={cn(
                  'absolute top-1 size-5 rounded-full bg-white shadow transition-transform',
                  fiscal.online ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>

          <form onSubmit={saveRate} className="mt-4">
            <label className="label" htmlFor="fiscal-rate">
              Tasa demo (Bs por USD)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted">Bs</span>
                <input
                  id="fiscal-rate"
                  className="input pl-9 font-mono"
                  inputMode="decimal"
                  value={rateInput}
                  onChange={(event) => setRateInput(event.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-outline">
                <Percent className="size-3.5" aria-hidden />
                Guardar
              </button>
            </div>
            <p className="field-hint">
              Tasa ficticia y configurable. Se usa para convertir Bs y mostrar equivalencias; no consulta ninguna
              fuente real.
            </p>
          </form>

          <dl className="mt-4 space-y-2 rounded-xl border border-line bg-paper/40 px-3.5 py-3 text-[0.7rem]">
            <div className="flex items-start justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-muted">
                <Building2 className="size-3.5" aria-hidden />
                Emisor
              </dt>
              <dd className="text-right font-medium text-ink">{db.settings.business.legalName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">RIF emisor</dt>
              <dd className="font-mono font-semibold text-ink">{db.settings.business.rif}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Proveedor</dt>
              <dd className="text-right font-medium text-ink">{fiscal.provider}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Ambiente</dt>
              <dd>
                <span className="badge badge-warn">sandbox</span>
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-muted">
                <Hash className="size-3.5" aria-hidden />
                Series
              </dt>
              <dd className="font-mono text-[0.66rem] text-ink-soft">
                Factura {fiscal.seriesFactura} · Nota {fiscal.seriesNota}
              </dd>
            </div>
          </dl>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-line bg-surface px-2.5 py-2">
              <p className="text-[0.56rem] font-semibold uppercase tracking-[0.1em] text-muted">Próximo recibo</p>
              <p className="mt-0.5 font-mono text-[0.7rem] font-semibold text-ink">{receiptNumber(counters.receipt)}</p>
            </div>
            <div className="rounded-lg border border-line bg-surface px-2.5 py-2">
              <p className="text-[0.56rem] font-semibold uppercase tracking-[0.1em] text-muted">Próxima factura</p>
              <p className="mt-0.5 font-mono text-[0.7rem] font-semibold text-ink">{invoiceNumber(counters.invoice)}</p>
            </div>
            <div className="rounded-lg border border-line bg-surface px-2.5 py-2">
              <p className="text-[0.56rem] font-semibold uppercase tracking-[0.1em] text-muted">Próxima nota</p>
              <p className="mt-0.5 font-mono text-[0.7rem] font-semibold text-ink">{creditNoteNumber(counters.creditNote)}</p>
            </div>
            <div className="rounded-lg border border-line bg-surface px-2.5 py-2">
              <p className="text-[0.56rem] font-semibold uppercase tracking-[0.1em] text-muted">Control factura</p>
              <p className="mt-0.5 font-mono text-[0.7rem] font-semibold text-ink">
                {fiscal.seriesFactura}-{String(counters.facturaControl).padStart(6, '0')}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="card mt-4 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="size-4 text-brand" aria-hidden />
              <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Documentos emitidos</h2>
              <span className="badge badge-muted">{docs.length}</span>
            </div>
            <p className="mt-1 text-[0.7rem] text-muted">
              Facturas y notas de crédito con su número, control, sello y código de verificación.
            </p>
          </div>
          <Link to="/comprobantes" className="btn btn-ghost btn-sm">
            Ver comprobantes
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        {docs.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Todavía no se ha emitido ningún documento fiscal.</p>
        ) : (
          <div className="table-wrap max-h-[30rem] overflow-y-auto">
            <table className="data">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>Documento</th>
                  <th>Tipo</th>
                  <th>Cliente</th>
                  <th>Emitido</th>
                  <th className="text-right">Total</th>
                  <th>Verificación</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <Link to={`/comprobantes/${doc.saleId}`} className="group block">
                        <span className="font-mono text-[0.74rem] font-semibold text-ink group-hover:text-brand">{doc.number}</span>
                        <span className="block text-[0.6rem] text-muted">Control {doc.controlNumber}</span>
                      </Link>
                    </td>
                    <td>
                      <span className={cn('badge', doc.kind === 'factura' ? 'badge-info' : 'badge-accent')}>
                        {doc.kind === 'factura' ? 'Factura' : 'Nota de crédito'}
                      </span>
                    </td>
                    <td>
                      <p className="max-w-[12rem] truncate text-[0.74rem] font-medium text-ink">{doc.customerName}</p>
                      <p className="font-mono text-[0.6rem] text-muted">{doc.customerTaxId || '—'}</p>
                    </td>
                    <td className="whitespace-nowrap text-[0.64rem] text-muted">{formatDateTime(doc.issuedAt)}</td>
                    <td className="whitespace-nowrap text-right font-mono text-[0.74rem] font-semibold text-ink">{formatUsd(doc.totalUsdCents)}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[0.68rem] font-semibold tracking-[0.06em] text-ink-soft">
                          {doc.verificationCode}
                        </span>
                        <Link
                          to={`/verificar/${doc.verificationCode}`}
                          className="grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-paper hover:text-brand"
                          aria-label={`Verificar ${doc.number}`}
                        >
                          <ExternalLink className="size-3.5" aria-hidden />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="card p-5">
          <p className="eyebrow text-muted">Cómo está construido</p>
          <h2 className="mt-1.5 font-display text-lg font-semibold tracking-tight text-ink">Del carrito al acuse</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              {
                icon: FileText,
                title: '1 · Emisión local',
                text: 'La caja calcula base, IVA y total; asigna número y número de control correlativos y guarda el documento.',
              },
              {
                icon: ShieldCheck,
                title: '2 · Sello demostrativo',
                text: 'Se genera un sello FNV-1a de 64 bits con los datos del documento. No es una firma digital ni un hash criptográfico.',
              },
              {
                icon: Send,
                title: '3 · Outbox transaccional',
                text: 'El evento nace pendiente. Si la conexión está en contingencia, espera en la cola sin bloquear el cobro.',
              },
              {
                icon: CheckCircle2,
                title: '4 · Acuse simulado',
                text: 'El proveedor simulado devuelve un código ACK y la fecha de acuse. Todo se guarda en el navegador.',
              },
            ].map((step, index) => {
              const Icon = step.icon
              return (
                <li key={step.title} className="relative rounded-xl border border-line bg-paper/45 p-4">
                  <div className="flex items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="font-mono text-[0.58rem] font-semibold uppercase tracking-[0.12em] text-muted">
                      0{index + 1} / 04
                    </span>
                  </div>
                  <p className="mt-3 text-[0.78rem] font-semibold text-ink">{step.title}</p>
                  <p className="mt-1 text-[0.68rem] leading-relaxed text-muted">{step.text}</p>
                </li>
              )
            })}
          </ol>
          <p className="mt-3 rounded-xl border border-line bg-night px-3.5 py-3 font-mono text-[0.62rem] leading-relaxed text-mint/80">
            buildSale() → FiscalDoc + sello + QR → OutboxEvent(pendiente) → transmitEvent() → OutboxEvent(acuse)
          </p>
        </section>

        <section className="card p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-brand" aria-hidden />
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Verificación por QR</h2>
          </div>
          <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">
            Cada documento incluye un código de 8 caracteres y un QR que abre la vista de verificación. Escribe un
            código para comprobarlo contra los datos de esta demo.
          </p>
          <form onSubmit={verify} className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
              <input
                className="input pl-9 font-mono uppercase tracking-[0.08em]"
                placeholder="Código de 8 caracteres"
                value={codeInput}
                onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
                maxLength={12}
                aria-label="Código de verificación"
              />
            </div>
            <button type="submit" className="btn btn-outline" disabled={!codeInput.trim()}>
              Verificar
            </button>
          </form>
          {latestDoc ? (
            <button
              type="button"
              className="mt-2 text-[0.66rem] font-semibold text-brand hover:underline"
              onClick={() => navigate(`/verificar/${latestDoc.verificationCode}`)}
            >
              Probar con el último documento ({latestDoc.verificationCode})
            </button>
          ) : null}
          <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-paper/40 px-3.5 py-3">
            <p className="text-[0.66rem] font-semibold text-ink">Importante</p>
            <p className="mt-1 text-[0.64rem] leading-relaxed text-muted">
              La verificación es local: consulta los documentos guardados en este navegador. Un código emitido en otro
              dispositivo no se encontrará aquí, y un documento simulado no debe presentarse como comprobante legal.
            </p>
          </div>
          <Link to="/cuadre" className="btn btn-primary mt-4 w-full">
            Ir al cuadre de caja
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react'
import { ConfirmDialog, EmptyState, Modal } from '@/components/ui'
import { formatUsd } from '@/domain/money'
import type { Customer, CustomerInput } from '@/domain/types'
import { formatDate } from '@/lib/format'
import { actions, useDb } from '@/store/db'
import { toast } from '@/store/toast'

const AVATAR_COLORS = ['#2d2ae0', '#0a8f5f', '#b45309', '#c92a3d', '#7c3aed', '#0776ad']

function avatarColor(name: string): string {
  let sum = 0
  for (const character of name) sum += character.charCodeAt(0)
  return AVATAR_COLORS[sum % AVATAR_COLORS.length]!
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

function CustomerForm({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
  const [name, setName] = useState(customer?.name ?? '')
  const [taxId, setTaxId] = useState(customer?.taxId ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [city, setCity] = useState(customer?.city ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setPending(true)
    window.setTimeout(() => {
      try {
        const input: CustomerInput = {
          name,
          taxId: taxId.trim() || null,
          email: email.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
        }
        const saved = actions.saveCustomer(input, customer?.id)
        toast(customer ? `${saved.name} actualizado.` : `${saved.name} agregado a clientes.`)
        onClose()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cliente.')
      } finally {
        setPending(false)
      }
    }, 220)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={customer ? 'Editar cliente' : 'Nuevo cliente'}
      description="El RIF o la cédula son necesarios para emitir facturas fiscales simuladas. El resto de datos es opcional."
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </button>
          <button type="submit" form="customer-form" className="btn btn-primary" disabled={pending}>
            {pending ? <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden /> : null}
            {customer ? 'Guardar cambios' : 'Crear cliente'}
          </button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="customer-name">
              Nombre o razón social
            </label>
            <input
              id="customer-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Estudio Aurora C.A."
              maxLength={80}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="customer-taxid">
              RIF o cédula
            </label>
            <input
              id="customer-taxid"
              className="input font-mono uppercase"
              value={taxId}
              onChange={(event) => setTaxId(event.target.value)}
              placeholder="J-40112233-4 o V-18765432"
              maxLength={14}
            />
            <p className="field-hint">Formato RIF: J-12345678-9. Cédula: V-12345678.</p>
          </div>
          <div>
            <label className="label" htmlFor="customer-phone">
              Teléfono
            </label>
            <input
              id="customer-phone"
              className="input"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+58 414 555-0101"
              maxLength={24}
            />
          </div>
          <div>
            <label className="label" htmlFor="customer-email">
              Correo
            </label>
            <input
              id="customer-email"
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="compras@empresa.com"
              maxLength={90}
            />
          </div>
          <div>
            <label className="label" htmlFor="customer-city">
              Ciudad
            </label>
            <input
              id="customer-city"
              className="input"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="Guatire"
              maxLength={40}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="customer-address">
              Dirección fiscal
            </label>
            <input
              id="customer-address"
              className="input"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Calle, edificio, piso, oficina…"
              maxLength={120}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-[#f1c6cc] bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}

export default function Customers() {
  const db = useDb()
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState<{ customer?: Customer } | null>(null)
  const [deleting, setDeleting] = useState<Customer | null>(null)
  const [deletePending, setDeletePending] = useState(false)

  const totals = useMemo(() => {
    const map = new Map<string, { total: number; count: number; last: string | null }>()
    for (const sale of db.sales) {
      if (!sale.customer.id || sale.status !== 'pagado') continue
      const current = map.get(sale.customer.id) ?? { total: 0, count: 0, last: null }
      current.total += sale.totalUsdCents
      current.count += 1
      if (!current.last || sale.createdAt > current.last) current.last = sale.createdAt
      map.set(sale.customer.id, current)
    }
    return map
  }, [db.sales])

  const stats = useMemo(() => {
    const withTaxId = db.customers.filter((customer) => Boolean(customer.taxId)).length
    const cities = new Set(db.customers.map((customer) => customer.city).filter(Boolean)).size
    const withPurchases = db.customers.filter((customer) => (totals.get(customer.id)?.count ?? 0) > 0).length
    const revenue = [...totals.values()].reduce((sum, entry) => sum + entry.total, 0)
    return { total: db.customers.length, withTaxId, cities, withPurchases, revenue }
  }, [db.customers, totals])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return [...db.customers]
      .filter((customer) => {
        if (!term) return true
        return (
          customer.name.toLowerCase().includes(term) ||
          (customer.taxId ?? '').toLowerCase().includes(term) ||
          (customer.email ?? '').toLowerCase().includes(term) ||
          (customer.city ?? '').toLowerCase().includes(term)
        )
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [db.customers, query])

  const confirmDelete = () => {
    if (!deleting) return
    setDeletePending(true)
    window.setTimeout(() => {
      try {
        actions.deleteCustomer(deleting.id)
        toast(`${deleting.name} eliminado.`)
        setDeleting(null)
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'No se pudo eliminar el cliente.', 'error')
        setDeleting(null)
      } finally {
        setDeletePending(false)
      }
    }, 240)
  }

  return (
    <div className="fade-in mx-auto max-w-[86rem]">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">Directorio</p>
          <h1 className="display mt-1.5 text-[clamp(1.8rem,3vw,2.4rem)] text-ink">Clientes</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Datos fiscales y de contacto para emitir facturas simuladas y entender quién compra más en Café Aurora.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditor({})}>
          <Plus className="size-4" aria-hidden />
          Nuevo cliente
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Clientes</p>
            <Users className="size-4 text-brand" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{stats.total}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">{stats.withPurchases} con compras registradas</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Con RIF o cédula</p>
            <Building2 className="size-4 text-ink-soft" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{stats.withTaxId}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Listos para factura fiscal simulada</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Ciudades</p>
            <MapPin className="size-4 text-accent" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{stats.cities}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Cobertura registrada en la demo</p>
        </section>
        <section className="relative overflow-hidden rounded-2xl bg-night p-4 text-surface">
          <div className="paper-noise absolute inset-0 opacity-25" aria-hidden />
          <div className="relative">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-surface/45">Facturado a clientes</p>
            <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight">{formatUsd(stats.revenue)}</p>
            <p className="mt-1.5 text-[0.64rem] text-surface/50">Solo comprobantes activos</p>
          </div>
        </section>
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              className="input pl-9"
              placeholder="Buscar por nombre, RIF, correo o ciudad…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Buscar clientes"
            />
          </div>
          <span className="text-[0.66rem] text-muted">
            {filtered.length} de {db.customers.length} clientes
          </span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<UserRound className="size-6" aria-hidden />}
            title="No hay clientes con ese término"
            description="Prueba con otro nombre, RIF o ciudad, o crea un cliente nuevo para facturarle en la caja."
            action={
              <button type="button" className="btn btn-primary" onClick={() => setEditor({})}>
                <Plus className="size-4" aria-hidden />
                Nuevo cliente
              </button>
            }
          />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((customer) => {
              const summary = totals.get(customer.id)
              const color = avatarColor(customer.name)
              return (
                <article key={customer.id} className="flex flex-col rounded-xl border border-line bg-surface p-4 transition-shadow hover:shadow-md">
                  <div className="flex items-start gap-3">
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-xl font-display text-sm font-semibold text-white"
                      style={{ backgroundColor: color }}
                      aria-hidden
                    >
                      {initialsOf(customer.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.84rem] font-semibold text-ink">{customer.name}</p>
                      <p className="mt-0.5 font-mono text-[0.64rem] text-muted">
                        {customer.taxId ?? 'Sin RIF / cédula'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        className="grid size-8 place-items-center rounded-lg text-muted hover:bg-paper hover:text-brand"
                        onClick={() => setEditor({ customer })}
                        aria-label={`Editar ${customer.name}`}
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                        onClick={() => setDeleting(customer)}
                        aria-label={`Eliminar ${customer.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  <ul className="mt-3 space-y-1.5 text-[0.68rem] text-ink-soft">
                    <li className="flex items-center gap-2">
                      <Mail className="size-3.5 shrink-0 text-muted" aria-hidden />
                      <span className="truncate">{customer.email ?? 'Sin correo'}</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Phone className="size-3.5 shrink-0 text-muted" aria-hidden />
                      <span className="truncate">{customer.phone ?? 'Sin teléfono'}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />
                      <span className="line-clamp-2">
                        {[customer.address, customer.city].filter(Boolean).join(', ') || 'Sin dirección'}
                      </span>
                    </li>
                  </ul>

                  <div className="mt-3 flex items-end justify-between gap-2 rounded-lg bg-paper/70 px-3 py-2.5">
                    <div>
                      <p className="text-[0.58rem] font-semibold uppercase tracking-[0.1em] text-muted">Compras activas</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-ink">{formatUsd(summary?.total ?? 0)}</p>
                      <p className="text-[0.6rem] text-muted">
                        {summary?.count ?? 0} comprobante{summary?.count === 1 ? '' : 's'}
                        {summary?.last ? ` · último ${formatDate(summary.last)}` : ''}
                      </p>
                    </div>
                    <Link
                      to={`/comprobantes?q=${encodeURIComponent(customer.name)}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[0.64rem] font-semibold text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                    >
                      <ReceiptText className="size-3" aria-hidden />
                      Ver
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <p className="mt-3 text-[0.62rem] leading-relaxed text-muted">
        Los clientes con comprobantes asociados no se pueden eliminar: primero se conserva el historial. Los datos
        son de ejemplo y viven solo en este navegador.
      </p>

      {editor ? <CustomerForm customer={editor.customer} onClose={() => setEditor(null)} /> : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar cliente"
        message={
          deleting
            ? `¿Eliminar a ${deleting.name}? Si tiene comprobantes asociados, la demo no permitirá borrarlo para no romper el historial.`
            : ''
        }
        confirmLabel="Eliminar cliente"
        tone="danger"
        onConfirm={confirmDelete}
        onClose={() => {
          if (!deletePending) setDeleting(null)
        }}
        isPending={deletePending}
      />
    </div>
  )
}

import { useMemo, useState } from 'react'
import {
  Check,
  Coffee,
  Package,
  Pencil,
  Plus,
  Search,
  Tag,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react'
import { PRODUCT_COLOR_OPTIONS, PRODUCT_COLORS, PRODUCT_ICON_OPTIONS, ProductGlyph } from '@/components/icons'
import { EmptyState, Modal } from '@/components/ui'
import { centsToInput, formatUsd, formatVes, parseAmountToCents, taxRateLabel } from '@/domain/money'
import type { Product, ProductColor, ProductIconName, ProductInput, TaxTreatment } from '@/domain/types'
import { cn } from '@/lib/cn'
import { actions, useDb } from '@/store/db'
import { toast } from '@/store/toast'

function ProductForm({
  product,
  onClose,
}: {
  product?: Product
  onClose: () => void
}) {
  const db = useDb()
  const [name, setName] = useState(product?.name ?? '')
  const [sku, setSku] = useState(product?.sku ?? '')
  const [category, setCategory] = useState(product?.category ?? '')
  const [price, setPrice] = useState(product ? centsToInput(product.priceUsdCents) : '')
  const [taxTreatment, setTaxTreatment] = useState<TaxTreatment>(product?.taxTreatment ?? 'gravado')
  const [taxRateBps, setTaxRateBps] = useState(product?.taxRateBps ?? 1600)
  const [icon, setIcon] = useState<ProductIconName>(product?.icon ?? 'coffee')
  const [color, setColor] = useState<ProductColor>(product?.color ?? 'amber')
  const [active, setActive] = useState(product?.active ?? true)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const categories = useMemo(() => [...new Set(db.products.map((entry) => entry.category))], [db.products])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setPending(true)
    window.setTimeout(() => {
      try {
        const input: ProductInput = {
          name,
          sku,
          category,
          priceUsdCents: parseAmountToCents(price),
          taxRateBps,
          taxTreatment,
          icon,
          color,
          active,
        }
        const saved = actions.saveProduct(input, product?.id)
        toast(product ? `${saved.name} actualizado.` : `${saved.name} agregado al catálogo.`)
        onClose()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo guardar el producto.')
      } finally {
        setPending(false)
      }
    }, 220)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description={
        product
          ? 'Los cambios aplican a nuevas ventas; los comprobantes anteriores conservan su precio original.'
          : 'Agrega un producto al catálogo de la caja. El precio se interpreta con IVA incluido.'
      }
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </button>
          <button type="submit" form="product-form" className="btn btn-primary" disabled={pending}>
            {pending ? <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden /> : null}
            {product ? 'Guardar cambios' : 'Crear producto'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-paper/60 p-3">
          <ProductGlyph icon={icon} color={color} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{name.trim() || 'Nombre del producto'}</p>
            <p className="font-mono text-[0.66rem] text-muted">{sku.trim() || 'SKU-000'}</p>
          </div>
          <span className="badge badge-muted ml-auto">{taxTreatment === 'gravado' ? `${taxRateBps / 100} %` : taxRateLabel(0, taxTreatment)}</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="product-name">
              Nombre
            </label>
            <input
              id="product-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Café latte"
              maxLength={60}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="product-sku">
              SKU
            </label>
            <input
              id="product-sku"
              className="input font-mono uppercase"
              value={sku}
              onChange={(event) => setSku(event.target.value)}
              placeholder="CAF-001"
              maxLength={18}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="product-category">
              Categoría
            </label>
            <input
              id="product-category"
              className="input"
              list="product-categories"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Café, Comida, Bebidas…"
              maxLength={30}
              required
            />
            <datalist id="product-categories">
              {categories.map((entry) => (
                <option key={entry} value={entry} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label" htmlFor="product-price">
              Precio de venta (USD, IVA incluido)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted">$</span>
              <input
                id="product-price"
                className="input pl-8 font-mono"
                inputMode="decimal"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="0.00"
                required
              />
            </div>
            <p className="field-hint">En la caja se muestra también el equivalente en Bs con la tasa demo.</p>
          </div>
          <div>
            <label className="label" htmlFor="product-tax">
              Tratamiento fiscal
            </label>
            <select
              id="product-tax"
              className="select"
              value={taxTreatment}
              onChange={(event) => setTaxTreatment(event.target.value as TaxTreatment)}
            >
              <option value="gravado">Gravado</option>
              <option value="exento">Exento</option>
              <option value="exonerado">Exonerado</option>
            </select>
          </div>
          {taxTreatment === 'gravado' ? (
            <div>
              <label className="label" htmlFor="product-rate">
                Alícuota de IVA
              </label>
              <select
                id="product-rate"
                className="select"
                value={taxRateBps}
                onChange={(event) => setTaxRateBps(Number(event.target.value))}
              >
                <option value={1600}>16 % (general)</option>
                <option value={800}>8 % (adicional)</option>
              </select>
            </div>
          ) : (
            <div className="flex items-end">
              <p className="rounded-lg border border-line bg-paper/60 px-3 py-2 text-[0.68rem] leading-relaxed text-muted">
                Los productos {taxTreatment === 'exento' ? 'exentos' : 'exonerados'} no desglosan IVA en el ticket.
              </p>
            </div>
          )}
        </div>

        <div>
          <span className="label">Icono</span>
          <div className="flex flex-wrap gap-1.5">
            {PRODUCT_ICON_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setIcon(option.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[0.66rem] font-medium transition-colors',
                  icon === option.id
                    ? 'border-brand bg-brand-soft text-brand-deep'
                    : 'border-line bg-surface text-ink-soft hover:border-line-strong',
                )}
                title={option.label}
              >
                <ProductGlyph icon={option.id} color={color} size="sm" className="!size-6 !rounded-md" />
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="label">Color</span>
          <div className="flex flex-wrap gap-2">
            {PRODUCT_COLOR_OPTIONS.map((entry) => (
              <button
                key={entry}
                type="button"
                onClick={() => setColor(entry)}
                className={cn(
                  'grid size-8 place-items-center rounded-full border-2 transition-transform hover:scale-105',
                  color === entry ? 'border-ink' : 'border-transparent',
                )}
                style={{ backgroundColor: PRODUCT_COLORS[entry].fg }}
                aria-label={PRODUCT_COLORS[entry].label}
                title={PRODUCT_COLORS[entry].label}
              >
                {color === entry ? <Check className="size-4 text-white" aria-hidden /> : null}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-paper/50 px-3 py-2.5">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[var(--color-brand)]"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          <span>
            <span className="block text-[0.74rem] font-semibold text-ink">Producto activo</span>
            <span className="block text-[0.66rem] text-muted">Los inactivos no aparecen en la caja, pero conservan su historial.</span>
          </span>
        </label>

        {error ? (
          <p role="alert" className="rounded-lg border border-[#f1c6cc] bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}

export default function Products() {
  const db = useDb()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Todas')
  const [showInactive, setShowInactive] = useState(false)
  const [editor, setEditor] = useState<{ product?: Product } | null>(null)

  const stats = useMemo(() => {
    const active = db.products.filter((product) => product.active)
    const categories = new Set(db.products.map((product) => product.category))
    const avg = active.length > 0 ? Math.round(active.reduce((sum, product) => sum + product.priceUsdCents, 0) / active.length) : 0
    return {
      total: db.products.length,
      active: active.length,
      categories: categories.size,
      avg,
      taxed: db.products.filter((product) => product.taxTreatment === 'gravado').length,
    }
  }, [db.products])

  const categories = useMemo(
    () => ['Todas', ...new Set(db.products.map((product) => product.category))],
    [db.products],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return [...db.products]
      .filter((product) => {
        if (!showInactive && !product.active) return false
        if (category !== 'Todas' && product.category !== category) return false
        if (!term) return true
        return (
          product.name.toLowerCase().includes(term) ||
          product.sku.toLowerCase().includes(term) ||
          product.category.toLowerCase().includes(term)
        )
      })
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
  }, [db.products, query, category, showInactive])

  const toggle = (product: Product) => {
    actions.setProductActive(product.id, !product.active)
    toast(product.active ? `${product.name} desactivado.` : `${product.name} activado.`)
  }

  return (
    <div className="fade-in mx-auto max-w-[86rem]">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">Catálogo</p>
          <h1 className="display mt-1.5 text-[clamp(1.8rem,3vw,2.4rem)] text-ink">Productos</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Lo que vendes, con su precio final y tratamiento de IVA. Los cambios se reflejan de inmediato en la caja.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditor({})}>
          <Plus className="size-4" aria-hidden />
          Nuevo producto
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Catálogo</p>
            <Package className="size-4 text-brand" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{stats.total}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">{stats.active} activos · {stats.total - stats.active} inactivos</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Categorías</p>
            <Tag className="size-4 text-ink-soft" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{stats.categories}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Organizan el catálogo de la caja</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Precio promedio</p>
            <Coffee className="size-4 text-accent" aria-hidden />
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{formatUsd(stats.avg)}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">Solo productos activos</p>
        </section>
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Gravados</p>
            <span className="badge badge-info">IVA</span>
          </div>
          <p className="mt-2 font-display text-[1.7rem] font-semibold leading-none tracking-tight text-ink">{stats.taxed}</p>
          <p className="mt-1.5 text-[0.64rem] text-muted">{stats.total - stats.taxed} exentos o exonerados</p>
        </section>
      </div>

      <section className="card mt-4 overflow-hidden">
        <div className="border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[13rem] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                className="input pl-9"
                placeholder="Buscar por nombre, SKU o categoría…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Buscar productos"
              />
            </div>
            <select
              className="select w-auto min-w-[9rem]"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-label="Filtrar por categoría"
            >
              {categories.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[0.7rem] font-medium text-ink-soft">
              <input
                type="checkbox"
                className="size-3.5 accent-[var(--color-brand)]"
                checked={showInactive}
                onChange={(event) => setShowInactive(event.target.checked)}
              />
              Mostrar inactivos
            </label>
          </div>
          <p className="mt-2 text-[0.64rem] text-muted">
            {filtered.length} producto{filtered.length === 1 ? '' : 's'} visible{filtered.length === 1 ? '' : 's'}
            {category !== 'Todas' ? ` en ${category}` : ''}
          </p>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Package className="size-6" aria-hidden />}
            title="No hay productos con esos filtros"
            description="Prueba con otro término, cambia de categoría o crea un producto nuevo para la caja."
            action={
              <button type="button" className="btn btn-primary" onClick={() => setEditor({})}>
                <Plus className="size-4" aria-hidden />
                Nuevo producto
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>IVA</th>
                  <th className="text-right">Precio</th>
                  <th>Estado</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <ProductGlyph icon={product.icon} color={product.color} size="sm" />
                        <div className="min-w-0">
                          <p className="max-w-[15rem] truncate text-[0.78rem] font-semibold text-ink">{product.name}</p>
                          <p className="font-mono text-[0.6rem] text-muted">{product.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-muted">{product.category}</span>
                    </td>
                    <td>
                      <span className={cn('badge', product.taxTreatment === 'gravado' ? 'badge-info' : 'badge-ok')}>
                        {taxRateLabel(product.taxRateBps, product.taxTreatment)}
                      </span>
                    </td>
                    <td className="text-right">
                      <p className="font-mono text-[0.78rem] font-semibold text-ink">{formatUsd(product.priceUsdCents)}</p>
                      <p className="text-[0.6rem] text-muted">{formatVes(Math.round(product.priceUsdCents * db.settings.rateVesPerUsd))}</p>
                    </td>
                    <td>
                      <span className={cn('badge', product.active ? 'badge-ok' : 'badge-muted')}>
                        {product.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditor({ product })}
                          aria-label={`Editar ${product.name}`}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                          <span className="hidden sm:inline">Editar</span>
                        </button>
                        <button
                          type="button"
                          className={cn('btn btn-ghost btn-sm', product.active ? 'text-muted' : 'text-ok')}
                          onClick={() => toggle(product)}
                          aria-label={product.active ? `Desactivar ${product.name}` : `Activar ${product.name}`}
                          title={product.active ? 'Desactivar' : 'Activar'}
                        >
                          {product.active ? <ToggleRight className="size-4" aria-hidden /> : <ToggleLeft className="size-4" aria-hidden />}
                          <span className="hidden md:inline">{product.active ? 'Desactivar' : 'Activar'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-3 text-[0.62rem] leading-relaxed text-muted">
        Los precios se guardan en USD con IVA incluido y se convierten a Bs con la tasa demo configurable. El
        tratamiento fiscal es informativo para la simulación; no constituye asesoría tributaria.
      </p>

      {editor ? <ProductForm product={editor.product} onClose={() => setEditor(null)} /> : null}
    </div>
  )
}

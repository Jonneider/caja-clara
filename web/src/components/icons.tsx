import {
  Banknote,
  CakeSlice,
  Coffee,
  Coins,
  Cookie,
  CreditCard,
  Croissant,
  CupSoda,
  DollarSign,
  GlassWater,
  IceCreamBowl,
  Landmark,
  Package,
  Salad,
  Sandwich,
  Send,
  Smartphone,
  Soup,
  type LucideIcon,
} from 'lucide-react'
import type { MethodIconName } from '@/domain/payments'
import type { ProductColor, ProductIconName } from '@/domain/types'
import { cn } from '@/lib/cn'

export const PRODUCT_COLORS: Record<ProductColor, { bg: string; fg: string; label: string }> = {
  blue: { bg: '#e7ecff', fg: '#2b4fd8', label: 'Azul' },
  amber: { bg: '#fdf0d5', fg: '#a35a08', label: 'Ámbar' },
  rose: { bg: '#ffe5e9', fg: '#be2944', label: 'Rosa' },
  emerald: { bg: '#dff5ea', fg: '#087a51', label: 'Verde' },
  violet: { bg: '#efe7ff', fg: '#6835c9', label: 'Violeta' },
  sky: { bg: '#e2f2fc', fg: '#0776ad', label: 'Celeste' },
  orange: { bg: '#ffe9dc', fg: '#b54817', label: 'Naranja' },
  slate: { bg: '#ecebe7', fg: '#4f4d47', label: 'Gris' },
}

const PRODUCT_ICONS: Record<ProductIconName, LucideIcon> = {
  coffee: Coffee,
  cup: CupSoda,
  croissant: Croissant,
  cookie: Cookie,
  cake: CakeSlice,
  sandwich: Sandwich,
  salad: Salad,
  soup: Soup,
  water: GlassWater,
  icecream: IceCreamBowl,
  package: Package,
}

export const PRODUCT_ICON_OPTIONS: Array<{ id: ProductIconName; label: string }> = [
  { id: 'coffee', label: 'Café' },
  { id: 'cup', label: 'Vaso' },
  { id: 'croissant', label: 'Panadería' },
  { id: 'cookie', label: 'Galleta' },
  { id: 'cake', label: 'Torta' },
  { id: 'sandwich', label: 'Sándwich' },
  { id: 'salad', label: 'Ensalada' },
  { id: 'soup', label: 'Sopa' },
  { id: 'water', label: 'Agua' },
  { id: 'icecream', label: 'Helado' },
  { id: 'package', label: 'Paquete' },
]

export const PRODUCT_COLOR_OPTIONS = Object.keys(PRODUCT_COLORS) as ProductColor[]

export function ProductGlyph({
  icon,
  color,
  size = 'md',
  className,
}: {
  icon: ProductIconName
  color: ProductColor
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const Icon = PRODUCT_ICONS[icon] ?? Package
  const palette = PRODUCT_COLORS[color] ?? PRODUCT_COLORS.slate
  const box = size === 'sm' ? 'size-9 rounded-xl' : size === 'lg' ? 'size-14 rounded-2xl' : 'size-11 rounded-xl'
  const glyph = size === 'sm' ? 'size-4' : size === 'lg' ? 'size-6' : 'size-5'
  return (
    <span
      className={cn('grid shrink-0 place-items-center', box, className)}
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      aria-hidden
    >
      <Icon className={glyph} strokeWidth={2} />
    </span>
  )
}

const METHOD_ICONS: Record<MethodIconName, LucideIcon> = {
  banknote: Banknote,
  dollar: DollarSign,
  smartphone: Smartphone,
  landmark: Landmark,
  card: CreditCard,
  send: Send,
  coins: Coins,
}

export function MethodIcon({
  icon,
  color,
  size = 'md',
  className,
}: {
  icon: MethodIconName
  color: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const Icon = METHOD_ICONS[icon] ?? Banknote
  const box = size === 'sm' ? 'size-7 rounded-lg' : size === 'lg' ? 'size-11 rounded-xl' : 'size-9 rounded-xl'
  const glyph = size === 'sm' ? 'size-3.5' : size === 'lg' ? 'size-5' : 'size-4'
  return (
    <span
      className={cn('grid shrink-0 place-items-center', box, className)}
      style={{ backgroundColor: `${color}1a`, color }}
      aria-hidden
    >
      <Icon className={glyph} />
    </span>
  )
}

export function BrandMark({ tone = 'dark', size = 'md' }: { tone?: 'dark' | 'light'; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-8 rounded-[0.6rem]' : 'size-10 rounded-xl'
  return (
    <span
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden',
        box,
        tone === 'dark' ? 'bg-ink' : 'bg-surface',
      )}
      aria-hidden
    >
      <span
        className={cn(
          'absolute inset-x-[22%] top-[26%] bottom-[22%] rounded-[0.28rem]',
          tone === 'dark' ? 'bg-surface' : 'bg-ink',
        )}
      />
      <span
        className={cn(
          'absolute inset-x-[22%] top-[43%] h-[9%]',
          tone === 'dark' ? 'bg-ink' : 'bg-surface',
        )}
      />
      <span className="absolute bottom-[31%] left-[34%] size-[7%] rounded-full bg-brand" />
      <span className="absolute bottom-[31%] left-[46%] size-[7%] rounded-full bg-brand" />
      <span className="absolute bottom-[31%] right-[33%] size-[7%] rounded-full bg-accent" />
    </span>
  )
}

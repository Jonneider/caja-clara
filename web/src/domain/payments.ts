import type { Currency, PaymentMethod } from './types'

export type MethodIconName = 'banknote' | 'dollar' | 'smartphone' | 'landmark' | 'card' | 'send' | 'coins'

export interface MethodField {
  key: string
  label: string
  placeholder?: string
  type?: 'text' | 'tel' | 'select'
  options?: string[]
  required: boolean
  maxLength?: number
}

export interface PaymentMethodConfig {
  id: PaymentMethod
  label: string
  shortLabel: string
  currency: Currency
  cash: boolean
  color: string
  icon: MethodIconName
  description: string
  fields: MethodField[]
}

export const PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'efectivo_ves',
    label: 'Efectivo (Bs)',
    shortLabel: 'Efectivo Bs',
    currency: 'VES',
    cash: true,
    color: '#059669',
    icon: 'banknote',
    description: 'Bolívares en efectivo; admite vuelto.',
    fields: [],
  },
  {
    id: 'pago_movil',
    label: 'Pago Móvil',
    shortLabel: 'Pago Móvil',
    currency: 'VES',
    cash: false,
    color: '#2d2ae0',
    icon: 'smartphone',
    description: 'Transferencia inmediata entre bancos.',
    fields: [
      {
        key: 'banco',
        label: 'Banco',
        type: 'select',
        options: ['Banesco', 'Mercantil', 'Banco de Venezuela', 'Provincial', 'BNC', 'Bancamiga', 'Otro'],
        required: true,
      },
      { key: 'telefono', label: 'Teléfono emisor', placeholder: '04141234567', type: 'tel', required: true, maxLength: 14 },
      { key: 'referencia', label: 'Referencia', placeholder: 'Últimos 6 dígitos', required: true, maxLength: 12 },
    ],
  },
  {
    id: 'punto',
    label: 'Punto de venta',
    shortLabel: 'Punto',
    currency: 'VES',
    cash: false,
    color: '#d97706',
    icon: 'card',
    description: 'Tarjeta débito o crédito en el terminal.',
    fields: [
      {
        key: 'banco',
        label: 'Banco / adquirente',
        type: 'select',
        options: ['Banesco', 'Mercantil', 'Banco de Venezuela', 'Provincial', 'Bancaribe', 'BNC'],
        required: true,
      },
      { key: 'lote', label: 'Lote', placeholder: '0001', required: true, maxLength: 8 },
      { key: 'referencia', label: 'Nº de aprobación', placeholder: '123456', required: true, maxLength: 12 },
    ],
  },
  {
    id: 'transferencia',
    label: 'Transferencia',
    shortLabel: 'Transferencia',
    currency: 'VES',
    cash: false,
    color: '#7c3aed',
    icon: 'landmark',
    description: 'Transferencia bancaria en bolívares.',
    fields: [
      {
        key: 'banco',
        label: 'Banco',
        type: 'select',
        options: ['Banesco', 'Mercantil', 'Banco de Venezuela', 'Provincial', 'BNC', 'Bancamiga', 'Otro'],
        required: true,
      },
      { key: 'referencia', label: 'Nº de referencia', placeholder: '000123456', required: true, maxLength: 16 },
    ],
  },
  {
    id: 'efectivo_usd',
    label: 'Efectivo ($)',
    shortLabel: 'Efectivo USD',
    currency: 'USD',
    cash: true,
    color: '#0284c7',
    icon: 'dollar',
    description: 'Dólares en efectivo; admite vuelto.',
    fields: [],
  },
  {
    id: 'zelle',
    label: 'Zelle',
    shortLabel: 'Zelle',
    currency: 'USD',
    cash: false,
    color: '#e11d48',
    icon: 'send',
    description: 'Transferencia en dólares desde EE. UU.',
    fields: [
      { key: 'confirmacion', label: 'Nº de confirmación', placeholder: 'Ej. 9F2K7A', required: true, maxLength: 20 },
      { key: 'titular', label: 'Remitente (opcional)', placeholder: 'Nombre en la cuenta', required: false, maxLength: 60 },
    ],
  },
  {
    id: 'usdt',
    label: 'USDT',
    shortLabel: 'USDT',
    currency: 'USD',
    cash: false,
    color: '#0d9488',
    icon: 'coins',
    description: 'Cripto estable en red TRC20, BEP20 o ERC20.',
    fields: [
      {
        key: 'red',
        label: 'Red',
        type: 'select',
        options: ['TRC20', 'BEP20', 'ERC20'],
        required: true,
      },
      { key: 'txid', label: 'Hash de la transacción', placeholder: 'TXID o últimos caracteres', required: true, maxLength: 80 },
    ],
  },
]

export const METHOD_MAP = Object.fromEntries(
  PAYMENT_METHODS.map((method) => [method.id, method]),
) as Record<PaymentMethod, PaymentMethodConfig>

export const CASH_METHODS: PaymentMethod[] = PAYMENT_METHODS.filter((method) => method.cash).map((method) => method.id)

export function isCashMethod(method: PaymentMethod): boolean {
  return METHOD_MAP[method].cash
}

export function methodCurrency(method: PaymentMethod): Currency {
  return METHOD_MAP[method].currency
}

/** Devuelve las etiquetas de los campos obligatorios que faltan. */
export function missingMetaFields(method: PaymentMethod, meta: Record<string, string>): string[] {
  const config = METHOD_MAP[method]
  return config.fields
    .filter((field) => field.required && !(meta[field.key] ?? '').trim())
    .map((field) => field.label)
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

const dateFormatter = new Intl.DateTimeFormat('es-VE', { day: '2-digit', month: 'short', year: 'numeric' })
const longDateFormatter = new Intl.DateTimeFormat('es-VE', { weekday: 'long', day: 'numeric', month: 'long' })
const timeFormatter = new Intl.DateTimeFormat('es-VE', { hour: '2-digit', minute: '2-digit', hour12: false })

export function formatDate(iso: string): string {
  try {
    return dateFormatter.format(new Date(iso)).replace('.', '')
  } catch {
    return iso
  }
}

export function formatLongDate(date: Date = new Date()): string {
  const text = longDateFormatter.format(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function formatTime(iso: string): string {
  try {
    return timeFormatter.format(new Date(iso))
  } catch {
    return iso
  }
}

export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} · ${formatTime(iso)}`
}

export function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function dayKeyOf(iso: string): string {
  return localDayKey(new Date(iso))
}

export function daysAgo(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - days)
}

export function shortWeekday(date: Date): string {
  const label = new Intl.DateTimeFormat('es-VE', { weekday: 'short' }).format(date).replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function shortDayMonth(date: Date): string {
  return new Intl.DateTimeFormat('es-VE', { day: '2-digit', month: 'short' }).format(date).replace('.', '')
}

export function relativeMinutes(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000))
  if (diff < 1) return 'hace un momento'
  if (diff < 60) return `hace ${diff} min`
  const hours = Math.floor(diff / 60)
  if (hours < 24) return `hace ${hours} h`
  return formatDateTime(iso)
}

export function greeting(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

export function truncateMiddle(value: string, max = 16): string {
  if (value.length <= max) return value
  return `${value.slice(0, Math.ceil(max / 2) - 1)}…${value.slice(-Math.floor(max / 2))}`
}

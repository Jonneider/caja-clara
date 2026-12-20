import { useState } from 'react'
import { LockKeyhole, Wallet } from 'lucide-react'
import { formatVes, parseAmountToCents } from '@/domain/money'
import { actions, useDb } from '@/store/db'
import { toast } from '@/store/toast'

export function OpenShiftForm({
  title = 'Abre la caja',
  description = 'Registra el fondo inicial en efectivo. Ese monto se sumará a lo esperado al cerrar el turno.',
  onOpened,
}: {
  title?: string
  description?: string
  onOpened?: () => void
}) {
  const db = useDb()
  const [vesInput, setVesInput] = useState('2000.00')
  const [usdInput, setUsdInput] = useState('20.00')
  const [error, setError] = useState('')
  const [isPending, setIsPending] = useState(false)
  const vesCents = parseAmountToCents(vesInput)
  const usdCents = parseAmountToCents(usdInput)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (vesCents <= 0 && usdCents <= 0) {
      setError('Indica al menos un monto de fondo inicial.')
      return
    }
    setIsPending(true)
    window.setTimeout(() => {
      try {
        const shift = actions.openShift({ openingCashVesCents: vesCents, openingCashUsdCents: usdCents })
        toast(`Caja abierta · turno ${shift.code}`)
        onOpened?.()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo abrir la caja.')
      } finally {
        setIsPending(false)
      }
    }, 220)
  }

  return (
    <div className="card mx-auto max-w-xl overflow-hidden">
      <div className="relative bg-night px-6 py-6 text-surface">
        <div className="paper-noise absolute inset-0 opacity-30" aria-hidden />
        <div className="relative flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/8 text-mint">
            <LockKeyhole className="size-5" aria-hidden />
          </span>
          <div>
            <p className="eyebrow text-mint">Turno de caja</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">{title}</h2>
            <p className="mt-1.5 max-w-md text-[0.78rem] leading-relaxed text-surface/55">{description}</p>
          </div>
        </div>
      </div>
      <form onSubmit={submit} className="p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="open-ves">
              Fondo en efectivo (Bs)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted">Bs</span>
              <input
                id="open-ves"
                className="input pl-10 font-mono"
                inputMode="decimal"
                value={vesInput}
                onChange={(event) => setVesInput(event.target.value)}
                placeholder="0,00"
              />
            </div>
            <p className="field-hint">≈ {formatVes(vesCents)} en caja.</p>
          </div>
          <div>
            <label className="label" htmlFor="open-usd">
              Fondo en efectivo ($)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted">$</span>
              <input
                id="open-usd"
                className="input pl-8 font-mono"
                inputMode="decimal"
                value={usdInput}
                onChange={(event) => setUsdInput(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <p className="field-hint">Dólares físicos contados al abrir.</p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-line bg-paper/60 px-3.5 py-3 text-[0.72rem] leading-relaxed text-ink-soft">
          <p className="flex items-start gap-2">
            <Wallet className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
            <span>
              Tasa demo: <strong>1 USD = Bs {db.settings.rateVesPerUsd.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong>.
              Puedes cambiarla en el centro fiscal. No se usa una tasa real.
            </span>
          </p>
        </div>

        {error ? (
          <p role="alert" className="mt-4 rounded-lg border border-[#f1c6cc] bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : null}

        <button type="submit" className="btn btn-primary mt-5 w-full" disabled={isPending}>
          {isPending ? <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden /> : null}
          Abrir caja y empezar a cobrar
        </button>
        <p className="mt-2 text-center text-[0.66rem] text-muted">
          Puedes abrir una caja de prueba sin dinero real; es una demo.
        </p>
      </form>
    </div>
  )
}

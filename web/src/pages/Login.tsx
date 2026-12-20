import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  FlaskConical,
  Layers3,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  WalletCards,
} from 'lucide-react'
import { BrandMark } from '@/components/icons'
import { DEMO_EMAIL, DEMO_PASSWORD, useAuth } from '@/store/auth'

const FEATURES = [
  {
    icon: WalletCards,
    title: 'Cobros que se adaptan',
    text: 'Efectivo, Pago Móvil, punto, transferencia, Zelle y USDT en un mismo ticket.',
  },
  {
    icon: Layers3,
    title: 'Pagos divididos',
    text: 'Combina métodos, calcula vueltos y cuadra cada centavo por moneda.',
  },
  {
    icon: FlaskConical,
    title: 'Fiscal, sin humo',
    text: 'Arquitectura de facturación simulada con outbox, acuse y QR de verificación.',
  },
]

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState(DEMO_EMAIL)
  const [password, setPassword] = useState(DEMO_PASSWORD)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isPending, setIsPending] = useState(false)

  if (user) return <Navigate to="/" replace />

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setIsPending(true)
    window.setTimeout(() => {
      try {
        login(email, password)
        navigate('/', { replace: true })
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.')
      } finally {
        setIsPending(false)
      }
    }, 260)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.08fr_0.92fr]">
      <section className="relative hidden overflow-hidden bg-night px-10 py-8 text-surface lg:flex lg:flex-col xl:px-14">
        <div className="paper-noise absolute inset-0 opacity-40" aria-hidden />
        <div
          className="absolute -right-24 top-24 size-[28rem] rounded-full bg-brand/25 blur-[100px]"
          aria-hidden
        />
        <div
          className="absolute -bottom-28 -left-16 size-[24rem] rounded-full bg-accent/15 blur-[100px]"
          aria-hidden
        />

        <div className="relative flex items-center gap-3">
          <BrandMark tone="light" />
          <div>
            <p className="font-display text-xl font-semibold leading-none tracking-tight">Caja Clara</p>
            <p className="mt-1 text-[0.64rem] uppercase tracking-[0.18em] text-surface/40">Punto de venta · demo</p>
          </div>
        </div>

        <div className="relative my-auto max-w-xl py-10">
          <p className="eyebrow text-mint">
            <span className="size-1.5 rounded-full bg-mint" aria-hidden />
            Cobrar bien también es un sistema
          </p>
          <h1 className="display mt-5 text-[clamp(2.6rem,4.2vw,4.2rem)] text-surface">
            Cobros claros.
            <br />
            <span className="text-mint">Caja cuadrada.</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-surface/60">
            Una caja para negocios pequeños: cobra en varios métodos, divide pagos y cierra el turno
            sabiendo exactamente qué debería haber en cada cuenta.
          </p>

          <ul className="relative mt-8 max-w-[19rem] space-y-4 xl:max-w-[18rem]">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <li key={feature.title} className="flex gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-night-line bg-white/5 text-mint">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div>
                    <p className="text-[0.8rem] font-semibold text-surface/90">{feature.title}</p>
                    <p className="mt-0.5 text-[0.75rem] leading-relaxed text-surface/45">{feature.text}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3 text-[0.64rem] text-surface/35">
          <span>Demo de portafolio · Jonneider Almeida</span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="size-3" aria-hidden />
            Datos locales, cero servicios externos
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-16 right-2 hidden w-[17rem] rotate-[5deg] xl:block 2xl:right-8 2xl:w-[19rem]">
          <div className="rounded-2xl border border-white/15 bg-surface p-5 text-ink shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandMark size="sm" />
                <div>
                  <p className="text-[0.66rem] font-bold">Café Aurora</p>
                  <p className="text-[0.55rem] text-muted">Ticket de venta</p>
                </div>
              </div>
              <ReceiptText className="size-4 text-brand" aria-hidden />
            </div>
            <div className="receipt-dash my-4" />
            <div className="space-y-2 text-[0.68rem]">
              <div className="flex justify-between"><span className="text-ink-soft">2 × Café latte</span><span className="font-mono">$6.40</span></div>
              <div className="flex justify-between"><span className="text-ink-soft">4 × Sándwich</span><span className="font-mono">$22.00</span></div>
              <div className="flex justify-between"><span className="text-ink-soft">2 × Agua</span><span className="font-mono">$3.00</span></div>
            </div>
            <div className="receipt-dash my-4" />
            <div className="flex items-end justify-between">
              <span className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-muted">Total</span>
              <span className="font-display text-2xl font-semibold">$41.40</span>
            </div>
            <div className="mt-4 flex items-center gap-1.5">
              <span className="badge badge-info text-[0.56rem]">Zelle $20,00</span>
              <span className="badge badge-warn text-[0.56rem]">Punto Bs 909,50</span>
            </div>
            <p className="mt-4 flex items-center gap-1 text-[0.55rem] text-muted">
              <Sparkles className="size-2.5 text-accent" aria-hidden />
              Factura fiscal sandbox · sin validez legal
            </p>
          </div>
        </div>
      </section>

      <section className="relative flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14 xl:px-20">
        <div className="dot-grid absolute inset-0 -z-10 opacity-40" aria-hidden />
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark />
            <div>
              <p className="font-display text-xl font-semibold leading-none tracking-tight">Caja Clara</p>
              <p className="mt-1 text-[0.62rem] uppercase tracking-[0.16em] text-muted">Punto de venta · demo</p>
            </div>
          </div>

          <span className="badge badge-info">
            <Sparkles className="size-3" aria-hidden />
            Demo interactiva
          </span>
          <h2 className="display mt-4 text-[clamp(2rem,4vw,2.7rem)] text-ink">Entra a la caja.</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">
            Prueba un cobro completo, divide el pago entre métodos y revisa cómo se comporta el sandbox
            fiscal. Los datos se guardan solo en este navegador.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <div>
              <label className="label" htmlFor="login-email">
                Correo
              </label>
              <input
                id="login-email"
                type="email"
                className="input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="label" htmlFor="login-password">
                  Contraseña
                </label>
                <span className="mb-1.5 font-mono text-[0.6rem] text-muted">demo1234</span>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="input pr-10"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error ? (
              <p role="alert" className="rounded-lg border border-[#f1c6cc] bg-danger-soft px-3 py-2 text-xs text-danger">
                {error}
              </p>
            ) : null}

            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={isPending}>
              {isPending ? (
                <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
              ) : (
                <ArrowRight className="size-4" aria-hidden />
              )}
              {isPending ? 'Abriendo la caja…' : 'Entrar a la demo'}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-line bg-surface/70 px-3.5 py-3 text-[0.7rem] leading-relaxed text-muted">
            <p className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0 text-ok" aria-hidden />
              <span>
                Credenciales precargadas: <strong className="font-medium text-ink-soft">{DEMO_EMAIL}</strong> ·{' '}
                <strong className="font-medium text-ink-soft">{DEMO_PASSWORD}</strong>
              </span>
            </p>
          </div>

          <p className="mt-8 text-[0.62rem] leading-relaxed text-muted">
            Caja Clara es una demostración de portafolio. No está conectada al SENIAT ni emite documentos
            fiscales con validez legal. La tasa de cambio es ficticia y configurable.
          </p>
        </div>
      </section>
    </div>
  )
}

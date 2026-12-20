import { useEffect, useState } from 'react'
import * as QRCode from 'qrcode'
import { cn } from '@/lib/cn'

export function QrCode({
  value,
  size = 132,
  className,
  alt = 'Código QR de verificación',
}: {
  value: string
  size?: number
  className?: string
  alt?: string
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    setSrc(null)
    setFailed(false)
    QRCode.toDataURL(value, {
      margin: 0,
      width: Math.max(160, size * 2),
      errorCorrectionLevel: 'M',
      color: { dark: '#17181c', light: '#fffdf8' },
    })
      .then((dataUrl) => {
        if (active) setSrc(dataUrl)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [value, size])

  if (failed) {
    return (
      <div
        className={cn('grid place-items-center rounded-xl border border-line bg-paper text-center text-[0.6rem] text-muted', className)}
        style={{ width: size, height: size }}
      >
        QR no disponible
      </div>
    )
  }

  if (!src) {
    return (
      <div
        className={cn('qr-frame animate-pulse bg-white', className)}
        style={{ width: size, height: size }}
        aria-hidden
      />
    )
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      className={cn('qr-frame', className)}
    />
  )
}

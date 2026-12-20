/**
 * Genera las capturas de pantalla de Caja Clara para documentación y portafolio.
 *
 * Uso:
 *   npm run preview -- --host 127.0.0.1 --port 5181   (en otra terminal, tras `npm run build`)
 *   npm run screenshots
 *
 * Variables opcionales:
 *   BASE_URL       URL de la demo (por defecto http://127.0.0.1:5181)
 *   OUT_DIR        carpeta de salida (por defecto ../docs/screenshots)
 *   PORTFOLIO_OUT  si se define, copia la vista principal a esa ruta (ej. ../../portfolio/public/projects/caja-clara.png)
 */
import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5181'
const OUT = resolve(process.env.OUT_DIR ?? '../docs/screenshots')
const PORTFOLIO_OUT = process.env.PORTFOLIO_OUT ? resolve(process.env.PORTFOLIO_OUT) : null

await mkdir(OUT, { recursive: true })

const browser = await chromium.launch()

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })

async function newPage(viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: 'es-VE',
    reducedMotion: 'reduce',
  })
  return { context, page: await context.newPage() }
}

async function login(page) {
  await page.goto(`${BASE}/`)
  await page.getByRole('button', { name: /entrar a la demo/i }).waitFor()
  await page.getByRole('button', { name: /entrar a la demo/i }).click()
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.waitForTimeout(350)
}

async function goTo(page, label) {
  const burger = page.getByRole('button', { name: 'Abrir menú' })
  if (await burger.isVisible()) await burger.click()
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })
  await nav.getByRole('link', { name: new RegExp(`^${label}(?: \\d+)?$`) }).click()
  await page.waitForTimeout(450)
}

async function addProduct(page, name) {
  await page.getByRole('button', { name: new RegExp(`${name}.*\\$`) }).first().click()
}

/** Espera a que desaparezcan las notificaciones flotantes antes de una captura. */
async function settleToasts(page) {
  const toasts = page.getByRole('button', { name: 'Cerrar notificación' })
  const deadline = Date.now() + 6000
  while ((await toasts.count()) > 0 && Date.now() < deadline) {
    await toasts.first().click().catch(() => {})
    await page.waitForTimeout(120)
  }
  await page.waitForTimeout(200)
}

// ------------------------------------------------------------------
// Escritorio · 1440 × 1000
// ------------------------------------------------------------------
{
  const { context, page } = await newPage({ width: 1440, height: 1000 })
  await page.goto(`${BASE}/`)
  await page.getByRole('button', { name: /entrar a la demo/i }).waitFor()
  await page.waitForTimeout(300)
  await shot(page, '01-login')

  await page.getByRole('button', { name: /entrar a la demo/i }).click()
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.waitForTimeout(600)
  await shot(page, '02-resumen')

  await goTo(page, 'Caja')
  await page.getByRole('heading', { name: 'Nuevo cobro' }).waitFor()
  await shot(page, '03-caja')

  // Factura sandbox con pago dividido: Pago Móvil parcial en Bs + Zelle por el resto.
  await addProduct(page, 'Café latte')
  await addProduct(page, 'Café en grano 250 g')
  await page.getByRole('button', { name: /Factura sandbox/ }).click()
  await page.getByLabel('Cliente').selectOption('cli-aurora')
  await page.getByRole('button', { name: /^Pago Móvil/ }).click()
  await page.getByLabel('Monto en Pago Móvil').fill('170.00')
  await page.getByRole('button', { name: /^Zelle/ }).click()
  await page.getByText('Cobro completo').waitFor()
  await page.locator('#ticket').scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 260))
  await page.waitForTimeout(350)
  await shot(page, '04-caja-pago-dividido')

  await page.getByRole('button', { name: /^Cobrar \$10\.40$/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Cobro registrado' })
  await dialog.waitFor()
  await settleToasts(page)
  await shot(page, '05-cobro-registrado')

  await dialog.getByRole('button', { name: 'Ver comprobante' }).click()
  await page.getByRole('heading', { level: 1 }).filter({ hasText: /FACT-/ }).waitFor()
  await settleToasts(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot(page, '06-factura-sandbox')

  const transmit = page.getByRole('button', { name: 'Transmitir ahora' })
  if (await transmit.isVisible()) {
    await transmit.click()
    await page.getByText('Acuse recibido').first().waitFor()
    await settleToasts(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, '07-factura-con-acuse')
  }

  // Verificación pública del documento recién transmitido.
  await goTo(page, 'Sandbox fiscal')
  await page.getByRole('heading', { name: 'Sandbox fiscal' }).waitFor()
  await page.waitForTimeout(400)
  await shot(page, '12-sandbox-fiscal')

  const lastDoc = page.getByRole('link', { name: /^Verificar FACT-/ }).first()
  await lastDoc.click()
  await page.getByRole('heading', { name: 'Verificar documento' }).waitFor()
  await page.getByText('Documento simulado encontrado').waitFor()
  await page.waitForTimeout(450)
  await shot(page, '13-verificar')

  await page.goto(`${BASE}/#/comprobantes`)
  await page.getByRole('heading', { name: 'Comprobantes' }).waitFor()
  await page.waitForTimeout(500)
  await shot(page, '08-comprobantes')

  await goTo(page, 'Cuadre de caja')
  await page.getByRole('heading', { name: 'Cuadre de caja' }).waitFor()
  await page.waitForTimeout(450)
  await shot(page, '09-cuadre')

  await goTo(page, 'Productos')
  await page.getByRole('heading', { name: 'Productos', exact: true }).waitFor()
  await page.waitForTimeout(450)
  await shot(page, '10-productos')

  await goTo(page, 'Clientes')
  await page.getByRole('heading', { name: 'Clientes', exact: true }).waitFor()
  await page.waitForTimeout(450)
  await shot(page, '11-clientes')

  await context.close()
}

// ------------------------------------------------------------------
// Portafolio · 1440 × 900 (16:10)
// Contexto limpio: ticket con dos productos, factura sandbox y Pago Móvil
// completo, con el botón «Cobrar» a la vista.
// ------------------------------------------------------------------
{
  const { context, page } = await newPage({ width: 1440, height: 900 })
  await login(page)
  await goTo(page, 'Caja')
  await page.getByRole('heading', { name: 'Nuevo cobro' }).waitFor()
  await addProduct(page, 'Café latte')
  await addProduct(page, 'Croissant')
  await page.getByRole('button', { name: /Factura sandbox/ }).click()
  await page.getByLabel('Cliente').selectOption('cli-aurora')
  await page.getByRole('button', { name: /^Pago Móvil/ }).click()
  await page.getByRole('button', { name: /^Resto$/ }).click()
  await page.getByText('Cobro completo').waitFor()
  await page.waitForTimeout(350)
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find((el) =>
      /^Cobrar \$/.test(el.textContent ?? ''),
    )
    if (!button) throw new Error('No se encontró el botón Cobrar para la captura de portafolio')
    const rect = button.getBoundingClientRect()
    window.scrollBy(0, rect.bottom - (window.innerHeight - 60))
  })
  await page.waitForTimeout(350)
  await shot(page, 'caja-clara-portafolio')
  await context.close()
}

// ------------------------------------------------------------------
// Móvil · 390 × 844 (Pixel 7)
// ------------------------------------------------------------------
{
  const { context, page } = await newPage({ width: 390, height: 844 })
  await login(page)
  await goTo(page, 'Caja')
  await page.getByRole('heading', { name: 'Nuevo cobro' }).waitFor()
  await addProduct(page, 'Café latte')
  await addProduct(page, 'Croissant')
  await page.waitForTimeout(400)
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot(page, '14-movil-caja')
  await page.getByRole('button', { name: 'Ver ticket' }).click()
  await page.waitForTimeout(500)
  await shot(page, '15-movil-ticket')
  await context.close()
}

await browser.close()
console.log(`Capturas guardadas en ${OUT}`)

if (PORTFOLIO_OUT) {
  const source = resolve(OUT, 'caja-clara-portafolio.png')
  await mkdir(resolve(PORTFOLIO_OUT, '..'), { recursive: true })
  await copyFile(source, PORTFOLIO_OUT)
  console.log(`Vista principal copiada a ${PORTFOLIO_OUT}`)
}

import { expect, type Page } from '@playwright/test'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Inicia sesión con las credenciales demo precargadas en el formulario. */
export async function login(page: Page): Promise<void> {
  await page.goto('/')
  const enter = page.getByRole('button', { name: /entrar a la demo/i })
  await expect(enter).toBeVisible()
  await enter.click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Jonneider')
}

/**
 * Navega con el menú lateral; en móvil abre primero el drawer.
 * El enlace de "Sandbox fiscal" incluye un contador de pendientes en su nombre accesible.
 */
export async function goTo(page: Page, label: string): Promise<void> {
  const burger = page.getByRole('button', { name: 'Abrir menú' })
  if (await burger.isVisible()) {
    await burger.click()
  }
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })
  await nav
    .getByRole('link', { name: new RegExp(`^${escapeRegExp(label)}(?: \\d+)?$`) })
    .click()
}

/**
 * Toca la tarjeta de un producto en el catálogo de la caja.
 * El nombre accesible de la tarjeta incluye la etiqueta de IVA, el SKU y el precio.
 */
export async function addProduct(page: Page, name: string): Promise<void> {
  await page
    .getByRole('button', { name: new RegExp(`${escapeRegExp(name)}.*\\$`) })
    .first()
    .click()
}

/** Lee el código de verificación del enlace "Abrir página de verificación". */
export async function readVerificationCode(page: Page): Promise<string> {
  const link = page.getByRole('link', { name: /abrir página de verificación/i })
  await expect(link).toBeVisible()
  const href = await link.getAttribute('href')
  const code = (href ?? '').split('/').filter(Boolean).pop() ?? ''
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
  return code
}

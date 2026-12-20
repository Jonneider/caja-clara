import { expect, test, type Page } from '@playwright/test'
import { addProduct, goTo, login } from './helpers'

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test.describe('Caja Clara · móvil', () => {
  test('menú lateral, cobro con efectivo USD y comprobante', async ({ page }) => {
    await login(page)
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1)

    await goTo(page, 'Caja')
    await expect(page.getByRole('heading', { name: 'Nuevo cobro' })).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1)

    await addProduct(page, 'Agua mineral')
    await expect(page.getByRole('button', { name: 'Ver ticket' })).toBeVisible()
    await page.getByRole('button', { name: 'Ver ticket' }).click()

    await page.getByRole('button', { name: /^Efectivo USD/ }).click()
    const amount = page.getByLabel('Monto en Efectivo ($)')
    await expect(amount).toHaveValue('1.50')
    await amount.fill('2.00')
    await expect(page.getByText('Cobro completo')).toBeVisible()
    await expect(page.getByText(/Vuelto:/).first()).toBeVisible()

    await page.getByRole('button', { name: /^Cobrar \$1\.50$/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Cobro registrado' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Recibo interno')).toBeVisible()
    await expect(dialog.getByText('Efectivo USD')).toBeVisible()
    await expect(dialog.getByText('Vuelto')).toBeVisible()
    await dialog.getByRole('button', { name: 'Ver comprobante' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/REC-\d{6}/)
    await expect(page.getByText('Documento interno · no fiscal')).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1)

    await goTo(page, 'Resumen')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Jonneider')
    await goTo(page, 'Sandbox fiscal')
    await expect(page.getByRole('heading', { name: 'Sandbox fiscal' })).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1)
  })
})

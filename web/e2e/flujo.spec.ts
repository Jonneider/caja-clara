import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { addProduct, goTo, login, readVerificationCode } from './helpers'

test.describe('Caja Clara · operación diaria', () => {
  test('inicio de sesión, resumen y cierre de sesión', async ({ page }) => {
    await page.goto('/#/caja')
    await expect(page.getByRole('heading', { name: 'Entra a la caja.' })).toBeVisible()
    await expect(page.getByLabel('Correo', { exact: true })).toHaveValue('demo@cajaclara.app')

    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta')
    await page.getByRole('button', { name: /entrar a la demo/i }).click()
    await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos')

    await page.getByLabel('Contraseña', { exact: true }).fill('demo1234')
    await page.getByRole('button', { name: /entrar a la demo/i }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Jonneider')
    await expect(page.getByRole('link', { name: 'Nuevo cobro' }).first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Sandbox fiscal' })).toBeVisible()

    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page.getByRole('button', { name: /entrar a la demo/i })).toBeVisible()
  })

  test('recibo interno con efectivo, vuelto y anulación', async ({ page }) => {
    await login(page)
    await goTo(page, 'Caja')
    await expect(page.getByRole('heading', { name: 'Nuevo cobro' })).toBeVisible()

    // Atajo "/" para enfocar la búsqueda y filtrar el catálogo.
    await page.keyboard.press('/')
    const search = page.getByLabel('Buscar productos')
    await expect(search).toBeFocused()
    await search.fill('latte')
    await expect(page.getByText('1 resultado')).toBeVisible()

    await addProduct(page, 'Café latte')
    await addProduct(page, 'Café latte')
    await page.getByRole('button', { name: 'Limpiar búsqueda' }).click()
    await expect(page.getByText('2 artículos').first()).toBeVisible()

    await page.getByRole('button', { name: /^Efectivo Bs/ }).click()
    const amount = page.getByLabel('Monto en Efectivo (Bs)')
    await expect(amount).toHaveValue('272.00')
    await amount.fill('300.00')
    await expect(page.getByText('Cobro completo')).toBeVisible()
    await expect(page.getByText(/Vuelto:/).first()).toBeVisible()

    await page.getByRole('button', { name: /^Cobrar \$6\.40$/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Cobro registrado' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Recibo interno')).toBeVisible()
    await expect(dialog.getByText(/REC-\d{6}/)).toBeVisible()
    await expect(dialog.getByText('Vuelto')).toBeVisible()
    await dialog.getByRole('button', { name: 'Ver comprobante' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/REC-\d{6}/)
    await expect(page.getByText('Documento interno · no fiscal')).toBeVisible()
    await expect(page.getByText('Sin documento fiscal')).toBeVisible()

    // Sin motivo la anulación debe rechazarse y mantener el diálogo abierto.
    await page.getByRole('button', { name: 'Anular recibo' }).click()
    const confirm = page.getByRole('dialog', { name: 'Anular recibo' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Anular recibo' }).click()
    await expect(page.getByRole('alert').filter({ hasText: /Indica el motivo de la anulación/i })).toBeVisible()
    await expect(confirm).toBeVisible()

    await page.locator('#adjust-reason').fill('Cobro duplicado por error de digitación.')
    await confirm.getByRole('button', { name: 'Anular recibo' }).click()
    await expect(confirm).toBeHidden()
    await expect(page.getByText('Recibo anulado')).toBeVisible()
    await expect(page.getByText('Anulado', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Anular recibo' })).toHaveCount(0)
  })

  test('factura sandbox con pago dividido, acuse y verificación por QR', async ({ page }) => {
    await login(page)
    await goTo(page, 'Caja')

    await addProduct(page, 'Café latte')
    await addProduct(page, 'Café en grano 250 g')
    await expect(page.getByRole('button', { name: /^Cobrar \$10\.40$/ })).toBeDisabled()

    await page.getByRole('button', { name: /Factura sandbox/ }).click()
    await expect(page.getByText('Documento fiscal', { exact: false }).first()).toBeVisible()
    await expect(page.getByText('Selecciona un cliente con RIF o cédula para la factura simulada.')).toBeVisible()

    await page.getByLabel('Cliente').selectOption('cli-aurora')
    await expect(page.getByText('Selecciona un cliente con RIF o cédula para la factura simulada.')).toHaveCount(0)

    // Pago dividido: Bs 170,00 de Pago Móvil ($4,00 a tasa demo 42,5) + Zelle por el resto ($6,40).
    await page.getByRole('button', { name: /^Pago Móvil/ }).click()
    const pagoMovil = page.getByLabel('Monto en Pago Móvil')
    await expect(pagoMovil).toHaveValue('442.00')
    await pagoMovil.fill('170.00')
    await expect(page.getByText(/\$6\.40/).first()).toBeVisible()

    await page.getByRole('button', { name: /^Zelle/ }).click()
    await expect(page.getByLabel('Monto en Zelle')).toHaveValue('6.40')
    await expect(page.getByText('Cobro completo')).toBeVisible()

    await page.getByRole('button', { name: /^Cobrar \$10\.40$/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Cobro registrado' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Factura fiscal simulada')).toBeVisible()
    await expect(dialog.getByText('Pago Móvil + Zelle')).toBeVisible()
    await expect(dialog.getByText(/FACT-\d{6}/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Ver comprobante' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/FACT-\d{6}/)
    await expect(page.getByText('Factura fiscal · simulación')).toBeVisible()
    await expect(page.getByText('Sin validez legal', { exact: true })).toBeVisible()
    await expect(page.getByText('Documento fiscal', { exact: true })).toBeVisible()
    await expect(page.getByText('En cola', { exact: true })).toBeVisible()

    const code = await readVerificationCode(page)

    await page.getByRole('button', { name: 'Transmitir ahora' }).click()
    await expect(page.getByRole('button', { name: 'Transmitir ahora' })).toHaveCount(0)
    await expect(page.getByText(/Acuse ACK-[0-9A-F]{8}/)).toBeVisible()
    await expect(page.getByText('Acuse recibido')).toBeVisible()

    await page.getByRole('link', { name: 'Abrir página de verificación' }).click()
    await expect(page.getByRole('heading', { name: 'Verificar documento' })).toBeVisible()
    await expect(page.getByText('Documento simulado encontrado')).toBeVisible()
    await expect(page.getByText(code, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(/Acuse simulado/).first()).toBeVisible()
    await expect(page.getByText(/ACK-[0-9A-F]{8}/).first()).toBeVisible()
    await expect(page.getByText('no tiene validez fiscal')).toBeVisible()

    await page.getByRole('link', { name: 'Ver comprobante' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/FACT-\d{6}/)
  })

  test('nota de crédito y procesamiento de la cola fiscal', async ({ page }) => {
    await login(page)
    await goTo(page, 'Caja')
    await addProduct(page, 'Café latte')
    await page.getByRole('button', { name: /Factura sandbox/ }).click()
    await page.getByLabel('Cliente').selectOption('cli-aurora')
    await page.getByRole('button', { name: /^Efectivo Bs/ }).click()
    await page.getByRole('button', { name: /^Cobrar \$3\.20$/ }).click()
    await page.getByRole('dialog', { name: 'Cobro registrado' }).getByRole('button', { name: 'Ver comprobante' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/FACT-\d{6}/)

    await page.getByRole('button', { name: 'Emitir nota de crédito' }).click()
    const dialog = page.getByRole('dialog', { name: 'Emitir nota de crédito' })
    await expect(dialog).toBeVisible()
    await page.locator('#adjust-reason').fill('Devolución total por empaque dañado.')
    await dialog.getByRole('button', { name: 'Emitir nota de crédito' }).click()
    await expect(dialog).toBeHidden()

    await expect(page.getByText(/^Nota de crédito NC-\d{6}$/)).toBeVisible()
    await expect(page.getByText('Nota de crédito', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Emitir nota de crédito' })).toHaveCount(0)

    await goTo(page, 'Sandbox fiscal')
    await expect(page.getByRole('heading', { name: 'Sandbox fiscal' })).toBeVisible()
    const process = page.getByRole('button', { name: /^Procesar cola \(\d+\)$/ })
    await expect(process).toBeVisible()
    await process.click()
    await expect(page.getByRole('button', { name: 'Cola al día' })).toBeVisible({ timeout: 5000 })
    await expect(page.getByText(/ACK-[0-9A-F]{8}/).first()).toBeVisible()
    await expect(page.getByText('Sin eventos pendientes')).toBeVisible()
    const outbox = page.locator('section').filter({ hasText: 'Cola de salida' })
    await expect(outbox.getByText('En cola', { exact: true })).toHaveCount(0)
    await expect(outbox.getByText('Acuse recibido').first()).toBeVisible()
  })

  test('contingencia, tasa demo y verificación desde el centro fiscal', async ({ page }) => {
    await login(page)
    await goTo(page, 'Sandbox fiscal')
    await expect(page.getByRole('heading', { name: 'Sandbox fiscal' })).toBeVisible()
    await expect(page.getByText('Simulación con fines de portafolio')).toBeVisible()
    await expect(page.getByText(/no tienen validez fiscal/)).toBeVisible()

    const toggle = page.getByRole('switch', { name: 'Conexión del sandbox' })
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText('Modo contingencia activo.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Procesar cola/ })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Transmitir' })).toBeDisabled()

    // La tasa inválida debe rechazarse sin romper la demo.
    await page.locator('#fiscal-rate').fill('0')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('La tasa debe ser un número mayor que cero.')).toBeVisible()

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    const process = page.getByRole('button', { name: /^Procesar cola \(\d+\)$/ })
    await process.click()
    await expect(page.getByText(/evento transmitido con acuse simulado/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cola al día' })).toBeDisabled()

    await page.locator('#fiscal-rate').fill('45')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText(/Tasa demo actualizada a Bs 45/)).toBeVisible()

    await page.getByRole('button', { name: /Probar con el último documento/ }).click()
    await expect(page.getByRole('heading', { name: 'Verificar documento' })).toBeVisible()
    await expect(page.getByText('Documento simulado encontrado')).toBeVisible()

    await page.goto('/#/caja')
    await expect(page.getByText(/Tasa demo Bs 45,00 \/ \$/)).toBeVisible()
  })

  test('verificación pública sin sesión y código inexistente', async ({ page }) => {
    await page.goto('/#/verificar/ZZZZZZZZ')
    await expect(page.getByRole('heading', { name: 'Verificar documento' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Código no encontrado' })).toBeVisible()
    await expect(page.getByText('Verificación simulada')).toBeVisible()

    await page.getByLabel('Código de verificación').fill('ABCDEFGH')
    await page.getByRole('button', { name: 'Verificar', exact: true }).click()
    await expect(page).toHaveURL(/#\/verificar\/ABCDEFGH$/)
    await expect(page.getByText('ABCDEFGH').first()).toBeVisible()

    await page.getByRole('link', { name: 'Ir a la demo' }).first().click()
    await expect(page.getByRole('button', { name: /entrar a la demo/i })).toBeVisible()
  })

  test('catálogo: producto nuevo, SKU duplicado, edición y desactivación', async ({ page }) => {
    await login(page)
    await goTo(page, 'Productos')
    await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Nuevo producto' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nuevo producto' })
    await expect(dialog).toBeVisible()

    // SKU duplicado: debe mostrar el error y mantener el formulario abierto.
    await page.locator('#product-name').fill('Té verde demo')
    await page.locator('#product-sku').fill('CAF-001')
    await page.locator('#product-category').fill('Bebidas')
    await page.locator('#product-price').fill('2.75')
    await dialog.getByRole('button', { name: 'Crear producto' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Ya existe un producto con el SKU CAF-001.')
    await expect(dialog).toBeVisible()

    await page.locator('#product-sku').fill('BEB-999')
    await dialog.getByRole('button', { name: 'Crear producto' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Té verde demo agregado al catálogo.')).toBeVisible()

    const search = page.getByLabel('Buscar productos')
    await search.fill('Té verde')
    await expect(page.getByText('1 producto visible')).toBeVisible()
    const row = page.locator('table tbody tr').filter({ hasText: 'Té verde demo' })
    await expect(row).toBeVisible()
    await expect(row).toContainText('BEB-999')

    await row.getByRole('button', { name: 'Editar Té verde demo' }).click()
    const editDialog = page.getByRole('dialog', { name: 'Editar producto' })
    await page.locator('#product-price').fill('3.00')
    await editDialog.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(editDialog).toBeHidden()
    await expect(page.getByText('Té verde demo actualizado.')).toBeVisible()
    await expect(row).toContainText('$3.00')

    // Al desactivarlo desaparece del catálogo activo; con "Mostrar inactivos" vuelve a listarse.
    await row.getByRole('button', { name: 'Desactivar Té verde demo' }).click()
    await expect(page.getByText('Té verde demo desactivado.')).toBeVisible()
    await expect(page.getByText('No hay productos con esos filtros')).toBeVisible()
    await page.getByLabel('Mostrar inactivos').check()
    await expect(row).toContainText('Inactivo')
    await row.getByRole('button', { name: 'Activar Té verde demo' }).click()
    await expect(row).toContainText('Activo')

    await goTo(page, 'Caja')
    await page.getByLabel('Buscar productos').fill('Té verde')
    await expect(page.getByRole('button', { name: /Té verde demo/ }).first()).toBeVisible()
  })

  test('catálogo: cliente nuevo, validación y protección del historial', async ({ page }) => {
    await login(page)
    await goTo(page, 'Clientes')
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Nuevo cliente' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' })
    await expect(dialog).toBeVisible()

    await page.locator('#customer-name').fill('Panadería Demo C.A.')
    await page.locator('#customer-taxid').fill('123')
    await dialog.getByRole('button', { name: 'Crear cliente' }).click()
    await expect(dialog.getByRole('alert')).toContainText('El RIF o cédula no tiene un formato válido')
    await expect(dialog).toBeVisible()

    await page.locator('#customer-taxid').fill('j-40999888-1')
    await page.locator('#customer-phone').fill('+58 414 555-0199')
    await page.locator('#customer-email').fill('demo@panaderia.ejemplo.com')
    await page.locator('#customer-city').fill('Guatire')
    await page.locator('#customer-address').fill('Av. Principal, local 2')
    await dialog.getByRole('button', { name: 'Crear cliente' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Panadería Demo C.A. agregado a clientes.')).toBeVisible()
    await expect(page.getByText('J-40999888-1')).toBeVisible()

    await page.getByLabel('Buscar clientes').fill('Panadería Demo')
    const remove = page.getByRole('button', { name: 'Eliminar Panadería Demo C.A.' })
    await expect(remove).toBeVisible()
    await remove.click()
    const confirm = page.getByRole('dialog', { name: 'Eliminar cliente' })
    await confirm.getByRole('button', { name: 'Eliminar cliente' }).click()
    await expect(confirm).toBeHidden()
    await expect(page.getByText('Panadería Demo C.A. eliminado.')).toBeVisible()
    await expect(page.getByText('J-40999888-1')).toHaveCount(0)

    // Un cliente con comprobantes no puede eliminarse.
    await page.getByLabel('Buscar clientes').fill('Estudio Aurora')
    await page.getByRole('button', { name: 'Eliminar Estudio Aurora C.A.' }).click()
    const blocked = page.getByRole('dialog', { name: 'Eliminar cliente' })
    await blocked.getByRole('button', { name: 'Eliminar cliente' }).click()
    await expect(blocked).toBeHidden()
    await expect(
      page.getByText('No se puede eliminar: el cliente tiene comprobantes asociados.'),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Eliminar Estudio Aurora C.A.' })).toBeVisible()
  })

  test('cuadre de caja: diferencia con observación, cierre, reapertura e historial', async ({ page }) => {
    await login(page)
    await goTo(page, 'Cuadre de caja')
    await expect(page.getByRole('heading', { name: 'Cuadre de caja' })).toBeVisible()

    await page.getByLabel('Contado en Efectivo (Bs)').fill('0')
    await expect(page.getByText(/Faltan Bs/).first()).toBeVisible()

    await page.getByRole('button', { name: 'Cerrar caja y guardar cuadre' }).click()
    await expect(page.getByRole('alert').filter({ hasText: /Agrega una observación de al menos 4 caracteres/ })).toBeVisible()

    await page.locator('#shift-notes').fill('Faltante de prueba en efectivo, revisado con el cajero.')
    await page.getByRole('button', { name: 'Cerrar caja y guardar cuadre' }).click()

    const closed = page.getByRole('dialog', { name: 'Caja cerrada' })
    await expect(closed).toBeVisible()
    await expect(closed).toContainText('Faltante de prueba en efectivo')
    await closed.getByRole('button', { name: 'Entendido' }).click()
    await expect(closed).toBeHidden()

    await expect(page.getByRole('main').getByText('Caja cerrada', { exact: true })).toBeVisible()
    await expect(page.getByText('Abre una caja nueva')).toBeVisible()
    await page.getByRole('button', { name: 'Abrir caja y empezar a cobrar' }).click()
    await expect(page.getByText('Conteo por método')).toBeVisible()
    await expect(page.getByText(/T-\d{4} abierto/)).toBeVisible()

    const detail = page.getByRole('button', { name: 'Ver detalle' }).first()
    await expect(detail).toBeVisible()
    await detail.click()
    const detailDialog = page.getByRole('dialog', { name: /^Cuadre T-\d{4}$/ })
    await expect(detailDialog).toBeVisible()
    await expect(detailDialog).toContainText('Faltante de prueba en efectivo')
    await detailDialog.getByRole('button', { name: 'Cerrar', exact: true }).last().click()
    await expect(detailDialog).toBeHidden()
  })

  test('comprobantes: filtros, búsqueda y exportación CSV', async ({ page }) => {
    await login(page)
    await goTo(page, 'Comprobantes')
    await expect(page.getByRole('heading', { name: 'Comprobantes' })).toBeVisible()

    await page.getByLabel('Filtrar por tipo').selectOption('factura')
    await expect(page.getByRole('link', { name: /^Abrir FACT-\d{6}$/ }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: /^Abrir REC-\d{6}$/ })).toHaveCount(0)

    await page.getByLabel('Filtrar por tipo').selectOption('recibo')
    await page.getByLabel('Filtrar por estado').selectOption('anulado')
    await expect(page.getByRole('link', { name: /^Abrir REC-\d{6}$/ })).toHaveCount(1)
    await expect(page.getByText('Anulado', { exact: true }).first()).toBeVisible()

    await page.getByLabel('Filtrar por estado').selectOption('todos')
    await page.getByLabel('Filtrar por tipo').selectOption('todos')
    await page.getByLabel('Buscar comprobantes').fill('Fundación Semilla')
    await expect(page.getByRole('link', { name: /^Abrir FACT-\d{6}$/ }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: /^Abrir REC-\d{6}$/ })).toHaveCount(0)

    await page.getByLabel('Buscar comprobantes').fill('')

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar CSV' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/^caja-clara-comprobantes-\d{4}-\d{2}-\d{2}\.csv$/)
    const filePath = await download.path()
    expect(filePath).toBeTruthy()
    const csv = await readFile(filePath!, 'utf8')
    expect(csv).toContain('"Comprobante","Tipo","Estado"')
    expect(csv).toMatch(/"(FACT|REC)-\d{6}"/)
    expect(csv).toContain('"Factura"')
    expect(csv).toContain('"Recibo"')
    await expect(page.getByText(/comprobantes exportados/)).toBeVisible()
  })
})

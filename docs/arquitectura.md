# Arquitectura

Caja Clara es un monorepo con dos piezas independientes que comparten un mismo contrato fiscal:

```text
┌──────────────────────────────────────────────┐
│ web/ · SPA local-first                       │
│ React 19 · Vite 8 · Tailwind 4 · TypeScript  │
│                                              │
│  domain/  ── reglas puras (dinero, cobro)    │
│  store/   ── useSyncExternalStore + storage  │
│  pages/   ── UI por ruta, carga diferida     │
└──────────────────────────────────────────────┘
                    │ mismo contrato, mismos algoritmos
                    ▼
┌──────────────────────────────────────────────┐
│ simulator/ · proveedor fiscal sandbox        │
│ Fastify 5 · Zod 4 · almacén en memoria       │
└──────────────────────────────────────────────┘
```

La web **no llama al simulador** en la demo publicada: toda la transmisión fiscal se resuelve en el navegador para que GitHub Pages funcione sin backend. El simulador es una implementación ejecutable del contrato del proveedor; ambos lados calculan el sello, el código de verificación y el acuse con las mismas funciones, y esa paridad se comprobó alimentando el payload de la web en la API (ver [Paridad web ↔ simulador](#paridad-web--simulador)).

## Workspace `web/`

### Capas

| Capa | Ubicación | Responsabilidad |
| --- | --- | --- |
| Composición | `src/App.tsx`, `src/main.tsx` | `HashRouter`, rutas con carga diferida y guardia de sesión |
| Dominio | `src/domain/*.ts` | Cálculos, validaciones, numeración, turnos y outbox (sin React ni I/O) |
| Estado | `src/store/db.ts`, `auth.tsx`, `toast.ts` | Instantánea observable, persistencia y notificaciones |
| Utilidades | `src/lib/*` | Formato de fechas/montos, métricas y clases |
| Presentación | `src/pages`, `src/components` | Pantallas, layout, modales, QR y comprobantes |
| Estilos | `src/index.css` | Tokens del tema, componentes propios y reglas de impresión |

### Rutas

| Ruta | Pantalla | Sesión |
| --- | --- | --- |
| `#/login` | Acceso demo con credenciales precargadas | Pública (redirige si ya hay sesión) |
| `#/` | Resumen del día, ritmo de ventas y métodos de pago | Requerida |
| `#/caja` | Punto de venta: catálogo, ticket, cobros y tipos de comprobante | Requerida |
| `#/comprobantes` | Historial con filtros, búsqueda y exportación CSV | Requerida |
| `#/comprobantes/:id` | Comprobante imprimible, estado fiscal, acciones y ajustes | Requerida |
| `#/cuadre` | Conteo por método, cierre de turno e historial de cuadres | Requerida |
| `#/productos` | Catálogo: filtros, alta/edición y activación | Requerida |
| `#/clientes` | Directorio: búsqueda, alta/edición y eliminación protegida | Requerida |
| `#/fiscal` | Centro fiscal: conexión, tasa, outbox, documentos y verificación | Requerida |
| `#/verificar/:code` | Verificación pública de un documento en este navegador | Pública |

`RequireAuth` envuelve las rutas privadas y recuerda el destino original en `location.state`. `HashRouter` evita depender de reglas de reescritura del servidor estático.

### Dominio

| Archivo | Contenido |
| --- | --- |
| `types.ts` | Tipos de producto, cliente, venta, pagos, turno, documento fiscal y outbox |
| `money.ts` | Conversión centavos ↔ texto, IVA incluido por línea, totales, redondeo y `usdToVes` |
| `payments.ts` | Catálogo de los 7 métodos, moneda, si es efectivo, metadatos obligatorios y validaciones |
| `fiscal.ts` | RIF/cédula, numeración, sello FNV-1a demostrativo, código de verificación y URL de verificación |
| `charging.ts` | Cotización, resumen de pagos, `buildSale`, nota de crédito, anulación, outbox y turnos |
| `seed.ts` | Generador determinista de la demo: 16 productos, 6 clientes, turnos y documentos |
| `*.test.ts` | Pruebas unitarias de dinero, pagos y cobro/turnos |

#### Dinero e impuestos

- Todos los montos se almacenan como **enteros en centavos** de su moneda (`priceUsdCents`, `totalVesCents`, `appliedCents`, etc.).
- Las alícuotas se guardan en **puntos base**: `1600` = 16 %, `800` = 8 %, `0` = exento.
- Los precios de venta **incluyen IVA**. Para cada línea se calcula base y IVA a partir del total de la línea y se redondea al centavo; la suma de líneas produce el subtotal, el IVA y el total.
- La tasa demo (`rateVesPerUsd`, por defecto 42,5) es ficticia y se guarda en la configuración. `usdToVes` convierte centavos de USD a centavos de VES redondeando al entero más cercano; la UI muestra Bs con dos decimales.

#### Cobros y pagos divididos

`computePaymentSummary(totalUsdCents, rate, drafts)` aplica los pagos en el orden elegido contra el total:

- Cada pago se expresa en la moneda del método (Bs o USD); los de Bs se convierten a USD con la tasa demo.
- **Efectivo** (`efectivo_ves`, `efectivo_usd`) admite sobrepago y devuelve **vuelto en su propia moneda**. En bolívares se busca el mayor importe en USD cuya conversión de vuelta no supere el efectivo recibido, para evitar vueltos negativos por redondeo.
- **Electrónicos** (Pago Móvil, punto, transferencia, Zelle, USDT) no admiten sobrepago: si el monto supera el saldo restante se marca error en esa línea.
- Los métodos electrónicos exigen sus campos de referencia (banco, teléfono, referencia, lote, hash de transacción, etc.). Se validan antes de construir la venta.
- Solo se guardan las líneas con monto mayor a cero. La venta exige al menos un pago y que el resumen quede completo.

#### `buildSale`: ciclo de una venta

1. Verifica que exista un turno abierto y valida líneas contra el catálogo (productos activos), tipo de comprobante y cliente.
2. Si es **factura**, exige un cliente con RIF o cédula de formato válido; si es **recibo**, el cliente es opcional y se registra como «Consumidor final».
3. Calcula la cotización (IVA incluido) y el resumen de pagos.
4. Asigna número correlativo: `REC-000001` para recibos o `FACT-000001` para facturas. Para facturas también asigna número de control (`00-000000`), sello y código de verificación.
5. Crea el `FiscalDoc` (solo facturas) y encola un `OutboxEvent` en estado `pendiente`.
6. Guarda la venta en el turno abierto con su detalle de líneas y pagos aplicados. Los totales y precios quedan congelados aunque luego cambie el catálogo o la tasa.

#### Documento fiscal simulado

- **Numeración**: facturas `FACT-000001` con control `00-000000` (serie `00`); notas de crédito `NC-000001` con control `01-000000` (serie `01`). Los contadores viven en `db.settings.counters` y avanzan solo al emitir.
- **Sello**: `demoSeal(payload)` = `S-` + 16 hex. Usa dos semillas de FNV-1a de 32 bits sobre el payload `kind|number|controlNumber|issuedAt|issuerRif|customerTaxId|baseUsdCents|taxUsdCents|totalUsdCents` (y `relatedInvoiceNumber` al final para notas de crédito). `customerTaxId` vacío se representa como `CF`.
- **Código de verificación**: 8 caracteres del alfabeto Base32 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin `I`, `O`, `0`, `1`), derivado del payload `kind|number|controlNumber|issuedAt|totalUsdCents|customerTaxId`.
- **QR**: se genera con `qrcode` apuntando a `${window.location.origin}${window.location.pathname}#/verificar/${code}`. En la demo publicada el enlace usa la ruta base de Pages.

#### Máquina de estados y ajustes

```text
Venta:
  pagado ──(recibo, turno abierto)──▶ anulado
  pagado ──(factura, turno abierto)─▶ nota_credito  + NC + evento outbox

Outbox:
  pendiente ──(transmisión)──▶ acuse
```

- Una **factura** no se anula: genera una nota de crédito por el total con el mismo cliente y montos. La nota queda asociada a la venta original (`status: 'nota_credito'`) y encola su propio evento.
- Un **recibo** puede anularse si pertenece al turno abierto y está pagado. La anulación no genera documento fiscal.
- Ambos ajustes exigen un motivo de al menos 4 caracteres y solo están disponibles dentro del turno abierto en el que se emitió la venta.
- Una venta anulada o con nota de crédito deja de contar en los totales «activos» del panel y en lo esperado para el cuadre.

#### Turnos y cuadre

- Solo puede existir **un turno abierto**. Al cerrarlo se guarda una copia de `expected`, `counted`, `differences`, `notes`, fecha de cierre y responsable.
- El esperado por método en moneda nativa es: fondo de apertura (solo efectivo en Bs y en USD) + pagos aplicados de ventas en estado `pagado` del turno.
- El contador ingresa lo contado por método; la UI ofrece «Contar exacto» para copiar el esperado.
- Si hay cualquier diferencia distinta de cero, la observación es obligatoria (mínimo 4 caracteres). El cierre no se bloquea por diferencias, pero queda registrado.

#### Outbox y verificación

- `transmitEvent(db, eventId)` cambia un evento `pendiente` a `acuse`, incrementa `attempts`, registra `ackAt` y un `ackCode` determinista (`ACK-` + 8 hex) derivado de `controlNumber|codigo`.
- `processOutbox(db, now, ids)` procesa todos los pendientes o una lista seleccionada.
- En la UI, la transmisión se simula con una pausa breve (600 ms individual, 800 ms en lote) y el interruptor de conexión bloquea las acciones cuando el sandbox está en contingencia.
- La **verificación** (`Verify.tsx`) busca el documento por código de verificación en `db.fiscalDocs` y muestra emisor, receptor, número, control, totales, sello, QR, evento outbox y una advertencia de simulación. No consulta ninguna red.

### Estado y persistencia

- `store/db.ts` mantiene una única instantánea `Db`, la carga al iniciar (`load()`) y la valida mínimamente por versión y colecciones. Si el almacenamiento está corrupto o no disponible, regenera la semilla.
- Cada acción del dominio devuelve una nueva base inmutable (`commit(next)`), persiste con `localStorage.setItem('cajaclara:db:v1', JSON.stringify(state))` y notifica a los suscriptores. `useDb()` envuelve `useSyncExternalStore`.
- Los errores de negocio se lanzan como `Error` con mensajes en español y la UI los muestra en alertas o notificaciones.
- La sesión demo es un indicador en `localStorage` (`cajaclara:session:v1`) con usuario fijo; no hay backend de autenticación ni contraseñas almacenadas.
- Los `toast` viven en un almacén externo propio con autocierre a 4,2 s.

### Interfaz

- **Tema**: papel cálido, tinta oscura, acento azul y verde; tipografías Space Grotesk (títulos), Inter (texto) y JetBrains Mono (cifras y códigos).
- **Componentes**: utilidades envueltas en `@layer components` (`.btn`, `.input`, `.card`, `.badge`, tablas) para que las utilidades de Tailwind puedan sobrescribirlas; los estilos de impresión quedan sin capa al final.
- **Adaptabilidad**: barra lateral fija desde `lg` y cajón con botón «Abrir menú» en móvil; en la caja, el ticket se convierte en una tarjeta con barra inferior «Ver ticket» en pantallas pequeñas.
- **Impresión**: `SaleDetail` oculta la navegación y los controles (`no-print`) y deja solo el comprobante en `.doc-paper`.
- **Accesibilidad**: modales con `role="dialog"`, `aria-modal` y cierre con `Escape`; etiquetas visibles en formularios; interruptor de conexión con `role="switch"` y `aria-checked`; foco visible; `prefers-reduced-motion` reduce animaciones.
- **Atajos**: `/` enfoca la búsqueda de productos en la caja cuando no se está escribiendo en un campo.

## Simulador fiscal (`simulator/`)

| Archivo | Responsabilidad |
| --- | --- |
| `src/index.ts` | Arranque HTTP y apagado ordenado por señales |
| `src/env.ts` | `PORT`, `HOST` y `CORS_ORIGIN` con valores por defecto |
| `src/app.ts` | Composición de Fastify, CORS, límite de cuerpo (256 KB), manejadores de error y 404 |
| `src/routes/documents.ts` | Endpoints, validaciones de importes y sello, idempotencia y respuestas |
| `src/schemas.ts` | Contrato Zod de documentos, parámetros y consultas |
| `src/domain/seal.ts` | Réplica de `demoSeal`, `generateVerificationCode` y `ackCode` |
| `src/store.ts` | Interfaz `DocumentStore` y almacén en memoria con índices por control y por código |
| `src/lib/errors.ts` | `HttpError` y constructores `badRequest`, `unprocessable`, `conflict`, `notFound` |
| `src/test/api.test.ts` | 15 pruebas de API con `app.inject()` |

- `buildApp({ logger, corsOrigin, store })` permite inyectar el almacén en pruebas y configurar CORS; el servidor real usa `createMemoryStore()`.
- El cuerpo se valida con Zod. Los errores de validación devuelven `400 VALIDATION_ERROR` con `details: [{ path, message }]`.
- Reglas de negocio: `422 AMOUNTS_MISMATCH` (base + IVA ≠ total USD), `422 VES_MISMATCH` (total Bs ≠ total USD × tasa redondeado) y `422 SEAL_MISMATCH` (sello recalculado distinto).
- **Idempotencia**: si el número de control ya existe con el mismo código de verificación y el mismo sello, responde `200` con el acuse original e `idempotent: true`. Con contenido distinto responde `409 DUPLICATE_CONTROL`; un código de verificación repetido para otro documento responde `409 DUPLICATE_VERIFICATION_CODE`.
- `POST /api/v1/reset` reinicia el almacén en memoria. El detalle completo del contrato está en [api-simulador](api-simulador.md).

### Paridad web ↔ simulador

Las funciones `demoSeal`, `verificationCode` y el cálculo de acuse son idénticos en `web/src/domain/fiscal.ts` y `simulator/src/domain/seal.ts` (mismo orden de campos, mismas semillas). Durante el desarrollo se generó un payload con la lógica de la web y se envió al simulador: tanto una factura como una nota de crédito devolvieron `201` con acuse, y el sello y el código coincidieron. Las pruebas del simulador cubren la alteración de importes, el sello inválido, la idempotencia y los conflictos.

## Pruebas y CI

| Conjunto | Herramienta | Qué cubre |
| --- | --- | --- |
| Web (30) | Vitest + Testing Library | Conversión de dinero, IVA incluido, medios de pago, pagos divididos, vuelto, numeración, outbox, notas de crédito, anulaciones y cierre de turno |
| Simulador (15) | Vitest + `app.inject()` | Salud, índice, alta de factura y nota de crédito, validaciones, conflictos, idempotencia, listado, verificación, normalización de código y reset |
| E2E (11) | Playwright | Flujos reales en Chromium de escritorio y Pixel 7 sobre el build de producción servido por `vite preview` |

`.github/workflows/ci.yml` ejecuta en cada push/PR: `npm ci`, `typecheck`, `test`, `build` y, en un job separado, instala Chromium con dependencias del sistema y corre `npm run e2e`. Si los E2E fallan se publican `web/playwright-report` y `web/test-results` como artefacto. `.github/workflows/deploy.yml` publica la web en GitHub Pages con `VITE_BASE=/caja-clara/`.

## Límites conocidos

- La sesión demo y los datos son locales al navegador; no hay multiusuario, servidor de identidad ni sincronización.
- La verificación pública solo encuentra documentos del navegador donde se emitieron; el simulador tiene su propio almacén en memoria.
- El simulador no está conectado a la web publicada ni persiste entre reinicios.
- El sello es FNV-1a: sirve para detectar alteraciones accidentales dentro del contrato de la demo, no para seguridad ni para cumplimiento legal.
- No se modelan notas de débito, retenciones, libros de compras/ventas, ni facturación electrónica real.

Ver [limitaciones legales](limitaciones-legales.md) para el alcance normativo y las advertencias de uso.

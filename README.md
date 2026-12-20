# Caja Clara

Punto de venta **local-first** para cobrar, cuadrar caja y demostrar cómo se conectaría una facturación fiscal a un proveedor autorizado. Cobros multi-método con pagos divididos, comprobantes con QR, control de turnos y un **sandbox fiscal** con sello de integridad, cola *outbox* y acuses idempotentes.

> Proyecto de portafolio de **Jonneider Almeida** — TSU en Análisis y Diseño de Sistemas.
> Demo: <https://jonneider.github.io/caja-clara/>

[![CI](https://github.com/Jonneider/caja-clara/actions/workflows/ci.yml/badge.svg)](https://github.com/Jonneider/caja-clara/actions/workflows/ci.yml)
[![Demo](https://img.shields.io/badge/demo-GitHub%20Pages-2d2ae0)](https://jonneider.github.io/caja-clara/)
[![License: MIT](https://img.shields.io/badge/license-MIT-17181c.svg)](LICENSE)

![Caja Clara: factura sandbox con pago dividido entre Pago Móvil y Zelle](docs/screenshots/04-caja-pago-dividido.png)

## Aviso importante: es una simulación

Caja Clara **no tiene validez fiscal**, **no está conectada al SENIAT** ni a ningún proveedor autorizado, y **no es un producto certificado**. El sello del comprobante es una función de integridad FNV-1a de 64 bits con fines demostrativos: **no es una firma digital ni un hash criptográfico**. Los números de control, códigos QR, acuses y la verificación pública existen para mostrar dónde encajarían en una arquitectura real. Todo detalle está en [limitaciones legales](docs/limitaciones-legales.md).

Los datos de la demo son ficticios, viven solo en el navegador (`localStorage`) y la tasa de cambio (Bs 42,50 por USD) es configurable y simulada.

## Qué resuelve

Un negocio pequeño necesita cobrar rápido, aceptar varios métodos de pago —incluidos los que se usan en Venezuela—, entregar un comprobante y saber si la caja cuadra al final del día. Si además quiere facturar, necesita emitir un documento numerado que un tercero pueda verificar sin confiar ciegamente en su palabra.

Caja Clara cubre ese recorrido completo en una sola aplicación de demostración:

- **Caja (POS)**: catálogo táctil con búsqueda y categorías, atajo `/` para buscar, ticket con cantidades, IVA incluido, descuento por línea y cobro en un toque.
- **7 métodos de pago**: efectivo en bolívares, Pago Móvil, punto de venta, transferencia en Bs, efectivo en dólares, Zelle y USDT. Los pagos **se pueden dividir** entre varios métodos; los electrónicos no admiten sobrepago y los de efectivo calculan el vuelto en su moneda.
- **Dos tipos de comprobante**: **recibo interno** (no fiscal, anulable dentro del turno) o **factura sandbox** (requiere cliente con RIF o cédula, genera número y número de control, sello y QR).
- **Cuadre de caja**: conteo por método, comparación contra lo esperado (fondo de apertura + pagos aplicados de ventas activas del turno), diferencias por método y observación obligatoria si hay faltante o sobrante. Impide abrir dos turnos u operar sin caja abierta.
- **Historial de comprobantes**: filtros por tipo, estado y período, búsqueda, detalle imprimible y exportación CSV.
- **Catálogo y clientes**: altas, edición, activación y desactivación de productos; directorio de clientes con validación de RIF o cédula y protección para no borrar clientes con comprobantes.
- **Centro fiscal (sandbox)**: conexión/contingencia, tasa demo, cola *outbox* con eventos pendientes y acuses, transmisión individual o masiva, documentos emitidos y verificación por código o QR.
- **Panel de resumen**: ventas del día, ticket promedio, efectivo esperado del turno, estado del sandbox, ritmo de 7 días y reparto por método de pago.

> **Nota sobre el alcance:** la demo publicada en GitHub Pages corre 100 % en el navegador. El `simulator/` del monorepo es un proveedor fiscal de referencia que implementa el mismo contrato y los mismos algoritmos de sello, con sus propias pruebas; no se invoca desde la página estática. Si conectas una web real, el paso pendiente es reemplazar la transmisión local por llamadas HTTP al contrato de [API del simulador](docs/api-simulador.md).

## Stack

| Capa | Tecnología | Por qué |
| --- | --- | --- |
| Frontend | React 19 + Vite 8 + TypeScript | Componentes modernos, *code splitting* por ruta y build rápido |
| Estilos | Tailwind CSS 4 + componentes propios | Tema de papel con soporte de impresión y diseño adaptable |
| Navegación | React Router 7 (`HashRouter`) | La demo de GitHub Pages funciona sin configuración de servidor |
| Gráficos | Recharts | Ritmo de ventas y métodos de pago del panel |
| QR | `qrcode` | QR real hacia la pantalla de verificación |
| Datos web | `localStorage` + dominio puro | Demo local-first, sin backend, con reglas de negocio testeables |
| Simulador | Fastify 5 + Zod 4 + TypeScript | Contrato ejecutable de proveedor fiscal y pruebas por inyección |
| Pruebas | Vitest + Testing Library + Playwright | Dominio, API y flujos de escritorio y móvil |

> **Requisito:** Node.js **22 o superior** (probado con Node 26 en local y Node 24 en CI).

## Inicio rápido

```bash
git clone https://github.com/Jonneider/caja-clara.git
cd caja-clara
npm install

npm run dev             # web en http://localhost:5176
npm run dev:simulator   # simulador fiscal en http://127.0.0.1:4100 (opcional)
```

Credenciales de demostración: **demo@cajaclara.app / demo1234** (o pulsa «Entrar a la demo»).

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Solo el frontend con recarga en caliente |
| `npm run dev:simulator` | Solo el simulador fiscal con `tsx watch` |
| `npm run build` | Compila la web (`tsc --noEmit` + Vite) y el simulador (`tsc`) |
| `npm run typecheck` | TypeScript estricto en ambos workspaces |
| `npm test` | Vitest de la web (30 pruebas) y del simulador (15 pruebas) |
| `npm run e2e` | Playwright: 10 flujos de escritorio y 1 flujo móvil |
| `npm run screenshots` | Regenera las capturas de `docs/screenshots` con la demo levantada |
| `npm --workspace simulator start` | Ejecuta el simulador compilado (`simulator/dist/index.js`) |

Para regenerar capturas: construye la web, levanta `npm --workspace web run preview -- --host 127.0.0.1 --port 5181` y ejecuta `npm run screenshots` en otra terminal. La variable `PORTFOLIO_OUT` copia la vista principal a la ruta indicada.

## Modo demostración

La aplicación arranca con un negocio de ejemplo, **Café Aurora**, y datos reproduciblemente generados alrededor de la fecha actual:

- **16 productos** activos en 6 categorías, con precios en USD e IVA incluido (16 %, 8 % y exentos).
- **6 clientes** ficticios con RIF o cédula de ejemplo.
- **6 turnos cerrados** con el historial de la última semana y un **turno abierto hoy** con 12 comprobantes: 10 activos, 1 factura con nota de crédito y 1 recibo anulado.
- **17 documentos fiscales** emitidos (16 facturas y 1 nota de crédito) y su cola *outbox* con un evento pendiente y 16 acuses recibidos.

La persistencia usa dos claves de `localStorage`:

| Clave | Contenido |
| --- | --- |
| `cajaclara:db:v1` | Productos, clientes, ventas, turnos, documentos fiscales, outbox y ajustes |
| `cajaclara:session:v1` | Marca de sesión demo (la autenticación es simulada, sin contraseña real) |

El botón **Reiniciar demo** del menú lateral vuelve a generar la semilla. La verificación de un código consulta únicamente los documentos guardados en ese navegador: un código emitido en otro dispositivo no aparecerá aquí.

## Arquitectura

```text
┌───────────────────────────────────────────────┐
│  web/ · SPA local-first (React 19 + Vite 8)   │
│                                               │
│  pages/       Login, Resumen, Caja, Historial │
│  components/  layout, UI, QR, comprobantes    │
│  domain/      dinero, pagos, fiscal, cobro    │
│  store/       db (localStorage), auth, toasts │
│                                               │
│  todo ocurre en el navegador: sin API en la   │
│  demo; los datos no salen del dispositivo     │
└───────────────────────────────────────────────┘
                    │ mismo contrato y algoritmos
                    ▼
┌───────────────────────────────────────────────┐
│  simulator/ · proveedor fiscal sandbox        │
│  Fastify 5 + Zod 4 · almacén en memoria       │
│                                               │
│  POST /api/v1/documents   recibe y valida     │
│  GET  /api/v1/documents   lista con acuses    │
│  GET  /api/v1/documents/:code   consulta      │
│  POST /api/v1/reset       reinicia el sandbox │
└───────────────────────────────────────────────┘
```

- **Dominio puro** (`web/src/domain/`): el dinero se maneja en centavos enteros y los impuestos en puntos base; `charging.ts` construye ventas, notas de crédito, anulaciones, turnos y la cola outbox sin tocar React ni el almacenamiento. Los componentes solo muestran y disparan acciones.
- **Estado observable**: `store/db.ts` envuelve el dominio con `useSyncExternalStore`, persiste en `localStorage` y expone acciones tipadas; si el almacenamiento falla, la demo sigue en memoria.
- **Rutas ligeras**: cada página se carga con `React.lazy`; el comprobante tiene estilos de impresión propios y la verificación pública (`#/verificar/:code`) no exige sesión.
- **Simulador desacoplado**: `buildApp()` recibe el almacén y la configuración de CORS por inyección, de modo que las pruebas usan `app.inject()` sin abrir puertos. El sello y el código de verificación replican exactamente las funciones de la web.

Más detalle en [arquitectura](docs/arquitectura.md) y [contrato del simulador](docs/api-simulador.md).

### Flujo fiscal simulado

```text
carrito → cálculo de IVA incluido → cobro validado
   │
   ├─ recibo interno → REC-000001 (no fiscal; anulable en el turno abierto)
   │
   └─ factura sandbox → FACT-000001 + control 00-000000 + sello + QR
                         └─ OutboxEvent(pendiente)
                              ├─ contingencia: espera en la cola
                              └─ transmisión: OutboxEvent(acuse)  → ACK-XXXXXXXX
                                    └─ verificación local por código (8 caracteres)
```

- Las **facturas** no se anulan: se corrigen con una **nota de crédito** por el total (`NC-000001`, serie `01`), que también se encola y recibe acuse.
- La **contingencia** es un interruptor del centro fiscal: con la conexión apagada se puede seguir cobrando y encolando, pero no transmitir.
- El **acuse** es determinista por número de control y código de verificación; reintentar el mismo documento devuelve el mismo `ACK-XXXXXXXX`.

## Pruebas

```text
web        · 30 pruebas   dinero, pagos y flujo de cobro/turnos (Vitest + Testing Library)
simulador  · 15 pruebas   salud, validación, reglas de negocio, idempotencia y consultas (Vitest + app.inject)
e2e        · 11 pruebas   10 flujos de escritorio + 1 flujo móvil (Playwright, Chromium y Pixel 7)
```

Los E2E cubren inicio y cierre de sesión, atajo de búsqueda, recibo con efectivo en Bs y vuelto, anulación con motivo, factura con pago dividido (Pago Móvil en Bs + Zelle en USD), acuse, verificación por QR, nota de crédito, procesamiento de la cola, contingencia, cambio de tasa, verificación pública sin sesión, CRUD de productos con SKU duplicado, CRUD de clientes con protección de historial, cuadre con faltante y observación, reapertura de caja, filtros y exportación CSV, y el menú móvil sin desbordamiento horizontal.

El CI ejecuta `typecheck`, `test` y `build` en cada push o *pull request*, y los E2E en un job aparte con reporte como artefacto si falla.

## Estructura

```text
caja-clara/
├── web/
│   ├── src/
│   │   ├── components/    layout, UI, íconos, QR, piezas de comprobantes
│   │   ├── domain/        tipos, dinero, pagos, fiscal, cobro, semilla y pruebas
│   │   ├── lib/           formato, métricas y utilidades
│   │   ├── pages/         Login, Dashboard, Pos, Sales, SaleDetail, ShiftClose…
│   │   ├── store/         base local, autenticación demo y notificaciones
│   │   └── test/          configuración de Vitest
│   ├── e2e/               helpers y flujos Playwright (escritorio y móvil)
│   └── scripts/           capturas de pantalla
├── simulator/
│   └── src/
│       ├── domain/        sello y acuse demostrativos (FNV-1a)
│       ├── lib/           errores HTTP tipados
│       ├── routes/        endpoints del proveedor
│       ├── app.ts         composición de Fastify
│       ├── schemas.ts     contrato Zod
│       ├── store.ts       almacén en memoria
│       └── test/          pruebas de API con inyección
├── docs/                  arquitectura, API, limitaciones legales y capturas
├── .github/workflows/     CI y despliegue de la demo
└── package.json           workspaces web + simulator
```

## Capturas

| Caja con pago dividido | Cobro registrado |
| --- | --- |
| ![Caja](docs/screenshots/04-caja-pago-dividido.png) | ![Cobro registrado](docs/screenshots/05-cobro-registrado.png) |

| Factura sandbox | Verificación por QR |
| --- | --- |
| ![Factura](docs/screenshots/07-factura-con-acuse.png) | ![Verificación](docs/screenshots/13-verificar.png) |

| Centro fiscal (sandbox) | Cuadre de caja |
| --- | --- |
| ![Sandbox fiscal](docs/screenshots/12-sandbox-fiscal.png) | ![Cuadre](docs/screenshots/09-cuadre.png) |

| Resumen | Móvil |
| --- | --- |
| ![Resumen](docs/screenshots/02-resumen.png) | ![Móvil](docs/screenshots/14-movil-caja.png) |

Más capturas en `docs/screenshots/`: login, catálogo, clientes, comprobantes y detalle móvil del ticket.

## Despliegue

- **Demo web (GitHub Pages):** el workflow `deploy.yml` compila la web con `VITE_BASE=/caja-clara/` y publica `web/dist`. La app usa `HashRouter`, así que las rutas como `#/caja` o `#/verificar/CODE` funcionan en Pages sin reglas de reescritura.
- **Simulador fiscal:** es un servicio Node independiente. Se compila con `npm --workspace simulator run build` y se inicia con `node simulator/dist/index.js`. Variables: `PORT` (4100), `HOST` (`127.0.0.1`) y `CORS_ORIGIN` (`*` o lista separada por comas).
- El almacén del simulador es **en memoria**: al reiniciar el proceso se pierden los documentos y acuses. Para producción haría falta persistencia real, autenticación y un proveedor autorizado.

## Decisiones de diseño

1. **Local-first antes que cliente-servidor.** El cobro no puede depender de la red: la caja calcula, guarda y encola en el navegador. El sandbox fiscal demuestra el contrato del proveedor sin convertirlo en requisito para vender.
2. **Dinero en centavos enteros.** Sin coma flotante en los cálculos; los precios incluyen IVA y se desglosan por línea redondeando al centavo.
3. **El efectivo es distinto de lo electrónico.** Solo el efectivo acepta sobrepago y devuelve vuelto en su moneda; los pagos electrónicos se rechazan si exceden el saldo.
4. **Trazabilidad explícita.** Las facturas no se borran ni se anulan: se corrigen con nota de crédito. Los recibos anulados y las notas de crédito conservan su motivo, fecha y relación con el comprobante original.
5. **Integridad demostrativa, no criptográfica.** El sello y el acuse usan FNV-1a para que el flujo sea reproducible y verificable en pruebas; se declara en la interfaz, en el contrato y en esta documentación que no son una firma digital.

## Licencia

MIT © 2026 Jonneider Almeida

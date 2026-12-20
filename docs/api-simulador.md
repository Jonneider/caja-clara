# API del simulador fiscal

Base local: `http://127.0.0.1:4100` · Todas las respuestas son JSON.

El simulador representa a un **proveedor fiscal sandbox**: recibe documentos ya emitidos por la caja, comprueba su integridad, responde con un acuse idempotente y permite consultarlos. No tiene autenticación, no persiste en disco y no tiene relación con el SENIAT ni con ningún proveedor real. Los acuses y sellos son demostrativos.

- Importes: enteros en **centavos** (`baseUsdCents`, `taxUsdCents`, `totalUsdCents`, `totalVesCents`).
- Tasa: `rateVesPerUsd` en unidades de bolívares por dólar (ej. `42.5`).
- Fechas: ISO 8601 UTC con milisegundos (`2026-12-20T15:30:00.000Z`).
- Límite de cuerpo: 256 KB.
- CORS: habilitado por defecto para cualquier origen (`CORS_ORIGIN=*`); configurable por variable de entorno.

## Arranque

```bash
npm install
npm run dev:simulator                 # desarrollo con recarga (tsx watch)
npm --workspace simulator run build   # compila a simulator/dist
node simulator/dist/index.js          # ejecuta lo compilado
```

| Variable | Valor por defecto | Uso |
| --- | --- | --- |
| `PORT` | `4100` | Puerto HTTP |
| `HOST` | `127.0.0.1` | Interfaz de escucha |
| `CORS_ORIGIN` | `*` | `*`, `true`/`false` o lista separada por comas |

## Formato de error

```json
{
  "error": {
    "code": "SEAL_MISMATCH",
    "message": "El sello demostrativo no corresponde a los datos del documento. Puede haber sido alterado o generado con otro algoritmo.",
    "details": { "algorithm": "FNV-1a-64-demo", "note": "Sello demostrativo: no es una firma digital." }
  }
}
```

`details` es opcional. En errores de validación es un arreglo `{ "path": "campo", "message": "..." }`.

| HTTP | `code` | Cuándo |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | El cuerpo no cumple el contrato Zod; `details` lista cada campo |
| 400 | `INVALID_QUERY` | `kind`, `limit` u `offset` inválidos en el listado |
| 400 | `INVALID_CODE` | El código de verificación no tiene el formato Base32 de 8 caracteres |
| 400 | `FST_ERR_CTP_INVALID_JSON_BODY` u otro código de Fastify | JSON malformado o cuerpo ilegible |
| 404 | `NOT_FOUND` | No hay documento con ese código en el sandbox |
| 404 | `ROUTE_NOT_FOUND` | Ruta inexistente |
| 409 | `DUPLICATE_CONTROL` | El número de control ya existe con otro contenido |
| 409 | `DUPLICATE_VERIFICATION_CODE` | El código de verificación ya pertenece a otro documento |
| 422 | `AMOUNTS_MISMATCH` | `baseUsdCents + taxUsdCents ≠ totalUsdCents` |
| 422 | `VES_MISMATCH` | `totalVesCents ≠ round(totalUsdCents × rateVesPerUsd)` |
| 422 | `SEAL_MISMATCH` | El sello recalculado no coincide con `seal` |
| 500 | `INTERNAL_ERROR` | Error no controlado |

## Endpoints

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/health` | Estado, versión, estadísticas y aviso de simulación |
| `GET` | `/` | Índice con la lista de endpoints |
| `POST` | `/api/v1/documents` | Recibe un documento, lo valida y emite acuse |
| `GET` | `/api/v1/documents` | Lista documentos con su acuse (`kind`, `limit`, `offset`) |
| `GET` | `/api/v1/documents/:code` | Consulta un documento por código de verificación |
| `POST` | `/api/v1/reset` | Vacía el almacén en memoria |

### `GET /health`

```json
{
  "status": "ok",
  "service": "caja-clara-simulator",
  "version": "1.0.0",
  "environment": "sandbox",
  "simulated": true,
  "disclaimer": "Proveedor fiscal simulado con fines de portafolio. Sin validez fiscal ni conexión con el SENIAT.",
  "time": "2026-12-20T15:31:02.000Z",
  "stats": { "documents": 0, "facturas": 0, "notasCredito": 0 }
}
```

### `GET /`

Devuelve `service`, `environment`, `simulated`, `disclaimer` y `endpoints` (cadenas con método y ruta).

### `POST /api/v1/documents`

Cuerpo de una factura:

```json
{
  "kind": "factura",
  "number": "FACT-000055",
  "controlNumber": "00-000138",
  "issuedAt": "2026-12-20T15:30:00.000Z",
  "verificationCode": "A5AW2FP5",
  "seal": "S-CAF2315221AA89CE",
  "baseUsdCents": 943,
  "taxUsdCents": 97,
  "totalUsdCents": 1040,
  "totalVesCents": 44200,
  "rateVesPerUsd": 42.5,
  "issuerName": "Café Aurora, C.A.",
  "issuerRif": "J-40123456-7",
  "customerName": "Estudio Aurora C.A.",
  "customerTaxId": "J-40112233-4"
}
```

Respuesta `201`:

```json
{
  "status": "acuse",
  "ackCode": "ACK-0AAACC54",
  "receivedAt": "2026-12-20T15:31:02.000Z",
  "idempotent": false,
  "document": {
    "kind": "factura",
    "number": "FACT-000055",
    "controlNumber": "00-000138",
    "issuedAt": "2026-12-20T15:30:00.000Z",
    "verificationCode": "A5AW2FP5",
    "seal": "S-CAF2315221AA89CE",
    "baseUsdCents": 943,
    "taxUsdCents": 97,
    "totalUsdCents": 1040,
    "totalVesCents": 44200,
    "rateVesPerUsd": 42.5,
    "issuerName": "Café Aurora, C.A.",
    "issuerRif": "J-40123456-7",
    "customerName": "Estudio Aurora C.A.",
    "customerTaxId": "J-40112233-4",
    "id": "doc_3f0c1c62-6a5e-4d5e-9f36-2a7d1e8b9c01",
    "receivedAt": "2026-12-20T15:31:02.000Z",
    "ackCode": "ACK-0AAACC54"
  }
}
```

#### Contrato del documento

| Campo | Tipo | Regla |
| --- | --- | --- |
| `kind` | `"factura"` \| `"nota_credito"` | — |
| `number` | string | `FACT-\d{6}` si es factura; `NC-\d{6}` si es nota de crédito |
| `controlNumber` | string | `\d{2}-\d{6}` (ej. `00-000138` o `01-000001`) |
| `issuedAt` | string | ISO UTC exacto `YYYY-MM-DDTHH:mm:ss.sssZ` |
| `verificationCode` | string | 8 caracteres de `A-HJ-NP-Z2-9` (Base32 sin `I`, `O`, `0`, `1`) |
| `seal` | string | `S-` + 16 hex mayúsculas |
| `baseUsdCents`, `taxUsdCents`, `totalUsdCents`, `totalVesCents` | entero | ≥ 0 y ≤ 9 999 999 999 |
| `rateVesPerUsd` | número | > 0 y ≤ 10 000 000 |
| `issuerName`, `customerName` | string | 2–120 y 1–120 caracteres tras `trim` |
| `issuerRif` | string | `[JVEPG]-\d{8}-\d` |
| `customerTaxId` | string | RIF o cédula (`[VE]-\d{6,9}`) o cadena vacía (consumidor final) |
| `relatedInvoiceNumber` | string opcional | `FACT-\d{6}`; **obligatorio** cuando `kind` es `nota_credito` |

Los campos se validan con Zod antes de cualquier otra comprobación; los errores de formato devuelven `400 VALIDATION_ERROR`.

#### Reglas de negocio

1. **Importes**: `baseUsdCents + taxUsdCents` debe ser igual a `totalUsdCents`; si no, `422 AMOUNTS_MISMATCH` con los tres valores en `details`.
2. **Bolívares**: `totalVesCents` debe ser igual a `Math.round(totalUsdCents × rateVesPerUsd)`; si no, `422 VES_MISMATCH` con `expectedTotalVesCents` y `totalVesCents`.
3. **Sello**: se reconstruye el payload y se recalcula el sello FNV-1a; si difiere, `422 SEAL_MISMATCH`.
4. **Idempotencia**: si el `controlNumber` ya existe con el mismo `verificationCode` y el mismo `seal`, responde `200` con el acuse original, `idempotent: true` y el documento almacenado. No se duplica.
5. **Conflictos**: mismo `controlNumber` con otro contenido → `409 DUPLICATE_CONTROL`; `verificationCode` ya usado por otro documento → `409 DUPLICATE_VERIFICATION_CODE`.
6. Si todo es válido, guarda el documento con `id` (`doc_<uuid>`), `receivedAt` y `ackCode`, y responde `201` con `idempotent: false`.

#### Algoritmos de demostración

El sello y el código de verificación usan FNV-1a de 32 bits con dos semillas para producir 64 bits; **no son criptográficos**.

```text
sealPayload       = kind|number|controlNumber|issuedAt|issuerRif|customerTaxId|baseUsdCents|taxUsdCents|totalUsdCents
                    (+ "|" + relatedInvoiceNumber al final si kind === "nota_credito")
seal              = "S-" + hex32(fnv1a(sealPayload, 0x811c9dc5)) + hex32(fnv1a(sealPayload, 0x9e3779b9))

verificationCode  = generateVerificationCode(kind, number, controlNumber, issuedAt, totalUsdCents, customerTaxId || "CF")
código            = 8 caracteres Base32 derivados de fnv1a("kind|number|control|issuedAt|total|customerTaxId", semillas 0x1234abcd y 0x7f4a7c15)

ackCode           = ("ACK-" + hex32(fnv1a(controlNumber + "|" + verificationCode, 0x243f6a88)) + hex32(fnv1a(controlNumber + "|" + verificationCode, 0x85a308d3))).slice(0, 12)
```

El acuse es determinista: el mismo documento siempre produce el mismo `ackCode`. La web (`web/src/domain/fiscal.ts`) y el simulador (`simulator/src/domain/seal.ts`) implementan exactamente estas fórmulas.

### `GET /api/v1/documents`

Parámetros de consulta:

| Parámetro | Tipo | Regla |
| --- | --- | --- |
| `kind` | `factura` \| `nota_credito` | Opcional |
| `limit` | entero | 1–100, por defecto 20 |
| `offset` | entero | ≥ 0, por defecto 0 |

Respuesta `200`:

```json
{
  "items": [
    {
      "kind": "factura",
      "number": "FACT-000055",
      "controlNumber": "00-000138",
      "ackCode": "ACK-0AAACC54",
      "ack": {
        "status": "acuse",
        "ackCode": "ACK-0AAACC54",
        "receivedAt": "2026-12-20T15:31:02.000Z"
      }
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0,
  "simulated": true
}
```

Los elementos incluyen todos los campos del documento más `id`, `receivedAt`, `ackCode` y el objeto `ack`. El orden es del más reciente al más antiguo (`receivedAt` descendente).

### `GET /api/v1/documents/:code`

El código se normaliza a mayúsculas y se valida contra `^[A-HJ-NP-Z2-9]{8}$`; si no cumple → `400 INVALID_CODE`. Si no existe → `404 NOT_FOUND`. Si existe, responde `200` con el documento completo (todos los campos recibidos más `id`, `receivedAt` y `ackCode`). Campos representativos:

```json
{
  "found": true,
  "simulated": true,
  "document": {
    "kind": "factura",
    "number": "FACT-000055",
    "verificationCode": "A5AW2FP5",
    "id": "doc_3f0c1c62-6a5e-4d5e-9f36-2a7d1e8b9c01",
    "receivedAt": "2026-12-20T15:31:02.000Z",
    "ackCode": "ACK-0AAACC54"
  },
  "ack": {
    "status": "acuse",
    "ackCode": "ACK-0AAACC54",
    "receivedAt": "2026-12-20T15:31:02.000Z"
  }
}
```

### `POST /api/v1/reset`

Vacía documentos, índices y estadísticas del almacén en memoria. No requiere cuerpo (un `{}` o `Content-Type: application/json` vacío es aceptado).

```json
{ "reset": true, "simulated": true, "stats": { "documents": 0, "facturas": 0, "notasCredito": 0 } }
```

## Ejemplos con `curl`

```bash
# Salud
curl http://127.0.0.1:4100/health

# Enviar la factura de ejemplo (guardada en factura.json)
curl -i -X POST http://127.0.0.1:4100/api/v1/documents \
  -H "Content-Type: application/json" \
  --data-binary @factura.json

# Reintentar el mismo documento: 200 con idempotent: true
curl -s -X POST http://127.0.0.1:4100/api/v1/documents \
  -H "Content-Type: application/json" \
  --data-binary @factura.json

# Consultar por código
curl http://127.0.0.1:4100/api/v1/documents/A5AW2FP5

# Listar solo notas de crédito
curl "http://127.0.0.1:4100/api/v1/documents?kind=nota_credito&limit=10"

# Reiniciar el sandbox
curl -X POST http://127.0.0.1:4100/api/v1/reset
```

## Pruebas

`simulator/src/test/api.test.ts` usa `buildApp()` y `app.inject()` (sin abrir puertos) para cubrir los 15 casos: salud e índice, alta de factura con acuse, normalización del código, idempotencia, notas de crédito con y sin factura relacionada, validación del contrato, importes inconsistentes, sello alterado, control duplicado con otro contenido, código duplicado, listado con filtro y paginación, errores de código/ruta y reset, además de la negociación CORS.

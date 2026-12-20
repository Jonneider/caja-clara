# Alcance, simulación y limitaciones legales

Este documento explica con claridad qué es Caja Clara, qué no es y por qué su parte fiscal debe interpretarse únicamente como una **demostración de arquitectura**.

> **Resumen:** Caja Clara es una demo de portafolio. No es un sistema de facturación autorizado, no está conectada al SENIAT ni a ningún proveedor fiscal, no emite documentos con validez legal y su sello no es una firma digital. No debe usarse para documentar operaciones reales ni presentarse como software certificado.

## Qué es Caja Clara

Caja Clara es un proyecto de portafolio que muestra, de extremo a extremo, cómo se diseñaría y construiría una caja de cobro con:

- punto de venta local-first;
- siete métodos de pago usados en Venezuela y en cobros internacionales;
- pagos divididos, efectivo con vuelto y trazabilidad de cada abono;
- apertura, operación y cierre de turnos con conteo y diferencias;
- comprobantes internos y una **simulación** de factura fiscal;
- una cola de salida (*outbox*) con contingencias y acuses;
- un simulador independiente que representa el contrato de un proveedor fiscal.

El objetivo es demostrar criterio de análisis, modelado, separación de responsabilidades, pruebas y comunicación honesta de límites.

## Qué es simulado

| Elemento | Cómo funciona en la demo | Implicación |
| --- | --- | --- |
| Negocio emisor | «Café Aurora, C.A.» con RIF `J-40123456-7` | Datos ficticios; no corresponde a una empresa real |
| Clientes | Seis clientes con RIF o cédula de ejemplo | Datos inventados con formato válido para probar la UI |
| Tasa de cambio | Tasa demo configurable (inicialmente Bs 42,50 por USD) | No consulta BCV ni ninguna fuente real |
| Números de factura y control | `FACT-000001` y `00-000000` (notas `NC-` y serie `01`) | Correlativos internos sin autorización del SENIAT |
| Sello | `S-` + 16 hex generados con FNV-1a de 64 bits | Sirve para detectar alteraciones dentro la demo; **no es firma digital ni hash criptográfico** |
| Código QR | Enlaza a `#/verificar/<código>` en la misma demo | Verificación local contra `localStorage` del navegador |
| Acuses | `ACK-XXXXXXXX` determinista, generado en el navegador | El simulador HTTP replica el contrato, pero no es un proveedor real |
| Autenticación | Correo y contraseña fijos de demostración | No existe gestión real de usuarios ni protección de datos |
| Persistencia | `localStorage` del navegador | Los datos no salen del dispositivo y se pierden al borrar datos del sitio |
| Numeración y estados | Reglas internas razonables de negocio | No equivalen a normativa tributaria ni a un sistema certificado |

La interfaz muestra la advertencia **«SIMULACIÓN · SIN VALIDEZ FISCAL»** en las facturas, en el generador de QR, en el centro fiscal, en la pantalla de verificación y en el pie de la aplicación.

## Qué no es Caja Clara

Caja Clara **no**:

- está inscrita ni autorizada como proveedor de sistemas informáticos;
- está conectada al SENIAT, a un portal tributario, a un banco o a una pasarela de pago;
- emite facturas electrónicas ni documentos fiscales con validez legal;
- genera una firma electrónica, un certificado digital ni un sello criptográfico;
- garantiza cumplimiento tributario, contable ni legal en Venezuela ni en otra jurisdicción;
- procesa pagos reales (Pago Móvil, punto, transferencia, Zelle o USDT son solo registros de demostración);
- almacena datos de forma segura para uso productivo.

Cualquier parecido con un producto comercial es intencional solo en la arquitectura y la experiencia de usuario.

## Contexto regulatorio venezolano (informativo)

La siguiente información se recopiló como referencia al consultar el portal del SENIAT el **18/12/2026**. Las normas, portales y requisitos pueden cambiar; no constituye asesoría legal ni tributaria.

- El SENIAT presenta un nuevo ecosistema digital (referido como «MODA» en su portal) con facturación electrónica anunciada como «Próximamente», y menciona canales como portal web, aplicación móvil, software propio y API/SDK. En la factura tradicional se identifican elementos como número de control, firma y código QR.
- **Providencia SNAT/2024/000121** (Gaceta Oficial N.º 43.032 del 26/11/2024): regula a los proveedores de sistemas informáticos.
- **Providencia SNAT/2025/000054** (Gaceta Oficial N.º 43.171 del 02/07/2025): designa agentes de retención de IVA.
- **Providencia SNAT/2024/000092** (Gaceta Oficial N.º 43.273 del 24/11/2025): calendario 2026 para juegos de envite y azar.

Estas referencias sirven para ubicar el tema, no para justificar que la demo cumpla la normativa. Un sistema real debería diseñarse con un especialista tributario y, cuando corresponda, integrarse con un proveedor autorizado y cumplir los requisitos técnicos, de firma, resguardo y contingencia aplicables.

## Qué haría falta para un uso real

A modo orientativo, un producto en producción requeriría, como mínimo:

1. **Asesoría legal y tributaria** para el país y el tipo de contribuyente.
2. **Proveedor de sistemas informáticos autorizado** o un desarrollo propio sujeto a los requisitos y trámites aplicables.
3. **Firma electrónica y sellado criptográfico** con certificados válidos y gestión de claves.
4. **Numeración autorizada** y control de rangos, series y libros exigidos.
5. **Persistencia real** con respaldo, integridad, auditoría y control de acceso.
6. **Pasarelas o conciliación bancaria real** para cada método de pago, con validación y prevención de fraude.
7. **Autenticación y autorización** robustas, roles, registro de actividad y protección de datos personales.
8. **Manejo de contingencias y reintentos** contra un proveedor real, no solo una cola local.
9. **Evaluación de seguridad** y pruebas de carga antes de operar.

Esta lista no es exhaustiva ni constituye una hoja de ruta legal.

## Datos de la demo y privacidad

- Todo lo que se cree en la demo (productos, clientes, ventas, comprobantes) se guarda solo en el `localStorage` del navegador donde se usa.
- La demo publicada no envía información a ningún servidor ni servicio de terceros; las fuentes tipográficas se empaquetan en el build.
- No ingreses datos personales reales, credenciales ni información sensible. Los datos de ejemplo son ficticios.
- Para borrar la demo: usa **Reiniciar demo** en el menú lateral o elimina los datos del sitio desde la configuración del navegador.

## Marcas y afiliación

SENIAT y las demás denominaciones mencionadas pertenecen a sus titulares. Caja Clara es un proyecto personal independiente de Jonneider Almeida y no cuenta con patrocinio, aval ni afiliación de ningún organismo público ni de las empresas cuyos colores o nombres podrían aparecer en ejemplos ilustrativos.

## Licencia

El código se publica bajo licencia MIT (ver `LICENSE`). La licencia permite reutilizar el código como base de aprendizaje; no transfiere autorizaciones regulatorias ni garantiza idoneidad para producción.

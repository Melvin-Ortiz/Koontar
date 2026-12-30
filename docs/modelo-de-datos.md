# Modelo de datos

Resumen del esquema de `supabase/migrations`. La fuente de verdad son las migraciones; este
documento explica cómo encajan las piezas.

## Reglas que gobiernan todo el esquema

1. Todo dato del usuario cuelga de un **espacio** y se protege con RLS por espacio.
2. Las referencias entre tablas del usuario llevan el espacio en la clave
   (`foreign key (espacio_id, x_id) references x (espacio_id, id)`): una fila nunca apunta a una
   fila de otro espacio.
3. El dinero se escribe solo por funciones del servidor. Las tablas de dinero no tienen permiso de
   escritura para `authenticated`.
4. Cada función se revoca de `public` y `anon` y se concede solo a quien la usa.
5. Sin sesión, toda guarda rechaza.

## Mapa

```text
auth.users ─┬─ perfiles (1:1)
            ├─ espacio_miembros ── espacios ─┬─ categorias (árbol por padre_id)
            ├─ aceptaciones_legales          ├─ cuentas ── valoraciones
            ├─ preferencias_avisos           ├─ tasas_cambio
            └─ dispositivos                  ├─ movimientos ─┬─ partidas ── cuentas
                                             │               ├─ movimiento_categorias ── categorias
                                             │               └─ movimiento_etiquetas ── etiquetas
                                             ├─ importaciones ── movimientos (los que trajo)
                                             ├─ recurrentes ── movimientos (los que genera)
                                             ├─ favoritos
                                             ├─ cierres
                                             ├─ presupuestos ── categorias
                                             ├─ planes
                                             ├─ metas ── meta_aportes
                                             ├─ sanes ─┬─ san_participantes
                                             │         └─ san_pagos ── movimientos
                                             ├─ avisos
                                             └─ bitacora
```

## Catálogos globales

Lectura pública, sin espacio.

| Tabla                 | Qué guarda                                                         |
| --------------------- | ------------------------------------------------------------------ |
| `monedas`             | Código ISO, nombre, símbolo y decimales                            |
| `paises`              | Código, moneda, zona horaria y prefijo telefónico                  |
| `instituciones`       | Bancos, asociaciones, cooperativas y billeteras por país           |
| `parametros_fiscales` | Escalas y tasas por país y año (ISR, AFP, SFS); nunca en el código |

## Personas y espacios

| Tabla                  | Qué guarda                                                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `perfiles`             | Uno por usuario, creado al registrarse: nombre, vista (sencilla o completa), tema, letra fácil, ocultar montos, foto o avatar, espacio activo, horario de avisos, borrado pedido |
| `espacios`             | Nombre, país, moneda base, zona horaria, frecuencia y días de cobro, método de presupuesto, salario mensual, respuestas del onboarding                                           |
| `espacio_miembros`     | Quién pertenece a qué espacio y con qué rol (`dueno`, `miembro`)                                                                                                                 |
| `aceptaciones_legales` | Qué versión de términos, privacidad y transferencia de datos aceptó cada usuario                                                                                                 |

## Dinero

| Tabla                               | Qué guarda                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `categorias`                        | De gasto o ingreso, con subcategorías (`padre_id`), grupo de la vista sencilla (fijo, flexible, ahorro), icono; las de sistema (`intereses`, `ajuste`, `sin_categoria`) no se borran                                                                                                                                                         |
| `cuentas`                           | Tipo (`efectivo`, `banco`, `ahorro`, `tarjeta`, `prestamo`, `certificado`, `inversion`, `bien`, `otra_deuda`, `san`), moneda, institución y los datos de cada tipo: límite, corte y pago de la tarjeta; tasa, plazo y cuota del préstamo; rédito del préstamo informal; vencimiento y retención del certificado; préstamo asociado a un bien |
| `movimientos`                       | Tipo (`gasto`, `ingreso`, `transferencia`, `pago_deuda`, `ajuste`, `apertura`), fecha, descripción, comercio, nota, estado (`confirmado`, `por_confirmar`), `solicitud_id` único por espacio, borrado lógico (`borrado_en`)                                                                                                                  |
| `importaciones`                     | Cada estado de cuenta importado: cuenta, institución, últimos cuatro, periodo, saldos que dice el banco, y lo necesario para deshacerlo (`aperturas`, `unidos`). No guarda el archivo ni su clave                                                                                                                                            |
| `partidas`                          | El libro: una o dos por movimiento, con cuenta, importe con signo en la moneda de la cuenta, importe en moneda base y la tasa usada                                                                                                                                                                                                          |
| `movimiento_categorias`             | La clasificación en moneda base: una fila por categoría (varias si el gasto se divide; los intereses de un pago de deuda van a `Intereses`)                                                                                                                                                                                                  |
| `etiquetas`, `movimiento_etiquetas` | Etiquetas libres por espacio y su relación con movimientos                                                                                                                                                                                                                                                                                   |
| `favoritos`                         | Atajos para registrar en un toque: nombre, monto opcional, categoría y cuenta                                                                                                                                                                                                                                                                |
| `recurrentes`                       | Gastos, ingresos, transferencias y pagos que se repiten (semanal, quincenal, mensual, anual); generan movimientos `por_confirmar`                                                                                                                                                                                                            |
| `tasas_cambio`                      | Tasa de cada moneda frente a la base, por fecha, y si la puso la persona o es la del día (`origen`)                                                                                                                                                                                                                                          |
| `valoraciones`                      | Valor de mercado de una inversión, bien o certificado a una fecha; el patrimonio usa la última                                                                                                                                                                                                                                               |
| `cortes_tarjeta`                    | Lo que dice el estado de cada tarjeta: corte, fecha límite, mínimo y total                                                                                                                                                                                                                                                                   |
| `facturas`                          | RNC, NCF, ITBIS y total de la factura de un movimiento; la foto no se guarda                                                                                                                                                                                                                                                                 |
| `numeros_cuenta`                    | Los últimos cuatro con que el banco nombra una cuenta, aprendidos al guardar un aviso                                                                                                                                                                                                                                                        |
| `cobros_ignorados`                  | Comercios que la persona quitó de Cobros fijos                                                                                                                                                                                                                                                                                               |
| `cierres`                           | Meses cerrados con su resumen y reflexión; bloquean escrituras con fecha en ese mes                                                                                                                                                                                                                                                          |

El saldo de una cuenta no se guarda: es la suma de sus partidas de movimientos confirmados y no
borrados. Un pasivo (tarjeta, préstamo, otra deuda) tiene saldo normal negativo.

## Plan

| Tabla               | Qué guarda                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `presupuestos`      | Monto planificado por categoría y mes, con arrastre opcional al mes siguiente                                                         |
| `planes`            | Ingreso esperado del mes y reparto en porcentajes (fijos, flexibles, metas) para la vista sencilla                                    |
| `planes_deudas`     | Uno por espacio: orden de pago y, o un extra al mes, o la fecha para quedar libre                                                     |
| `metas`             | Objetivo, fecha, tipo (`general`, `emergencia`, `anual`) y cuenta donde está el dinero apartado                                       |
| `meta_aportes`      | Dinero apartado o retirado de una meta, idempotente por `solicitud_id`                                                                |
| `sanes`             | Cuota, frecuencia, inicio, participantes, mi turno, si organizo, la ronda de quien organiza (`ronda_extra`) y su cuenta de tipo `san` |
| `san_participantes` | Nombre y teléfono por turno                                                                                                           |
| `san_pagos`         | Qué cuota de qué ronda pagó cada turno; las propias enlazan su movimiento                                                             |

Planificar nunca mueve dinero: presupuestos y planes no tocan el libro.

## Avisos y operación

| Tabla                  | Qué guarda                                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `avisos`               | Avisos por espacio (factura próxima, corte o pago de tarjeta, cuota, meta en riesgo, ...), con una `clave` única por suceso |
| `preferencias_avisos`  | Qué tipos de aviso quiere cada usuario y si van como notificación                                                           |
| `dispositivos`         | Equipos que reciben notificaciones, con las llaves para cifrarles. Diez por usuario                                         |
| `envio_notificaciones` | Una fila: dirección, secreto y llaves del envío. Solo la lee el servidor                                                    |
| `buzones`              | La dirección secreta de cada espacio para reenviar avisos del banco                                                         |
| `correos_banco`        | Avisos recibidos y sin revisar; se borran al revisarlos o a los 30 días                                                     |
| `bitacora`             | Quién hizo qué en cada espacio (crear, editar, borrar, cerrar, reabrir)                                                     |
| `ejecuciones`          | Registro de los trabajos programados (avisos, recurrentes, limpieza)                                                        |

Los trabajos `trabajo_recurrentes`, `trabajo_avisos`, `trabajo_notificaciones` y `trabajo_limpieza` se programan con
`pg_cron` cuando la extensión está disponible.

## Funciones principales

**Escrituras** (todas exigen membresía y validan la fecha contra los meses cerrados):
`registrar_movimiento`, `editar_movimiento`, `borrar_movimiento`, `restaurar_movimiento`,
`confirmar_movimiento`, `crear_cuenta`, `archivar_cuenta`, `elegir_principal`, `fijar_tasa`,
`mover_meta`, `crear_san`, `pagar_cuota_san`, `recibir_san`, `cobrar_ronda_san`, `marcar_pago_san`,
`copiar_presupuesto`, `cerrar_mes`, `reabrir_mes`, `completar_onboarding`,
`registrar_dispositivo`, `pedir_borrado`, `cancelar_borrado`.

**Importar:** `importar_movimientos` (en lote, sin duplicar, hasta 1500 filas) y
`deshacer_importacion`.

**Anotar solo:** `anotar_movimiento` (con su factura y el número aprendido), `guardar_corte`,
`poner_tasa_del_dia`, `abrir_buzon`, `cerrar_buzon` y `recibir_correo` (solo la llave del servidor).

**Lecturas** (los importes salen como texto decimal): `inicio`, `saldos`, `saldo_cuenta`,
`resumen_periodo`, `serie_mensual`, `estado_tarjeta`, `eventos`, `buscar_movimientos`,
`presupuesto_mes`, `patrimonio_historial`, `indicadores`, `proximo_cobro`, `tasa_vigente`,
`apartado_meta`, `exportar_datos`.

## Pruebas

`supabase/tests/run.sh` aplica un stub de Supabase (`auth.users`, roles), todas las migraciones y
unos datos de prueba, y corre:

- `20_aislamiento_test.sql`: toda tabla tiene RLS, nadie lee ni escribe en un espacio ajeno y sin
  sesión no se ve nada;
- `30_libro_test.sql`: cada tipo de movimiento, multimoneda, divisiones, idempotencia, edición,
  papelera, meses cerrados y el invariante "saldo = suma de partidas";
- `40_lecturas_test.sql`: fechas, disponible, tarjetas, presupuesto con arrastre, eventos,
  recurrentes, avisos, SAN, metas, búsqueda, exportar y borrar la cuenta.

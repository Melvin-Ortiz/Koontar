# Pendientes antes de lanzar

Lista viva de todo lo que queda pendiente antes de que usuarios reales usen
Koontar. Se actualiza cada vez que aparece algo nuevo durante el desarrollo —
no es un plan de fases, es un checklist de "no lanzar sin esto" (o "sin
decidir conscientemente que no hace falta").

---

## Estado al 23 ago 2026 — leer esto antes que el resto

Este documento estaba DESACTUALIZADO: daba por pendientes la papelera, la
reapertura de periodo y la conciliación, que ya existían. Lo de abajo se
conserva por su valor histórico, pero **no es un inventario fiable**. Lo que
sigue sí está medido.

### Resuelto en la sesión del 23 ago (ver `DESIGN-produccion-v1.md`)

- **PWA completa.** No existía nada: ni manifest, ni service worker, ni iconos.
  El SW no cachea NADA autenticado por diseño explícito.
- **Tres fallos de producción**, ninguno visible leyendo código:
  `/auth/recuperar-password` respondía 307 a /login (recuperar contraseña era
  inalcanzable); "Eliminar mi cuenta" fallaba con un 500 opaco y nunca borraba;
  se podían insertar movimientos dentro de un periodo cerrado, invalidando en
  silencio el snapshot de patrimonio y KPIs.
- **Base de datos:** 39 claves foráneas indexadas, 2 funciones SECURITY DEFINER
  con `search_path` fijo, estadísticas del planificador reconstruidas.
- **Exportar datos (CSV)** construido, con protección contra CSV injection.
- **ROI y concentración de cartera** construidos (25 tests).
- **Todos los "Próximamente" retirados o construidos.** Ninguno sobrevive.
- **Lint de 3172 reportados a 0.**

### Verificación disponible

    npm run build     # producción (webpack; Serwist no soporta Turbopack aún)
    npm test          # 135 tests unitarios
    npm run test:e2e  # 127 pruebas en 320/375/768/1280, WebKit real en iOS
    npm run qa:crud   # 71 comprobaciones CRUD contra la base REAL
    npm run qa:limpiar# barre identidades de prueba (@koontar.test)

### Lo que sigue pendiente de verdad

1. **SMTP propio** — sigue siendo el bloqueante nº1 para usuarios reales. Ver
   la sección de correo transaccional más abajo; ese contenido sí está vigente.
2. **68 `<label>` sin `htmlFor`** en pantallas autenticadas. Los 9 de
   autenticación ya están corregidos.
3. **`registrar-sheet.tsx`** conserva un `eslint-disable` explicado: el arreglo
   correcto es extraer el formulario a un hijo con `key`, y eso merece su propia
   sesión con pruebas de los cinco tipos de movimiento.
4. **Transacciones programadas y adjuntos** — las únicas piezas que necesitan
   esquema nuevo. Sus botones ya no se anuncian.
5. **`mesesConDatos`** llega a `calcularScoreSalud` y no se usa. Aplicarlo
   cambiaría la puntuación de todos los usuarios y queda archivada en
   `kpi_valores_snapshot`: es decisión de producto, no limpieza.
6. **Motor de alertas** (`reglas_alerta`, vacía desde 0016, sin UI).

---

## Correo transaccional (bloqueante para producción)

**Estado actual:** el mailer por defecto de Supabase (`noreply@mail.app.supabase.io`)
está enviando los correos de confirmación. Es **solo para desarrollo/pruebas**
— Supabase lo documenta así explícitamente, con un límite de tasa muy bajo
(pocos correos por hora). Con más de un puñado de registros reales por hora,
empezará a fallar silenciosamente.

**Encontrado en esta sesión:** el enlace de confirmación por defecto (formato
PKCE, `?code=...`) además expiró antes de poder usarse en al menos un intento
-- muy probablemente porque el escáner de seguridad de Gmail pre-visita los
enlaces de correos entrantes y consume tokens de un solo uso antes de que el
usuario haga clic. Esto es un problema conocido de los flujos de confirmación
por link, no un bug de Koontar, pero afecta a cualquier usuario real que use
Gmail/Outlook.

**Qué hace falta:**
1. Dominio propio (ej. `koontar.com`) -- **no puede ser un Gmail** (`info.koontar@gmail.com`
   no funcionará como remitente: Gmail rechaza que terceros envíen "en su
   nombre" por SPF/DKIM/DMARC, es anti-suplantación, no una limitación de
   Supabase).
2. Cuenta en un proveedor de correo transaccional -- **Resend** ya fue la
   decisión tomada (14 jul 2026). Alternativas si cambia: Postmark, AWS SES,
   Mailgun.
3. Verificar el dominio contra Resend (registros DNS: SPF, DKIM).
4. Conectar Resend como SMTP personalizado en Supabase: Authentication →
   Emails → SMTP Settings.
5. **Recién con SMTP propio configurado, Supabase desbloquea editar el
   cuerpo/HTML de las plantillas** (antes de eso, el editor de plantillas del
   dashboard está bloqueado -- confirmado en esta sesión, no es un permiso,
   es una restricción del producto). Con el editor desbloqueado:
   - Cambiar el link de confirmación de `{{ .ConfirmationURL }}` (PKCE) a
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
     -- este formato no depende de una cookie de navegador y es más
     resistente a escáneres de correo que pre-visitan links.
   - Aplicar el diseño de marca (borrador ya escrito, ver abajo).

**Plantilla "Confirm signup" ya redactada, lista para pegar cuando haya SMTP:**

```html
<!DOCTYPE html>
<html>
  <body style="margin:0; padding:0; background-color:#F4F6FB; font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F6FB; padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px; background-color:#FFFFFF; border-radius:16px; overflow:hidden;">
            <tr>
              <td style="padding:32px 32px 8px 32px; text-align:center;">
                <span style="font-size:22px; font-weight:800; color:#0F1E3D; letter-spacing:-0.3px;">Koontar</span>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 32px 0 32px; text-align:center;">
                <h1 style="margin:0; font-size:20px; font-weight:700; color:#0F1E3D;">Confirma tu correo</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 32px 24px 32px; text-align:center;">
                <p style="margin:0; font-size:14px; line-height:1.6; color:#5B6479;">
                  Falta un paso para activar tu cuenta y empezar a controlar tus finanzas.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px; text-align:center;">
                <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email"
                   style="display:inline-block; background-color:#2554EB; color:#FFFFFF; font-size:15px; font-weight:700; text-decoration:none; padding:13px 32px; border-radius:999px;">
                  Confirmar correo
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px; text-align:center;">
                <p style="margin:0; font-size:12px; line-height:1.6; color:#9AA2B4;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
                  <span style="color:#2554EB; word-break:break-all;">{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email</span>
                </p>
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;">
            <tr>
              <td style="padding:20px 32px; text-align:center;">
                <p style="margin:0; font-size:11px; color:#9AA2B4;">
                  Si no creaste esta cuenta, puedes ignorar este correo.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
```

Colores en hex (no OKLCH) a propósito: los clientes de correo no soportan de
forma confiable `oklch()`/CSS moderno. `#2554EB`/`#0F1E3D` aproximan el azul
de acción y el navy del sistema de diseño de la app.

**Mismo cambio de plantilla aplica a:** Magic Link, Reset password, Change
email address -- todas usan por defecto el mismo formato PKCE/`ConfirmationURL`
y se benefician del mismo cambio a `token_hash`.

---

## Seguridad / credenciales

- **`service_role` key**: deliberadamente no se guardó en ningún archivo
  durante Fase 5 (ver `DESIGN-fase5.md`, sección de riesgos). Si una tarea
  futura necesita saltarse RLS (ej. una Edge Function admin), evaluarlo
  explícitamente en ese momento -- no reintroducirla "por si acaso".
- **`DATABASE_URL` en `.env.local`**: contiene la contraseña de Postgres en
  texto plano. El archivo está gitignorado (verificado), pero antes de
  producción vale la pena confirmar que esa contraseña nunca se compartió por
  un canal no seguro (chat, captura de pantalla, etc.) y rotarla si hay duda.

---

## Motor financiero

- **Tests Vitest de fórmulas** (regla del proyecto en `CLAUDE.md`: "Toda
  fórmula financiera lleva test en Vitest con los ejemplos numéricos del
  documento como fixture"): Vitest todavía no está instalado. Ninguna fórmula
  de amortización, KPI o meta tiene test todavía -- pendiente antes de confiar
  en esos cálculos con datos reales.
- **Motor de KPIs / score de salud financiera**: hoy el dashboard sigue
  mostrando el score (82, "Excelente") desde `demo-data.ts`, no calculado.
  Pendiente de una tarea propia (fuera del alcance de Fase 5, ver
  `DESIGN-fase5.md`).

---

## Fase 5 -- resto del trabajo (ver `DESIGN-fase5.md`)

- [x] Entorno (Supabase remoto, `.env.local` real)
- [x] Borde de dinero (`src/lib/money.ts`, Dinero.js)
- [x] Auth real (`/login`, `/registro`, `/auth/confirm`, logout, middleware)
- [x] Configuración inicial del espacio: `sembrarCategoriasIniciales()` clona
      `categoria_plantilla` → `categorias` editables (verificado en vivo: 19
      categorías). **Hallazgo:** un espacio recién creado nace VACÍO (0
      categorías, 0 cuentas, 0 movimientos) — no hay trigger de clonado. El
      onboarding inicial debe llamar esta acción y guiar la creación de la
      primera cuenta antes de que Dashboard/Transacciones tengan algo que leer.
- [x] Registrar-movimiento como Server Action (`registrarMovimiento` +
      validación Zod discriminada por tipo + borde `money.ts`). Verificado en
      vivo: ingreso + gasto insertados, CHECK OK, trigger de saldo dejó 54,150
      (55,000 − 850). Nota: `cuentas` usa `moneda_id` (FK), la moneda del
      movimiento se hereda de la cuenta.
- [x] Capa de lectura (`src/lib/queries/*`): `getEspacioId`, `getCategorias`,
      `getCuentas`, `getMovimientos`, `getResumenMes`, `getGastoPorCategoria`
      — datos reales, dinero como string exacto, agregaciones con Dinero.js.
      Verificadas en vivo. Simplificaciones documentadas en el resumen: (a)
      asume moneda base DOP (multi-moneda con conversión = refinamiento, doc
      5.8.2); (b) no incluye aún la porción de interés de `pago_deuda` como
      gasto (doc 5.1.2) — solo `tipo='gasto'`.
- [x] Server Action `crearCuenta` (el espacio nace sin cuentas; onboarding/
      pantalla de Cuentas crean la primera). Respeta el CHECK de bolsillo↔padre.
- **Contrato de lectura de dinero:** PostgREST serializa `NUMERIC` como número
  JS (float) por defecto — prohibido para dinero. Los helpers castean las
  columnas de dinero a texto en el `select` (`monto::text`, `saldo_actual::text`)
  para que lleguen como string exacto a `money.ts`. Verificado en vivo. A futuro,
  centralizar esto en vistas de lectura (junto a `v_libro_movimientos`) para no
  repetir el cast en cada query.
- [x] Dashboard + Transacciones leyendo datos reales del espacio autenticado
      (verificado en build 21 jul 2026: 21 rutas compiladas sin errores)
- [x] Resto de pantallas (Presupuesto, Metas, Deudas) migradas de mocks a
      queries reales. Patrimonio, Flujo e Inversiones quedan pendientes de diseño
      (aún no tienen esquema de BD definido).

---

## Notas de sesión (14 jul 2026)

- Docker/WSL quedó a medias en la máquina de desarrollo (kernel instalado,
  sin distro, Docker sin poder arrancar sin reiniciar Windows). Se optó por
  trabajar contra Supabase remoto en vez de local -- documentado como decisión
  consciente, no como pendiente technical debt.
- `middleware.ts` en Next.js 16.2.10 debe llamarse `proxy.ts` (convención
  renombrada) y vivir en `src/` (no en la raíz) porque el proyecto usa
  directorio `src/`. Causa un fallo silencioso (parece compilar bien, pero el
  archivo nunca se ejecuta) si se coloca mal -- ya corregido, dejar esta nota
  para no repetir el error si se crea otro archivo de convención especial.

## Edición y anulación de movimientos (23 jul 2026)

**Construido:** `anularMovimientoAction` y `editarMovimientoAction` en
`src/lib/queries/movimientos.ts`, menú "⋯" en cada fila de Transacciones
(editar reutiliza el mismo `RegistrarSheet` global vía `useRegistrar()`,
precargado y con el campo Tipo bloqueado).

**Hallazgo de la investigación previa (Paso 0) que cambió el alcance real del
trabajo:** los tres triggers de saldo (`fn_movimientos_actualizar_saldo_cuentas`,
`fn_movimientos_actualizar_saldo_deudas_pago`,
`fn_movimientos_actualizar_saldo_deudas_tarjeta`) YA reaccionaban a `UPDATE`
simétricamente desde que se escribieron por primera vez (0006/0010/0011) —
revierten el efecto de `old` si estaba activo y aplican el de `new` si queda
activo. Igual con la bitácora: `trg_bitacora_movimientos` ya dispara en cada
`UPDATE` de `movimientos`. No hizo falta ninguna migración nueva para que
editar/anular revirtiera saldos o quedara auditado — un simple `UPDATE` desde
la aplicación ya lo dispara todo correctamente. Vale la pena que quien lea el
código en el futuro sepa que esto se confirmó leyendo el trigger, no se asumió.

**Pendiente explícito, no resuelto en esta sesión:**

- **`pago_deuda` no se puede editar**, solo anular (decisión de alcance,
  `puedeEditarseTipo` en `src/lib/movimiento-edicion.ts`). Editar un pago ya
  hecho implicaría recalcular la tabla de amortización de una forma más
  delicada que los otros cuatro tipos. El camino es anular + registrar uno
  nuevo.
- **Periodo cerrado = bloqueo total, no parcial.** Como la UI de reapertura de
  periodo (pendiente desde la sesión de cierre mensual) todavía no existe, un
  movimiento dentro de un periodo cerrado no se puede editar ni anular, sin
  excepción. Cuando exista la reapertura, esta regla se puede relajar en su
  propia sesión — no antes.
- **Cambiar el `tipo` de un movimiento existente sigue sin ser posible** (por
  diseño): el camino es anular + crear uno nuevo del tipo correcto.
- La cobertura de Vitest de esta sesión cubre la lógica de aplicación pura
  (`estaEnPeriodoCerrado`, `puedeEditarseTipo`, `construirCuentasPorTipo`) —
  deliberadamente NO reimplementa en TypeScript la aritmética de reversión de
  saldo, porque esa lógica ya vive (correctamente) en los triggers SQL
  mencionados arriba; duplicarla en un test sería exactamente la "lógica de
  cálculo paralela" que el proyecto prohíbe. Esa correctitud se verificó vía
  E2E real contra producción (ver commit), no vía Vitest.

---

## Deuda Técnica: Fase de Transacciones y Formulario de Registro (14 jul 2026)

### 1. Reconciliación del modelo `Movimiento` (demo) vs esquema real
> Corregido el 15 jul 2026 tras auditar el rediseño de Transacciones contra
> `0006_movimientos.sql` y `0004_categorias`. La versión anterior de esta
> entrada pedía crear varias columnas que **no deben existir** (datos que el
> esquema ya deriva, que viven en otra tabla, o sin base). Clasificación campo
> por campo del type `Movimiento` de `demo-data.ts`:

**A. Mapean directo a columnas reales (sin trabajo de esquema):**
`tipo`, `fecha`, `descripcion`, `monto` (vía `money.ts` → `numeric(14,2)`),
`esHormiga` → `es_hormiga`, `esExtraordinario` → `es_extraordinario`,
`conciliado` → `conciliado`. Cuenta/tarjeta → `cuenta_origen_id` /
`cuenta_destino_id` / `tarjeta_id` (estructural, no un string).

**B. `subcategoria` NO es columna nueva:** `categorias` ya es un árbol
(`categoria_padre_id`). Una subcategoría es otra fila de `categorias` con
padre; el movimiento solo guarda `categoria_id` (apuntando al hijo). El padre
se deriva.

**C. Derivar, NO almacenar:**
- **`metodoPago` / "Efecto" (Débito/Crédito):** ya lo calcula la vista
  `v_libro_movimientos` a partir de origen vs destino/tarjeta. Almacenarlo
  duplica y puede desincronizarse. **No crear columna.**
- **`etiqueta` (Fijo/Semanal/Ocio/Movilidad):** NO es texto libre por
  movimiento — es **derivada y configurable**. Modelo confirmado por el usuario
  (15 jul 2026):
  1. Las **categorías son configurables**, y **cada categoría tiene su propia
     lista de subcategorías** (subcategoría = fila de `categorias` con
     `categoria_padre_id` apuntando a la categoría padre — el árbol ya existe).
  2. La etiqueta se asigna a partir de la relación **Categoría → Subcategoría**,
     vía un **mapeo configurable por espacio** (una tabla, ej.
     `etiqueta_por_categoria(espacio_id, categoria_id → etiqueta)`), editable
     por el usuario en Configuración y en el onboarding.
  3. El movimiento guarda `categoria_id` = la subcategoría elegida (la hoja más
     específica); la etiqueta se **deriva** de esa categoría + el mapeo. No se
     almacena la etiqueta en el movimiento.
  El helper estático `obtenerEtiqueta` (Cat+Subcat cableado en código) es el
  placeholder temporal de ese mapeo dinámico.
  **Pendiente de datos:** el seed actual (`sembrarCategoriasIniciales`) clona
  solo las 19 categorías PADRE (la plantilla global es plana). Falta: (a)
  subcategorías por defecto por categoría, (b) la tabla de mapeo
  Cat+Subcat→Etiqueta, ambas editables. Diseñar junto al onboarding/config, no a
  medias.

**D. Relocar (no va en `movimientos`):**
- **`cuentaMascara`:** los últimos 4 dígitos pertenecen a la CUENTA. `cuentas`
  hoy **no** tiene esa columna — si se quiere, agregar `mascara` a `cuentas`
  una sola vez y hacer JOIN. Nunca duplicar por movimiento.

**E. Sin base — descartar (el usuario mismo los cuestionó):**
- **`centroCosto`, `proyecto`:** conceptos de contabilidad empresarial, sin
  lugar en finanzas personales. Ya no se recolectan como inputs activos.
  Quitar del type `Movimiento` de `demo-data.ts` en la próxima limpieza.

**F. Funcionalidad real pero diferida (necesita su propio diseño):**
- **`recurrente`:** la recurrencia NO es un booleano por movimiento; es una
  "plantilla recurrente" (doc 5.1.3, gastos fijos). No existe tabla aún.
- **`adjunto`:** legítimo, pero requiere Supabase Storage (bucket + enlace
  firmado) + columna de ruta o tabla `movimiento_adjuntos`, no un `text` suelto.
- **`notas`:** el esquema solo tiene `descripcion`. Decidir: fusionar en
  `descripcion` o agregar columna `notas` (menor).

### 2. Lógica del Formulario de Registro (`registrar-sheet.tsx`)
- **Acción de guardar**: El botón "Guardar Movimiento" llama a la función mock `guardar()`. Se debe migrar a un Server Action real que inserte registros en la base de datos Supabase usando RLS para el usuario autenticado.
- **Parametrización dinámica del mapeo Categoría + Subcategoría -> Etiqueta**: El helper `obtenerEtiqueta` está cableado en código. Se debe mover a una tabla de base de datos o almacenamiento local de configuración del usuario una vez se desarrolle la pantalla de parametrización, para permitir la edición personalizada por el usuario.

### 3. Pantallas e Integraciones de Acciones Rápidas
- **Conciliador Bancario**: El botón rápido "Conciliar banco" es un enlace/placeholder. Se debe desarrollar la pantalla del conciliador donde solo se muestren movimientos de cuentas/tarjetas de crédito, y excluir transacciones de efectivo (ya que no tienen flujo bancario).
- **Transacciones Programadas**: El botón "Programadas" necesita la vista/calendario de programación mensual para gestionar, modificar y aprobar recurrencias automáticas.
- **Pantalla de Categorías**: Requiere la interfaz para que el usuario edite y cree sus propias categorías y subcategorías vinculadas a etiquetas del sistema.
- **Papelera de Reciclaje**: El botón "Papelera" debe conectar con una papelera real que contenga registros de transacciones eliminadas, con una política de borrado definitivo automático (ej. 30 días) y opción de restauración rápida.

### 4. Archivos Adjuntos (Pólizas / Recibos)
- **Almacenamiento (Supabase Storage)**: El botón de arrastrar/cargar archivos en el formulario debe subir los documentos a un bucket seguro de Supabase, generar el enlace firmado y guardar el nombre/ruta del archivo en la columna `adjunto` de la transacción.
- **Descarga/Visualización**: El enlace del archivo en `FilaTransaccion` debe resolver la URL firmada de descarga de forma segura y temporal.

## Cierre mensual y snapshots de Patrimonio (23 jul 2026)

**Reparado:** `ejecutarCierreAction` apuntaba a `auditoria_cierres`, una tabla
que nunca existió (la migración `0015_auditoria_cierres.sql`, pese a su
nombre, creó `periodos_cierre` y `bitacora_cambios`). Además no estaba
conectada a ningún componente -- código muerto e inalcanzable. Ahora inserta
en `patrimonio_snapshots` y `kpi_valores_snapshot` (las tablas reales, ya
existentes desde 0013/0014) y marca `periodos_cierre.estado_cierre`. Botón
"Cerrar mes" conectado en `/patrimonio` (`cerrar-mes-dialog.tsx`).

**Pendiente explícito, no resuelto en esta sesión:**

- **UI de reabrir un periodo cerrado:** el modelo ya tiene los campos
  (`periodos_cierre.reabierto`, `motivo_reapertura`) desde 0015, pero no existe
  ninguna acción ni pantalla que los use. Sin reabrir, un periodo cerrado con
  un error queda así permanentemente. Nota de coordinación (ver punto
  siguiente): la edición/anulación de movimientos deberá revisar
  `periodos_cierre.estado_cierre` antes de permitir editar un movimiento
  dentro de un periodo cerrado -- exigir reabrir el periodo primero. Ninguna
  de las dos cosas existe todavía; que quien construya "editar movimiento" no
  lo pase por alto.
- **Reejecutar un cierre reabierto falla, a propósito, sin arreglo automático:**
  `patrimonio_snapshots` y `kpi_valores_snapshot` no tienen policy de UPDATE
  (snapshot inmutable por diseño, §5.10.2) y sus columnas `unique` bloquean
  una segunda fila para el mismo periodo. Si se reabre un periodo y se intenta
  cerrar de nuevo, `ejecutarCierreAction` devuelve un error claro en vez de
  fallar en silencio o duplicar -- pero no genera un snapshot nuevo. Resolver
  esto es parte del trabajo pendiente de "reabrir periodo".
- **Checklist Kakeibo (paso 2 del cierre, §5.19):** se omite siempre --  la
  vista Kakeibo no existe en el producto todavía. El cierre lo declara como
  advertencia visible en la previsualización, no lo finge.
- **Automatización vía Supabase Cron/Edge Function (§7.3.3):** fuera de
  alcance de esta sesión. El cierre es 100% disparo manual (botón).
- **KPIs no-★ en el snapshot:** solo se guardan los KPIs que ya tienen función
  pura reutilizable en `lib/kpi.ts` (`balance_mes`, `tasa_ahorro`,
  `cobertura_fondo_emergencia`, `dti`, `patrimonio_neto`, `score_salud`).
  `ejecucion_presupuesto`, `utilizacion_credito` y el resto del catálogo de 14
  KPIs (§5.11) no se calculan todavía como función pura reutilizable fuera del
  dashboard -- pendiente de extraerlos antes de incluirlos en el cierre.
- **El snapshot de patrimonio refleja el momento en que se ejecuta el cierre,
  no necesariamente el último día exacto del mes:** si el usuario cierra
  julio varios días después de que terminó, el patrimonio guardado es el de
  HOY (saldos actuales de cuentas/deudas/inversiones), no una reconstrucción
  histórica de cómo estaban esos saldos el 31 de julio. Es honesto para el
  caso común (cerrar el mes apenas termina) pero impreciso para cierres
  atrasados. Documentado, no resuelto -- reconstruir saldos históricos
  requeriría un libro mayor con fecha de corte, fuera de alcance.

### 5. Métricas y KPIs de la Página de Transacciones (`page.tsx`)
- **Cruce de Saldos**: Las métricas de "Saldo disponible" se calculan sumando el saldo de las cuentas en mock. Deben obtenerse de las sumas de saldos reales de la tabla `cuentas`.
- **Cálculo de Promedio Diario y Variaciones**: `promDiario` y `totalesMes.variacion...` están cableados. Requieren consultas SQL de agregación para comparar el mes corriente contra el anterior de forma dinámica según el periodo seleccionado.
- **"Efecto" (Débito/Crédito) es derivado, no una columna**: la UI detallada muestra el efecto contable (*Crédito (C)*, *Débito (D)*), pero eso NO viene de un `metodo_pago` almacenado — lo deriva `v_libro_movimientos` de la estructura del movimiento (ver reconciliación #1.C). Al conectar la lectura, tomar el efecto de la vista, no de una columna de texto.


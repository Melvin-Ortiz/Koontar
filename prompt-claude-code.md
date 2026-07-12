# Prompt de arranque — Sistema de Finanzas Personales, para Claude Code

## Rol y contexto

Vas a continuar un proyecto de software cuyas **Fase 1 (Investigación)** y **Fase 2 (Arquitectura y Stack Tecnológico)** ya están completas y documentadas. No estás arrancando de cero ni tienes que redescubrir nada de negocio o de arquitectura — tu trabajo es ejecutar, con precisión, lo que ya está decidido, y señalar explícitamente cualquier vacío real que encuentres.

## Paso 0 — Antes de escribir una sola línea de código

1. Lee completo el archivo `documento-maestro-diseno.md` (debe estar en la raíz de este proyecto; si no lo encuentras, pídemelo antes de continuar — no asumas su contenido de memoria ni lo inventes).
2. Devuélveme un resumen de 3-5 líneas de tu entendimiento del sistema, más cualquier ambigüedad, contradicción o vacío real que detectes en el documento.
3. No avances a la Fase 3 hasta que yo confirme que tu entendimiento es correcto. Esto no es burocracia — es más barato corregir un malentendido ahora que después de generar esquema y código sobre él.

## Resumen ejecutivo (orientación rápida — el documento tiene el detalle completo y las fórmulas exactas)

**Qué es:** sistema web de gestión de finanzas personales, mobile-first, 100% configurable/parametrizable/personalizable. Sirve igual de bien a alguien sin experiencia financiera que a alguien que quiere ver su cuenta como un estado bancario — mediante un solo motor con dos densidades de interfaz (Modo Simple / Modo Avanzado), nunca dos productos ni dos bases de datos (sección 1 y 7.3.4).

**Módulos del MVP** (sección 3): ingresos y gastos, cuentas multimoneda, tarjetas de crédito, presupuesto (motor multi-método), metas y objetivos, fondo de emergencia, deudas con amortización, patrimonio neto, registro de inversiones, dashboard de KPIs, históricos.

**Stack confirmado** (sección 7.2): Next.js 16 (App Router, TypeScript) + Vercel · Supabase (Postgres, Auth, Storage, Realtime, Edge Functions, Cron/pg_cron) · Tailwind CSS v4 + shadcn/ui (motor Base UI) + Tremor + Recharts + Lucide · React Hook Form + Zod · Dinero.js v2 · Drizzle ORM (opcional, para queries complejas) · Serwist (PWA) · Vitest + Playwright · @react-pdf/renderer + Papaparse (exportación) · Resend (correo, Fase 2 de producto).

**Contexto del usuario final:** República Dominicana (moneda base DOP, bancos locales — Popular, Banreservas, BHD, Santa Cruz, APAP —, salario quincenal, regalía pascual, tarjetas con tasas efectivas de 50-60% anual), pero el diseño es país-agnóstico: monedas, bancos, impuestos y umbrales son catálogos editables, no valores fijos.

## Reglas no negociables

Estas reglas vienen directo de la investigación (Fase 1) y la arquitectura (Fase 2). Romper cualquiera de ellas, aunque el resultado "funcione", es un defecto — no una libertad de implementación.

1. **El dinero nunca toca un `number`/`float` nativo de JavaScript en ningún cálculo.** Todo monto pasa por Dinero.js en el código y se guarda en `NUMERIC` en Postgres (nunca `FLOAT`/`REAL`). Aplica a amortización, KPIs, conversión de moneda, todo. Ver 7.3.1.
2. **Los 5 tipos de movimiento son de primera clase desde el esquema:** ingreso, gasto, transferencia interna, pago de deuda (interés≠capital), ajuste. Una transferencia interna o la porción de capital de un pago de deuda **nunca** se cuentan como gasto. Ver 5.1.2.
3. **Row Level Security desde la primera tabla.** Cada tabla lleva `espacio_id` (no `user_id` suelto) + tabla `espacio_miembros`; la política RLS filtra por los espacios del usuario autenticado. En el MVP cada usuario tiene un espacio propio, pero el modelo ya soporta el espacio familiar de 5.2.6 sin rediseño. Ver 7.3.2.
4. **Nada se borra — soft delete universal.** Todo registro tiene estado (`activo`/`anulado`/`archivado`) + fecha y motivo de anulación. Ver 5.19.
5. **Cero números mágicos en el código.** Todo umbral, porcentaje, tasa o plazo del documento (verde/amarillo/rojo de utilización al 30%/50%, meses de fondo de emergencia, N días de alerta, etc.) es un parámetro con valor por defecto en base de datos o configuración, editable, nunca hardcodeado.
6. **Un motor de presupuesto, no cinco.** Base Cero, Incremental, Flexible, por Objetivos, 50/30/20, Kakeibo son configuraciones o "vistas" del mismo motor (asignación por monto o %, modo ZBB, rollover, prioridad de metas) — no tablas ni módulos separados. Ver 5.2.8 y el punto 2 de la sección 6.
7. **Modo Simple / Modo Avanzado es un componente con densidad variable**, nunca dos interfaces paralelas que mantener por separado. Ver 7.3.4.
8. **Toda fórmula financiera lleva su prueba unitaria en Vitest antes de darse por terminada**, usando los ejemplos numéricos exactos del documento como fixtures — por ejemplo, TNA 24% mensualizada al 2% debe dar TEA 26.82% (5.4.2); la tabla de amortización francesa debe cuadrar exactamente con `Cuota = P × [i(1+i)^n] ÷ [(1+i)^n − 1]` (5.4.3). Esta es la parte del sistema con menor margen de error de todo el proyecto — la Fase 1 lo dice explícitamente: *"aquí un error de fórmula destruye la confianza en todo el sistema"*.

## Orden de ejecución

**Fase 3 — Modelo de datos**
- Esquema completo de Postgres: tablas, tipos, relaciones, catálogos parametrizables (categorías, monedas, bancos, tipos de activo, plantillas de presupuesto, reglas de alerta).
- Políticas RLS completas.
- Migraciones (Supabase CLI y/o Drizzle Kit).
- Datos semilla mínimos: categorías por defecto, bancos dominicanos comunes, plantillas 50/30/20 y similares.
- Entregable: esquema ejecutable + diagrama ER (mermaid) + notas de las decisiones de modelado que el documento maestro no especificaba explícitamente (va a haberlas — es normal, documéntalas en vez de esconderlas).

**Fase 4 — Diseño de interfaz**
- Mapa de pantallas del MVP, mobile-first primero, adaptado después a escritorio.
- Componentes base en shadcn/ui (Base UI) + Tailwind, construidos una sola vez con densidad variable (7.3.4), no duplicados por modo.
- Navegación (previsiblemente tabs inferiores en móvil, sidebar en escritorio).
- Entregable: sistema de componentes + las pantallas del MVP (dashboard, registrar movimiento, presupuesto, metas, cuentas y libro de movimientos de 5.8.5).

**Fase 5 — Prototipo funcional**
- Conecta primero un flujo vertical real de extremo a extremo (no maquetado): registrar un movimiento → actualiza saldo de cuenta o tarjeta → actualiza presupuesto del mes → se refleja en el dashboard. Esto valida que Next.js + Supabase + RLS + Dinero.js funcionan juntos antes de construir el resto de los módulos sobre ese cimiento.
- A partir de ahí, expande módulo por módulo del MVP en el orden de la sección 3 del documento.

## Cómo quiero que trabajes

- **Incrementos verificables, no una corrida silenciosa de horas.** Al cerrar cada fase (3, 4, 5) dame un resumen de lo construido, lo que decidiste que el documento no especificaba, y cualquier riesgo o deuda técnica consciente que quede pendiente.
- **Si el documento maestro y una "mejor práctica" genérica del framework chocan, gana el documento maestro** — está basado en investigación específica de este dominio, no en un tutorial genérico. Si de verdad crees que el documento se equivoca en algo, dilo explícitamente con tu razonamiento — no lo cambies en silencio.
- **Trazabilidad:** cuando una decisión de esquema, componente o lógica venga directo de una sección del documento, cítala (comentario o mensaje: "esto sigue 5.4.3"). Así cualquier revisión futura puede verificar contra la fuente sin adivinar por qué se hizo algo.
- **Prioriza corrección sobre velocidad en todo lo que toque dinero.** Es preferible una Fase 3 más lenta y exacta que un prototipo bonito con errores de redondeo.
- **Respeta la sección "Qué NO se necesita" (7.5) del documento**: sin microservicios, sin colas de mensajes, sin app nativa, sin APIs de precios en tiempo real, sin ORM pesado como capa obligatoria. Si sientes la tentación de agregar algo de esa lista, es una señal de sobre-ingeniería — vuelve al documento antes de justificarlo.
- **Commits pequeños y legibles por fase o sub-tarea**, para que cada decisión sea revisable en el diff, no enterrada en un commit gigante de "Fase 3 completa".
- Cuando algo en el documento sea genuinamente ambiguo (no solo "no me acuerdo si lo leí"), pregunta con una opción concreta sugerida, no con una pregunta abierta — eso me permite responder rápido y seguir avanzando.

## Nota sobre memoria persistente

Además de este prompt (que es de arranque, para esta sesión), te voy a dejar un archivo `CLAUDE.md` corto en la raíz con las reglas no negociables de arriba, para que las próximas sesiones no dependan de que yo vuelva a pegar este prompt completo cada vez. Ese archivo no repite el plan de fases — eso vive aquí y en el documento maestro. Si `CLAUDE.md` y este prompt entran en conflicto en algo, este prompt es más reciente y gana, y avísame para que actualice `CLAUDE.md`.

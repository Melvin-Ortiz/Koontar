# Documento Maestro de Diseño
## Sistema Integral de Gestión de Finanzas Personales

**Versión:** 0.4 — documento vivo, se actualiza en cada sesión de trabajo
**Última actualización:** 12 de julio de 2026
**Estado de esta versión:** Fase 1 (Investigación) y Fase 2 (Arquitectura y Stack Tecnológico) COMPLETAS. Listo para migrar a Claude Code.

---

## 1. Visión

Un sistema integral de gestión financiera personal — 100% configurable, parametrizable y personalizable — que se adapta a cualquier usuario y evoluciona con sus necesidades. No es un simple registro de ingresos y gastos: ayuda a interpretar la salud financiera y a tomar mejores decisiones.

**Principios de diseño:**

- **Configurable** — el usuario define categorías, subcategorías, monedas, bancos, cuentas, reglas, presupuestos y objetivos.
- **Parametrizable** — fórmulas, límites, porcentajes y metodologías se ajustan sin tocar código.
- **Personalizable** — paneles, indicadores, colores, reportes y módulos opcionales.
- **Modular y escalable** — cada módulo funciona de forma independiente; se agregan funciones sin romper las existentes.
- **Basado en KPIs** — más que registrar movimientos, interpreta y recomienda.

**Regla transversal derivada de toda la investigación:** ningún número "mágico" vive en el código. Todo umbral, porcentaje, tasa, plazo o fórmula que aparezca en este documento es un **parámetro con valor por defecto**, editable desde Configuración.

**Regla transversal de audiencia dual:** el sistema debe servir igual de bien a alguien que nunca ha hecho un presupuesto en su vida y a alguien que quiere ver su cuenta como un estado bancario. No son dos productos ni dos bases de datos — son dos **lentes** sobre los mismos datos:

- **Modo Simple (defecto):** lenguaje llano ("¿cuánto te queda para gastar?" en vez de "presupuesto disponible por categoría"), tarjetas grandes con semáforos, flujos guiados paso a paso para crear presupuesto/meta/deuda, jerga técnica (TEA, amortización, DTI) oculta detrás de un ícono de ayuda con explicación de una línea.
- **Modo Avanzado (activable por el usuario, por módulo — no es un interruptor único de toda la app):** tablas densas, acceso a los 14 KPIs en vez de solo los ★, edición directa de parámetros de amortización, y el **libro de movimientos** (ver 5.8.5) con vista de débitos/créditos estilo estado de cuenta.
- **Implicación de diseño:** cada pantalla se construye una sola vez con densidad de información variable (progressive disclosure), no como dos interfaces paralelas que hay que mantener por separado. Esto se resuelve en la capa de componentes (Fase 2 técnica, sección 7) con el mismo patrón que Kakeibo/50-30-20 ya usan como "vistas" sobre el mismo motor.

## 2. Plataforma

- **Tipo:** Aplicación web
- **Enfoque:** Mobile-first — se diseña primero para pantalla de teléfono, luego se adapta a tablet y escritorio
- **Implicaciones técnicas** (se definen en la Fase de Arquitectura): backend con base de datos relacional para soportar múltiples dispositivos y sincronización; posible enfoque de PWA para experiencia de app nativa sin pasar por tienda de aplicaciones
- **Contexto del usuario inicial:** República Dominicana (moneda base DOP, bancos locales, DGII como referencia fiscal), pero el diseño es **país-agnóstico**: monedas, bancos, impuestos y umbrales son catálogos editables

## 3. Priorización de Módulos

Tres oleadas: primero lo que se usa a diario, después lo frecuente, al final lo ocasional. Un sistema que tarda meses en dar su primera utilidad real corre el riesgo de no llegar a usarse nunca.

### MVP — Fase 1 del producto

- Ingresos y gastos (categorías, subcategorías, fijos/variables/hormiga/extraordinarios)
- Cuentas y control bancario (múltiples cuentas + efectivo, multimoneda)
- Tarjetas de crédito (límite, disponible, fechas de corte/pago, utilización)
- Presupuesto (motor multi-método: al menos porcentual y por categorías)
- Metas y objetivos financieros (cuánto falta, cuánto ahorrar, fecha estimada)
- Fondo de emergencia (cálculo automático en meses de gastos)
- Deudas y créditos (registro + tabla de amortización + estrategias de pago)
- Patrimonio neto (activos − pasivos, automático)
- Registro de inversiones (solo registro, sin analítica avanzada todavía)
- Dashboard con indicadores clave
- Históricos (nada se elimina, todo se marca)

### Fase 2 del producto

- Alertas y recordatorios
- Reportes y gráficos avanzados, comparativas, tendencias
- Indicadores financieros ampliados + score de salud financiera
- Planificación (mensual / trimestral / semestral / anual) y proyección de flujo de caja
- Analítica de inversiones (ROI, CAGR, diversificación, riesgo)

### Fase 3 del producto

- Seguros
- Impuestos
- Educación financiera (módulo de consejos contextuales)
- Automatización e inteligencia financiera (recomendaciones, predicciones, simulaciones "qué pasa si...")

## 4. Hoja de Ruta del Proyecto

| Fase | Contenido | Estado |
|---|---|---|
| 1. Investigación | Metodologías reales para cada módulo | ✅ Completa |
| 2. Arquitectura | Módulos, **stack técnico**, flujo de información | ✅ Completa (esta versión) |
| 3. Modelo de datos | Tablas, relaciones, catálogos parametrizables | ⏳ Se construye en Claude Code |
| 4. Diseño de interfaz | Pantallas mobile-first, componentes, navegación | ⏳ Se construye en Claude Code |
| 5. Prototipo funcional | Primera versión construible | ⏳ Se construye en Claude Code |

---

# FASE 1 — INVESTIGACIÓN (COMPLETA)

Cada sección sigue el mismo patrón: **qué es → cómo funciona (con fórmulas cuando aplica) → cómo se traduce en parámetros del sistema**. Ese tercer paso es el que convierte esta investigación en un documento de diseño y no en un artículo de finanzas.

## 5.1 Conceptos estructurales de la administración financiera personal

Estos conceptos son el "esqueleto contable" del sistema. Todos los módulos se apoyan en ellos.

### 5.1.1 La ecuación fundamental

```
Patrimonio Neto = Activos − Pasivos
Flujo Neto del Periodo = Ingresos − Gastos
```

El **flujo** mide el periodo (¿este mes gané o perdí terreno?); el **patrimonio** mide el acumulado (¿cuánto valgo financieramente hoy?). El sistema calcula ambos de forma automática y nunca pide al usuario que los digite.

### 5.1.2 Clasificación de movimientos

| Tipo de movimiento | Definición operativa | Efecto contable |
|---|---|---|
| **Ingreso** | Dinero que entra desde fuera del sistema (salario, negocio, regalía pascual, intereses ganados) | + cuenta destino, + flujo |
| **Gasto** | Dinero que sale hacia fuera del sistema (compra, pago de servicio) | − cuenta origen, − flujo |
| **Transferencia interna** | Movimiento entre dos cuentas propias (banco → efectivo, cuenta → meta de ahorro) | − origen, + destino, **flujo neutro** |
| **Pago de deuda** | Caso especial: − cuenta origen, − saldo del pasivo. La porción de interés es gasto; la porción de capital NO es gasto, es reducción de pasivo | Mixto |
| **Ajuste** | Corrección de conciliación (el saldo real del banco no cuadra con el sistema) | ± cuenta, categoría especial "Ajuste" |

> **Decisión de diseño crítica:** las transferencias internas y la porción de capital de los pagos de deuda **no son gastos**. Este es el error número uno de los sistemas caseros: contar dos veces el mismo dinero (registro el retiro del cajero como gasto y luego lo que compré en efectivo como otro gasto) o inflar los gastos con abonos a capital. El modelo de datos debe distinguir estos tipos desde el día uno.

### 5.1.3 Clasificación de gastos (los cuatro tipos)

| Tipo | Definición | Ejemplos | Cómo lo trata el sistema |
|---|---|---|---|
| **Fijo** | Monto y frecuencia predecibles; existe aunque no hagas nada | Alquiler, internet, colegio, cuota de préstamo | Marca `fijo` + plantilla recurrente; base del cálculo del fondo de emergencia |
| **Variable** | Necesario pero de monto fluctuante | Supermercado, combustible, luz | Marca `variable`; se presupuesta por promedio histórico |
| **Hormiga** | Pequeño, frecuente, casi invisible; individualmente trivial, agregado significativo | Café, delivery, apps, propinas | No es una categoría aparte: es una **marca** (`hormiga`) aplicable a cualquier gasto pequeño. El sistema los agrega y muestra su total mensual/anual — ese número es el que despierta conciencia |
| **Extraordinario** | Infrecuente y de monto alto, planificado o no | Reparación del carro, médico, viaje | Marca `extraordinario`; se excluye de los promedios "normales" para no distorsionar proyecciones, y alimenta la lógica de sinking funds |

**Parametrización:** el umbral de "gasto pequeño" para sugerir la marca hormiga es editable (defecto: ≤ RD$500 o su equivalente). La exclusión de extraordinarios en promedios es un switch por reporte.

### 5.1.4 Conceptos de estado financiero personal

| Concepto | Definición | Fórmula base |
|---|---|---|
| **Liquidez** | Cuántos meses de vida cubren los activos disponibles de inmediato | Activos líquidos ÷ Gasto mensual promedio |
| **Capacidad de ahorro** | Qué parte del ingreso no se consume | (Ingresos − Gastos) ÷ Ingresos |
| **Nivel de endeudamiento (stock)** | Qué parte del patrimonio está comprometida | Pasivos totales ÷ Activos totales |
| **Carga de deuda (flujo, DTI)** | Qué parte del ingreso mensual se va en cuotas | Σ cuotas mensuales ÷ Ingreso mensual |

Las definiciones formales, umbrales y semáforos de estos indicadores están en la sección 5.11 (KPIs).

---

## 5.2 Metodologías de presupuesto

Un presupuesto responde: *¿cuánto planeo gastar en qué, y cómo voy contra ese plan?* La investigación cubre las cinco metodologías solicitadas más los conceptos transversales que cualquiera de ellas necesita.

### 5.2.1 Presupuesto Base Cero (ZBB)

- **Qué es:** cada peso del ingreso del periodo recibe una asignación explícita antes de gastarse. La meta es que `Ingreso − Σ asignaciones = 0`. No queda dinero "sin trabajo": lo que no va a gastos va a ahorro, deuda o metas.
- **Origen:** metodología corporativa (Peter Pyhrr, años 70) donde cada gasto se justifica desde cero cada periodo; popularizada en finanzas personales por sistemas tipo "give every dollar a job".
- **Fortalezas:** máximo control y conciencia; elimina el "gasto fantasma"; obliga a decidir prioridades.
- **Debilidades:** laborioso; exige revisitar el presupuesto cada mes; frustrante para ingresos muy irregulares si se hace con montos rígidos.
- **En el sistema:** modo "asignación total". La pantalla de presupuesto muestra un contador **"Por asignar: RD$X"** que debe llegar a 0. Validación suave (advertencia, no bloqueo). Al iniciar un mes, el sistema ofrece clonar las asignaciones del mes anterior como borrador.

### 5.2.2 Presupuesto Incremental

- **Qué es:** el presupuesto nuevo parte del histórico (mes o promedio de N meses anteriores) más/menos un porcentaje de ajuste.
- **Fortalezas:** rapidísimo de elaborar; realista porque parte de datos reales.
- **Debilidades:** perpetúa malos hábitos ("siempre he gastado eso en delivery, lo dejo igual"); no cuestiona nada.
- **En el sistema:** generador de borrador: `Presupuesto[categoría] = Promedio(gasto real, últimos N meses) × (1 + ajuste%)`. Parámetros: `N` (defecto 3), `ajuste%` global y por categoría. Es el método ideal para el **primer presupuesto** del usuario una vez tiene 2-3 meses de datos.

### 5.2.3 Presupuesto Flexible

- **Qué es:** las asignaciones no son montos fijos sino **porcentajes del ingreso real** del periodo. Si el ingreso sube, los límites suben proporcionalmente; si baja, se contraen. Diseñado para ingresos variables (independientes, comisionistas, freelancers).
- **En el sistema:** cada categoría puede asignarse en **monto fijo** o en **% del ingreso**, y ambos tipos conviven en el mismo presupuesto (ej.: alquiler en monto fijo, entretenimiento en %). El sistema recalcula los límites porcentuales cada vez que se registra un ingreso del periodo.

### 5.2.4 Presupuesto por Objetivos

- **Qué es:** invierte el orden clásico. Primero se asigna a las metas (ahorro, fondo de emergencia, pago extra de deuda) y **lo restante** se reparte en gasto. Es "Pay Yourself First" elevado a metodología de presupuesto completa.
- **En el sistema:** las metas activas aparecen como primeras líneas del presupuesto, con prioridad configurable. El motor de asignación las llena primero; el usuario reparte el remanente.

### 5.2.5 Presupuesto por Categorías (sobres digitales)

- **Qué es:** la versión digital del método de sobres: cada categoría tiene un límite que funciona como saldo. Gastas de esa categoría, el sobre baja; llega a cero, se acabó (o al menos, se enciende la alarma).
- **En el sistema:** cada línea de presupuesto muestra `límite / gastado / disponible` con barra de progreso y semáforo (parámetros por defecto: verde <80%, amarillo 80-100%, rojo >100% — editables). Opción por categoría: al agotarse, **alertar** o solo **marcar** (nunca bloquear: el sistema informa, el usuario decide).

### 5.2.6 Presupuesto Familiar vs. Personal

- **Qué es:** la diferencia no es metodológica sino de **estructura**: múltiples personas, gastos compartidos vs. individuales, aportes proporcionales.
- **En el sistema (diseño futuro, no MVP):** espacios compartidos donde cada miembro tiene sus cuentas privadas + un fondo común; los gastos compartidos aceptan reglas de reparto (50/50, proporcional al ingreso, montos fijos). Se documenta ahora para que el modelo de datos no lo haga imposible después (la entidad "espacio/hogar" debe existir desde el diseño, aunque el MVP solo tenga un usuario por espacio).

### 5.2.7 Métodos porcentuales (50/30/20 y variantes) como presupuesto

Los métodos 50/30/20, 70/20/10 y 80/20 (detallados en 5.3) son en realidad **plantillas de presupuesto flexible con tres macro-categorías**. En el sistema se implementan como plantillas prearmadas del motor de presupuesto, no como un módulo aparte:

| Plantilla | Necesidades | Deseos | Ahorro/Deuda |
|---|---|---|---|
| 50/30/20 (Elizabeth Warren) | 50% | 30% | 20% |
| 70/20/10 | 70% (gastos totales) | — | 20% ahorro + 10% deuda/donación |
| 80/20 (simplificado) | 80% todo gasto | — | 20% ahorro |

Cada categoría del usuario se mapea a una macro-categoría (Necesidad / Deseo / Ahorro-Deuda), y el sistema reporta el cumplimiento real contra los tres porcentajes. **Los porcentajes son editables** — el usuario puede operar un 60/25/15 si su realidad lo exige.

### 5.2.8 Conceptos transversales del motor de presupuesto

| Concepto | Decisión de diseño |
|---|---|
| **Periodo** | Mensual por defecto; el modelo debe soportar quincenal (muy relevante en RD, donde el salario es quincenal) y semanal |
| **Rollover** | Switch por categoría: el sobrante/faltante del mes ¿se acumula al siguiente (estilo sobres) o se reinicia? Defecto: se reinicia |
| **Análisis de varianza** | `Varianza = Real − Presupuesto`; `Varianza % = Varianza ÷ Presupuesto`. Favorable en gastos = real por debajo. Es el reporte central del módulo |
| **Presupuesto anual** | Vista agregada: 12 presupuestos mensuales, con totales y estacionalidad visible (diciembre carga distinta: regalía pascual entra, gastos navideños salen) |
| **Multi-método simultáneo** | El usuario elige UN método activo como estructura, pero las **vistas** de otros métodos (ej. vista Kakeibo, vista 50/30/20) pueden activarse como lentes de lectura sobre los mismos datos |

**Conclusión de diseño del módulo:** no se construyen cinco módulos de presupuesto; se construye **un motor** con: asignaciones por categoría (monto fijo o %), generador de borrador (incremental), modo asignación-total (ZBB), prioridad de metas (por objetivos), rollover opcional (sobres) y plantillas porcentuales. Cada "metodología" es una configuración de ese motor.

---

## 5.3 Métodos de ahorro

| Método | En qué consiste | Cómo se parametriza en el sistema |
|---|---|---|
| **50/30/20** | 50% necesidades, 30% deseos, 20% ahorro/deuda | Tres porcentajes editables — plantilla del motor de presupuesto (ver 5.2.7) |
| **70/20/10** y **80/20** | Variantes con distinta proporción destinada a ahorro | Misma lógica: plantilla con porcentajes editables |
| **Kakeibo** | Método japonés reflexivo: antes de gastar, responde 4 preguntas (¿cuánto tengo? ¿cuánto quiero ahorrar? ¿cuánto gasto? ¿cómo mejoro?) y clasifica el gasto en 4 grupos (supervivencia, opcional, cultura, extra) | "Vista" alternativa del presupuesto: mapeo de categorías a los 4 grupos Kakeibo + checklist de reflexión al cierre del mes (las 4 preguntas como formulario breve) |
| **Cash Stuffing / Sobres** | Asignar dinero físico o virtual a categorías específicas | "Bolsillos": sub-cuentas virtuales dentro de una cuenta real, ligadas a categoría o meta. El saldo del banco = Σ bolsillos + libre |
| **Reto de las 52 semanas** | Ahorrar montos crecientes cada semana (semana 1: RD$100, semana 2: RD$200… o la progresión que se defina) | Reto con tabla de 52 metas semanales autogenerada. Parámetros: monto base, incremento, orden (normal / invertido / aleatorio). Check semanal + barra de progreso |
| **Reto del centavo** | Variante diaria: cada día se ahorra un poco más que el anterior | Misma plantilla de retos, a escala diaria (365 pasos) |
| **No Spend Challenge** | Periodo definido sin gasto discrecional | Reto con fecha inicio/fin + lista de categorías "congeladas"; cualquier gasto en ellas durante el periodo rompe la racha (contador de días limpios) |
| **Pay Yourself First** | El ahorro se aparta ANTES de gastar, no lo que sobre a fin de mes | Regla de automatización: al registrar un ingreso (o ingresos de cierta categoría/cuenta), sugerir/crear transferencia automática de un % o monto fijo hacia una meta |
| **Ahorro automático** | Transferencias recurrentes programadas | Reglas recurrentes: monto o %, frecuencia (semanal/quincenal/mensual), cuenta origen → meta/cuenta destino |
| **Sinking Funds** | Ahorrar en cuotas pequeñas para un gasto futuro CONOCIDO (seguro anual, matrícula, vacaciones, reparaciones) — evita que un gasto grande descuadre el mes en que cae | Es un **tipo de meta**: "gasto futuro conocido" con fecha objetivo y monto; el sistema calcula la cuota periódica automáticamente y la inserta en el presupuesto |
| **Fondo de emergencia** | Caso especial de sinking fund sin fecha, con regla de "no tocar salvo emergencia real" | Meta protegida especial (detalle completo en 5.7) |
| **San dominicano (ROSCA)** | Grupo rotativo de ahorro informal, muy común en RD: N personas aportan una cuota periódica y cada periodo una de ellas recibe el pozo completo | Compromiso recurrente con dos caras: las cuotas salen como transferencia a "San" (activo por cobrar), y en el turno propio entra el pozo. Registrarlo evita el clásico descuadre de "¿a dónde se fue ese dinero?" |

**Conclusión de diseño del módulo:** el módulo de Ahorro no impone un método único. Ofrece: (a) reglas de asignación automática con porcentajes editables, (b) plantillas de **retos** activables (52 semanas, centavo, no-spend) sobre un mismo motor de retos, (c) metas con sinking funds, (d) el fondo de emergencia como meta protegida aparte, y (e) bolsillos virtuales para quien piensa en sobres. Retos, metas, sinking funds y fondo de emergencia comparten una misma entidad de fondo ("objetivo de ahorro") con variantes de comportamiento — esto simplifica radicalmente el modelo de datos.

---

## 5.4 Deudas y créditos

Este módulo tiene dos mitades: la **matemática** (cómo se comporta una deuda) y la **estrategia** (en qué orden atacarlas). Ambas deben ser exactas — aquí un error de fórmula destruye la confianza en todo el sistema.

### 5.4.1 Tipos de deuda a soportar

| Tipo | Características | Campos especiales |
|---|---|---|
| Tarjeta de crédito | Revolvente, sin plazo fijo, tasa alta | Ver módulo propio (5.5) |
| Préstamo personal | Cuota fija, plazo definido | Tasa, plazo, tabla de amortización |
| Préstamo vehicular | Igual + bien asociado (activo) | Vínculo al activo "vehículo" |
| Hipoteca | Plazo largo, posible tasa variable/revisable | Vínculo al activo "inmueble", fecha de revisión de tasa |
| Préstamo informal | Familiar, prestamista, "san" adelantado; a veces interés simple o cero | Flexibilidad total: sin tabla, solo saldo y acuerdos |
| Deuda de servicios | Atrasos acumulados (luz, colegio) | Sin interés o mora simple |

### 5.4.2 Interés simple vs. compuesto

```
Interés simple:     I = P × i × t          (el interés no genera interés)
Interés compuesto:  VF = P × (1 + i)^n     (el interés se capitaliza)
```

- El **simple** aparece en préstamos informales y moras sencillas.
- El **compuesto** rige préstamos bancarios y tarjetas.
- **Trampa clásica de tasas:** los bancos publican **tasa nominal anual** con capitalización mensual. La tasa mensual es `i = TNA ÷ 12`, pero la **tasa efectiva anual** real es mayor: `TEA = (1 + TNA/12)^12 − 1`. Ejemplo: TNA 24% → mensual 2% → TEA 26.82%. El sistema siempre guarda la tasa con su tipo (nominal/efectiva) y su capitalización, y muestra la TEA calculada para que las deudas sean comparables entre sí.

### 5.4.3 Sistemas de amortización

**Sistema francés (cuota fija)** — el estándar en préstamos personales, vehiculares e hipotecas en RD y casi toda Latinoamérica:

```
Cuota = P × [ i × (1+i)^n ] ÷ [ (1+i)^n − 1 ]

donde P = principal, i = tasa periódica (mensual), n = número de cuotas

Para cada periodo k:
  Interés_k  = Saldo_(k−1) × i
  Capital_k  = Cuota − Interés_k
  Saldo_k    = Saldo_(k−1) − Capital_k
```

Al inicio la cuota es casi pura de intereses; al final, casi puro capital. La tabla de amortización (columnas: #, fecha, cuota, interés, capital, saldo) se **autogenera** al registrar el préstamo.

**Sistema alemán (capital constante):** `Capital_k = P ÷ n` fijo; la cuota arranca alta y decrece. Menos común en banca personal dominicana, pero el motor debe soportarlo (es un if, no un módulo).

**Sistema americano (bullet):** solo intereses periódicos, capital completo al vencimiento. Común en préstamos informales y algunas líneas de crédito.

**Pagos anticipados (abonos a capital):** al registrar un abono extraordinario, el usuario elige el efecto — **reducir plazo** (misma cuota, termina antes: matemáticamente casi siempre superior) o **reducir cuota** (mismo plazo, cuota menor: alivia el flujo mensual). El sistema regenera la tabla y muestra el ahorro en intereses de cada opción antes de confirmar.

### 5.4.4 Estrategias de pago de deudas

Supuesto común a todas: se paga el mínimo de **todas** las deudas y existe un **monto extra mensual** que se concentra en una sola. Al liquidarse esa, su pago completo (mínimo + extra) "rueda" hacia la siguiente — de ahí el efecto acumulativo.

| Estrategia | Orden de ataque | Fortaleza | Debilidad |
|---|---|---|---|
| **Bola de Nieve** (Snowball) | Menor saldo primero | Victorias rápidas → motivación sostenida; reduce el nº de deudas pronto | Paga más intereses totales |
| **Avalancha** | Mayor tasa (TEA) primero | Óptimo matemático: minimiza el interés total pagado | La primera victoria puede tardar; requiere disciplina fría |
| **Híbrido** | Liquidar 1-2 deudas pequeñas primero (impulso psicológico) y luego cambiar a avalancha; o un orden 100% manual | Equilibrio entre motivación y matemática | Requiere que el usuario decida |

**En el sistema:** el usuario elige estrategia (o arrastra manualmente el orden), define su `extra mensual`, y el **simulador de libertad financiera** calcula por estrategia: fecha en que cada deuda muere, fecha final libre de deudas, intereses totales pagados. El comparador lado a lado ("Avalancha te ahorra RD$X y termina N meses antes/después que Bola de Nieve") convierte la teoría en decisión informada. Este simulador es de las piezas de mayor valor percibido de todo el sistema.

### 5.4.5 Refinanciamiento y consolidación

- **Refinanciar:** sustituir una deuda por otra de mejor tasa/plazo. **Consolidar:** fundir varias en una sola.
- Conviene solo si el **costo total** (intereses restantes + comisiones de cierre + gastos legales del nuevo préstamo) es menor que seguir igual — no basta comparar tasas.
- **En el sistema (Fase 2/3):** simulador — deuda(s) actual(es) vs. oferta nueva (tasa, plazo, comisiones) → costo total de cada camino, en pesos y en fecha de término.

### 5.4.6 Indicadores del módulo

Definidos formalmente en 5.11: **DTI** (cuotas/ingreso), **utilización de tarjetas**, **deuda total/activos**, e **intereses pagados acumulados** (el número que duele y motiva).

---

## 5.5 Tarjetas de crédito

La tarjeta es una deuda revolvente con calendario propio. Sus reglas merecen módulo aparte porque el 90% de los usuarios las maneja mal por no entender el ciclo.

### 5.5.1 El ciclo corte → pago

```
[día de corte] ──── periodo de gracia (~20-25 días) ────> [fecha límite de pago]
```

- **Fecha de corte:** se cierra el estado; todo lo consumido hasta ahí es el "saldo al corte".
- **Fecha límite de pago:** último día para pagar sin mora.
- **Regla de oro:** pagar el **saldo al corte completo** antes de la fecha límite = **cero intereses** (el financiamiento revolvente solo se activa sobre saldos no cubiertos).
- **Truco del mejor día de compra:** comprar justo después del corte da el máximo de días de financiamiento gratis (~45-50 días). El sistema puede mostrar "días hasta tu próximo corte" como dato útil.

### 5.5.2 Los tres pagos

| Pago | Qué es | Consecuencia |
|---|---|---|
| **Mínimo** | Lo que exige el banco para no caer en mora. Típicamente: intereses del periodo + comisiones + un % pequeño del capital (fórmula editable por tarjeta, cada emisor la define distinto) | Mantiene la cuenta "al día" pero el saldo casi no baja: es la trampa de arrastre |
| **Ideal / de contado** | El saldo al corte completo | Cero intereses. Es el pago que el sistema recomienda por defecto |
| **Personalizado** | Cualquier monto intermedio | Intereses sobre el saldo restante |

**Contexto RD (motiva el diseño de alertas):** las tasas de tarjetas en República Dominicana están entre las más altas del sistema financiero — con frecuencia por encima del 50-60% efectivo anual. Arrastrar saldo aquí es dramáticamente más caro que en otros mercados; por eso las alertas de este módulo son prioridad alta, no decoración.

### 5.5.3 Interés revolvente (cómo se calcula)

Sobre el **saldo promedio diario** del periodo (o el saldo al corte no cubierto, según el emisor) se aplica la tasa mensual. El sistema no necesita replicar al centavo la fórmula de cada banco (imposible sin sus datos internos): **estima** el interés con la fórmula estándar y lo marca como estimado; el usuario concilia contra el estado de cuenta real con un ajuste.

### 5.5.4 Utilización

```
Utilización = Saldo actual ÷ Límite de crédito
```

Umbrales por defecto (editables): **verde < 30%**, amarillo 30-50%, rojo > 50%. La utilización se calcula por tarjeta y global (Σ saldos ÷ Σ límites). Es insumo directo del score de salud financiera.

### 5.5.5 Datos y automatismos del módulo

- **Registro:** emisor, red (Visa/MC), límite, moneda, tasa (tipo + capitalización), día de corte, día de pago, fórmula de mínimo, color/alias.
- **Automatismos:** los consumos con tarjeta son gastos normales (con su categoría) que además suben el saldo de la tarjeta; el pago de tarjeta es una transferencia interna cuenta→tarjeta (¡no un gasto! el gasto ya se registró al consumir — segundo error clásico de doble conteo).
- **Alertas (Fase 2):** corte en N días, pago vence en N días, utilización cruzó umbral, este mes solo pagaste el mínimo.

---

## 5.6 Metas y objetivos financieros

### 5.6.1 Marco SMART aplicado

Una meta financiera bien definida es **S**pecífica (qué exactamente), **M**edible (monto objetivo), **A**lcanzable (compatible con la capacidad de ahorro real — el sistema puede validarlo), **R**elevante (el "para qué" se guarda como campo motivacional visible) y con **T**iempo definido (fecha objetivo). El formulario de creación de meta ES el marco SMART, sin decirlo con siglas.

### 5.6.2 Clasificación por plazo

| Plazo | Horizonte (defecto, editable) | Ejemplos |
|---|---|---|
| Corto | < 1 año | Viaje, laptop, fondo inicial de emergencia |
| Mediano | 1–5 años | Inicial de vehículo, maestría |
| Largo | > 5 años | Inicial de vivienda, retiro |

### 5.6.3 La matemática de las metas

Con `M` = monto objetivo, `S` = ya acumulado, `A` = aporte periódico, `n` = periodos restantes, `i` = rendimiento periódico (0 en MVP):

```
Cuota necesaria (sin rendimiento):   A = (M − S) ÷ n
Fecha estimada dado un aporte:       n = (M − S) ÷ A
Con rendimiento (Fase 2):            A = (M − S×(1+i)^n) × i ÷ ((1+i)^n − 1)
                                     n = ln((M×i + A) ÷ (S×i + A)) ÷ ln(1+i)
```

El sistema responde en ambas direcciones: *"para llegar en tu fecha necesitas RD$X por quincena"* y *"con lo que aportas hoy, llegarás el [fecha]"*. Si el ritmo real se desvía, la fecha estimada se recalcula sola y la meta se marca **en riesgo** (parámetro: desviación > X%).

### 5.6.4 Tipos de meta (una sola entidad, varios comportamientos)

| Tipo | Fecha | Regla especial |
|---|---|---|
| Meta de compra | Sí | Al completarse, ofrece convertir el monto en el gasto/activo correspondiente |
| Sinking fund | Sí (recurrente opcional: se reinicia cada año, ej. seguro anual) | Se integra al presupuesto como línea automática |
| Fondo de emergencia | No | Protegida (ver 5.7) |
| Reto de ahorro | Sí (calendario propio) | Progresión autogenerada (52 semanas, centavo, no-spend) |

### 5.6.5 Fondeo y prioridad

Cada meta se **fondea** con transferencias internas (manuales o por regla automática) hacia su bolsillo. Cuando el dinero no alcanza para todas, la **prioridad** (orden arrastrable) decide qué se llena primero — el motor de presupuesto por objetivos (5.2.4) usa este mismo orden.

---

## 5.7 Fondo de emergencia

### 5.7.1 Cálculo del objetivo

```
Objetivo = Base mensual × Meses de cobertura
```

- **Base mensual (parámetro, 3 opciones):** solo gastos fijos │ gastos esenciales (fijos + variables necesarios) │ gastos totales promedio. Defecto: esenciales.
- **Meses de cobertura (parámetro):** guía según estabilidad del ingreso — 3 meses (empleo estable, dos ingresos en el hogar), 6 meses (caso general), 9-12 meses (ingresos variables, independientes, un solo ingreso). Defecto: 6.
- El objetivo **se recalcula** cuando los gastos promedio cambian sustancialmente (alerta: "tu vida se encareció; tu fondo ya no cubre 6 meses sino 4.8").

### 5.7.2 Reglas de comportamiento (lo que lo hace "protegido")

- Vive idealmente en cuenta separada y líquida (el sistema lo sugiere, no lo impone).
- **Fricción al retirar:** confirmación extra + campo obligatorio "motivo del retiro" (queda en el historial). No bloquea — es tu dinero — pero te hace mirarte al espejo.
- **Semáforo de cobertura:** rojo < 1 mes, amarillo 1-3, verde ≥ objetivo (editable).
- **Plan de reposición:** tras un retiro, el sistema propone automáticamente la cuota para reponerlo en N meses (parámetro, defecto 12).
- Es la meta con **prioridad 1 por defecto** en el motor de presupuesto por objetivos.

---

## 5.8 Cuentas y control bancario

### 5.8.1 Tipos de cuenta

| Tipo | Ejemplos | Particularidad |
|---|---|---|
| Bancaria (corriente/ahorro/nómina) | Popular, Banreservas, BHD, Santa Cruz, APAP | Saldo conciliable contra el banco |
| Efectivo | Cartera, caja chica del hogar | Sin estado externo; se concilia contando |
| Billetera digital | PayPal, Wise, Payoneer | Frecuentemente en USD → multimoneda |
| Bolsillo virtual | Sub-cuenta de una real, ligada a meta o categoría | No existe en el banco; existe en el sistema |
| Cuenta de inversión | Puesto de bolsa, AFI, exchange | Su "saldo" es el valor del portafolio (módulo 5.9) |

### 5.8.2 Multimoneda (decisión estructural)

Cada cuenta tiene **su** moneda; cada movimiento se registra en la moneda de su cuenta. Para totales y KPIs, el sistema convierte a la **moneda base** del usuario (defecto DOP) usando una tasa de cambio que en el MVP se captura **manualmente** (editable en cualquier momento; histórico de tasas guardado). Las transferencias entre monedas registran la tasa aplicada en esa operación — ahí queda capturada la ganancia/pérdida cambiaria sin fórmulas exóticas.

### 5.8.3 Conciliación

Flujo mensual recomendado: el usuario mira el saldo real del banco → lo digita → el sistema muestra la diferencia contra el saldo calculado → si no cuadra, se busca el movimiento faltante o se genera un **ajuste** (movimiento especial, categoría "Ajuste de conciliación", siempre visible en históricos — nunca se "cuadra en silencio").

### 5.8.4 Reglas duras del módulo

1. Transferencia interna ≠ ingreso ≠ gasto (tercera vez que aparece; es LA regla del sistema).
2. Toda cuenta tiene historial de saldo diario derivable (para el gráfico de patrimonio).
3. Cuentas se **archivan**, jamás se borran (histórico intacto).

### 5.8.5 Vista avanzada: libro de movimientos y conciliación total

Modo Avanzado (regla transversal de audiencia dual, sección 1) — pedido explícito: acceso a "todo el balance, débitos y créditos, una especie de conciliación". Importante: esto **no requiere contabilidad de doble entrada**. Ya existe la materia prima en la tabla de 5.1.2 (columna "Efecto contable": +/− cuenta) — lo que falta es una **vista** que la presente como estado de cuenta bancario, no un modelo de datos nuevo.

- **Libro de movimientos (por cuenta o consolidado):** tabla cronológica con columnas fecha, descripción, categoría, **Débito** (sale de la cuenta: gastos, transferencias salientes, pago de tarjeta) / **Crédito** (entra a la cuenta: ingresos, transferencias entrantes), y **saldo resultante** después de cada línea — el formato que cualquier estado de cuenta bancario dominicano ya usa, así que no hay curva de aprendizaje para quien viene de revisar su banco.
- **Balance consolidado:** todas las cuentas del usuario en una sola vista, con filtro por cuenta, rango de fecha, tipo de movimiento y moneda; totales de débitos y créditos del periodo.
- **Conciliación por línea (extiende 5.8.3):** además de la conciliación mensual agregada, cada movimiento individual puede marcarse `conciliado` (checkbox + fecha de conciliación). El libro de movimientos permite filtrar "solo pendientes de conciliar" — así la conciliación deja de ser un evento de fin de mes y puede hacerse línea por línea, al estilo de quien concilia su chequera.
- **Exportable:** el libro es, en el fondo, el reporte "Presupuesto vs real" de 5.14 con otra proyección de columnas — reutiliza el mismo motor de reportes (exportable a PDF/CSV, filtrable).

**Conclusión de diseño:** un solo dato (`efecto_contable` por movimiento, ya definido desde 5.1.2) alimenta tanto el resumen amigable del Modo Simple como el libro de movimientos del Modo Avanzado. No se duplica lógica de negocio para servir a las dos audiencias.

---

## 5.9 Inversiones (registro — MVP) y analítica (Fase 2)

### 5.9.1 Catálogo de tipos de activo

| Clase | Instrumentos | Nota local (RD) |
|---|---|---|
| Renta fija bancaria | **Certificados financieros / depósitos a plazo** | El instrumento de inversión más común en RD (bancos múltiples y asociaciones de ahorro); tasa fija, plazo definido |
| Renta fija de mercado | Bonos (Hacienda, BCRD, corporativos) | Vía puestos de bolsa |
| Fondos | Fondos de inversión abiertos/cerrados | Administrados por AFIs, regulados por la SIMV |
| Renta variable | Acciones, ETFs | Normalmente vía brokers internacionales, en USD |
| Cripto | BTC, ETH, stablecoins | Alta volatilidad; multimoneda por naturaleza |
| Bienes raíces | Inmuebles de inversión | También son activos del patrimonio (5.10); doble vista |
| Otros | Negocio propio, préstamos otorgados, san (turno por cobrar) | Flexibilidad de registro |

### 5.9.2 Registro mínimo (MVP)

- **Activo:** nombre, clase, símbolo (opcional), moneda, cuenta/broker donde vive.
- **Operaciones:** compra, venta, dividendo/cupón/interés recibido, aporte, retiro, comisión. Cada una con fecha, cantidad, precio unitario, comisión y tipo de cambio del día si aplica.
- **Precio actual:** captura **manual** en el MVP (el usuario lo actualiza cuando quiere; el sistema guarda el histórico de precios capturados). Integración con APIs de precios = Fase 3, y solo si se justifica.

### 5.9.3 Cálculos base (automáticos desde el MVP)

```
Costo promedio ponderado = Σ(cantidad × precio compra + comisiones) ÷ Σ cantidad
Valor de mercado         = cantidad actual × último precio capturado
G/P no realizada         = Valor de mercado − (cantidad × costo promedio)
G/P realizada (al vender)= (precio venta − costo promedio) × cantidad vendida − comisiones
Rendimientos cobrados    = Σ dividendos/intereses/cupones recibidos
```

### 5.9.4 Analítica (Fase 2 — definiciones para no improvisar después)

```
ROI  = (Valor final + rendimientos cobrados − Valor invertido) ÷ Valor invertido
CAGR = (Valor final ÷ Valor inicial)^(1/años) − 1
Diversificación = distribución % del portafolio por clase, moneda y emisor
```

- **Riesgo (tratamiento honesto para finanzas personales):** no se calculará volatilidad estadística con precios capturados a mano — sería falsa precisión. Se usa una **escala cualitativa por clase** (1 = certificado, 5 = cripto, editable) y se muestra el riesgo promedio ponderado del portafolio. Métricas serias (desviación, Sharpe) quedan condicionadas a tener fuente de precios automática.
- **Efecto cambiario:** para activos en USD, la ganancia se descompone en "el activo subió" + "el dólar se movió" usando las tasas registradas.

---

## 5.10 Patrimonio neto

### 5.10.1 Composición

```
ACTIVOS                                    PASIVOS
├─ Líquidos: cuentas, efectivo, bolsillos  ├─ Tarjetas (saldos)
├─ Inversiones (valor de mercado, 5.9)     ├─ Préstamos (saldo insoluto de la tabla)
├─ Bienes de uso: casa, vehículo, equipos  ├─ Hipotecas
└─ Por cobrar: préstamos otorgados, san    └─ Otras deudas (informales, atrasos)

PATRIMONIO NETO = Σ ACTIVOS − Σ PASIVOS
```

### 5.10.2 Reglas de diseño

- **Cero digitación redundante:** cuentas, inversiones, tarjetas y préstamos alimentan el patrimonio automáticamente. Lo único que el usuario registra a mano son los **bienes de uso** (valor estimado, actualizable; con depreciación anual opcional para vehículos — parámetro %).
- **La foto mensual:** al cierre de cada mes se guarda un **snapshot** del patrimonio (total y por componente). La serie de snapshots es el gráfico de evolución patrimonial — el indicador emocional más poderoso del sistema ("en 14 meses tu patrimonio creció RD$X").
- Un bien financiado aparece completo en activos y su préstamo en pasivos: el patrimonio neto refleja solo la parte realmente tuya — así el usuario VE cómo cada cuota de capital lo hace más dueño.

---

## 5.11 Indicadores financieros (KPIs) — definición formal

Cada KPI se define una sola vez, con fórmula, interpretación y umbrales por defecto **editables** (semáforo). El dashboard del MVP muestra los marcados ★; el resto entra en Fase 2.

| # | KPI | Fórmula | Interpretación | Umbrales por defecto |
|---|---|---|---|---|
| 1★ | Balance del mes | Ingresos − Gastos | ¿Ganaste o perdiste terreno este mes? | verde > 0 |
| 2★ | Tasa de ahorro | (Ingresos − Gastos) ÷ Ingresos | % del ingreso que no se consumió | 🔴 <10% · 🟡 10-20% · 🟢 >20% |
| 3★ | Cobertura del fondo de emergencia | Fondo ÷ base mensual (5.7) | Meses que sobrevives sin ingresos | 🔴 <1 · 🟡 1-3 · 🟢 ≥ objetivo |
| 4★ | Utilización de crédito | Σ saldos tarjetas ÷ Σ límites | Presión sobre el crédito disponible | 🟢 <30% · 🟡 30-50% · 🔴 >50% |
| 5★ | DTI (carga de deuda) | Σ cuotas mensuales ÷ ingreso mensual | % del ingreso comprometido en deudas | 🟢 <30% · 🟡 30-40% · 🔴 >40% |
| 6★ | Patrimonio neto | Activos − Pasivos | Tu valor financiero | tendencia ↑ = 🟢 |
| 7★ | Ejecución de presupuesto | Gasto real ÷ presupuestado (global y por categoría) | Disciplina contra el plan | 🟢 <80% · 🟡 80-100% · 🔴 >100% |
| 8 | Liquidez | Activos líquidos ÷ gasto mensual promedio | Meses de vida disponibles ya | 🔴 <1 · 🟡 1-3 · 🟢 >3 |
| 9 | Endeudamiento patrimonial | Pasivos ÷ Activos | Qué parte de lo que "tienes" está comprometida | 🟢 <30% · 🟡 30-50% · 🔴 >50% |
| 10 | Gasto hormiga mensual | Σ gastos marcados hormiga | El costo de lo invisible | informativo + tendencia |
| 11 | Variación de gasto | (Gasto mes ÷ gasto mes anterior) − 1 | Tu vida se encarece o se controla | 🟡 si > +10% |
| 12 | Ingreso/gasto promedio móvil | media 3, 6 y 12 meses | Suaviza la estacionalidad; base de proyecciones | informativo |
| 13 | Progreso de metas | acumulado ÷ objetivo, por meta | Con recálculo de fecha estimada | 🔴 si fecha estimada > fecha objetivo |
| 14 | Intereses pagados acumulados | Σ porción interés de todos los pagos | El costo real de deber | informativo (motivacional) |

### Score de salud financiera (Fase 2, diferenciador)

Un número 0-100 compuesto por los KPIs estructurales, con **ponderaciones editables**:

```
Score = Σ ( puntaje_normalizado(KPI_k) × peso_k )

Pesos por defecto: tasa de ahorro 20 · fondo emergencia 20 · DTI 20 ·
utilización 15 · ejecución presupuesto 15 · tendencia patrimonio 10
```

Cada KPI se normaliza a 0-100 con sus propios umbrales (rojo→0-40, amarillo→40-70, verde→70-100, interpolado). El score se guarda en cada cierre mensual → gráfico de evolución de salud financiera.

---

## 5.12 Planificación y proyecciones

| Horizonte | Contenido | Mecánica |
|---|---|---|
| Mensual | El presupuesto del mes (5.2) | Motor de presupuesto |
| Trimestral / Semestral | Agregación de meses + revisión de metas | Vistas agregadas, sin datos nuevos |
| Anual | 12 meses con estacionalidad explícita | Presupuesto anual navegable |

**Proyección de flujo de caja (Fase 2):**

```
Proyección(mes futuro) = Σ recurrentes confirmados (ingresos y gastos fijos programados)
                       + promedio móvil de variables (parám.: 3 o 6 meses)
                       + eventos conocidos (sinking funds que vencen, cuotas que terminan)
```

Con eso el sistema responde: "en noviembre tu flujo será negativo si no ajustas X". **Estacionalidad dominicana incorporada como conocimiento del sistema:** la **regalía pascual** (doble sueldo de diciembre, exenta de ISR) se modela como ingreso recurrente anual, y los gastos navideños/escolares (agosto-septiembre) como sinking funds sugeridos.

**Escenarios "qué pasa si" (Fase 3):** clonar la proyección y alterar variables (¿y si tomo este préstamo? ¿y si mi ingreso sube 15%? ¿y si el dólar llega a X?) comparando lado a lado. Se diseña desde ya para que el motor de proyección sea una función pura `f(datos, supuestos) → serie` reutilizable.

---

## 5.13 Alertas y recordatorios (catálogo — Fase 2)

| Alerta | Disparador | Parámetros |
|---|---|---|
| Pago de préstamo próximo | fecha cuota − N días | N (defecto 3), canal |
| Corte de tarjeta | fecha corte − N días | N (defecto 2) |
| Pago de tarjeta vence | fecha límite − N días | N (defecto 3), escalada diaria |
| Presupuesto al límite | categoría cruza umbral | 80% y 100% (editables) |
| Meta en riesgo | fecha estimada > fecha objetivo | tolerancia % |
| Fondo de emergencia bajo | cobertura < umbral | meses mínimos |
| Utilización alta | cruza amarillo/rojo | umbrales del KPI 4 |
| Gasto inusual | monto > μ + k·σ de su categoría | k (defecto 2), mínimo de historial |
| Suscripción/recurrente por vencer | fecha renovación − N días | N (defecto 5) |
| Conciliación pendiente | > N días sin conciliar cuenta | N (defecto 35) |

Arquitectura: **motor único de alertas** = evaluador de reglas (condición → notificación) corriendo sobre los datos; cada fila de la tabla es una regla del catálogo con sus parámetros, no código nuevo. Canales: in-app (MVP de Fase 2), push de PWA y correo después.

---

## 5.14 Reportes (catálogo — Fase 2, definiciones desde ya)

| Reporte | Pregunta que responde | Visualización |
|---|---|---|
| Flujo mensual | ¿Entró más de lo que salió? | Barras ingreso vs gasto + línea de balance |
| Gastos por categoría | ¿A dónde se va el dinero? | Dona/treemap + tabla drill-down a subcategoría |
| Tendencia de categoría | ¿Este gasto crece? | Línea 12 meses con media móvil |
| Comparativa de periodos | ¿Este mes vs el anterior / mismo mes año pasado? | Barras agrupadas + varianzas |
| Evolución patrimonial | ¿Estoy construyendo riqueza? | Área apilada (componentes) + línea neta |
| Progreso de deudas | ¿Cuánto falta y cuánto he pagado de interés? | Barras de saldo + acumulado de intereses |
| Presupuesto vs real | ¿Cumplí el plan? | Tabla semáforo + barras por categoría |
| Gasto hormiga | ¿Cuánto suma lo pequeño? | Total + top hormigas + equivalencias ("= 1.4 pasajes a Punta Cana") |
| Metas | ¿Voy a llegar? | Barras de progreso + fechas estimadas |
| Inversiones | ¿Cómo va el portafolio? | Distribución + G/P por activo |

Regla de diseño: todo reporte es **exportable** (imagen/PDF/CSV) y filtrable por rango de fechas, cuenta y moneda.

---

## 5.15 Automatización e inteligencia financiera (Fase 3 — conceptos)

1. **Motor de reglas del usuario:** "si [condición] entonces [acción]" — ej.: al registrar ingreso de categoría Salario → transferir 10% a meta Fondo. Las reglas de Pay-Yourself-First, ahorro automático y alertas personalizadas son instancias de este motor.
2. **Categorización asistida:** sugerir categoría por texto/patrón del movimiento (el "colmado" siempre es Supermercado). Aprende de las correcciones del usuario. Sin IA externa: reglas + frecuencia bastan para el 90%.
3. **Detección de anomalías:** la regla μ + k·σ del catálogo de alertas + detección de gastos que crecen sostenidamente (3+ meses consecutivos de aumento en una categoría).
4. **Predicciones:** la proyección de flujo (5.12) + fecha estimada de metas + simulador de deudas (5.4.4) — ya diseñados; aquí solo se conectan.
5. **Recomendaciones:** frases accionables generadas de los KPIs ("tu utilización subió a 42%: pagar RD$X la baja a verde"). Catálogo de plantillas de recomendación, cada una ligada a un KPI y su umbral.
6. **Simulaciones qué-pasa-si:** ver 5.12.

---

## 5.16 Seguros (Fase 3 — conceptos)

- **Registro por póliza:** tipo (vida, salud, vehículo, hogar), aseguradora, número, prima, frecuencia de pago, vigencia (inicio/fin), suma asegurada, deducible, beneficiarios, documentos adjuntos.
- **Automatismos:** la prima se convierte en gasto recurrente o — si es anual — en **sinking fund sugerido automáticamente** (la integración perfecta entre módulos); alerta de renovación N días antes del vencimiento.
- **Indicador simple:** costo total anual de protección y % del ingreso destinado a seguros. Análisis actuarial de "¿estás bien asegurado?" queda explícitamente **fuera de alcance** — el sistema registra y recuerda, no vende ni asesora pólizas.

## 5.17 Impuestos (Fase 3 — diseño paramétrico, país-agnóstico)

- **Estructura:** catálogo de **obligaciones fiscales** definibles por el usuario: nombre, base de cálculo (ingreso, escala progresiva, monto fijo), tasa o tramos editables, frecuencia, fecha límite → el motor de alertas recuerda, y el módulo calcula estimados.
- **Ejemplo de configuración RD (ilustrativo — los tramos los ajusta la DGII anualmente, por eso son datos, no código):** ISR de asalariados con escala progresiva anual (tramo exento; luego 15%, 20% y 25% marginales); la regalía pascual exenta; ITBIS (18%) como marca opcional en gastos para quien quiera ver cuánto paga de impuesto al consumo; independientes: recordatorios de declaración anual (IR-1) y anticipos.
- **Regla de honestidad:** el módulo **estima y recuerda**, no liquida impuestos ni sustituye a un contador — se declara así en la interfaz.

## 5.18 Educación financiera (Fase 3 — conceptos)

- **Tips contextuales:** micro-contenidos (2-4 líneas) disparados por el estado real del usuario — cada plantilla ligada a un KPI/evento (primera vez que la utilización cruza 30% → tip sobre utilización). Nunca genéricos, nunca intrusivos (frecuencia máxima parametrizable).
- **Biblioteca:** los conceptos de este mismo documento (interés compuesto, avalancha vs bola de nieve, sinking funds…) convertidos en fichas consultables. El contenido de investigación se reutiliza como contenido educativo — costo marginal casi cero.
- **Glosario** integrado: cada término técnico de la interfaz enlaza a su ficha.

## 5.19 Históricos, auditoría y cierres

- **Soft delete universal:** nada se borra; todo registro tiene estado (`activo / anulado / archivado`) + fecha y motivo de anulación. Las vistas filtran anulados por defecto pero pueden mostrarlos.
- **Bitácora de cambios:** ediciones sobre movimientos guardan versión anterior, fecha y (a futuro) usuario. Auditoría total.
- **Cierre mensual:** proceso (sugerido, no forzoso) que: (1) verifica conciliación de cuentas, (2) corre el checklist Kakeibo si está activo, (3) guarda **snapshots** de patrimonio, KPIs y saldos, (4) marca el periodo como cerrado. Editar un periodo cerrado exige reabrirlo explícitamente (fricción consciente, queda registrado). Los snapshots hacen que los gráficos históricos sean **inmutables y rápidos**: no se recalculan sobre miles de movimientos cada vez.

---

# 6. Conclusiones de diseño — lo que esta investigación fundamenta

Estas 12 decisiones alimentan directamente la Fase de Arquitectura y el modelo de datos:

1. **Tipos de movimiento de primera clase:** ingreso / gasto / transferencia interna / pago de deuda (interés≠capital) / ajuste. Evita el doble conteo, error fatal nº 1.
2. **Un motor de presupuesto, no cinco:** las metodologías son configuraciones (asignación por monto o %, modo ZBB, rollover, prioridad de metas, plantillas porcentuales) + "vistas" (Kakeibo, 50/30/20).
3. **Una entidad "objetivo de ahorro"** con variantes de comportamiento: meta, sinking fund, fondo de emergencia (protegido), reto (calendarizado).
4. **Bolsillos virtuales** como sub-cuentas: unifican sobres, apartados y fondeo de metas.
5. **Motor de amortización** con los tres sistemas (francés/alemán/americano), regeneración por abonos a capital y **simulador comparador de estrategias** (bola de nieve / avalancha / manual) — pieza de máximo valor percibido.
6. **Tarjetas con ciclo propio** (corte/pago/utilización) y su pago modelado como transferencia interna.
7. **Multimoneda desde el modelo de datos** (cuenta→moneda, movimiento→moneda, TC manual con histórico), no como parche posterior.
8. **KPIs como catálogo:** fórmula + umbrales + pesos editables; el score de salud financiera es una composición parametrizable de ellos.
9. **Motor único de reglas/alertas:** catálogo de condiciones→acciones parametrizadas; Pay-Yourself-First, alertas y recomendaciones son instancias.
10. **Snapshots de cierre mensual** para históricos inmutables y rápidos (patrimonio, KPIs, saldos).
11. **Soft delete + bitácora universal:** el requisito "nada se elimina" se implementa con estados y versiones.
12. **Catálogos editables en todo** (categorías, monedas, bancos, tipos de activo, obligaciones fiscales, plantillas de retos y recomendaciones): la promesa de "100% configurable" se cumple en el modelo de datos, no en promesas de interfaz.

---

# FASE 2 — ARQUITECTURA Y STACK TECNOLÓGICO (COMPLETA)

**Decisión de plataforma confirmada en conversación (no unilateral):** Supabase + Vercel. Esta fase define qué más hace falta alrededor de esos dos pilares para que el sistema descrito en la Fase 1 sea real — no solo posible, sino agradable de construir y barato de mantener.

## 7.1 Por qué Supabase + Vercel encaja con ESTE sistema (no genéricamente)

No es solo "es lo que usa el 95% de los proyectos con IA ahora" — hay razones específicas a lo que la Fase 1 exige:

| Requisito de la Fase 1 | Por qué Supabase/Vercel lo resuelve |
|---|---|
| Base de datos relacional con catálogos y relaciones complejas (5.1–5.19 completas) | Supabase = Postgres real, no una base NoSQL disfrazada. Todas las relaciones (cuenta→movimiento→categoría, préstamo→tabla de amortización, meta→bolsillo) son FKs normales |
| Multiusuario futuro (espacio/hogar, 5.2.6) sin rediseñar el modelo | Row Level Security (RLS) de Postgres — el aislamiento por usuario se declara como política, no como lógica de aplicación repetida en cada query |
| Multidispositivo con sincronización (2. Plataforma) | Supabase Realtime — cambios en una tabla se empujan a todos los dispositivos conectados sin lógica de polling |
| Motor único de alertas + snapshots de cierre mensual (5.13, 5.19) | Supabase Cron (pg_cron, habilitado por defecto en 2026) dispara Edge Functions en horario — es literalmente "catálogo de condiciones→acciones" corriendo dentro de la base de datos |
| Mobile-first, PWA (2. Plataforma) | Next.js en Vercel tiene soporte nativo de manifest (`app/manifest.ts`) y despliegue de un solo comando; el resto se resuelve con una librería puntual (7.2) |
| Adjuntos de documentos (pólizas, recibos — 5.16) | Supabase Storage, con las mismas políticas RLS que el resto de los datos |
| Presupuesto casi gratis para arrancar | Ambos tienen planes gratuitos generosos que cubren el MVP completo; se paga cuando el proyecto ya demuestra que se usa |

## 7.2 Stack tecnológico completo, por capa

> Nota de vigencia: esta sección se verificó contra el estado actual de cada tecnología (julio 2026), no solo contra conocimiento de entrenamiento — varias cosas cambiaron en los últimos meses y las marco explícitamente donde importa.

### Frontend y framework

| Tecnología | Para qué | Nota |
|---|---|---|
| **Next.js 16** (App Router, TypeScript) | Framework principal — páginas, Server Components, Server Actions | Versión estable actual; Turbopack es el bundler por defecto (antes era opt-in). Usar App Router, no Pages Router — Pages Router entró en modo mantenimiento |
| **React 19** | Viene con Next.js 16 | — |
| **Vercel** | Hosting, despliegue automático por rama, funciones serverless/edge | Integración nativa con Next.js — cero configuración |

### Backend y datos (Supabase)

| Servicio | Para qué en este sistema |
|---|---|
| **Postgres** (vía Supabase) | Toda la base relacional: cuentas, movimientos, presupuestos, deudas, metas, catálogos. Columnas de dinero siempre en `NUMERIC`, nunca `FLOAT`/`REAL` — ver 7.3 |
| **Supabase Auth** | Registro/login del usuario. Preparado desde el día uno para multiusuario por espacio (5.2.6) aunque el MVP sea un usuario por espacio |
| **Row Level Security (RLS)** | Cada tabla con `user_id` (o `espacio_id` a futuro) y política que solo deja ver/editar lo propio — el aislamiento de datos vive en la base, no en el código de la app |
| **Supabase Storage** | Documentos adjuntos: pólizas de seguro (5.16), comprobantes/recibos si se agregan más adelante |
| **Supabase Realtime** | Sincronización entre dispositivos — abres el teléfono después de registrar un gasto en la laptop y ya está ahí |
| **Supabase Edge Functions** (Deno/TypeScript) | El **motor único de alertas** (5.13) y el **proceso de cierre mensual** (5.19) viven aquí: funciones que evalúan reglas y generan snapshots |
| **Supabase Cron** (pg_cron, por defecto desde 2026) | Dispara las Edge Functions anteriores en horario — "corte de tarjeta en N días", "cierre mensual el día 1", "recalcular metas cada madrugada" |

### Interfaz de usuario

| Tecnología | Para qué | Nota de vigencia |
|---|---|---|
| **Tailwind CSS v4** | Sistema de estilos | — |
| **shadcn/ui** (motor Base UI) | Componentes base accesibles: formularios, diálogos, tablas, combobox — se copian al proyecto, se personalizan libremente | **Cambio reciente real:** shadcn/ui hizo de Base UI el motor por defecto este mismo mes (julio 2026), reemplazando a Radix como recomendación principal (Radix sigue soportado, pero su mantenimiento se enlenteció tras ser adquirido por WorkOS). Para un proyecto que arranca ahora, Base UI es la elección correcta |
| **Tremor** | Tarjetas KPI, gráficos de dashboard listos para usar — encaja directo con el **Modo Simple** (7.1 principio de audiencia dual) | Tremor es ahora propiedad de Vercel (adquirido 2025) y es gratuito/open-source — combina naturalmente con el resto del stack |
| **Recharts** (directo, sin Tremor) | Gráficos a medida que Tremor no cubre: treemap de gasto por categoría, semáforos/gauges de KPI, área apilada de patrimonio — para el **Modo Avanzado** y visualizaciones específicas de este sistema | Tremor usa Recharts por debajo, así que no son librerías en conflicto |
| **Lucide** | Íconos | Pareja estándar de shadcn/ui |

### Formularios, validación y datos financieros

| Tecnología | Para qué |
|---|---|
| **React Hook Form + Zod** | Todos los formularios paramétricos del sistema (presupuestos, metas, tarjetas, préstamos) con validación declarativa — el esquema Zod puede reutilizarse en el cliente y en la Edge Function que valida antes de guardar |
| **Dinero.js v2** — ⚠️ **no negociable** | Toda cifra de dinero se maneja como entero en unidad menor (centavos), nunca como `float` de JavaScript. `0.1 + 0.2 !== 0.3` en JavaScript — en un sistema financiero eso no es una curiosidad de programación, es una pérdida de confianza del usuario en la primera discrepancia de un centavo. Dinero.js maneja además multimoneda de forma nativa, que es requisito estructural desde 5.8.2 |
| **date-fns** | Manejo de fechas — periodos quincenales/mensuales, cálculo de "días hasta el corte", generación de tablas de amortización |

### Persistencia avanzada (opcional, evaluar en Fase 3)

- **Drizzle ORM** sobre la conexión Postgres de Supabase — para las queries más complejas del motor de KPIs y el simulador de amortización, donde el tipado fuerte de extremo a extremo (TypeScript ↔ SQL) previene errores exactamente en la pieza más sensible del sistema. El cliente JS de Supabase alcanza perfectamente para el resto (CRUD simple, Realtime, Auth).

### PWA y mobile-first

| Tecnología | Para qué | Nota de vigencia |
|---|---|---|
| **Serwist** (`@serwist/next`) | Service worker, caché offline, app instalable | **next-pwa** (la librería "de siempre" para esto) está sin mantenimiento desde hace tiempo — Serwist es su sucesor activo, construido para Next.js 16 específicamente |
| **Web Push API** | Notificaciones push del catálogo de alertas (5.13), Fase 2 de producto | Se integra con Serwist |
| `app/manifest.ts` (nativo de Next.js) | Manifest de la PWA (ícono, nombre, colores) | Soporte de primera clase en el framework, sin librería adicional |

### Calidad y pruebas

| Tecnología | Para qué |
|---|---|
| **Vitest** | Pruebas unitarias — **obligatorias, no opcionales**, para el motor de amortización, el cálculo de KPIs y el motor de presupuesto. La Fase 1 lo dice explícitamente: *"aquí un error de fórmula destruye la confianza en todo el sistema"* (5.4). Este es el módulo que debe tener la mayor cobertura de pruebas de todo el proyecto |
| **Playwright** | Pruebas end-to-end de los flujos críticos: registrar un movimiento, cerrar el mes, crear una meta |

### Exportación y comunicación (Fase 2 de producto)

| Tecnología | Para qué |
|---|---|
| **@react-pdf/renderer** | Generar los reportes exportables a PDF (5.14) — liviano y compatible con funciones serverless de Vercel (a diferencia de soluciones basadas en un navegador headless completo) |
| **Papaparse** | Exportación/importación CSV |
| **Resend** | Correo transaccional para alertas (5.13, canal "correo" del catálogo) — Fase 2 de producto |

## 7.3 Decisiones de arquitectura específicas de este sistema

Estas no son elecciones de librería — son decisiones de diseño que la Fase 1 exige y que hay que resolver bien desde el primer commit.

### 7.3.1 Precisión decimal de extremo a extremo

```
Postgres: columna NUMERIC(14,2) o NUMERIC(19,4) para tasas
    ↕
Backend/Edge Functions: Dinero.js para toda operación aritmética
    ↕
Frontend: Dinero.js recibe el valor ya calculado, solo formatea para mostrar
```

Regla dura: **ningún cálculo de dinero pasa por `number` de JavaScript sin pasar por Dinero.js primero.** Esto incluye la generación de tablas de amortización, el cálculo de KPIs y las conversiones de moneda. Es la traducción técnica directa de la "Trampa clásica de tasas" y las fórmulas exactas que la Fase 1 exige en 5.4.2–5.4.3.

### 7.3.2 RLS como el mecanismo de "espacio/hogar" futuro

La Fase 1 (5.2.6) ya documentó que la entidad "espacio/hogar" debe existir desde el modelo de datos aunque el MVP tenga un usuario por espacio. Técnicamente esto se resuelve así: cada tabla lleva `espacio_id` (no `user_id` directo), y una tabla `espacio_miembros` resuelve qué usuarios pertenecen a qué espacio. La política RLS filtra por `espacio_id IN (espacios del usuario actual)`. En el MVP, cada usuario crea su espacio automáticamente al registrarse — la app se comporta exactamente igual, pero el día que se construya el modo familiar, es una tabla nueva y una política ajustada, no una migración de todo el sistema.

### 7.3.3 Motor de alertas y cierre mensual: Edge Functions + Cron

```
Supabase Cron (horario configurado) → invoca Edge Function
Edge Function → lee la tabla `reglas_alerta` (catálogo, 5.13) → evalúa condiciones contra los datos
              → genera notificaciones / snapshots (5.19) según corresponda
```

Cada fila de la tabla `reglas_alerta` es una regla del catálogo (5.13) con sus parámetros — igual que la Fase 1 lo definió: "cada fila de la tabla es una regla del catálogo, no código nuevo". La misma Edge Function que evalúa alertas puede reutilizarse el día 1 de cada mes para el proceso de cierre (5.19): conciliación, snapshot de patrimonio/KPIs, marca de periodo cerrado.

### 7.3.4 Arquitectura Modo Simple / Modo Avanzado

No son dos interfaces separadas. Patrón concreto:
- Un componente de React recibe una prop de densidad (`simple` | `avanzado`) o lee una preferencia del usuario por módulo.
- Los datos vienen de la **misma** consulta — lo que cambia es qué columnas se muestran y qué lenguaje se usa en las etiquetas.
- Ejemplo con el libro de movimientos (5.8.5): en Modo Simple se ve como "Historial" con montos y categorías; en Modo Avanzado, el mismo componente añade las columnas Débito/Crédito/Saldo y filtros de conciliación.
- Esto evita el problema real de mantener dos UIs: un cambio en la lógica de negocio se hace una vez, no dos.

### 7.3.5 PWA mobile-first, en concreto

- `app/manifest.ts` con nombre, íconos (192px/512px), `display: standalone`, colores de marca.
- Serwist con estrategia de caché: assets estáticos precacheados, datos financieros con estrategia network-first + fallback a caché (nunca mostrar un saldo desactualizado como si fuera actual sin indicarlo).
- Instalable desde el navegador (Android/desktop directo; iOS requiere el paso manual de Safari, limitación del sistema operativo, no del stack).

## 7.4 Flujo de información entre módulos

Ejemplo trazado — qué pasa técnicamente cuando el usuario registra un gasto con tarjeta de crédito, que es el caso que más módulos toca a la vez:

```
1. Usuario registra: "RD$1,200 en Supermercado, pagado con Tarjeta Popular Visa"
   │
2. Server Action valida con Zod → inserta en `movimientos`
   (tipo=gasto, monto en Dinero.js → NUMERIC, categoría=Supermercado, marca=variable)
   │
3. Trigger/lógica de aplicación en cascada:
   ├─ Sube el saldo de la tarjeta (`tarjetas.saldo_actual += monto`)
   ├─ Actualiza el "gastado" de la categoría Supermercado en el presupuesto del mes (5.2)
   ├─ Recalcula la utilización de esa tarjeta (5.5.4) → si cruza 30%/50%, marca para alerta
   └─ Invalida (no recalcula todavía) los KPIs del dashboard — se recalculan on-demand o en el próximo snapshot
   │
4. Supabase Realtime empuja el cambio → si el usuario tiene la app abierta en otro dispositivo, se actualiza sola
   │
5. Al cierre del mes (5.19), la Edge Function de cierre:
   toma snapshot de patrimonio, KPIs y saldos → los guarda inmutables → el gráfico histórico nunca
   tiene que recalcular sobre miles de movimientos
```

Esto es el flujo que justifica por qué el modelo de datos de la Fase 1 (tipos de movimiento de primera clase, 5.1.2) y el stack técnico de esta fase encajan como una sola pieza: cada decisión de la investigación tiene una implementación directa aquí, sin traducción forzada.

## 7.5 Qué NO se necesita (para no sobre-ingenierizar)

Tan importante como elegir tecnología es no agregar la que no hace falta todavía:

- **No** microservicios ni contenedores propios — Supabase y Vercel ya son la infraestructura administrada.
- **No** cola de mensajes (Kafka/RabbitMQ) — el volumen de un sistema de finanzas personales no lo justifica; Supabase Cron + Edge Functions cubre todo lo asíncrono necesario.
- **No** app nativa (React Native/Flutter) — "mobile-first" en este proyecto significa diseño responsive + PWA instalable, no dos codebases. Se puede reconsiderar en una fase muy posterior si el uso real lo pide.
- **No** APIs de precios de mercado en tiempo real — la Fase 1 ya lo definió (5.9.2): captura manual en el MVP, API solo si se justifica en Fase 3.
- **No** un ORM pesado tipo Prisma como capa obligatoria — el cliente de Supabase cubre la mayoría de los casos; Drizzle queda reservado para las queries genuinamente complejas (7.2).

---

# 8. Conclusiones de arquitectura

1. **Supabase + Vercel no es una moda, es un ajuste real:** Postgres relacional, RLS para multiusuario futuro, Realtime para multidispositivo y Cron para el motor de alertas resuelven, uno a uno, requisitos que la Fase 1 ya había planteado.
2. **El dinero nunca toca un `float`:** Postgres `NUMERIC` + Dinero.js de extremo a extremo es la traducción técnica no negociable de todo lo que la Fase 1 exigió sobre precisión (tasas, amortización, multimoneda).
3. **Modo Simple y Modo Avanzado son una sola interfaz con densidad variable**, no dos productos — se resuelve en la capa de componentes, sobre los mismos datos.
4. **El libro de movimientos (5.8.5) no exige doble entrada contable** — reutiliza el campo `efecto_contable` que la Fase 1 ya definía desde 5.1.2.
5. **El motor de alertas y el cierre mensual comparten la misma pieza técnica** (Edge Function + Cron) evaluando un catálogo de reglas — igual que la Fase 1 diseñó el motor único de reglas (5.15.1).
6. **RLS resuelve hoy el aislamiento de un usuario y, sin rediseño, el modelo familiar de 5.2.6 mañana** — la tabla `espacio_id` existe desde el primer día aunque el MVP tenga un espacio por usuario.
7. **Se documentó explícitamente lo que NO se construye todavía** (7.5) — tan parte del diseño como lo que sí.

# 9. Entrega a Claude Code

Con la Fase 1 (investigación) y la Fase 2 (arquitectura y stack) completas, este documento — en su totalidad — es el insumo de entrada para Claude Code. Las Fases 3 (modelo de datos: tablas, columnas, relaciones exactas) y 4 (diseño de interfaz: pantallas, componentes, navegación) se construyen ya con código real, apoyadas en cada decisión tomada aquí.

**Lo que Claude Code va a encontrar ya resuelto, sin tener que decidirlo de nuevo:**
- Qué es un movimiento y sus 5 tipos (5.1.2) — no hay ambigüedad de "¿esto es gasto o transferencia?"
- Las fórmulas exactas de cada módulo (amortización, KPIs, metas, fondo de emergencia) — no hay que inventarlas ni buscarlas
- El stack completo y por qué cada pieza está ahí (Fase 2) — no hay que evaluar alternativas desde cero
- Las 12 + 7 = 19 decisiones de diseño explícitas (secciones 6 y 8) que actúan como checklist de arquitectura

**Lo que queda abierto para Claude Code (Fases 3 y 4):** el detalle exacto de tablas y columnas, las políticas RLS línea por línea, la composición final de pantallas y componentes, y el orden concreto de construcción del MVP.

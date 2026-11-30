# Diseño — Módulo de Planeación quincenal (Etapa 2)

**Base:** auditoría en `docs/auditoria.md` (v2.4.1).
**Estado:** propuesta. No hay código de producción. Requiere aprobación antes de la Etapa 3.

---

## 0. Decisiones

### 0.1 Tomadas por el usuario (2026-11-30)

| # | Decisión | Consecuencia |
|---|---|---|
| D1 | **Sin WebAuthn.** Se quita del plan y del checklist | — |
| D2 | **El "Ingreso total" sale del Panel** (una sola fuente) | Ver ajuste en §5.1: los períodos futuros necesitan un ingreso *proyectado* |
| D3 | **El saldo es el mismo del Panel**, con arrastre de sobrante y nivelación | El "saldo disponible" de una quincena en la tabla = la cifra grande del Panel |
| D4 | **Offline no es requisito** en esta entrega | "Pagado" usa `runTransaction` (más simple y segura). Sin red, muestra un error claro y no cambia nada |
| D5 | **Fase 0 aprobada** (correcciones previas) | §2 |
| D6′ | Id de quincena: se reutiliza `año_mes0_q` (`2026_10_2`) | Una sola convención en toda la app |
| D7′ | Festivos calculados por año (H7) dentro de la Fase 0 | — |
| D8′ | Préstamos pasan al flujo atómico de `crearGasto` (H10) | — |

### 0.2 Confirmadas el 2026-11-30: todas las recomendaciones

| # | Decisión |
|---|---|
| C1 | **Regla B (salario)**: un pago cae en la quincena cuyo salario ya se recibió |
| C2 | **Sí** a los pagos repetidos (cada quincena o cada mes × N, con `serieId`) |
| C3 | Vista por defecto: **quincena** |
| C4 | "Gastos de vida" como concepto de tipo **presupuesto** |
| C5 | La proyección **arrastra déficits** (sin piso en 0) |
| C6 | En la barra inferior móvil, **"Plan" reemplaza a "Buscar"** |

---

## 1. La regla "fecha → quincena" (decisión C1, la más importante)

La auditoría (H5, corregido) confirmó que **en esta app una quincena va desde que llega su salario hasta el siguiente salario** (v2.1.0). El salario de Q1 se paga el 15 y el de Q2 el 30, o el hábil anterior (`payDate`).

El plan dice que la fecha programada "define en qué quincena cae" y pone como criterio "un pago con fecha 20 aparece en la Q2 de ese mes". Esa es la regla de **calendario**, y contradice la del Panel:

| Fecha del pago | Regla A — calendario (texto del plan) | Regla B — salario (como funciona el Panel) |
|---|---|---|
| 5 dic | Dic Q1 | **Nov Q2**: se paga con el salario del 30 nov |
| 15 dic | Dic Q1 | Dic Q1 |
| 20 dic | **Dic Q2** | **Dic Q1**: el salario de Q2 llega el 30 |
| 30 dic | Dic Q2 | Dic Q2 |
| 10 ene 2027 | Ene Q1 2027 | Dic Q2 2026 |

**Recomendación: regla B.**
- Con la A, un pago del 20 se planearía contra un salario que llega el 30, es decir, *después* de pagarlo, y el flujo de caja mentiría.
- Con la A, el gasto real creado al marcar "Pagado" caería en una quincena distinta a la que muestra el Panel.

Con la regla B, el criterio de la Fase 2 queda así: *"un pago con fecha 20 aparece en la Q1 de ese mes; uno con fecha 5, en la Q2 del mes anterior"*.

Definición exacta (función pura, §3):

```
perDePago(fecha):
  c = quincena calendario de la fecha (1–15 → Q1, 16–fin → Q2)
  si fecha < payDate(c)  → prevQ(c)
  si no                  → c
```

Para el **gasto real** al marcar "Pagado" se aplica además lo que hace el Panel hoy: si esa quincena todavía no tiene salario registrado, va a la anterior con salario, igual que `getActivePeriodFromDB`. Así nunca aparece un gasto en una quincena "futura" que el Panel aún no abrió.

---

## 2. Fase 0 — Base sólida (sin cambiar el formato de los datos)

| # | Cambio | Resuelve |
|---|---|---|
| 0.1 | `modificarPeriodo(per, fn)`: lee el documento **fresco** dentro de `runTransaction`, aplica `fn(d)` y escribe. Actualiza el caché **solo después** de confirmar. Lanza error si falla. Todos los escritores pasan por aquí: gastos, edición, deshacer, ingreso, extras, cierre, favoritos, préstamos, sobrantes y limpieza | H1, H3 |
| 0.2 | `getPeriodo` marca con `_falla` (no enumerable) el objeto vacío que devuelve ante un error. `modificarPeriodo` se niega a operar si la lectura falló | H2 |
| 0.3 | Vaciar el caché de quincenas al volver a la app (`visibilitychange` → visible tras más de 60 s): otro dispositivo pudo haber escrito | H1 |
| 0.4 | `checkRateLimit` se evalúa antes de mutar. Si se supera, no se aplica nada | H3 |
| 0.5 | `crearGasto(per, datos, tx?)` y `eliminarGasto(per, id, tx?)` como única vía para crear y borrar gastos. `_addItem`, `_useFav`, `registrarPago` y `abonarCapital` las usan. `registrarPago` hace préstamo + gasto en **una** transacción | H10, requisito "misma función" |
| 0.6 | `hoyLocal()` reemplaza los 11 `toISOString().split('T')[0]`. Si se está viendo otra quincena, el formulario de gasto propone una fecha **dentro** de ella | H6, H5 |
| 0.7 | Festivos por año (`festivosCO(año)`: Pascua + Ley Emiliani). `payDate` los usa | H7 |
| 0.8 | Texto sin doble escape: se guarda el texto plano (recortado, máx. 200) y solo se escapa al pintar. Migración única que des-escapa las 5 entidades en los datos existentes. Guarda en localStorage que ya corrió | H8 |
| 0.9 | `askInput` usa `evalMoney` | H11 |
| 0.10 | Funciones puras a `js/quincenas.js` (módulo ES), con pruebas `node --test` en `tests/` | H18, H19 |
| 0.11 | `firestore.rules` + `firebase.json` versionados (mismas reglas de `SECURITY.md`). Desplegarlas lo haces tú con `firebase deploy --only firestore:rules`, o se comprueba en la consola que coinciden | H15 |

**Cuidado con 0.1:** las transacciones de Firestore reintentan la función si hubo conflicto, así que `fn` no debe tener efectos secundarios fuera del documento. La propagación de sobrantes (`propagarSobrante`) se ejecuta **después** de la transacción, como ya ocurre con `savePeriodo`.

---

## 3. Funciones puras de quincena (`js/quincenas.js`)

Trabajan con strings `YYYY-MM-DD` partidos a mano (sin `new Date(string)`), así que no dependen de la zona horaria.

```js
export const perKey   = ({y,m,q}) => `${y}_${m}_${q}`          // ya existe
export const perDeKey = k => ({y,m,q})                          // ya existe
export const nextQ / prevQ                                      // ya existen
export function cmpPer(a,b)            // -1 | 0 | 1
export function ultimoDia(y,m)         // 28..31
export function rangoCal({y,m,q})      // {desde:'2026-12-16', hasta:'2026-12-31'}
export function festivosCO(y)          // Set de 'MM-DD'
export function payDate({y,m,q})       // 'YYYY-MM-DD' (hábil, con festivos)
export function perCalendario(fecha)   // regla A
export function perDePago(fecha)       // regla B (§1)
export function hoyLocal(d=new Date()) // 'YYYY-MM-DD' local
export function mesDePer({y,m})        // agrupación mensual: `${y}_${m}`
export function quincenasEntre(a,b)    // lista inclusiva para las filas de la tabla
```

### Casos de prueba de borde (deben pasar en la Fase 1)

| Caso | Esperado |
|---|---|
| `festivosCO(2026)` | 01-01, 01-12, 03-23, 04-02, 04-03, 05-01, 05-18, 06-08, 06-15, 06-29, 07-20, 08-07, 08-17, 10-12, 11-02, 11-16, 12-08, 12-25 |
| `payDate(2026 Jun Q1)` (15 jun es festivo lunes) | `2026-06-12` |
| `payDate(2026 Ago Q1)` (15 ago es sábado) | `2026-08-14` |
| `payDate(2026 Dic Q2)` (mes de 31 días → 30) | `2026-12-30` |
| `payDate(2027 Feb Q2)` (28 feb es domingo) | `2027-02-26` |
| `payDate(2028 Feb Q2)` (bisiesto, 29 es martes) | `2028-02-29` |
| `perDePago('2026-12-05')` | `2026_10_2` (Nov Q2) |
| `perDePago('2026-12-20')` | `2026_11_1` (Dic Q1) |
| `perDePago('2026-12-31')` | `2026_11_2` |
| `perDePago('2027-01-10')` | `2026_11_2` (cambio de año hacia atrás) |
| `perDePago('2026-06-11')` / `('2026-06-12')` | May Q2 / Jun Q1 (salario adelantado por festivo) |
| `perDePago('2027-02-25')` / `('2027-02-26')` | Feb Q1 / Feb Q2 |
| `perDePago('2028-02-29')` | `2028_1_2` |
| `rangoCal(2026 Abr Q2)` | 16 → 30 |
| `nextQ(2026 Dic Q2)` / `prevQ(2027 Ene Q1)` | `2027_0_1` / `2026_11_2` |
| `hoyLocal(2026-11-15 20:00 Bogotá)` | `'2026-11-15'` (no el 16) |
| Regresión: `payDate` de todas las quincenas de 2026 vs. la versión actual | Solo cambian las que caen en un festivo mal registrado |

---

## 4. Modelo de datos

Todo bajo `usuarios/{uid}/…`, cubierto por la regla existente.

```
config/conceptos            (un documento, como categorías)
  lista: [{ id, nombre, orden, cat, tipo:'pago'|'presupuesto', activo }]

pagosProgramados/{id}       (un documento por pago; id de Firestore)
  fecha:        'YYYY-MM-DD'      obligatoria (fecha programada)
  per:          '2026_11_1'       derivado de fecha con perDePago; se guarda para agrupar sin recalcular
  conceptoId:   string
  cat:          string            nombre de la categoría (igual que los gastos)
  monto:        number            programado
  nota:         string?           texto plano; aparece en "Qué hacer"
  estado:       'pendiente'|'pagado'
  montoReal, fechaReal, perReal, gastoId     (solo si pagado)
  serieId:      string?           si se creó repitiendo (C2)
  creado, actualizado: serverTimestamp

ingresosPlan/{id}           (ingreso PROYECTADO; ver §5.1)
  fecha, per, desc, monto

periodos/{per}.items[]      (sin cambios de esquema)
  + pagoProgramadoId?: string     campo opcional nuevo
```

- **Por qué un documento por pago** y no una lista: cada "Pagado" es una transacción sobre *un* pago. Con una lista, dos dispositivos marcando pagos distintos chocarían, que es justo el problema H1.
- **Carga:** `getDocs(collection(pagosProgramados))` una vez al abrir el módulo; se filtra en el cliente como el resto de la app. Son pocos cientos de documentos y no necesitan índices.
- `per` se recalcula siempre que cambia `fecha`.

---

## 5. Cifras de la tabla

### 5.1 Ingreso total (D2 + ajuste necesario)

D2 dice: el ingreso sale del Panel. Pero **las quincenas futuras no tienen ingreso en el Panel**: el salario se registra cuando llega, y registrarlo por adelantado **cierra la quincena anterior** (`_setIncome`, auditoría §4). La tabla de flujo de caja planea meses hacia adelante, así que necesita un ingreso proyectado:

```
si la quincena tiene salario registrado (income > 0):
    Ingreso total = income + Σ extraIncome                    ← REAL, igual al Panel
si no:
    Ingreso total = Σ extraIncome + Σ ingresosPlan(per)       ← PROYECTADO (en cursiva)
```

Los ingresos proyectados de una quincena **dejan de contar** en cuanto llega el salario real. Siempre hay una sola fuente por quincena, y la real gana. "+ Ingreso" en el módulo:
- Quincena actual o pasada → agrega un **ingreso adicional real** (`extraIncome`), con la misma función del Panel.
- Quincena futura → crea un `ingresosPlan`.

### 5.2 Celdas de concepto

- Celda `(per, concepto)` = Σ de los pagos de ese concepto en esa quincena. Cada pago aporta `montoReal` si está pagado y `monto` si no.
- **Estado visual de la celda:**
  - Todos pagados → ✓ verde.
  - Algún pendiente con `fecha < hoy` → borde y fondo rojo tenue ("vencido").
  - Mezcla → `2/3` pequeño.
  - Si el gasto real cayó en otra quincena (`perReal ≠ per`, por ejemplo se pagó tarde) → indicador "pagado en Dic Q1" en el detalle.
- **Concepto `tipo:'presupuesto'`** (C4, por ejemplo "Gastos de vida"): no tiene casilla "Pagado".
  - En quincenas con salario, la celda muestra el **gasto real no programado** (gastos sin `pagoProgramadoId`) frente al presupuesto: `1.240.000 / 1.500.000`.
  - En las futuras muestra el presupuesto.
  - Así la columna del Excel "Gastos de vida" cuadra con los gastos del día a día **sin duplicarlos**.

### 5.3 Saldos (D3)

- **Saldo disponible:**
  - Quincena con salario: **exactamente el saldo del Panel**, `income + transferIn + extra − Σ items + nivelación`. Incluye los gastos manuales y los creados con "Pagado".
  - Quincena futura: `—`.
- **Saldo proyectado** (¿alcanza el plan?), en orden cronológico:
  ```
  con salario:  proy = disponible − pendientes − max(0, presupuesto − gastoRealNoProgramado)
  futura:       proy = arrastre + ingresoProyectado − pendientes − presupuesto
  arrastre     = proy de la quincena anterior
  ```
  donde `pendientes` es la suma de los pagos no pagados de esa quincena (incluidos los vencidos).
- **C5:** el sobrante real tiene piso en 0 (un déficit no pasa a la siguiente). En la **proyección** se propone arrastrar también los negativos, para que un plan que no alcanza se vea en rojo hasta que se corrija. Si se aplica el piso en 0, un hueco en marzo desaparecería en abril.

### 5.4 "Qué hacer este período"

- Pagos **pendientes** de la quincena, ordenados por fecha, en formato `nota || concepto: monto`, unidos con ` · `.
- Ejemplo: `Abonar a la 2095: 885.900 · Ahorrar en el fondo: 201.814`.
- Los vencidos llevan ⚠. Si todo está pagado, se muestra "✓ Todo pagado".
- En el celular se corta a 2 líneas; al tocar la fila se ve completo.

### 5.5 Fila de totales

- Suma de cada columna numérica sobre las filas visibles: ingreso, cada concepto y total pagos.
- Para los saldos **no se suman**: se muestra el saldo de la **última** fila del rango, con la etiqueta "al cierre".
- "Qué hacer" de la fila de totales: `N pagos pendientes · $X`.

### 5.6 Vista mensual

- Se agrupan Q1 y Q2 por `mesDePer`. Ingresos, conceptos y total pagos se suman.
- "Qué hacer" se concatena.
- Los saldos son los de Q2. Coincide con la regla de v2.4.0: el saldo del mes es lo que pasa al mes siguiente.

### 5.7 Pureza

Toda la tabla se arma con una función pura, testeable en Node sin Firebase:

```js
construirTabla({ periodos, pagos, ingresosPlan, conceptos, nivelaciones, hoy, desde, hasta, agrupar })
  → { columnas, filas:[{per, queHacer, ingreso, ingresoEsProyectado, celdas:{[conceptoId]:{monto,estado,pagos}},
                        totalPagos, disponible, proyectado}], totales }
```

Vive en `js/planeacion-core.js`. La UI (`js/planeacion.js`) solo pinta y maneja eventos.

---

## 6. Interacción

- **Barra superior del módulo:** rango (año, como el Panel) · `Quincena | Mes` · `+ Pago programado` · `+ Ingreso` · `Conceptos`.
- **Tocar una celda:** se abre un diálogo con la lista de los pagos de esa celda. Cada uno muestra fecha, nota, monto, casilla **Pagado**, ✎ editar y 🗑 eliminar. Editar y eliminar solo están activos mientras está pendiente; para cambiar uno pagado, primero se desmarca.
- **Tocar la columna Período o "Qué hacer":** lleva al Panel de esa quincena (`_jumpToPeriod`, que ya existe).
- **Formulario de pago:** fecha (obligatoria; muestra en vivo "Cae en: Dic Q1"), concepto (selector + "Nuevo concepto…"), categoría (preseleccionada con la del concepto), monto (`onMoneyInput`, admite sumas) y nota.
  - Con C2: "Repetir: no / cada quincena / cada mes × N".
- **Conceptos:** lista con nombre, categoría por defecto, tipo (pago o presupuesto), activo y orden (flechas ↑↓).
  - No se puede borrar un concepto con pagos; se desactiva.
- **Eventos:** delegación con `data-accion` / `data-id` sobre el contenedor de la tabla. **No** hay `onclick` con texto del usuario (H9, H13). Todo texto pasa por `esc()`.

---

## 7. Flujo "Pagado"

### Marcar

1. Diálogo prellenado: monto real = programado; fecha real = `hoyLocal()` si el pago vence hoy o antes, y la fecha programada si es futura. Ambos editables. No se permite una fecha real futura.
2. Muestra "El gasto se registrará en **Nov Q2**": `perDePago(fechaReal)`, más el ajuste de la quincena sin salario (§1).
3. Confirmar → **una** `runTransaction`:
   - Leer `pagosProgramados/{id}`. Si ya está `pagado`, abortar: otro dispositivo se adelantó.
   - Leer `periodos/{perReal}`, fresco.
   - Escribir `periodos/{perReal}` con `items + [gasto]`, donde gasto = `{id, desc: concepto + (nota? ' · '+nota), amount, cat, date: fechaReal, ref:'', pagoProgramadoId}`. Se usa la **misma** construcción de `crearGasto(per, datos, tx)` de la Fase 0.
   - Actualizar el pago: `estado:'pagado', montoReal, fechaReal, perReal, gastoId`.
4. Después de confirmar: actualizar el caché, ejecutar `propagarSobrante(perReal)`, volver a pintar la tabla y el saldo lateral, y mostrar el toast "Pagado · Nov Q2" con **Deshacer**, que ejecuta el desmarcado.

### Desmarcar

1. `askConfirm` → `runTransaction`: leer el pago y la quincena, quitar el ítem con `id === gastoId`, y volver el pago a `pendiente` limpiando los campos reales.
2. **Si el gasto ya no existe** (lo borraron desde el Panel), el pago igual vuelve a pendiente. No queda nada colgando.

### Coherencia con el Panel

- **Borrar desde el Panel un gasto con `pagoProgramadoId`:** `_delItem` usa `eliminarGasto`, que, si el gasto tiene `pagoProgramadoId`, vuelve el pago a `pendiente` en la **misma** transacción. Así nunca hay un pago "pagado" sin gasto.
- **Editar desde el Panel el monto o la fecha de ese gasto:** se actualizan `montoReal` y `fechaReal` del pago en la misma transacción.

### Errores

- Sin conexión o la transacción falla → toast "No se pudo registrar el pago. Revisa tu conexión." y **nada** cambia (D4).
- Límite de escrituras → mismo mensaje, también sin cambios.

---

## 8. Reglas de Firestore e índices

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /usuarios/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /{document=**} { allow read, write: if false; }
  }
}
```

- Son las mismas reglas de `SECURITY.md`. Ya cubren `pagosProgramados`, `ingresosPlan` y `config/conceptos`.
- Validar el esquema en las reglas (tipos y estados) es opcional; se puede sumar después.
- **Índices:** ninguno (no hay consultas con `where` ni `orderBy`).
- **Prueba:** Rules Playground. Un uid A no puede leer `usuarios/B/pagosProgramados/x`.

---

## 9. Wireframes

### Escritorio (vista quincenal)

```
┌ Planeación 2027 ──────────────── [Quincena|Mes]  [+ Pago] [+ Ingreso] [Conceptos] ┐
│ Período ║ Qué hacer este período         │ Ingreso   │ G. vida   │ Cuota 5942│ Fondo emerg.│ Total pagos│ Disponible │ Proyectado │
│═════════╬═══════════════════════════════│═══════════│═══════════│═══════════│═════════════│════════════│════════════│════════════│
│ Ene Q1  ║ ✓ Todo pagado                  │ 5.000.000 │ 1.4/1.5 M │ ✓ 850.000 │ ✓ 200.000   │ 2.450.000  │ 2.550.000  │ 2.550.000  │
│ Ene Q2  ║ ⚠ Abonar a la 2095: 885.900 ·… │ 5.000.000 │ 1.500.000 │   850.000 │ ▲ 201.814   │ 3.437.714  │ 4.100.000  │ 1.562.286  │
│ Feb Q1  ║ Cuota 5942: 850.000 · …        │ 5.000.000*│ 1.500.000 │   850.000 │   200.000   │ 2.550.000  │     —      │ 4.012.286  │
│ …       ║                                │           │           │           │             │            │            │            │
│═════════╬═══════════════════════════════│═══════════│═══════════│═══════════│═════════════│════════════│════════════│════════════│
│ Total   ║ 14 pendientes · 9.870.000      │ 120.0 M   │  36.0 M   │  20.4 M   │   4.8 M     │  61.2 M    │ al cierre  │ al cierre  │
└─────────┴────────────────────────────────┴───────────┴───────────┴───────────┴─────────────┴────────────┴────────────┴────────────┘
  ║ = columna fija   ✓ pagado   ⚠/▲ vencido sin pagar   * ingreso proyectado (cursiva)
```

### Celular (375 px)

```
┌───────────────────────────────┐
│ Planeación 2027   [Q|M]  [+]  │   [+] abre: Pago programado / Ingreso
├────────┬──────────────────────┤
│Período ║ Ingreso   G.vida  Cuo│ → scroll horizontal; "Período" fijo
│Ene Q1 ✓║ 5.000.000 1.4/1.5M ✓8│
│Ene Q2 ⚠║ 5.000.000 1.500.000 8│
│  Abonar a la 2095: 885.900 ·… │ ← "Qué hacer" como subfila de 2 líneas
│Feb Q1  ║ 5.000.000*1.500.000 8│
├────────┴──────────────────────┤
│Total   ║ 120.0 M  36.0 M  20.4│
└───────────────────────────────┘
```

En el celular, "Qué hacer" no es una columna, porque obligaría a hacer scroll largo: es una subfila debajo de cada período. Los saldos van al final, con el scroll.

### Diálogos

```
┌ Ene Q2 · Fondo de emergencia ─────────┐   ┌ Registrar pago ───────────────────┐
│ ☐ 20 ene  Ahorrar en el fondo         │   │ Fondo de emergencia · Ene Q2      │
│           201.814        ✎  🗑        │   │ Monto real   [ 201.814        ]   │
│ ☑ 25 ene  Extra                       │   │ Fecha real   [ 2027-01-22 ]       │
│           50.000  pagado 24 ene       │   │ Se registrará en: Ene Q1          │
│ [+ Pago en esta celda]   [Cerrar]     │   │ Categoría: Ahorro                 │
└───────────────────────────────────────┘   │       [Cancelar] [Registrar pago] │
                                            └───────────────────────────────────┘
```

Se reutilizan `.dialog`, `.field`, `.input`, `.btn`, `askConfirm` y `toast`.

---

## 10. Plan de pruebas

1. **Unitarias** (`node --test tests/`, sin dependencias): todos los casos del §3, más `construirTabla` con un caso de 3 quincenas:
   - Ene Q1 con salario y 2 pagos (uno pagado).
   - Ene Q2 con salario, un pago vencido y gastos manuales.
   - Feb Q1 futura con ingreso proyectado y presupuesto.
   - Se verifican: celdas, total pagos, disponible = saldo del Panel, proyectado con arrastre (incluido un negativo, C5), y totales.
2. **Copia de prueba** (`tools/harness.mjs`, versionada sin datos reales): Firestore en memoria con soporte de `runTransaction`. Recorridos manuales:
   - Crear un pago con fecha 20 → aparece en la Q1 de ese mes (regla B).
   - Marcar pagado → el gasto aparece en la lista del Panel, en la búsqueda y en el CSV, y el saldo baja.
   - Desmarcar → el gasto desaparece y el saldo vuelve.
   - Borrar ese gasto desde el Panel → el pago vuelve a pendiente.
   - Simular un fallo de escritura → nada cambia.
   - Celular a 375 px sin scroll de página, con la columna fija.
3. **Regresión de totales:** antes y después de cada fase, volcar `{per, ingreso, gastos, saldo}` de 2026 desde la copia de prueba y comparar. Solo pueden cambiar los efectos esperados de H6, H7 y H8.
4. **Datos reales:** al final de cada fase, desplegar en un **preview de Vercel** de la rama y revisar tu cuenta.
   - El login de Google en el preview requiere agregar su dominio en *Firebase → Authentication → Authorized domains*. Si no, se prueba en producción tras tu aprobación.

---

## 11. Fases y estimación

Rama `feature/planeacion-quincenal`, un commit por fase. No se toca `main` hasta que apruebes la publicación.

| Fase | Contenido | Criterio de aceptación | Estimación |
|---|---|---|---|
| 0 | §2 completo (robustez de guardado, `crearGasto`, fechas locales, festivos, escape, reglas versionadas) | Pruebas de §3 en verde. Regresión de totales sin cambios inesperados. Escribir desde dos pestañas no pierde gastos | 1,5–2 días |
| 1 | `js/quincenas.js` completo + modelo + `config/conceptos` | Pruebas de borde en verde | 0,5 día |
| 2 | Formularios de ingreso proyectado/real, conceptos y pagos programados (crear, editar, eliminar) | Un pago con fecha 20 aparece en la Q1 de ese mes (regla B); uno con fecha 5, en la Q2 del anterior | 1 día |
| 3 | `construirTabla` + panel, columna fija, vista mensual y totales | Las sumas cuadran con lo ingresado; disponible = saldo del Panel; se ve bien a 375 px | 1,5 días |
| 4 | "Pagado" (marcar, desmarcar, deshacer), vínculo con el Panel (borrar o editar el gasto) | Marcar crea el gasto visible en la lista y baja el disponible; desmarcar lo revierte; nunca hay huérfanos | 1 día |
| 5 | Proyectado, arrastre, vencidos | Caso de 3 quincenas correcto | 0,5 día |
| 6 | (C2) Repetición en serie. Recordatorios: **después**, no en esta entrega | Según C2 | 0,5 día |

Cada fase cierra con:
- Versión nueva del SW, con `js/*.js` agregados a `ASSETS`.
- Entrada en el changelog.
- Actualización de `README` y `CHANGELOG.md` en la última fase.

---

## 12. Confirmaciones pendientes (responder antes de la Fase 0)

1. **C1 — Regla fecha → quincena:** ¿**B, salario** (recomendada; coincide con el Panel) o A, calendario (texto literal del plan)?
2. **C2 — Pagos repetidos:** ¿incluir "repetir cada quincena o cada mes × N" (por ejemplo, una cuota por 12 meses)? Recomendado: sí. Cada repetición queda como un pago independiente con `serieId`, y se puede editar uno o "este y los siguientes".
3. **C3 — Vista por defecto:** ¿quincena (recomendado, igual a la hoja) o mes?
4. **C4 — "Gastos de vida":** ¿se implementa como concepto de tipo *presupuesto* (§5.2), que compara contra los gastos manuales en vez de crear un gasto al pagar? Recomendado: sí. Si no, un "Gastos de vida" programado y marcado como pagado se sumaría **además** de tus gastos del día a día.
5. **C5 — Déficit en la proyección:** ¿el saldo proyectado arrastra negativos (recomendado, para que se vea que el plan no alcanza) o les pone piso en 0 como el sobrante real?
6. **C6 — Barra inferior móvil:** se propone **reemplazar "Buscar" por "Plan"**: la búsqueda sigue en el botón "Buscar" de la barra superior. ¿De acuerdo, o prefieres 6 botones?

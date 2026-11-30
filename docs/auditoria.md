# Auditoría de Gastos GQ — Etapa 1

**Versión auditada:** v2.4.1 (commit `0529d63`, rama `main`)
**Fecha:** 2026-11-30
**Alcance:** solo lectura. No se modificó ningún archivo de la app; este documento es el único entregable.
**Objetivo:** preparar la integración del módulo de *Planeación quincenal* (pagos programados + tabla de flujo de caja).

---

## 1. Resumen ejecutivo

1. La app es **un único archivo** `index.html` (3.179 líneas, ~180 KB) con HTML, CSS y un `<script type="module">` de JS plano. No hay build, ni dependencias npm, ni pruebas.
2. **Los gastos no son una colección**: son un arreglo `items[]` dentro del documento de cada quincena (`usuarios/{uid}/periodos/{año}_{mes0}_{q}`). Esto cambia el diseño del "Pagado → crear gasto" que propone el plan.
3. **No existe bloqueo biométrico WebAuthn.** El plan lo da por hecho; en el código no hay ni una línea de WebAuthn.
4. **Hay dos riesgos altos de pérdida de datos** que el módulo empeoraría:
   - Cada guardado reescribe la quincena **entera** desde un caché que nunca se refresca durante la sesión.
   - Si falla una lectura, la app trabaja sobre una quincena **vacía** y puede sobrescribir la real.
5. **La app no funciona sin conexión.** No hay persistencia offline de Firestore, y el service worker excluye el SDK de Firebase (gstatic) de la caché.
6. **No existe una función reutilizable para crear gastos.** `_addItem` lee directamente del formulario. El módulo de Préstamos repite la lógica con su propia variante, y no es atómica.
7. **Fechas:**
   - 11 sitios usan `toISOString()`, que da la fecha **UTC**. Después de las 7 p. m. en Bogotá queda registrado el día siguiente.
   - La lista de festivos es la de **2025** fija, así que las fechas de pago de 2026 en adelante son incorrectas en algunos meses.
8. **XSS está razonablemente contenido**: se usa `esc()` en el render. Pero hay doble escape: `sanitize` al guardar + `esc` al pintar muestra literalmente `&amp;`.
9. Hay piezas buenas para reutilizar: `askConfirm`, `toast` con deshacer, `fmtPlain`, `evalMoney`/`onMoneyInput`, `.table`, `.dialog`, `secCollapsible`, categorías y el ruteo `sbNav`/`PANELS`.
10. **Recomendación:** antes del módulo, una **Fase 0** que corrija H1, H2, H3 y H6 y extraiga `crearGasto()`/`eliminarGasto()`. Sin eso, "Pagado" no puede garantizar la atomicidad que exige el plan.

---

## 2. Reconocimiento (1.1)

### 2.1 Árbol de archivos versionados

| Archivo | Líneas / tamaño | Papel |
|---|---|---|
| `index.html` | 3.179 / 180 KB | **Toda la app** (HTML + CSS + JS módulo) |
| `sw.js` | 47 | Service worker |
| `manifest.json` | 43 | Manifest PWA |
| `vercel.json` | 21 | Headers de seguridad + CSP |
| `app/index.html` | 1.294 | Prototipo React antiguo. **Se sirve en producción** en `/app` (HTTP 200) |
| `assets/` | — | Íconos 192/512/maskable y logos |
| `README.md`, `GUIA_USO.md`, `SECURITY.md`, `CHANGELOG.md`, `LICENSE` | — | Documentación (desactualizada, ver H17) |
| `files.zip` | 6 KB | Copia de los mismos .md de abril. Sobra |

`.gitignore` excluye `.vercel` y `.env*`. **No hay secretos versionados.** La `apiKey` de Firebase en `index.html:820` es un identificador público por diseño de Firebase, no un secreto (ver H16).

### 2.2 Cómo se sirve

- Vercel, despliegue por integración de Git (`git push origin main` publica en ~30 s).
- `vercel.json`: `cleanUrls`, `trailingSlash:false` y headers (HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy y una CSP con `'unsafe-inline'` en `script-src`, `vercel.json:14`).
- No hay `rewrites`. `/` sirve `index.html` y `/app` sirve el prototipo.

### 2.3 Build y dependencias

- Sin build ni `package.json`. Todo por CDN:
  - Firebase **10.12.0** (app, auth, firestore) desde `www.gstatic.com` (`index.html:805-808`).
  - Phosphor Icons 2.1.1 desde unpkg.
  - Inter desde Google Fonts.
- No hay scripts, linter ni pruebas.

### 2.4 Organización del código (post v2.0)

Un solo módulo ES con estado global en variables `let` de nivel superior:

| Bloque | Líneas aprox. | Contenido |
|---|---|---|
| CSS (sistema "Nocturne") | 25–500 | Tokens `:root`, componentes `.btn/.input/.seg/.tag/.table/.dialog`, layout, animaciones |
| HTML de paneles | 500–815 | Sidebar (7 ítems), barra inferior móvil (5 ítems), 7 paneles, modales de edición/confirmación/notas |
| Firebase + seguridad | 805–868 | Init, `startSessionTimer` (8 h), `sanitize`, `esc`, `escJs`, `checkRateLimit` |
| Constantes | 869–1020 | `MN`, `CATS_DEFAULT`, paleta, `FEST`, `CHANGELOG` |
| Estado global | 1021–1050 | `CY`, `CP`, `ACTIVE`, `cache`, `viewMode`, filtros, `_lastUndo`, listas de config |
| Capa de datos | 1050–1195 | `getPeriodo`/`savePeriodo`/`escribirPeriodo`, sobrantes, nivelación, `loadYear`, préstamos |
| Formato y fechas | 1199–1243 | `fmtPlain`, `evalMoney`, `payDate`, festivos |
| Auth e inicio | 1251–1340 | Login Google, `onAuthStateChanged`, `initApp` |
| Quincenas | 1342–1386 | `getActivePeriod`, `prevQ`, `nextQof`, `getActivePeriodFromDB`, `prevBalance` |
| Ruteo | 1412–1495 | `PANELS`, `sbNav`, `setViewTab`, `setMonth`, `setQ`, `renderPanel` |
| Render del Panel | 1496–2048 | `buildPanel`, `renderMain`, `renderMonthly`, tabla de movimientos |
| CRUD | 2049–2245 | Modal de edición, ingreso, extras, gastos, deshacer, favoritos |
| Otros módulos | 2246–2975 | Resumen anual, Préstamos, Estimación, Buscar, Categorías, Configuración, CSV |
| UI compartida | 2977–3045 | `toast`, `askConfirm`, `askInput`, notas de versión |
| PWA | 3046–3179 | Instalación, registro del SW |

**Patrón de render:** cada vista arma un string HTML con template literals y lo asigna con `innerHTML`. Los eventos van en atributos `onclick="fn(...)"`, y por eso todo handler se cuelga de `window.*`.

---

## 3. Datos y Firebase (1.2)

### 3.1 Estructura real

```
usuarios/{uid}/
  periodos/{año}_{mes0}_{q}        ← mes0 = 0..11, q = 1|2   (ej. 2026_10_2 = Nov Q2)
     income: number                  ingreso base (sin fecha)
     extraIncome: [{id, desc, amount, date}]
     items: [{id, ref, desc, amount, cat, date, note?}]    ← LOS GASTOS
     transferIn: number              sobrante recibido de la quincena anterior
     transferLabel: string
     closed: boolean
     updatedAt: serverTimestamp
  config/categorias   {lista:[{nombre, activa, color?}]}
  config/ajuste       {lista:[{id, monto, nota, fecha, per}]}   (nivelaciones; per desde v2.4.1)
  config/favoritos    {lista:[{id, desc, amount, cat}]}
  config/presupuestos {limites:{[cat]: number}}
  config/prestamos    {lista:[...préstamos con pagos[]]}
```

- **Gasto:**
  - `id` es `Date.now()` (número).
  - `date` es un string `"YYYY-MM-DD"` sin hora, editable y libre.
  - `cat` es el **nombre** de la categoría, no un id. Si se renombra o borra una categoría, los gastos conservan el texto viejo.
  - `amount` es un entero en pesos.
- **El período de un gasto lo define el documento donde está guardado, no su `date`.** Los dos pueden no coincidir (ver H5).
- **Segmentación:** por `uid` en la ruta y por quincena en el id del documento. No hay `where()` ni `orderBy()` en ningún lado: todo se filtra y agrega en el cliente, después de leer los 24 documentos del año (`loadYear`, `index.html:1187`).

### 3.2 Reglas de seguridad

- `SECURITY.md` documenta reglas correctas (`request.auth.uid == userId` sobre `usuarios/{userId}/{document=**}` y denegación por defecto).
- **Pero no hay `firestore.rules` ni `firebase.json` en el repositorio.** No se puede verificar desde aquí qué reglas están desplegadas (ver H15 y la pregunta abierta P5).

### 3.3 Lecturas, listeners, índices y offline

- **Solo consultas puntuales** (`getDoc`). No hay `onSnapshot`, así que no hay listeners sin cancelar.
- La contracara: **ningún dato se refresca durante la sesión** (ver H1).
- No se usan índices compuestos y no hacen falta.
- **Sin persistencia offline:** no se llama a `enableIndexedDbPersistence` ni a `initializeFirestore({localCache})`.
- **Batch/transacciones:** un solo `writeBatch`, en `cleanAll` (`index.html:2915`), para borrar todo. **No hay ninguna transacción.**

---

## 4. Lógica de quincenas y fechas (1.3)

| Función | Línea | Qué hace |
|---|---|---|
| `getActivePeriod()` | 1342 | Fecha local del dispositivo → `{y, m, q: día<=15?1:2}` |
| `getActivePeriodFromDB()` | 1357 | La quincena "activa" solo avanza cuando la nueva tiene ingreso registrado. Si no, se queda en la anterior |
| `prevQ` / `nextQof` | 1349 / 1351 | Anterior y siguiente, con cambio de año correcto |
| `payDate(y,m,q)` | 1237 | Día 15, o el 30 (31→30, febrero → último día), corrido al hábil anterior si cae en fin de semana o festivo |
| `prevBalance` | 1379 | Saldo de cierre de la quincena anterior, con piso en 0 |
| `sincronizarSobrante` / `propagarSobrante` | 1156 / 1166 | (v2.4.0) Mantienen `transferIn === prevBalance` en cadena |

- **Zona horaria:** no se maneja explícitamente.
  - `getActivePeriod` usa la hora local del dispositivo, lo cual es correcto si el teléfono está en Colombia (UTC−5, sin horario de verano).
  - Pero **11 sitios** construyen la fecha de hoy con `new Date().toISOString().split('T')[0]`, que es **UTC** (ver H6).
- **Fechas guardadas:** strings `YYYY-MM-DD`, sin `Timestamp`.
  - `_addItem` en la vista mensual deduce la quincena con `new Date(date+'T12:00:00')`, que es un buen truco para evitar el desfase UTC.
  - En la vista quincenal ignora la fecha.
- **Bordes:**
  - Febrero y los meses de 30/31 días están bien resueltos para `payDate`.
  - El cambio de año funciona en `prevQ`/`nextQof`.
  - `MIN_YEAR = 2026` (`index.html:1021`).
- **Agrupación y totales:**
  - Por quincena, cada documento se suma tal cual.
  - Por mes, `renderMonthly` combina Q1 y Q2. Desde v2.4.0 solo cuenta como ingreso el `transferIn` de Q1.
  - Por año, `renderDash` y `renderYearBars` suman `income + extra` (sin sobrantes).
- **Convención del id:** `año_mes0_q`, con el mes **base 0**. El plan propone `AAAA-MM-Q1|Q2`, con el mes base 1 (ver P7).

---

## 5. Piezas reutilizables (1.4)

| Necesidad del módulo | Pieza existente | Dónde | Estado |
|---|---|---|---|
| Crear gasto | `_addItem` | `index.html:2164` | **No reutilizable**: lee el DOM, toma el período de `CP` y no de la fecha. Hay que extraer `crearGasto(datos)` |
| Eliminar gasto | `_delItem` | `index.html:2187` | Igual: depende de `CP`/`viewMode`. Extraer `eliminarGasto(per, id)` |
| Gasto creado desde otro módulo (precedente) | `registrarPago` (préstamos) | `index.html:2393` | Usa la quincena vista, no la fecha. Hace dos escrituras **no atómicas** (`savePeriodo` y luego `savePrest`). Es exactamente el patrón a evitar |
| Leer / guardar quincena | `getPeriodo` / `savePeriodo` | 1124 / 1143 | Funcionan, pero tienen H1/H2/H3. `savePeriodo` ya propaga sobrantes |
| Categorías | `CATS` (activas), `CATS_OBJ`, `getCatColor(cat)` | 881 / 898 | Reutilizable tal cual. Las categorías son strings |
| Modal de confirmación | `askConfirm(título, desc, botón, fn, destructivo)` | 3000 | Reutilizable. Usa `textContent`, así que es seguro |
| Diálogo con un campo de monto | `askInput(...)` | 3021 | Solo admite un campo. Para "monto real + fecha real" hace falta un modal nuevo (o generalizar este) |
| Modal de edición de gasto | `#edit-modal` + `openEditModal` / `saveEditModal` | 771 / 2050 | HTML estático propio. Sirve de plantilla visual |
| Deshacer | `_lastUndo` + `_undoLast` + `toast(msg, fnDeshacer)` | 1034 / 2201 / 2978 | Una sola ranura, por closure. Reutilizable para "desmarcar pagado" |
| Avisos | `toast(msg, undoFn?)` | 2978 | Reutilizable |
| Formato de moneda | `fmtPlain(n)` → `$ 5.000.000`, `fmtSigned`, `fmtMoneyVal`, `money(n)` | 1199–1231 | Cumple el formato del requisito (sin decimales, punto de miles) |
| Entrada de montos con sumas | `onMoneyInput(el)` + `parseMoneyInput(id)` / `evalMoney` | 1205–1230 | Reutilizable |
| Búsqueda / filtros | `applyItemFilters` (panel) y `runGlobalSearch` (historial) | 2000 / 2671 | Recorren `items[]`, así que un gasto creado por el módulo aparece solo, sin cambios |
| Navegación | `PANELS` + `sbNav(tab)` + `data-nav` en sidebar y barra inferior | 1412 / 1414 / 529 / 761 | Agregar un panel requiere tocar los 3 sitios. La barra inferior móvil ya tiene 5 botones (ver P8) |
| Secciones plegables | `secCollapsible(key, título, html, resumen)` | 1558 | Reutilizable |
| Tabla | Clase CSS `.table` (+ `.items-tbl` con versión de tarjetas en móvil) | CSS 140–160 / 470–490 | **No hay componente** de tabla, solo estilos. No hay primera columna fija (`position:sticky`) |
| Estado global | `CY`, `CP`, `ACTIVE`, `cache`, `viewMode` | 1022–1035 | El módulo debe leer `ACTIVE` y no mutar `CP` salvo para navegar |
| Sesión | `onAuthStateChanged` + `startSessionTimer` (cierre a las 8 h de inactividad) + `logout` (limpia `cache`) | 1270 / 835 / 1265 | Sin cambios necesarios |
| Escape de HTML | `esc()` (texto/atributo) y `escJs()` (dentro de `onclick='…'`) | 854 / 856 | Usar `esc` en todo texto del usuario (ver H9 sobre `escJs`) |

---

## 6. PWA y seguridad (1.5)

- **Service worker (`sw.js`):**
  - Estrategia *network-first*, con caché de respaldo para los GET del mismo origen y de unpkg.
  - Versionado con `CACHE_NAME = 'gastos-gq-vX.Y.Z'`. Se limpia en `activate` y usa `skipWaiting` + `clients.claim`.
  - La página recarga sola en `controllerchange`.
  - **Excluye** todo lo que contenga `firestore`, `googleapis`, `firebase` o `gstatic` (`sw.js:31-34`). Por eso el SDK de Firebase nunca queda en caché (ver H4).
- **Manifest:** correcto, con íconos de tamaño real, incluido el maskable. La instalación tiene una ayuda por plataforma (`renderInstallCard`, `showInstallHelp`).
- **Offline:** la aplicación **no arranca sin red**, porque la importación del módulo de Firebase falla.
- **WebAuthn:** **no existe** (ver H14 y P1). La única protección de sesión es Google Auth + el cierre por inactividad de 8 h.
- **XSS:**
  - El render escapa con `esc()` en todos los textos del usuario revisados: descripción, nota, categoría, persona, notas de nivelación.
  - `toast` y `askConfirm` usan `textContent`.
  - Hay un detalle con `escJs` dentro de atributos (H9) y la CSP permite `'unsafe-inline'` (H13).
  - Para el módulo: los nombres de concepto y las notas deben pasar por `esc()` al pintarse, y **no** por `sanitize()` al guardarse (H8).

---

## 7. Hallazgos

Severidad: **Alta** = puede perder o corromper datos, o bloquea un requisito del módulo. **Media** = resultado incorrecto o riesgo real acotado. **Baja** = higiene o UX.

### H1 · Alta · Guardado de la quincena entera desde un caché que nunca se refresca
- **Dónde:** `index.html:1026` (`cache={}`), `1124-1136` (`getPeriodo` devuelve el caché si existe), `1137-1142` (`setDoc` del documento completo).
- **Qué pasa:**
  - Cada quincena se lee una sola vez por sesión. Solo se vacía al cerrar sesión.
  - Cada guardado hace `setDoc` del objeto completo, sin `merge`.
  - Con la app abierta en dos dispositivos, el que guarda último **borra** lo que el otro agregó en esa quincena.
- **Impacto en el módulo:**
  - Marcar "Pagado" agrega un gasto al mismo documento. Si el celular y el PC están abiertos, el gasto o un gasto manual puede desaparecer.
  - Rompe el requisito "nunca un pago marcado sin gasto".
- **Corrección:**
  - Escribir los gastos con operaciones de campo: `updateDoc` con `arrayUnion` / `arrayRemove`, o leer y escribir dentro de `runTransaction`.
  - Como mínimo, releer el documento (`getDoc`) justo antes de modificarlo.

### H2 · Alta · Si falla una lectura, se trabaja sobre una quincena vacía que luego puede sobrescribir la real
- **Dónde:** `index.html:1135`. El `catch` devuelve `emptyP()` (sin cachearlo).
- **Qué pasa:**
  - Una lectura que falla por red intermitente devuelve una quincena vacía.
  - Si el usuario agrega un gasto en ese momento (`_addItem` → `push` → `savePeriodo`) y la escritura sí sale, el documento queda solo con ese gasto. Se perdieron ingreso, gastos y sobrante.
- **Impacto:** el mismo riesgo para cualquier escritura del módulo.
- **Corrección:**
  - Distinguir "no existe" (`emptyP` legítimo) de "error" (lanzar la excepción).
  - Bloquear toda escritura si la lectura previa falló.

### H3 · Media · Errores de guardado silenciados y límite de escrituras que descarta cambios ya mostrados
- **Dónde:** `index.html:1141` (`catch` solo pinta "Error al guardar") y `1144` (`checkRateLimit()` → `return`).
- **Qué pasa:**
  - El llamador ya mutó el objeto en caché, así que la UI muestra el cambio aunque no se guardó.
  - Con más de 30 escrituras por minuto, el guardado se descarta en silencio, salvo por un aviso.
- **Impacto en el módulo:**
  - Un "Pagado" podría verse aplicado sin estarlo.
  - Marcar varios pagos seguidos más la propagación de sobrantes consume cupo rápido.
- **Corrección:**
  - `savePeriodo` debe lanzar la excepción en caso de error, y el llamador revertir o avisar.
  - El límite debe validarse **antes** de mutar.

### H4 · Media (Alta para el requisito offline) · La app no funciona sin conexión
- **Dónde:**
  - `sw.js:31-34` excluye `gstatic`, de donde se importa el SDK.
  - Firestore se inicia sin caché persistente (`index.html:822-824`).
- **Impacto:** el checklist exige "funciona offline y sincroniza al volver sin duplicar". Hoy no es posible.
- **Corrección:**
  - Cachear los 3 módulos de Firebase en el SW.
  - Usar `initializeFirestore(app, {localCache: persistentLocalCache()})`.
  - Las operaciones atómicas offline deben ser `writeBatch`, no `runTransaction`: las transacciones **fallan sin red**.

### H5 · Baja (corregido en la Etapa 2) · La fecha del gasto y su quincena pueden no coincidir, y es por diseño
- **Dónde:**
  - `index.html:2175`: en la vista quincenal se usa `CP.q`, no la fecha.
  - `2083`: el modal de edición cambia la `date` sin mover el gasto.
  - `2233`: favoritos.
  - `2400`: préstamos.
- **Corrección de esta auditoría:** la primera versión lo marcó como bug de severidad media y proponía calcular la quincena desde la fecha. **Eso era un error.** Desde la v2.1.0, una quincena va *desde que se registra su salario hasta el siguiente salario* ("la app solo pasa a la siguiente quincena cuando se registra el ingreso del salario"). Un gasto del 5 de diciembre pertenece a Nov Q2 porque se paga con el salario del 30 de noviembre. Que la fecha y la quincena calendario no coincidan es lo esperado.
- **Lo que sí sobra:**
  - Si se cambia el mes y la quincena que se están viendo, el formulario propone la fecha de hoy aunque esa quincena sea otra (H6 lo agrava).
  - El "quincena desde fecha" de la vista mensual (`2175`) usa la regla de calendario, que no coincide con la de salario.
- **Impacto en el módulo:** la regla "fecha → quincena" del módulo debe ser la **de salario** y no la de calendario, o el Panel y la tabla no cuadrarían. Ver la decisión D6 en `diseno-planeacion.md`.

### H6 · Media · La fecha de "hoy" en UTC: después de las 7 p. m. queda registrado el día siguiente
- **Dónde:** 11 usos de `new Date().toISOString().split('T')[0]`:
  - Valor por defecto del formulario de gasto (`index.html:1736`).
  - Ingresos extra (`2144`).
  - Favoritos (`2236`).
  - Préstamos (`2404`, `2407`, `2413`, `2443`, `2451`).
  - Nivelación (`1073`, `2875`).
- **Qué pasa:**
  - El 15 a las 8 p. m., el formulario propone el 16.
  - El 31 de diciembre de noche propone el 1 de enero del año siguiente.
- **Impacto:** la fecha real precargada al marcar "Pagado" saldría corrida, y el gasto podría caer en la quincena equivocada.
- **Corrección:** crear un helper `hoyLocal()` con `getFullYear()`, `getMonth()` y `getDate()` locales, y usarlo en los 11 sitios.

### H7 · Media · Festivos fijos de 2025: las fechas de pago de 2026 en adelante salen mal
- **Dónde:** `index.html:911`, `FEST=['01-01','01-06','03-24','04-17','04-18',…]`. Son, en su mayoría, los festivos de Colombia **2025** como `MM-DD` fijos. Ni siquiera está bien para 2025: incluye `05-26` y `06-16`, cuando la Ascensión y el Corpus de 2025 fueron el 2 y el 23 de junio.
- **Qué pasa:**
  - En Colombia casi todos los festivos se mueven (Ley Emiliani y Semana Santa).
  - En 2026, el lunes 15 de junio es festivo (Sagrado Corazón) y la app marca el pago ese día en lugar del viernes 12.
  - Además, marca como no hábiles días de 2026 que no son festivos, como el 24 de marzo.
- **Impacto en el módulo:** resaltar pagos "vencidos" depende de fechas correctas.
- **Corrección:** calcular los festivos por año: Pascua (algoritmo de Butcher) + traslado al lunes según la Ley 51 de 1983.

### H8 · Baja · Doble escape: los textos con `&`, `<` o comillas se ven con entidades
- **Dónde:** `sanitize()` (`index.html:847`) escapa **al guardar** y `esc()` vuelve a escapar **al pintar**.
- **Qué pasa:** "Pan & café" se guarda como `Pan &amp; café` y se ve literalmente "Pan &amp; café". Además, `sanitize` corta a 200 caracteres **después** de escapar.
- **Impacto en el módulo:** conceptos como "Ahorro & fondo" se verían mal en la tabla y en "Qué hacer".
- **Corrección:** en el módulo, guardar el texto tal cual (recortado y con un límite de largo) y escapar solo al pintar. Para los datos existentes, una migración opcional que des-escape.

### H9 · Baja · `escJs` no es suficiente por sí sola dentro de atributos HTML
- **Dónde:** `index.html:856` y su uso en `1997`.
- **Qué pasa:** no escapa `&`. Dentro de `onclick="…"`, el navegador decodifica entidades antes de ejecutar. Hoy no es explotable porque los nombres de categoría pasan por `sanitize` al crearse.
- **Corrección:** en el módulo, no interpolar texto del usuario en `onclick`. Usar `data-id` + delegación de eventos, o `esc(escJs(x))`.

### H10 · Media · El precedente "gasto desde otro módulo" (préstamos) no es atómico
- **Dónde:** `index.html:2393-2421` (`registrarPago`) y `2431-2458` (`abonarCapital`).
- **Qué pasa:**
  - Primero guarda el gasto en la quincena, luego actualiza el préstamo. Si la segunda escritura falla, queda un gasto sin cuota registrada.
  - Usa la quincena que se está viendo, no la fecha.
  - Usa la categoría fija `'Préstamos'`, que puede no existir en `CATS`.
- **Impacto:** el módulo **no** debe copiar este patrón.
- **Corrección:** el mismo `writeBatch` que se diseñe para "Pagado" debería usarse también aquí (opcional, fuera de alcance).

### H11 · Baja · `askInput` ignora las sumas que su propio campo permite escribir
- **Dónde:** `index.html:3038`, `parseFloat(valor.replace(/\./g,''))`.
- **Qué pasa:** el campo acepta "100.000+50.000" pero registra 100.000.
- **Corrección:** usar `evalMoney`.

### H12 · Baja · Ids `Date.now()`
- **Qué pasa:** dos creaciones en el mismo milisegundo (por ejemplo, en un batch del módulo) colisionarían.
- **Corrección:** en el módulo, usar `crypto.randomUUID()` o ids de Firestore (`doc(collection(...)).id`).

### H13 · Baja · CSP con `'unsafe-inline'` en `script-src`
- **Dónde:** `vercel.json:14`.
- **Qué pasa:** es necesario por los cientos de `onclick` en línea, pero anula buena parte de la defensa de la CSP contra XSS.
- **Corrección:** a largo plazo, delegación de eventos y nonces. Para el módulo, al menos no sumar handlers en línea con datos del usuario.

### H14 · Alta (para el plan) · No existe bloqueo biométrico WebAuthn
- **Qué pasa:** el plan describe la app como "con bloqueo biométrico WebAuthn" y el checklist pide "el bloqueo biométrico sigue funcionando". En el código no hay `navigator.credentials`, ni `PublicKeyCredential`, ni nada equivalente.
- **Impacto:** o el plan describe otra versión, o es una funcionalidad por construir (ver P1).

### H15 · Media · Las reglas de Firestore no están versionadas
- **Qué pasa:** solo están transcritas en `SECURITY.md`. No hay forma de saber desde el repo si las desplegadas coinciden.
- **Impacto:** las colecciones nuevas del módulo caen bajo `usuarios/{uid}/{document=**}` y quedarían protegidas **si** la regla desplegada es la documentada.
- **Corrección:** agregar `firestore.rules` + `firebase.json` al repo y verificarlas con el emulador o el *Rules Playground*.

### H16 · Baja · La API key de Firebase no está restringida (por verificar)
- **Qué pasa:** la `apiKey` en `index.html:820` es pública por diseño. Igual conviene restringirla por referer HTTP (`gastos-quincenales.vercel.app`) en Google Cloud Console.
- **Corrección:** verificar en la consola (P5).

### H17 · Baja · Documentación y restos desactualizados
- `README.md` y `SECURITY.md` hablan de GitHub Pages, repositorio público y "gastos recurrentes" (eliminados en v1.6.0).
- `CHANGELOG.md` termina en 1.3.0. El historial real está en el `CHANGELOG` dentro de `index.html`.
- `files.zip` duplica la documentación.
- `/app` sirve en producción un prototipo React con builds de desarrollo desde unpkg.
- **Corrección:** limpiar en una fase de mantenimiento.

### H18 · Baja · Un solo archivo de 3.179 líneas y funciones de render largas
- **Qué pasa:** `buildPanel` (~100 líneas de template), `calcEstimacion` (~150) y `renderConfigPanel` (~60).
- **Impacto en el módulo:** sumará unas 600–900 líneas.
- **Corrección:** se recomienda poner el módulo en un archivo aparte, `planeacion.js` (módulo ES importado desde `index.html`). Hay que agregarlo al `ASSETS` del SW y verificar que la CSP lo permita (`'self'` ya está).

### H19 · Baja · No hay pruebas
- **Qué pasa:** no hay pruebas automatizadas.
- **Verificación manual hoy:** la copia de prueba descrita en el §9.

---

## 8. Calidad y rendimiento (1.6)

- **Estado inconsistente:**
  - H1, H2 y H3, más la mutación directa del objeto en caché (`getPeriodo` devuelve la referencia).
  - Cualquier función que modifique `d` y luego no guarde deja la UI desincronizada con Firestore.
- **Duplicación:**
  - La lógica "quincena desde fecha" aparece en `_addItem`, `asignarPeriodoAjustes` y `getActivePeriod`, cada una a su manera.
  - "Agregar gasto a quincena" está en `_addItem`, `_useFav` y `registrarPago`.
- **Rendimiento:**
  - Sin listeners, así que no hay fugas.
  - `renderPanel` vuelve a pintar todo con `innerHTML` y llama a `renderYearBars`, que reutiliza el caché de `loadYear`.
  - El arranque hace 3 rondas de lecturas en paralelo (v2.2.0).
  - `recalcularSobrantes` lee de 2026 al año siguiente una sola vez por dispositivo.
  - Con 24 documentos por año no hay problema de volumen.
  - La tabla del módulo con 24 filas × N conceptos es trivial de pintar.

---

## 9. Cómo verificar manualmente

Ya existe un procedimiento usado en v2.4.x:

1. Generar una copia de `index.html` que reemplaza los `import` de Firebase por un Firestore en memoria (`_DB`) y un usuario falso.
2. Desactivar el registro del SW.
3. Sembrar los datos del caso a probar.
4. Servir la carpeta con `npx http-server` y comprobar con el panel del navegador.

**Recomendación:** convertir ese generador en `tools/harness.mjs` dentro del repo (sin datos reales) y sumar pruebas unitarias en Node para las funciones puras de quincena y festivos. No necesitan navegador.

---

## 10. Puntos de integración para el módulo

1. **Crear un gasto desde otro módulo:** no existe la función. Se propone extraer, en una Fase 0, la siguiente firma:
   ```js
   // Recibe la quincena explícita (la decide el llamador con la regla de salario, D6) y agrega el gasto sin pisar
   // escrituras concurrentes. Devuelve {per, id}.
   async function crearGasto(per, {fecha, desc, monto, cat, nota, ref, pagoProgramadoId}, tx?)
   async function eliminarGasto(per, id, tx?)
   ```
   - `_addItem`, `_useFav` y `registrarPago` pasarían a usarla. Así se cumple "crear los gastos con la misma función que usa la app".
   - Si recibe un `batch`, agrega su escritura al batch en vez de confirmarla. Así el módulo combina en una sola operación atómica el gasto y el cambio de estado del pago.
   - Escritura sugerida:
     ```js
     batch.set(periodoDoc, { items: arrayUnion(item) }, { merge: true })
     ```
     Funciona offline, no pisa lo concurrente y crea el documento si no existe.
   - Después: `delete cache[k]` y `propagarSobrante(...)`.
2. **Desmarcar "Pagado":**
   ```js
   batch.update(periodoDoc, { items: arrayRemove(itemExacto) })
   ```
   - Exige guardar el ítem exacto. Alternativa: transacción que relee y filtra por `id`.
   - Más `batch.update(pagoDoc, { estado: 'pendiente', gastoId: null, … })`.
3. **Ubicación de los datos nuevos** (cubiertos por la regla existente `usuarios/{uid}/{document=**}`):
   `usuarios/{uid}/pagosProgramados/{id}`, `usuarios/{uid}/conceptos/{id}` (o `config/conceptos` como lista, igual que categorías) e `ingresosProgramados`, según P3.
4. **Campo nuevo en el gasto:** `pagoProgramadoId?: string`.
   - Ningún código existente lo lee.
   - `applyItemFilters`, `runGlobalSearch` y `exportCSV` lo ignoran, así que el gasto aparece y suma igual que uno manual. Esto cumple el requisito 6.
   - Mostrar un ícono de "programado" en `renderItems` es opcional.
5. **Saldos:**
   - El "saldo disponible" del requisito 4 (`ingresos − pagos pagados`) se parece al saldo actual de la quincena, pero no es igual: este último incluye **todos** los gastos, programados o no, más sobrante y nivelación.
   - El "saldo proyectado" es un concepto nuevo.
   - Hay que decidir si el módulo reutiliza el saldo de la quincena (P2/P3).
6. **Navegación:** agregar `plan:'panel-plan'` a `PANELS`, un `data-nav="plan"` en la barra lateral y un `else if` en `sbNav`. La barra inferior móvil necesita un 6.º botón o un reemplazo (P8).
7. **Tabla con primera columna fija:**
   - CSS nuevo (`position:sticky; left:0` en la primera celda, con fondo opaco) dentro del contenedor `overflow-x:auto`, como en `#items-list`.
   - El `.items-tbl` actual se convierte en tarjetas en móvil. Para el flujo de caja **no** conviene, porque se necesita la tabla real con scroll horizontal.

---

## 11. Riesgos

| # | Riesgo | Probabilidad | Mitigación |
|---|---|---|---|
| R1 | Perder gastos al marcar "Pagado" con la app abierta en dos dispositivos (H1) | Media | Fase 0: `arrayUnion` / transacción |
| R2 | Pago marcado sin gasto o gasto huérfano | Media | `writeBatch` único + no mutar el caché hasta confirmar (H3) |
| R3 | Gasto en la quincena equivocada por fecha UTC o por mezclar la regla de calendario con la de salario (H5, H6) | Alta si no se corrige | `hoyLocal()` + una sola función `perDePago(fecha)` usada por todo el módulo |
| R4 | Doble fuente de verdad de ingresos (ingresos del módulo vs `income`/`extraIncome`) | Alta | Decidir en P3 antes de diseñar |
| R5 | Requisito offline imposible sin H4 | Cierta | Persistencia + cachear el SDK, o aceptar "requiere conexión" en v1 |
| R6 | Cambiar totales históricos sin querer | Baja | El módulo solo **agrega** gastos; verificar con la copia de prueba que los totales de 2026 no cambien |
| R7 | Crecimiento de `index.html` | Cierta | Módulo en `planeacion.js` aparte |
| R8 | Festivos erróneos al resaltar vencidos (H7) | Media | Festivos calculados por año |

---

## 12. Preguntas abiertas

1. **P1 — WebAuthn:** el plan menciona un bloqueo biométrico que no existe en esta versión. ¿Es otra copia de la app, o se quiere construir? Si se quiere, va como proyecto aparte, no dentro de este módulo.
2. **P2 — Arrastre de saldo:** la app ya arrastra el sobrante de quincena a quincena, y desde v2.4.1 incluye la nivelación. ¿La tabla del módulo debe usar ese mismo saldo (coherente con el Panel) o un saldo propio que solo considere ingresos y pagos programados?
3. **P3 — Ingresos del módulo:** el requisito 3 pide ingresos manuales con fecha y monto. La app ya tiene `income` (sin fecha) y `extraIncome` (con fecha) por quincena. ¿Se reutilizan para que el `Ingreso total` de la tabla sea el mismo del Panel (recomendado), o el módulo maneja ingresos *planificados* aparte, que podrían no coincidir con los reales?
4. **P4 — Offline:** ¿es requisito de la primera entrega o puede quedar para una fase posterior? Afecta la elección entre batch (funciona offline, pero hay que guardar el ítem exacto) y transacción (más simple y segura, pero solo online).
5. **P5 — Reglas e infraestructura:** ¿tienes acceso a Firebase Console para confirmar las reglas desplegadas y restringir la API key? ¿Se pueden versionar `firestore.rules` y `firebase.json` en el repo?
6. **P6 — Fase 0:** ¿apruebas corregir antes del módulo H1, H2, H3, H6 y extraer `crearGasto`/`eliminarGasto`? Toca la lógica de guardado de toda la app, pero sin cambiar el formato de los datos.
7. **P7 — Id de quincena:** ¿se acepta reutilizar la convención existente `año_mes0_q` (`2026_10_2`) en los documentos nuevos, o se prefiere `AAAA-MM-Q2` del plan con una función de conversión? Reutilizar evita errores de "mes base 0 vs base 1".
8. **P8 — Navegación móvil:** la barra inferior tiene 5 botones (Panel, Resumen, Créd., Buscar, Config). ¿Planeación reemplaza a alguno o se agrega un 6.º botón?
9. **P9 — Festivos (H7):** ¿se corrigen en la Fase 0? También afecta las fechas de pago que muestra hoy el Panel.
10. **P10 — Categoría de los pagos de préstamos (H10):** ¿se alinea el módulo de Préstamos con el nuevo flujo atómico, o queda como está?

# Sistema de diseño — guía de uso

Extraído de **Gastos GQ v2.11.2** · 2026-12-07

| | |
|---|---|
| Hoja de estilos | [`sistema-diseno.css`](sistema-diseno.css) — lo único que hay que copiar |
| Referencia visual | [`sistema-diseno.html`](sistema-diseno.html) — ábrela en el navegador: cada componente, con selector de modo y de acento |

**Comprobado antes de publicarlo:** 21 pares de color medidos en los 6 acentos × 2 modos (252 comprobaciones). Todos ≥ 4.5:1, el peor caso en 5.02. En móvil (375px): sin desplazamiento lateral, tabla convertida en tarjetas, campos a 16px y el diálogo como hoja pegada al borde inferior.

Base: **Human Interface Guidelines** de Apple (color semántico, escala tipográfica, controles) y **Modern Web Guidance** de Chrome (`color-scheme` + `light-dark()`, `<dialog>` nativo, tamaños de toque, texto escalable).

---

## 0. Las cinco ideas que lo sostienen

| | Idea | Por qué |
|---|---|---|
| 1 | **Un solo valor por token, con los dos modos dentro** | `light-dark()` resuelve claro/oscuro en la propia declaración. No hay un bloque `@media (prefers-color-scheme:dark)` duplicando cien variables, y por tanto no hay forma de que los dos modos se desincronicen. |
| 2 | **Nombres semánticos, no literales** | `--color-neutral-100` es *el texto de más contraste*, en claro y en oscuro. En claro vale `#1C1C1E` y en oscuro `#F2F2F7`. Si los nombres fueran literales (`gris-oscuro`) tendrías que invertirlos mentalmente en cada regla. |
| 3 | **Un solo punto de entrada para el color de marca** | Seis variables de tinte. Toda la escala de acento se deriva con `color-mix()`, así que cambiar el acento cambia la app entera sin tocar una sola regla. |
| 4 | **Tipografía del sistema, cero bytes** | SF en Apple, Segoe en Windows, Roboto en Android. Se ve nativa en cada plataforma y no hay fuente que descargar ni parpadeo al cargar. |
| 5 | **Nada se anima salvo `transform` y `opacity`** | Lo demás fuerza cálculo de layout en cada fotograma. Fue la causa real de la lentitud en iOS. |

---

## 1. Puesta en marcha

En el `<head>`, antes del resto:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="text-scale" content="scale">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F9F9F9">
<meta name="theme-color" media="(prefers-color-scheme: dark)"  content="#161618">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">

<!-- Aplica el modo elegido ANTES del primer pintado: sin parpadeo blanco.
     Va en línea y lo más arriba posible; un script externo llega tarde. -->
<script>
try{var t=localStorage.getItem('tema');
    if(t==='light'||t==='dark')document.documentElement.style.colorScheme=t}catch(e){}
</script>

<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css">
<link rel="stylesheet" href="sistema-diseno.css">
```

> **Solo la familia `regular` de Phosphor.** Cargar también `fill` descarga una segunda fuente completa, muchas veces para un único icono.

Esqueleto mínimo:

```html
<div class="shell">
  <aside class="sb" id="sb">…</aside>
  <div class="main">
    <header class="topbar">…</header>
    <div class="pad" id="contenido">…</div>
  </div>
</div>
<nav class="bnav">…</nav>
```

---

## 2. Color

### Tinte

Las seis variables que lo gobiernan todo. `applyAccent()` las reescribe en `:root`:

```
--tint-l / --tint-d            color de acento (texto, iconos, enlaces)
--tint-fill-l / --tint-fill-d  relleno del botón primario
--on-tint-l / --on-tint-d      texto sobre ese relleno
```

En oscuro el relleno es **más apagado** que el acento puro: un acento vivo en un bloque grande deslumbra sobre negro.

Los seis acentos ya verificados (todos ≥ 4.5:1):

| id | claro | oscuro | relleno oscuro | texto sobre relleno |
|---|---|---|---|---|
| `indigo` | `#4F4CD1` | `#7D7AFF` | `#625FC7` | `#FFFFFF` |
| `azul` | `#0062CC` | `#0A84FF` | `#0867C7` | `#FFFFFF` |
| `morado` | `#8E3FB8` | `#BF5AF2` | `#9546BD` | `#FFFFFF` |
| `rosa` | `#C9184A` | `#FF375F` | `#C72B4A` | `#FFFFFF` |
| `naranja` | `#B35400` | `#FF9F0A` | `#FF9F0A` | `#000000` |
| `verde` | `#1E7B34` | `#30D158` | `#30D158` | `#000000` |

> Naranja y verde llevan **texto negro** sobre el relleno. Blanco sobre ellos no pasa contraste. Si añades un acento, calcula `on-tint` en vez de asumir blanco.

### Superficies

```
--color-bg          fondo de la app
--color-surface     tarjetas, diálogos, barra superior
--color-surface-2   filas y bloques DENTRO de una tarjeta
--color-sidebar     barra lateral
--color-fill        campos y botones secundarios
--color-fill-strong el mismo, al pasar por encima
--color-divider     separadores
```

Anidar es `bg → surface → surface-2`. Un tercer nivel de anidación es señal de que la pantalla necesita dividirse.

### Grises

`--color-neutral-100` … `-900`, donde **100 es siempre el de más contraste**.

- **100–500: aptos para texto.** Verificados ≥ 4.5:1 sobre fondo y sobre tarjeta.
- **600–900: decorativos.** Bordes, iconos apagados, pistas de barras.

> El error más fácil con esta escala es usar `600` para texto secundario. Para eso es `500`.

### Estados

```
--st-ok      verde   éxito, activo, al día
--st-error   rojo    error, vencido, negativo
--st-idle    gris    inactivo, pendiente
--st-warn    naranja aviso, excedido
```

No son los colores de iOS tal cual: `#34C759` y `#FF3B30` **no pasan contraste sobre fondo claro**. Estos son las variantes oscurecidas para claro y las vivas para oscuro.

> El rojo claro es `#B3000F`, más profundo que el `#D70015` habitual. El motivo: `.btn-danger` pinta ese rojo **sobre un tinte del 12 % de sí mismo**, y con `#D70015` ese caso concreto se quedaba en 4.3:1. Al elegir un color de estado hay que medirlo sobre el fondo donde de verdad se usa, no sobre blanco.

---

## 3. Tipografía

Escala de Apple en `rem`, para que siga al tamaño de texto del sistema:

| | Tamaño | Uso |
|---|---|---|
| `h1` | 2.125rem / 34px | Título de pantalla |
| `h2` | 1.75rem / 28px | Sección mayor |
| `h3` | 1.375rem / 22px | Sección |
| `h4` | 1.25rem / 20px | Título de tarjeta |
| `h5` | 1.0625rem / 17px | Subtítulo |
| `h6` | .8125rem / 13px | Versalitas, etiqueta de grupo |
| body | 1rem / 16px | Texto corrido |

Añade `class="num"` a **toda cifra**: activa cifras tabulares para que no bailen al actualizarse y evita que el signo se separe del número.

---

## 4. Componentes

| Clase | Qué es | Cuándo |
|---|---|---|
| `.btn` + `-primary` `-secondary` `-ghost` `-icon` `-danger` | Botón | Una sola acción `primary` por pantalla |
| `.field > label` + `.input` | Campo | `input`, `select` y `textarea` comparten `.input` |
| `.seg` / `.seg-opt` | Control segmentado | 2–4 opciones excluyentes y cortas; si no, `select` |
| `.switch` | Interruptor | Efecto inmediato; si hay que confirmar, casilla + botón |
| `.tag` + `-accent` `-neutral` `-outline` | Etiqueta | No pulsable |
| `.chip` + `.on` / `.chip-add` | Pastilla | Pulsable: filtro, favorito, elección rápida |
| `.table` | Tabla | Añade `.tbl-cards` para que sea tarjetas en móvil |
| `dialog.dialog` | Diálogo | Siempre `showModal()`, nunca un div |
| `.toast` | Aviso flotante | `popover="manual"` |
| `.card` / `.card-flush` | Tarjeta | La unidad de agrupación |
| `.stat` / `.hero-num` | Cifra | `hero-num` solo una por pantalla |
| `.note` / `.banner` / `.empty` | Avisos y vacío | |
| `.grid2` `.grid3` `.grid4` `.grid-auto` | Rejillas | Ya colapsan en móvil |

### Diálogos: usa el nativo

```html
<dialog class="dialog" id="dlg" style="--dlg-w:35rem">
  <h3 class="dialog-title">Título</h3>
  <p class="dialog-body">Explicación.</p>
  <div class="dialog-actions">
    <button class="btn" onclick="dlg.close()">Cancelar</button>
    <button class="btn btn-primary" onclick="guardar()">Guardar</button>
  </div>
</dialog>
```

```js
dlg.showModal();   // no dlg.show(), no una clase .abierto
```

`showModal()` regala gratis: foco atrapado, cierre con `Esc`, gesto «atrás» de Android, página inerte detrás y capa superior. **No necesitas `z-index`, ni un backdrop propio, ni atrapar el foco a mano.** En móvil el CSS ya lo presenta como hoja inferior con su asa.

---

## 5. Accesibilidad — lo que ya viene resuelto

- Foco visible **solo con teclado** (`:focus-visible`), con 2px de acento que cumple 3:1 en ambos modos.
- Área de toque mínima: `--target` es 24px con ratón y **44px en pantalla táctil**, vía `@media (pointer:coarse)`. Todo control la respeta con `min-block-size:max(…, var(--target))`.

  Dos excepciones deliberadas, ambas de Apple: cada `.seg-opt` mide 40px, pero el grupo `.seg` que lo envuelve mide 44 (es el control, no el segmento, lo que se toca); y `.switch` mide 31px de alto, su tamaño exacto en iOS, pensado para vivir en una fila cuya altura completa es tocable.
- Errores de formulario con `:user-invalid`, no `:invalid`: el campo no se pinta de rojo mientras se escribe por primera vez.
- Todo en `rem`, de modo que subir el tamaño de texto del sistema agranda la interfaz entera.
- Respeto de `prefers-reduced-motion` en todo el bloque de animación.
- Zonas seguras (`env(safe-area-inset-*)`) en barras y rellenos.

---

## 6. Las tres trampas de iOS

Cada una costó una versión. Están comentadas en el CSS; no las quites sin reproducir antes el problema.

1. **Desenfoque en barras fijas.** `backdrop-filter` en un elemento fijo obliga a Safari a recomponer en GPU en cada scroll: la app va a tirones. En ≤1080px las barras pasan a fondo opaco. Fue el arreglo de rendimiento de v2.2.0.
2. **Campos con letra < 16px.** iOS hace zoom a toda la página al enfocarlos y al salir la deja desencuadrada. En `pointer:coarse` los campos van a `1rem` sí o sí.
3. **Tablas en móvil.** Una tabla de 572px dentro de un contenedor de 328px obliga a desplazarse lateralmente. `.tbl-cards` la convierte en tarjetas con `grid-areas`.

Y una cuarta, de maquetación general: **un atributo `style` en línea gana a la hoja de estilos** sin `!important`. Si una regla «no se aplica», mira primero si hay un `style=` en el elemento.

---

## 7. El JavaScript que el sistema necesita

Cuatro piezas. Sin ellas el CSS funciona, pero a medias.

### Apariencia (claro / oscuro / automático)

```js
const TEMAS=[{id:'auto',label:'Automático',icon:'ph-circle-half'},
             {id:'light',label:'Claro',icon:'ph-sun'},
             {id:'dark', label:'Oscuro',icon:'ph-moon'}];

function aplicarTema(t){
  const forzado = t==='light' || t==='dark';
  // light-dark() obedece a color-scheme, así que esto basta para todo el CSS
  document.documentElement.style.colorScheme = forzado ? t : '';
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{
    const claro=(m.getAttribute('media')||'').includes('light');
    m.setAttribute('content', forzado ? (t==='dark'?'#161618':'#F9F9F9')
                                      : (claro ?'#F9F9F9':'#161618'));
  });
  localStorage.setItem('tema',t);
}
```

### Color de acento

```js
const ACCENTS=[
  {id:'indigo', label:'Índigo', l:'#4F4CD1',d:'#7D7AFF',fd:'#625FC7',ond:'#FFFFFF'},
  {id:'azul',   label:'Azul',   l:'#0062CC',d:'#0A84FF',fd:'#0867C7',ond:'#FFFFFF'},
  {id:'morado', label:'Morado', l:'#8E3FB8',d:'#BF5AF2',fd:'#9546BD',ond:'#FFFFFF'},
  {id:'rosa',   label:'Rosa',   l:'#C9184A',d:'#FF375F',fd:'#C72B4A',ond:'#FFFFFF'},
  {id:'naranja',label:'Naranja',l:'#B35400',d:'#FF9F0A',fd:'#FF9F0A',ond:'#000000'},
  {id:'verde',  label:'Verde',  l:'#1E7B34',d:'#30D158',fd:'#30D158',ond:'#000000'},
];

function applyAccent(id){
  const a = ACCENTS.find(x=>x.id===id) || ACCENTS[0];
  const s = document.documentElement.style;
  s.setProperty('--tint-l',a.l);      s.setProperty('--tint-d',a.d);
  s.setProperty('--tint-fill-l',a.l); s.setProperty('--tint-fill-d',a.fd);
  s.setProperty('--on-tint-l','#FFFFFF'); s.setProperty('--on-tint-d',a.ond);
  return a.id;
}
```

### Animación de entrada — con su red de seguridad

`.anim-in` usa `animation-fill-mode: both`, así que durante su retardo los hijos están en `opacity:0`. **Si la animación no llega a ejecutarse, el contenido queda invisible.** No es hipotético: pasa en pestañas en segundo plano. De ahí el `setTimeout`.

```js
let _animar=false, _timer=null;
const hayMovimiento = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

// Llamar SOLO al navegar (cambio de pestaña, de página, de período).
// Nunca al guardar: si cada guardado reanima la pantalla, la app parece inestable.
function marcarAnimacion(){ _animar = true; }

function aplicarAnimacion(el){
  if(!el) return;
  const animar = _animar && hayMovimiento();
  el.classList.toggle('anim-in', animar);
  _animar = false;
  clearTimeout(_timer);
  if(animar) _timer = setTimeout(()=>el.classList.remove('anim-in'), 1600);
}
```

Uso: `marcarAnimacion()` en los manejadores de navegación, y `aplicarAnimacion(contenedor)` al final de la función que repinta.

### Aviso flotante

```html
<div class="toast" id="toast" popover="manual"></div>
```

```js
let _t=null;
function toast(msg, deshacer){
  const el=document.getElementById('toast');
  el.innerHTML = `<span>${msg}</span>` +
    (deshacer ? `<button class="btn btn-ghost" id="toast-undo">Deshacer</button>` : '');
  if(deshacer) el.querySelector('#toast-undo').onclick=()=>{ deshacer(); el.hidePopover(); };
  el.showPopover();                       // capa superior: se ve sobre un modal
  clearTimeout(_t);
  _t=setTimeout(()=>el.hidePopover(), deshacer ? 7000 : 3200);
}
```

---

## 8. Lo que NO está en el archivo

Se quedó fuera por ser propio de Gastos GQ. Si lo necesitas, está en `index.html` de este repo:

| Pieza | Dónde |
|---|---|
| Tabla de planeación con cabecera, pie y primera columna fijas | `.plan-*` |
| Selector de quincenas con semáforo de estado | `.period-bar`, `.mo-chip` |
| Dona SVG dibujada a mano (`r=71`, `stroke-width=26`) | `buildDonut()`, `.donut-arc` |
| Barras de año | `.yearbars`, `.yb-pair`, `.yb-bar` |
| Paleta de 22 colores de categoría a baja saturación | `CCLR`, `CCLR_EXTRA` |

La paleta de categorías es la única que **no** sigue el sistema semántico: son colores fijos de baja saturación, pensados para distinguirse entre sí en una dona, no para contraste de texto. Si tu app necesita colorear categorías, cópiala tal cual; si no, no la lleves.

---

## 9. Lista de verificación al portarlo

- [ ] `<meta name="color-scheme" content="light dark">` y el script anti-parpadeo, en línea y arriba del todo.
- [ ] La app se ve bien en claro **y** en oscuro sin tocar nada más.
- [ ] Ninguna regla usa un color literal: todo sale de un token.
- [ ] Ningún texto usa `--color-neutral-600` o más bajo.
- [ ] Toda cifra lleva `class="num"`.
- [ ] Los diálogos se abren con `showModal()`.
- [ ] Probado con el tamaño de texto del sistema al 150%.
- [ ] Probado con «reducir movimiento» activado.
- [ ] Probado en un móvil real, en vertical y en horizontal: sin desplazamiento lateral.
- [ ] Recorrido completo con teclado: el foco se ve siempre.
- [ ] Si copiaste `.anim-in`, copiaste también `aplicarAnimacion()` con su `setTimeout`.

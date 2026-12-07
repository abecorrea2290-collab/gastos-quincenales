# Historial de cambios

Todos los cambios importantes de la app se documentan aquí. El detalle de cada versión también aparece dentro de la app, en Configuración → Acerca de.

---

## [2.11.2] - 2026-12-07 — Barra superior nítida en iPhone
- Sin viewport-fit=cover: la app empieza debajo de la barra de estado y el efecto de borde de iOS ya no difumina la primera fila.
- theme-color igual al color de la barra superior.

## [2.11.1] - 2026-12-07 — Zonas seguras en móvil
- La barra superior respeta el notch y la barra de estado; antes quedaba tapada por la hora.
- El contenido deja espacio para la barra de gestos debajo de la navegación.

## [2.11.0] - 2026-12-07 — Diseño Apple (HIG) y Modern Web Guidance
- Colores semánticos de iOS con modo claro y oscuro (sigue al sistema o se fija en Configuración), tipografía del sistema, componentes al estilo iOS.
- Diálogos nativos (<dialog> + showModal), hojas inferiores en móvil, avisos en la capa superior.
- Texto escalable (rem + meta text-scale), zoom permitido, objetivos táctiles de 44 pt, áreas seguras.
- Contraste WCAG AA verificado en todas las pantallas, modos y acentos.

## [2.10.2] - 2026-11-30 — No arrastrar plata por quincenas vacías
- Corrige 2.10.1: una quincena sin nada registrado (ni salario ni movimientos) corta la cadena; ya no aparece saldo que se gastó sin anotarse.
- Una quincena sin salario pero con movimientos sigue en la cadena.

## [2.10.1] - 2026-11-30 — El saldo cruza los meses sin registrar
- Las quincenas pasadas sin salario registrado reciben y pasan el saldo de la anterior; antes un hueco en el historial lo borraba.
- Resumen anual por mes: viene de antes + ingresos − gastos = saldo al cierre, con el ahorro del mes aparte.
- Planeación: montos centrados bajo su columna.

## [2.10.0] - 2026-11-30 — Déficits y cifras que cuadran
- El déficit de una quincena pasa a la siguiente (antes desaparecía): Panel, Resumen anual y Planeación dan el mismo saldo de cierre.
- Resumen anual: "Ahorro del año" y "Saldo al cierre" (con lo que venía del año anterior); columna de saldo al cierre por mes.
- Estimación: "Ahorro promedio" en vez de un "saldo" que ignoraba los sobrantes; nuevo "Saldo esperado al cerrar la próxima quincena".
- Corregido: cambiar rápido de quincena podía dejar otra en pantalla.

## [2.9.0] - 2026-11-30 — Pagos repetidos
- Un pago programado se puede repetir cada quincena o cada mes (de 2 a 60 veces). Respeta los fines de mes: 31 ene → 28 feb → 31 mar.
- Editar o borrar "solo este" o "este y los siguientes"; los ya pagados nunca se tocan.

## [2.8.0] - 2026-11-30 — ¿Alcanza el plan?
- Resumen sobre la tabla: en qué quincena falta plata, proyectado al cierre del año, vencidos y próximos 15 días.
- El proyectado se arrastra de un año al siguiente. Aviso de pagos vencidos en el Panel.

## [2.7.0] - 2026-11-30 — Casilla "Pagado"
- Marcar un pago crea el gasto real en la quincena correcta, en una sola operación. Desmarcar lo borra.
- Borrar o editar ese gasto desde el Panel actualiza el pago.

## [2.6.0] - 2026-11-30 — Módulo de Planeación
- Tabla de flujo de caja por quincena o mes, con conceptos propios, pagos programados, ingresos proyectados, disponible (= saldo del Panel), proyectado y totales.

## [2.5.0] - 2026-11-30 — Guardado seguro
- Toda escritura de una quincena relee el documento en una transacción: guardar desde un dispositivo ya no borra lo agregado desde otro.
- Una lectura fallida ya no puede vaciar una quincena. Los errores de guardado se informan.
- Fechas en hora de Colombia y festivos calculados por año.
- Los textos se ven tal como se escribieron (antes aparecía "&amp;").
- La cuota de un préstamo y su movimiento se guardan juntos.

## [2.0.0 – 2.4.1] - 2026
- Rediseño "Nocturne", vista mensual, sobrante encadenado igual al cierre real y nivelación por quincena. El detalle está en la app.

---

## [1.3.0] - 2025

### Agregado
- Integración con Firebase Firestore para sincronización en tiempo real
- Login con Google mediante Firebase Authentication
- Sincronización automática entre dispositivos
- Barra de estado de conexión con Firebase
- Spinner de carga mientras se obtienen datos

### Cambiado
- Datos migrados de localStorage a Firebase Firestore
- Botón de limpieza ahora elimina datos directamente en Firebase

---

## [1.2.0] - 2025

### Agregado
- Selección individual de gastos recurrentes al aplicar (modal con checkboxes)
- Botones "Seleccionar todos" y "Deseleccionar todos"
- Total en tiempo real al seleccionar recurrentes
- Toast de confirmación al aplicar recurrentes
- Formato COP mejorado con símbolo $ y separador de miles colombiano

### Cambiado
- Presentación de valores monetarios con simbología COP en toda la app
- Diseño general mejorado con tipografía del sistema

---

## [1.1.0] - 2025

### Agregado
- Fechas de pago inteligentes por quincena en cada pestaña
- Ajuste automático de fecha de pago si cae en fin de semana o festivo colombiano
- Saldo sobrante encadenado automáticamente entre quincenas
- Botón de limpieza de datos con tres niveles (quincena / año / todo)
- Banner informativo del sobrante anterior
- Contador de días restantes para el pago
- Exportación a Excel (.xlsx) con hojas de Gastos, Ingresos, Recurrentes y Resumen

### Cambiado
- Navegación por año con flechas
- Diseño de pestañas con fecha de pago visible

---

## [1.0.0] - 2025

### Inicial
- Control de gastos por quincena (Q1 y Q2 por cada mes)
- 24 pestañas de navegación (12 meses × 2 quincenas)
- Registro de ingresos y gastos con categorías
- Gastos recurrentes con aplicación automática
- Gráfico de dona por categoría
- Gráfico de barras de evolución anual
- Modo oscuro automático
- Almacenamiento en localStorage

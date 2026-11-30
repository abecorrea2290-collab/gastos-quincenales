# 💰 Control de Gastos Quincenales (Gastos GQ)

> App web personal (PWA) para controlar ingresos y gastos por quincena y planear los pagos del año, con sincronización en la nube y acceso desde cualquier dispositivo.

[![Firebase](https://img.shields.io/badge/Firebase-Firestore-orange?logo=firebase)](https://firebase.google.com)
[![Vercel](https://img.shields.io/badge/Hosting-Vercel-black?logo=vercel)](https://vercel.com)
[![Colombia](https://img.shields.io/badge/Moneda-COP%20%24-yellow)](https://es.wikipedia.org/wiki/Peso_colombiano)

---

## ✨ Características

- 📅 **24 quincenas por año.** La quincena activa avanza cuando registras el salario, no por calendario.
- 📆 **Fechas de pago reales.** Día 15 y día 30 (o el último del mes), corridos al hábil anterior. Los festivos de Colombia se calculan para cada año (Pascua + Ley Emiliani).
- 💸 **Sobrante encadenado.** El saldo de cierre de cada quincena pasa a la siguiente y se recalcula solo si cambias algo atrás. La nivelación bancaria viaja con él.
- 🗓️ **Planeación (flujo de caja).** Tabla con una fila por quincena o por mes y una columna por concepto. Incluye:
  - "Qué hacer este período", ingreso, total de pagos, saldo **disponible** (igual al del Panel) y **proyectado**, y fila de totales.
  - Pagos programados con fecha, concepto, categoría y nota, que se pueden repetir cada quincena o cada mes.
  - Casilla **Pagado**: crea el gasto real en la quincena correcta, en una sola operación con el pago.
  - Tarjeta **¿Alcanza el plan?**: dice en qué quincena falta plata, cuál será el saldo al cierre del año, qué está vencido y qué hay que pagar en los próximos 15 días.
- 📊 **Resumen anual, estimación y préstamos**, con abonos a capital.
- 🔎 **Búsqueda** en todo el historial, favoritos y límites por categoría.
- ➕ **Montos con sumas.** Escribir "15.000+8.500" registra 23.500.
- 📤 **Exportar CSV** compatible con Excel en español.
- 📱 **PWA instalable**, con diseño para celular y escritorio.

---

## 🚀 Acceso

**🔗 [https://gastos-quincenales.vercel.app](https://gastos-quincenales.vercel.app)**

Inicia sesión con tu cuenta de Google. Los datos se sincronizan en todos tus dispositivos. La app necesita conexión: no funciona sin internet.

---

## 🛠️ Tecnologías

| Tecnología | Uso |
|---|---|
| HTML / CSS / JavaScript (módulos ES, sin build) | La app completa |
| [Firebase Firestore](https://firebase.google.com/docs/firestore) 10.12 | Datos. Toda escritura de una quincena va en una transacción, así dos dispositivos no se pisan |
| [Firebase Authentication](https://firebase.google.com/docs/auth) | Login con Google |
| [Phosphor Icons](https://phosphoricons.com) | Íconos |
| [Vercel](https://vercel.com) | Hosting. Se publica con `git push origin main` |

---

## 📂 Estructura del proyecto

```
├── index.html              # App: interfaz, Panel, préstamos, configuración…
├── js/
│   ├── quincenas.js        # Fechas, festivos, día de pago, regla del salario (funciones puras)
│   ├── planeacion-core.js  # Tabla de flujo de caja y resumen (funciones puras)
│   └── planeacion.js       # Interfaz del módulo de Planeación
├── tests/                  # Pruebas: node --test tests/
├── tools/harness.mjs       # Copia de prueba sin login, con Firestore en memoria
├── docs/                   # Auditoría y diseño del módulo de planeación
├── firestore.rules         # Reglas de seguridad (firebase deploy --only firestore:rules)
├── sw.js · manifest.json   # PWA
└── vercel.json             # Cabeceras de seguridad y CSP
```

### Pruebas

```bash
node --test tests/                                  # funciones de fechas y de la tabla
node tools/harness.mjs index.html /tmp/gq-prueba    # copia de prueba sin Firebase
npx http-server /tmp/gq-prueba -p 5181 -c-1
```

---

## 🔐 Privacidad y seguridad

- Los datos se guardan en Firestore bajo `usuarios/{tu UID}/…`. Las reglas (`firestore.rules`) solo permiten que el usuario autenticado lea y escriba lo suyo.
- El texto que escribes se guarda tal cual y se escapa al mostrarse.
- La sesión se cierra tras 8 horas de inactividad.

---

## 📅 Cómo se asigna una fecha a una quincena

Una quincena va **desde que llega su salario hasta el siguiente salario**:

| Fecha | Quincena | Por qué |
|---|---|---|
| 5 de diciembre | Nov Q2 | Se paga con el salario del 30 de noviembre |
| 20 de diciembre | Dic Q1 | Se paga con el salario del 15 de diciembre |
| 30 de diciembre | Dic Q2 | Ya llegó el salario de Q2 |

---

## 👤 Autor

**Abraham Correa** · Medellín, Colombia

*Desarrollado con asistencia de Claude (Anthropic).*

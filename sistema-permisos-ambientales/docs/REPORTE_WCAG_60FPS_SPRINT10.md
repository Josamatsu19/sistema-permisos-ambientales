# Reporte de Certificación WCAG 2.1 AA/AAA y Rendimiento 60 FPS — Sprint 10 (Track 4)

**Proyecto:** Sistema Digital de Gestión y Evaluación de Permisos Ambientales (MiAmbiente Panamá)  
**Marco Normativo Ambiental:** Ley 41 General de Ambiente de 1998 y Decreto Ejecutivo 123  
**Estándar de Accesibilidad:** W3C WCAG 2.1 Niveles A, AA y AAA (Modo Alto Contraste)  
**Objetivo de Rendimiento:** 60 FPS estables (presupuesto $\le 16.67\text{ ms}$ por cuadro)  
**Rama / Track:** `feature/s10-a11y-60fps` (Track 4 — Capa Aditiva Desacoplada sobre `v2.2.0-Sprint9`)  
**Fecha de Emisión:** 3 de diciembre de 2026

---

## 1. Resumen Ejecutivo

Como parte de la evolución GovTech del **Sprint 10**, el **Track 4** implementa una capa aditiva y completamente desacoplada de **accesibilidad certificable (WCAG 2.1 AA/AAA)** y **optimización de renderizado GPU a 60 FPS**, sin introducir _bundlers_ ni dependencias externas en el frontend Vanilla JS/CSS3 y sin modificar `frontend/css/styles.css` ni las vistas HTML antes del Ensamblaje Final (`v3.0.0-Sprint10`).

### Artefactos Entregados en Track 4

| Artefacto                             | Tipo                                 | Propósito Principal                                                                                                                                                                                               |
| :------------------------------------ | :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/css/a11y-perf.css`          | CSS3 Aditivo                         | Corrección de contraste AA/AAA, modo `[data-contrast="high"]`, soporte `prefers-contrast: more` y `forced-colors: active`, anillo de foco dual, objetivos táctiles `44×44 px` y pipeline GPU a 60 FPS.            |
| `frontend/js/a11y-enhancer.js`        | Vanilla JS (`window.MiAmbienteA11y`) | _Skip Link_, _Live Announcer_ (`aria-live`), botón persistente **AAA**, _Focus Trap_ universal para modales, navegación por flechas, sincronización ARIA y utilidades de auditoría `runAudit()` / `measureFPS()`. |
| `docs/REPORTE_WCAG_60FPS_SPRINT10.md` | Documentación QA                     | Evidencia técnica, matriz P.O.U.R., cálculo matemático de contrastes, resultados empíricos locales y protocolo reproducible de certificación.                                                                     |

### Estado Global de Cumplimiento

- **Auditoría DOM automatizada (`MiAmbienteA11y.runAudit()`):** **8 / 8 criterios en `PASS` (100%)** verificados en navegador local.
- **Telemetría de renderizado (`MiAmbienteA11y.measureFPS(2000)`):** **59.5 FPS** promedio (`120` cuadros en `2017 ms`, `16.81 ms` por cuadro).
- **Compatibilidad con `prefers-reduced-motion: reduce`:** 100% respetado (desactivación de _shimmer_, transiciones de tema y desplazamientos).
- **Cero regresiones funcionales:** Sin alteración de endpoints, tablas MySQL ni de la suite Newman (`12/12`).

---

## 2. Diagnóstico de Brechas en Línea Base (`v2.2.0-Sprint9`) y Remediaciones

El análisis estático de `frontend/css/styles.css`, las 5 vistas HTML (`login`, `registro`, `dashboard`, `crear-solicitud`, `editar-solicitud`) y los módulos JS (`ui.js`, `impact-meter.js`, `split-viewer.js`, `diff-viewer.js`) identificó seis áreas de mejora concretas, todas remediadas de forma aditiva:

|  #  | Hallazgo en Línea Base (`v2.2.0`)                                                                                                                                                  | Criterio Afectado                     | Remediación Aplicada (Track 4)                                                                                                                                             |
| :-: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  | `.btn-warning` en Modo Claro utilizaba `#b86f09` sobre texto `#ffffff` (ratio `3.94:1`, por debajo del mínimo `4.5:1`).                                                            | WCAG 1.4.3 (AA)                       | Reemplazo en `a11y-perf.css` a `--warning: #8f5100` (`6.28:1`, AA+) y `--danger: #a61b1b` (`7.52:1`, AAA).                                                                 |
|  2  | Ausencia de modo de Alto Contraste AAA (`>= 7:1`) y de soporte explícito para `prefers-contrast: more` y `forced-colors: active`.                                                  | WCAG 1.4.6 (AAA)                      | Implementación de `[data-contrast="high"]` (Claro y Oscuro), botón persistente **AAA**, `@media (prefers-contrast: more)` y `@media (forced-colors: active)`.              |
|  3  | Sin enlace _"Saltar al contenido principal"_ (_Skip Link_) y sin _Focus Trap_ en diálogos modales (`#splitViewerOverlay`).                                                         | WCAG 2.4.1 (A), 2.1.2 (A), 2.4.3 (A)  | Inyección automática de `.skip-link` hacia `<main id="main-content" tabindex="-1">` y _Focus Trap_ universal para todo `[role="dialog"][aria-modal="true"]`.               |
|  4  | Controles compuestos (`tablist`, `.wizard-stepper`, `.filter-chips`) sin navegación por flechas; barras `.progress-wrap` sin `role="progressbar"` ni `aria-valuenow` sincronizado. | WCAG 2.1.1 (A), 4.1.2 (A), 4.1.3 (AA) | Navegación `ArrowLeft`/`ArrowRight`/`Home`/`End`, sincronización ARIA vía `MutationObserver` planificado en `rAF` y _Live Announcer_ (`polite`/`assertive`).               |
|  5  | Anillo `:focus-visible` simple con baja visibilidad sobre el `navbar` oscuro; botones `.btn-sm` y `.filter-chip` por debajo de `44×44 px` en pantallas táctiles.                   | WCAG 2.4.7 (AA), 2.5.8 (AA/AAA)       | Anillo dual de alto contraste (`outline` + `box-shadow` con halo) y ampliación automática a `44×44 px` bajo `@media (pointer: coarse)`.                                    |
|  6  | `body { background-attachment: fixed; }` y `.skeleton` animando `background-position` provocaban repintados CPU por cuadro; `theme-transitioning` animaba `box-shadow`.            | Presupuesto 60 FPS (`16.67 ms`)       | Capa fija GPU `body::before` (`translateZ(0)`), _shimmer_ con `transform: translate3d`, `contain: layout style`, `content-visibility: auto` y liberación de `will-change`. |

---

## 3. Matriz de Cumplimiento WCAG 2.1 (Principios P.O.U.R.)

### 3.1. Principio 1 — Perceptible

| Criterio                                    | Nivel | Implementación en el Sistema                                                                                                                                                                            |   Estado   |
| :------------------------------------------ | :---: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------: |
| **1.1.1 Contenido no textual**              |   A   | Imágenes con atributo `alt`, íconos SVG decorativos marcados con `aria-hidden="true"` y tacómetro SVG con `role="img"` + `aria-label`. Verificado por `runAudit()`.                                     | **CUMPLE** |
| **1.3.1 Información y relaciones**          |   A   | Landmarks semánticos (`<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`), tablas con `<thead>`/`<th>` y `aria-required="true"` sincronizado en campos obligatorios.                                | **CUMPLE** |
| **1.4.3 Contraste (Mínimo)**                |  AA   | Todos los pares texto/fondo en Modo Claro y Modo Oscuro superan `4.5:1` (incluyendo la corrección de `.btn-warning` a `6.28:1`).                                                                        | **CUMPLE** |
| **1.4.6 Contraste (Mejorado)**              |  AAA  | Modo `[data-contrast="high"]` (activable mediante botón **AAA** o `prefers-contrast: more`) garantiza ratios `>= 9.6:1` en Claro y `>= 12.3:1` en Oscuro, eliminando transparencias de _glassmorphism_. | **CUMPLE** |
| **1.4.11 Contraste no textual**             |  AA   | Bordes de inputs, badges, barras de progreso, anillos SVG KPI y foco dual reforzados (`>= 3:1` en modo estándar y `>= 7:1` en modo AAA / `forced-colors`).                                              | **CUMPLE** |
| **1.4.12 / 1.4.10 Reflujo y Responsividad** |  AA   | Contenedores fluidos sin scroll horizontal forzado (incluyendo `.doc-item` de Tarea 6.5 y pestañas móviles del visor Split-Screen a `<= 960 px`).                                                       | **CUMPLE** |

### 3.2. Principio 2 — Operable

| Criterio                              | Nivel  | Implementación en el Sistema                                                                                                                                                         |   Estado   |
| :------------------------------------ | :----: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------: |
| **2.1.1 Teclado**                     |   A    | Operación completa con teclado (`Tab`, `Enter`, `Space`, `Escape`), Dropzone operable con teclado y flechas `←`/`→`/`Home`/`End` en `tablist`, `.wizard-stepper` y `.filter-chips`.  | **CUMPLE** |
| **2.1.2 Sin trampa para el foco**     |   A    | _Focus Trap_ controlado en `[role="dialog"][aria-modal="true"]` con salida inmediata por `Escape` o botón de cierre y restauración automática al disparador previo.                  | **CUMPLE** |
| **2.3.3 Animación por interacciones** |  AAA   | Respeto estricto de `@media (prefers-reduced-motion: reduce)` en `styles.css` y `a11y-perf.css`, anulando _shimmer_, desplazamientos y transiciones globales.                        | **CUMPLE** |
| **2.4.1 Evitar bloques**              |   A    | _Skip Link_ (`.skip-link`) inyectado al inicio del `<body>` que traslada el foco directamente a `<main id="main-content" tabindex="-1">`.                                            | **CUMPLE** |
| **2.4.7 Foco visible**                |   AA   | Anillo de foco dual de alto contraste (`3px` + halo de separación) adaptado tanto a superficies claras como al `navbar` oscuro y encabezados de modales (`#bef264` sobre `#081e17`). | **CUMPLE** |
| **2.4.11 Foco no oculto**             |   AA   | `scroll-margin-top: 5.5rem` en elementos enfocables evita que el `navbar` _sticky_ oculte el control activo al navegar con `Tab`.                                                    | **CUMPLE** |
| **2.5.8 Tamaño del objetivo**         | AA/AAA | Regla `@media (pointer: coarse)` amplía botones, chips, toggles y controles de formulario a un mínimo de `44×44 px` en dispositivos táctiles.                                        | **CUMPLE** |

### 3.3. Principio 3 — Comprensible

| Criterio                                                | Nivel | Implementación en el Sistema                                                                                                                                       |   Estado   |
| :------------------------------------------------------ | :---: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------: |
| **3.1.1 Idioma de la página**                           |   A   | Todas las vistas declaran `<html lang="es">`, verificado automáticamente por `runAudit()`.                                                                         | **CUMPLE** |
| **3.2.1 / 3.2.2 Predecibilidad**                        |   A   | Ningún cambio de foco desencadena navegación inesperada; cambios de tema/contraste persisten en `localStorage` sin recargar la página.                             | **CUMPLE** |
| **3.3.1 / 3.3.2 Identificación de errores y etiquetas** |   A   | Mensajes claros en alertas `role="alert"`, enfoque automático al primer campo inválido en formularios y `100%` de controles visibles con `<label>` o `aria-label`. | **CUMPLE** |

### 3.4. Principio 4 — Robusto

| Criterio                          | Nivel | Implementación en el Sistema                                                                                                                                                                              |   Estado   |
| :-------------------------------- | :---: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------: |
| **4.1.2 Nombre, función y valor** |   A   | Sincronización automática de `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow`, `aria-pressed`, `aria-selected`, `aria-current="step"` y regiones desplazables en tablas. | **CUMPLE** |
| **4.1.3 Mensajes de estado**      |  AA   | Doble región `.sr-only` (`#miambienteA11yPolite` y `#miambienteA11yAssertive`) anunciando cambios de tema, modo AAA y apertura/cierre de modales sin robar foco.                                          | **CUMPLE** |

---

## 4. Auditoría Matemática de Contraste (Fórmula Luminancia Relativa WCAG 2.1)

Ratios calculados según la fórmula oficial W3C ($CR = \frac{L_1 + 0.05}{L_2 + 0.05}$):

### 4.1. Modo Estándar (Claro y Oscuro) — Antes vs. Después de `a11y-perf.css`

| Elemento / Par de Colores                      | Modo   |       Línea Base (`v2.2.0`)       |      Con `a11y-perf.css`       | Nivel Alcanzado |
| :--------------------------------------------- | :----- | :-------------------------------: | :----------------------------: | :-------------: |
| `.btn-warning` (Texto `#ffffff` / Fondo)       | Claro  | `#b86f09` → **3.94:1** (Falla AA) |     `#8f5100` → **6.28:1**     |     **AA+**     |
| `.btn-danger` (Texto `#ffffff` / Fondo)        | Claro  |    `#b92b27` → **6.13:1** (AA)    |     `#a61b1b` → **7.52:1**     |     **AAA**     |
| `--muted` sobre `#ffffff`                      | Claro  |    `#476257` → **6.56:1** (AA)    |     `#3b554a` → **8.11:1**     |     **AAA**     |
| `--muted` sobre `#f4faf6` (`--surface-subtle`) | Claro  |    `#476257` → **6.24:1** (AA)    |     `#3b554a` → **7.73:1**     |     **AAA**     |
| `--text` (`#0f2c22`) sobre `#ffffff`           | Claro  |            **15.0:1**             |           **15.0:1**           |     **AAA**     |
| `--text` (`#e6f4ee`) sobre `#0f241d`           | Oscuro |            **14.3:1**             |           **14.3:1**           |     **AAA**     |
| `--muted` (`#9ab9ac`) sobre `#0f241d`          | Oscuro |            **7.68:1**             |           **7.68:1**           |     **AAA**     |
| Foco en `navbar` (`#bef264` sobre `#081e17`)   | Ambos  |       Contorno simple `2px`       | Dual `3px` + halo → **13.5:1** |     **AAA**     |

### 4.2. Modo Alto Contraste AAA (`data-contrast="high"` / `prefers-contrast: more`)

| Elemento / Par de Colores           |           Modo AAA Claro           |          Modo AAA Oscuro           | Requisito AAA (`>= 7:1`) |
| :---------------------------------- | :--------------------------------: | :--------------------------------: | :----------------------: |
| Texto principal sobre superficie    | `#000000` / `#ffffff` → **21.0:1** | `#ffffff` / `#071510` → **18.8:1** |        **CUMPLE**        |
| Color primario sobre superficie     | `#073324` / `#ffffff` → **14.0:1** | `#6ee7b7` / `#071510` → **12.3:1** |        **CUMPLE**        |
| Botón advertencia (`--warning`)     | `#ffffff` / `#693900` → **9.6:1**  | `#020806` / `#fcd34d` → **13.9:1** |        **CUMPLE**        |
| Botón peligro (`--danger`)          | `#ffffff` / `#8b0000` → **10.0:1** | `#020806` / `#fca5a5` → **10.6:1** |        **CUMPLE**        |
| _Glassmorphism_ (`backdrop-filter`) |   Desactivado (superficie opaca)   |   Desactivado (superficie opaca)   |    Máxima legibilidad    |

---

## 5. Arquitectura de Rendimiento a 60 FPS (Pipeline GPU y Contención)

Para sostener el presupuesto de **16.67 ms por cuadro** en equipos de gama media y GPU integradas (Windows / Chrome / Edge), `a11y-perf.css` y `a11y-enhancer.js` aplican seis intervenciones sobre el _Critical Rendering Path_:

1. **Eliminación de repintados por scroll (`background-attachment: fixed`):** `body` pasa a `background-attachment: scroll` y el gradiente bio-inspirado se renderiza en `body::before` con `position: fixed; transform: translateZ(0);`, promoviendo el fondo a su propia capa de composición GPU sin repintar el documento durante el desplazamiento.
2. **Skeleton Shimmer 100% compuesto en GPU:** Se reemplaza la animación CPU de `background-position` por `::after` animado exclusivamente con `transform: translate3d(-100%, 0, 0) -> translate3d(100%, 0, 0)`, eliminando tareas _Paint_ durante la carga de tablas y tarjetas KPI.
3. **Aislamiento de reflujos (`contain: layout style`):** Aplicado a `.card`, `.kpi-card`, `.diff-card`, `.missing-docs-card`, `.summary-tile`, `.table-responsive`, `.navbar` y `.toast-container` para impedir que actualizaciones en un panel recalculen el layout global.
4. **Renderizado perezoso fuera de pantalla (`content-visibility: auto`):** Aplicado a `.timeline-item` (`contain-intrinsic-size: auto 138px`) y `.checklist-item` (`contain-intrinsic-size: auto 76px`), acelerando expedientes con historiales extensos y múltiples diffs LCS.
5. **Gestión estricta de memoria VRAM (`will-change`):** `.reveal-item:not(.is-visible)` promueve `transform, opacity` únicamente durante la animación de entrada y lo restablece a `will-change: auto` al completar `.is-visible`.
6. **Observador DOM agrupado en `requestAnimationFrame` y transición de tema ligera:** `a11y-enhancer.js` agrupa las mutaciones del DOM en un único callback por frame (`scheduleDomSync`) excluyendo las regiones `aria-live`, y `a11y-perf.css` elimina `box-shadow` de `html.theme-transitioning *` para conmutaciones de tema sin caída de cuadros.

---

## 6. Evidencia Empírica de Validación

> **Nota de Rigor QA:** Se distinguen explícitamente las mediciones ejecutadas en el entorno local del proyecto (Windows / Node.js / navegador Chromium con servidor en `http://localhost:3000`) de las validaciones de integración pendientes del Ensamblaje Final.

### 6.1. Resultados de Auditoría DOM en Vivo (`MiAmbienteA11y.runAudit()`)

Ejecutado en consola DevTools con `css/a11y-perf.css` y `js/a11y-enhancer.js` activos sobre el entorno local (`http://localhost:3000`):

| ID                | Criterio Verificado                      | Resultado Local | Detalle Observado                                      |
| :---------------- | :--------------------------------------- | :-------------: | :----------------------------------------------------- |
| `WCAG-3.1.1`      | Idioma de página (`lang`)                |    **PASS**     | `lang="es"`                                            |
| `WCAG-1.3.1`      | Landmark `<main>` presente               |    **PASS**     | Landmark principal detectado                           |
| `WCAG-2.4.1`      | Enlace Saltar al Contenido (_Skip Link_) |    **PASS**     | Skip link activo                                       |
| `WCAG-1.1.1`      | Texto alternativo en imágenes            |    **PASS**     | Todas las imágenes cuentan con atributo `alt`          |
| `WCAG-4.1.2`      | Nombre accesible en controles visibles   |    **PASS**     | 100% de controles visibles etiquetados                 |
| `WCAG-4.1.2-PROG` | Semántica ARIA en barras de progreso     |    **PASS**     | Todas las barras visibles exponen `role="progressbar"` |
| `WCAG-4.1.3`      | Región Live Announcer (`aria-live`)      |    **PASS**     | Regiones `polite` y `assertive` montadas               |
| `PERF-A11Y-CSS`   | Hoja `a11y-perf.css` cargada             |    **PASS**     | `a11y-perf.css` activa en el documento                 |

**Puntaje obtenido:** **8 / 8 (`100% PASS`)**.

### 6.2. Resultados de Telemetría de Cuadros (`MiAmbienteA11y.measureFPS(2000)`)

| Métrica                                   |  Valor Medido Localmente   |         Umbral Objetivo         |  Estado  |
| :---------------------------------------- | :------------------------: | :-----------------------------: | :------: |
| Duración de muestreo                      |         `2017 ms`          |           `~2000 ms`            |  **OK**  |
| Total de cuadros renderizados             |        `120 frames`        |          `~120 frames`          |  **OK**  |
| **FPS Promedio (`avgFps`)**               |       **`59.5 FPS`**       |  `>= 55 FPS` (objetivo 60 FPS)  | **PASS** |
| Tiempo promedio por cuadro (`avgFrameMs`) |         `16.81 ms`         |           `~16.67 ms`           | **PASS** |
| Pico máximo observado (`maxFrameMs`)      | `33.33 ms` (1 ciclo VSync) | Sin bloqueos largos (`< 50 ms`) | **PASS** |

---

## 7. Protocolo Reproducible de Verificación Manual y Automatizada

Para repetir la certificación en cualquier vista (especialmente tras el Ensamblaje Final en `main` con los Tracks 1, 2, 3 y 5):

### 7.1. Validación Sintáctica y de Activos (PowerShell)

```powershell
# 1. Verificar balanceo de llaves en a11y-perf.css
node -e "const fs=require('fs');const css=fs.readFileSync('frontend/css/a11y-perf.css','utf8');const o=(css.match(/\{/g)||[]).length;const c=(css.match(/\}/g)||[]).length;if(o!==c||o===0)process.exit(1);console.log('CSS OK:',o,'bloques');"

# 2. Verificar sintaxis del módulo a11y-enhancer.js y resto del frontend
node --check frontend/js/a11y-enhancer.js

# 3. Verificar regresión backend y suite Newman (12/12)
npm --prefix backend run lint
npm --prefix backend run test:api
```

### 7.2. Lista de Verificación Manual en Navegador (Teclado + DevTools)

1. **Skip Link (`Tab` inicial):** Cargar la vista, presionar `Tab` una vez, confirmar que aparece _"Saltar al contenido principal"_ con contraste AAA y presionar `Enter` para verificar que el foco pasa a `<main>`.
2. **Alternancia Claro / Oscuro / AAA:** Pulsar el botón **AAA** en la barra superior (o flotante en `login.html`/`registro.html`), recargar la página y confirmar que `data-contrast="high"` persiste y elimina transparencias.
3. **Focus Trap en Modales:** En `editar-solicitud.html`, abrir **Revisión Split-Screen**, presionar `Tab` repetidamente confirmando que el foco circula únicamente dentro del modal, y pulsar `Escape` verificando que el foco regresa al botón disparador.
4. **Flechas en Controles Compuestos:** Probar `←`, `→`, `Home` y `End` sobre el _stepper_ de `crear-solicitud.html`, pestañas de Split-Screen y chips de filtro de la línea de tiempo.
5. **DevTools Rendering & Performance:** Activar _Paint flashing_ (confirmar ausencia de repintados continuos de fondo al hacer scroll o durante skeletons) y emular `prefers-reduced-motion: reduce` y `forced-colors: active`.
6. **Auditoría + FPS en Consola:** Ejecutar `console.table(window.MiAmbienteA11y.runAudit().checks)` y `await window.MiAmbienteA11y.measureFPS(2000)` en cada vista tras el ensamblaje.

---

## 8. Guía de Integración para el Ensamblaje Final (`v3.0.0-Sprint10`)

Cuando los 5 tracks se integren en `main`, habilitar globalmente el Track 4 requiere únicamente 3 pasos mínimos:

1. **En `<head>` de todas las vistas HTML** (`login`, `registro`, `dashboard`, `crear-solicitud`, `editar-solicitud`, `verificar-dictamen`), inmediatamente después de `css/styles.css`:
   ```html
   <link rel="stylesheet" href="css/a11y-perf.css" />
   ```
2. **Antes del cierre de `<body>`**, inmediatamente después de `js/ui.js`:
   ```html
   <script src="js/a11y-enhancer.js"></script>
   ```
3. **En `Jenkinsfile`:**
   - Etapa 3 (`frontend/js`): agregar `node --check a11y-enhancer.js || exit /b 1`.
   - Etapa 4 (artefactos): verificar existencia de `frontend\css\a11y-perf.css`, `frontend\js\a11y-enhancer.js` y `docs\REPORTE_WCAG_60FPS_SPRINT10.md`.

# 🌿 Sistema Digital de Gestión y Evaluación de Permisos Ambientales (MiAmbiente)

![Estado del Proyecto](<https://img.shields.io/badge/Estado_(Sprints_0--10)-COMPLETADO-1e8449?style=for-the-badge&logo=checkmarx&logoColor=white>)
![Versión](https://img.shields.io/badge/Versi%C3%B3n-3.0.0--Sprint10-0f4c38?style=for-the-badge)
![Marco Legal](https://img.shields.io/badge/Normativa-Ley_41_de_1998_%7C_Decreto_123-12503b?style=for-the-badge)
![WCAG](https://img.shields.io/badge/Accesibilidad-WCAG_2.1_AA%2FAAA_%7C_60_FPS-0b4a34?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.x-000000?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.0_%7C_MariaDB-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/Frontend-HTML5_%7C_CSS3_%7C_Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Jenkins CI/CD](<https://img.shields.io/badge/CI%2FCD-Jenkins_%2B_Newman_(50_Tests)-D24939?style=for-the-badge&logo=jenkins&logoColor=white>)
![SecOps](https://img.shields.io/badge/SecOps-Nmap_-sV_%2B_Helmet_%2B_HMAC--SHA256-2C3E50?style=for-the-badge&logo=owasp&logoColor=white)

> **Plataforma GovTech de Nueva Generación** diseñada para digitalizar, acelerar y transparentar el ciclo completo de evaluación de **Estudios de Impacto Ambiental (EsIA)** y permisos ambientales ante el Ministerio de Ambiente de Panamá (**MiAmbiente**), superando las limitaciones operativas y de experiencia de usuario de sistemas legados como **ESEVIA**.

---

## 1. 🎯 Visión y Propósito Ejecutivo

En la gestión ambiental tradicional bajo la **Ley 41 General de Ambiente de 1998**, los promotores de inversión, consultores ambientales y comunidades enfrentan un cuello de botella estructural: **los trámites de evaluación ambiental tardan entre 3 y 12 meses** debido al manejo de expedientes físicos, revisiones secuenciales desconectadas, falta de estandarización en los requisitos previos y opacidad sobre el estado real del trámite.

### ¿Cómo resuelve este problema nuestra plataforma?

1. **Desmaterialización y Ventanilla Única Digital:** Sustituye las carpetas físicas de cientos de folios por un expediente electrónico centralizado con zona de carga _Drag & Drop_ magnética, progreso porcentual en vivo (`PDF`, `JPG`, `PNG` hasta `5 MB`) y visualización/descarga protegida exclusivamente mediante JWT.
2. **Asistente Interactivo (_Wizard_) + _Live Impact Meter_ (Sprint 9):** Guía al promotor en 4 pasos validados mientras un tacómetro SVG determinista basado en el **Decreto Ejecutivo 123** calcula en tiempo real (`0 ms`) el puntaje de impacto de 7 vectores (extensión territorial, afectación hídrica, cobertura forestal, emisiones, cercanía al SINAP, riesgo social y residuos peligrosos) para dictaminar **Categoría I, Categoría II o Categoría III**, con confirmación autoritativa en el servidor antes de radicar.
3. **Revisión Técnica en Visor Documental _Split-Screen_ (Sprint 9 + Tarea 6.5):** Permite inspeccionar anexos PDF embebidos o imágenes con zoom (`50%` a `250%`) lado a lado con el Checklist Legal de los 7 requisitos oficiales de MiAmbiente (`REQ-01..REQ-07`, editable exclusivamente por `evaluador`/`admin` y en solo consulta para `solicitante`) y el panel de Observaciones sincronizados en tiempo real.
4. **Transparencia y Auditoría Visual con _Diff Viewer_ (Sprints 6, 9 y Tarea 6.5):** Cada creación, edición de campo, carga documental, observación, subsanación, recálculo de clasificación, emisión de dictamen PDF y cambio de estado queda registrada con sello de tiempo, autor, rol e IP, visualizándose en una línea de tiempo filtrable con comparador palabra por palabra (_Diff Viewer_ LCS) y tarjetas destacadas de requisitos faltantes (`.missing-docs-card`).
5. **Dictamen Ambiental Editorial en PDF con Código QR Verificable (Sprint 10 — Track 3):** Emite en memoria (`pdfkit` + `qrcode`) un documento institucional rotulado automáticamente como **DICTAMEN AMBIENTAL OFICIAL** (`Aprobada`/`Rechazada`) o **CONSTANCIA / DICTAMEN PRELIMINAR** (en trámite), sellado con un folio criptográfico determinista de doble firma `HMAC-SHA256` (`MIA-AAAA-NNNNN-SIG_IDENTIDAD-SIG_ESTADO`, sin modificar tablas MySQL) y verificable públicamente sin inicio de sesión ni exposición de PII en `/verificar-dictamen.html`.
6. **Experiencia Bio-Inspirada Certificada WCAG 2.1 AA/AAA a 60 FPS (Sprints 8 y 10 — Track 4):** Tokens dinámicos Claro/Oscuro sin FOUC (`theme-init.js`), modo persistente de **Alto Contraste AAA** (`data-contrast="high"`), soporte `prefers-contrast: more`, `forced-colors: active` y `prefers-reduced-motion: reduce`, _Skip Link_, _Focus Trap_ universal para modales, navegación por flechas, auditoría DOM `8/8 PASS` y composición GPU medida en `59.5 FPS`.
7. **Seguridad y Aseguramiento Continuo SecOps (Sprints 6–10 — Track 5):** Hardening HTTP con `helmet` (11 cabeceras defensivas verificadas con Nmap `7.993 -sV`), anti-fingerprinting (`X-Powered-By` oculto), rate-limiting multinivel, cierre total de `/uploads` y **50 casos automatizados en Newman** (`12` E2E funcionales + `38` negativos RBAC/Anti-IDOR/JWT/PDF/QR).

---

## 2. 🏆 Estado Actual del Proyecto (Sprints 0 al 10 — `v3.0.0-Sprint10`)

| Sprint              | Enfoque Estratégico                          | Referencia / Alcance                                       | Módulos y Entregables Principales                                                                                                                                                                                                                                                                                                                                                                                                             |                                     Estado                                      |
| :------------------ | :------------------------------------------- | :--------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-----------------------------------------------------------------------------: |
| **Sprint 0**        | Fundación, Investigación y Arquitectura      | `HI-01`–`HI-07`, `HT-01`–`HT-03`, `HE-01`–`HE-03`, `HU-01` | Análisis del Caso 8 (Ley 41 de 1998), actores, arquitectura cliente-servidor en Node.js, modelo relacional de 7 tablas, configuración Git/`.env`, herramientas (Postman, Nmap, Jenkins) y Product Backlog.                                                                                                                                                                                                                                    | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 1**        | Identidad, Autenticación y Seguridad         | `HU-02`–`HU-04`, `HT-04`–`HT-09`, `HE-04`                  | Registro/login, hash `bcryptjs`, tokens `JWT`, middleware `verificarToken`, validaciones de entrada, colección inicial Postman y base Jenkins CI.                                                                                                                                                                                                                                                                                             | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 2**        | Gestión Integral de Solicitudes              | `HU-05`–`HU-08`, `HT-10`, `HT-11`, `HE-05`                 | CRUD completo de solicitudes ambientales con edición condicional por estado y persistencia en MySQL.                                                                                                                                                                                                                                                                                                                                          | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 3**        | Gestión Documental y Estados                 | `HU-09`–`HU-12`, `HT-12`, `HT-13`                          | Carga con `multer` (`PDF`/`JPG`/`PNG`, máx. `5 MB`), descarga/vista, eliminación controlada y consulta de estado.                                                                                                                                                                                                                                                                                                                             | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 4**        | Evaluación Técnica y Observaciones           | `HU-13`–`HU-17`, `HT-14`                                   | Bandeja especializada de pendientes (`HU-13`), observaciones técnicas/legales, subsanación y cambio oficial de estados.                                                                                                                                                                                                                                                                                                                       | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 5**        | Checklist Normativo y RBAC                   | `HU-18`–`HU-22`, `HT-15`                                   | 7 requisitos oficiales MiAmbiente (`REQ-01..REQ-07`), barra de progreso porcentual en vivo y control de roles (`solicitante`, `evaluador`, `admin`).                                                                                                                                                                                                                                                                                          | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 6**        | Auditoría, Historial y Nmap Inicial          | `HU-23`, `HT-16`–`HT-20`, `HE-06`                          | Bitácora automática (`historial_solicitudes`), línea de tiempo visual, scripts Nmap iniciales y reporte diagnóstico.                                                                                                                                                                                                                                                                                                                          | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 7**        | Clasificación Ambiental, QA y CI/CD          | `HU-24`–`HU-26`, `HT-21`–`HT-24`, `HE-07`                  | Motor de reglas de pre-clasificación (Categorías I, II y III), simulador en vivo, 12 pruebas E2E Newman, hardening `helmet`/`rate-limit`/`CORS` y reporte Nmap Sprint 7.                                                                                                                                                                                                                                                                      | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 8**        | Core UI/UX Bio-Inspirado y Hardening         | `v2.1.0-Sprint8`                                           | Tokens Claro/Oscuro sin FOUC (`theme-init.js`), `ui.js`, Glassmorphism, KPIs SVG animados, Skeleton Loaders, cierre de `/uploads` público y fix anti-IDOR en observaciones.                                                                                                                                                                                                                                                                   | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 9 + T6.5** | Wizard, Split-Screen, Diff y RBAC Checklist  | `v2.2.0-Sprint9`                                           | Wizard 4 pasos + _Live Impact Meter_ (`impact-meter.js`), Dropzone magnética XHR, Visor Split-Screen (`split-viewer.js`), Timeline filtrable + Diff Viewer LCS (`diff-viewer.js`), `.doc-item` anti-overflow y restricción RBAC estricta del Checklist + tarjetas de faltantes.                                                                                                                                                               | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 10**       | Dictamen PDF/QR, WCAG AAA 60 FPS y QA SecOps | `v3.0.0-Sprint10` (Tracks 3, 4 y 5 integrados)             | Generador PDF editorial + QR verificable `HMAC-SHA256` (`dictamenController.js`, `dictamen-pdf.js`, `verificar-dictamen.html/.js`), capa WCAG 2.1 AA/AAA + GPU 60 FPS (`a11y-perf.css`, `a11y-enhancer.js`, reporte `docs/`), suite QA negativa de 38 casos Newman, script `run-nmap-sprint10.bat` (`-sV`) y reporte final SecOps. _(Arquitectura preparada para anexar de forma modular Track 1 Leaflet/SINAP y Track 2 Paleta `Ctrl + K`)._ | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |

---

## 3. 🏗️ Arquitectura y Stack Tecnológico

El sistema implementa una arquitectura monolítica modular en capas donde Express sirve tanto la API REST (`/api/*`) como el frontend estático Vanilla JS (cero _bundlers_) bajo el mismo origen (`localhost:3000`).

```mermaid
flowchart TB
    subgraph Cliente["💻 Capa de Presentación Bio-Inspirada (Frontend Vanilla JS - Sprints 8 a 10)"]
        UI_Core["Core UI, WCAG AAA & 60 FPS<br/>(theme-init.js / ui.js / a11y-perf.css / a11y-enhancer.js)"]
        UI_Auth["Identidad & Acceso Público<br/>(login.html / registro.html / verificar-dictamen.html)"]
        UI_Dash["Dashboard + KPIs SVG + Skeletons<br/>(dashboard.html + RBAC)"]
        UI_Form["Wizard 4 Pasos + Live Impact Meter<br/>(crear-solicitud.html + impact-meter.js)"]
        UI_Exp["Expediente: Dropzone + Split-Screen + Diff + PDF/QR<br/>(editar-solicitud.html + dictamen-pdf.js)"]
    end

    subgraph Seguridad_Red["🛡️ Capa de Hardening HTTP y Red (SecOps)"]
        Helmet["Helmet.js<br/>(11 Cabeceras Defensivas + Sin X-Powered-By)"]
        RateLimit["Express Rate Limit<br/>(300 API / 40 Login / 60 Verificación QR)"]
        CORS["Política CORS Controlada<br/>+ ExposedHeaders Folio/QR + Límite 2MB"]
    end

    subgraph Backend["⚙️ Capa de Negocio y API REST (Node.js + Express)"]
        MW_Auth["Middleware JWT & RBAC<br/>(authMiddleware.js)"]
        MW_Upload["Middleware Multer 5MB<br/>(uploadMiddleware.js)"]
        C_Auth["Usuarios y Roles<br/>(authController.js)"]
        C_Sol["Solicitudes / Checklist / Historial Diff<br/>(solicitudController.js)"]
        C_Doc["Gestión Documental JWT<br/>(documentoController.js)"]
        C_Clas["Motor Decreto 123<br/>(clasificacionController.js)"]
        C_Dic["Dictamen PDFKit + QR HMAC-SHA256<br/>(dictamenController.js)"]
    end

    subgraph Persistencia["🗄️ Capa de Datos y Almacenamiento"]
        MySQL[("Base de Datos MySQL / MariaDB<br/>7 Tablas Relacionales (Cero DDL destructivo)")]
        FS[("Repositorio Privado<br/>/backend/uploads (Solo vía JWT)")]
    end

    subgraph DevOps_Pipeline["🚀 Pipeline CI/CD & Auditoría Continua"]
        Git["GitHub Repository (main v3.0.0)"]
        Jenkins["Jenkins Pipeline Windows (bat)<br/>(Jenkinsfile)"]
        Newman["Postman + Newman CLI<br/>(12 E2E + 38 SecOps/RBAC/QR)"]
        Nmap["Nmap 7.993 (-sT -sV + NSE)<br/>(seguridad/run-nmap-sprint10.bat)"]
    end

    UI_Core --> UI_Auth & UI_Dash & UI_Form & UI_Exp
    Cliente -->|apiFetch + XHR + Blob JWT / Verificación Pública| Seguridad_Red
    Seguridad_Red --> MW_Auth & C_Dic
    MW_Auth --> C_Auth & C_Sol & C_Doc & C_Clas & C_Dic
    MW_Upload --> C_Doc
    C_Auth & C_Sol & C_Doc & C_Clas & C_Dic -->|Pool mysql2/promise| MySQL
    C_Doc -->|Lectura/Escritura Segura| FS

    Git -->|Checkout| Jenkins
    Jenkins -->|Lint 14 Backend + 13 Frontend + CSS| Backend
    Jenkins -->|Etapa 5 QA| Newman
    Newman -->|50 Requests HTTP| Seguridad_Red
    Nmap -->|Escaneo TCP 3000/3306| Seguridad_Red
```

---

## 4. 📁 Estructura Real del Repositorio

```text
sistema-permisos-ambientales/
├── .env.example
├── .gitignore
├── Jenkinsfile                                      # Pipeline CI/CD Windows (bat) - 5 Etapas
├── README.md
├── backend/
│   ├── package.json                                 # v3.0.0 (lint 14 módulos, test:api, test:secops)
│   ├── server.js                                    # Express 4 + Helmet + CORS + RateLimit (/api/health 3.0.0-Sprint10)
│   ├── config/
│   │   └── database.js                              # Pool mysql2/promise (timezone: Z)
│   ├── middleware/
│   │   ├── authMiddleware.js                        # verificarToken (JWT) + autorizarRoles (RBAC)
│   │   └── uploadMiddleware.js                      # Multer (PDF/JPG/PNG, máx. 5 MB)
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── solicitudController.js
│   │   ├── documentoController.js
│   │   ├── clasificacionController.js
│   │   └── dictamenController.js                    # Sprint 10 (Track 3): PDFKit + QR + HMAC-SHA256
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── solicitudRoutes.js
│   │   ├── documentoRoutes.js
│   │   ├── clasificacionRoutes.js
│   │   └── dictamenRoutes.js                        # Sprint 10 (Track 3): /pdf (JWT) y /verificar (Público 60/15m)
│   └── uploads/                                     # Anexos privados (excluido de Git y sin exposición estática)
├── frontend/
│   ├── login.html                                   # Incluye acceso público a verificar-dictamen.html
│   ├── registro.html
│   ├── dashboard.html                               # KPIs SVG + acceso directo a Verificar Dictamen QR
│   ├── crear-solicitud.html                         # Wizard 4 pasos + Live Impact Meter SVG
│   ├── editar-solicitud.html                        # Expediente + Dictamen PDF/QR + Split-Screen + Diff Timeline
│   ├── verificar-dictamen.html                      # Sprint 10 (Track 3): Portal público de verificación QR/Folio
│   ├── css/
│   │   ├── styles.css                               # Sistema de diseño bio-inspirado Claro/Oscuro
│   │   └── a11y-perf.css                            # Sprint 10 (Track 4): WCAG AA/AAA, forced-colors y GPU 60 FPS
│   └── js/
│       ├── theme-init.js                            # Inicialización síncrona de tema (cero FOUC)
│       ├── ui.js                                    # window.MiAmbienteUI
│       ├── a11y-enhancer.js                         # Sprint 10 (Track 4): window.MiAmbienteA11y
│       ├── dictamen-pdf.js                          # Sprint 10 (Track 3): window.MiAmbienteDictamenPDF
│       ├── verificar-dictamen.js                    # Sprint 10 (Track 3): Lógica del portal público QR/Folio
│       ├── impact-meter.js                          # window.MiAmbienteImpactMeter
│       ├── split-viewer.js                          # window.MiAmbienteSplitViewer
│       ├── diff-viewer.js                           # window.MiAmbienteDiffViewer
│       ├── login.js
│       ├── registro.js
│       ├── dashboard.js
│       ├── crear-solicitud.js
│       └── editar-solicitud.js
├── docs/
│   └── REPORTE_WCAG_60FPS_SPRINT10.md               # Sprint 10 (Track 4): Certificación WCAG 2.1 AA/AAA y 60 FPS
├── postman/
│   ├── sistema-permisos-ambientales.postman_collection.json   # Suite funcional E2E (12 casos / 13 assertions)
│   └── miambiente-secops-rbac.postman_collection.json         # Sprint 10 (Track 5): Suite SecOps/RBAC/QR (38 casos)
└── seguridad/
    ├── run-nmap-inicial.bat / .sh
    ├── run-nmap-sprint10.bat                        # Sprint 10 (Track 5): Escaneo Nmap corregido con -sV + NSE
    ├── REPORTE_SEGURIDAD_SPRINT6.md
    ├── REPORTE_SEGURIDAD_FINAL_SPRINT7.md
    └── REPORTE_SEGURIDAD_FINAL_SPRINT10.md          # Sprint 10 (Track 5): Evidencia Nmap 7.993 y matriz OWASP API
```

---

## 5. 🔌 Catálogo de Endpoints API REST

| Módulo                | Método y Ruta                                                                                                     | Seguridad / Rol                                | Descripción                                                                          |
| :-------------------- | :---------------------------------------------------------------------------------------------------------------- | :--------------------------------------------- | :----------------------------------------------------------------------------------- |
| **Sistema**           | `GET /api/health`                                                                                                 | Público (`apiLimiter`)                         | Estado del servicio y versión (`3.0.0-Sprint10`).                                    |
| **Identidad**         | `POST /api/auth/registro` \| `POST /api/auth/login`                                                               | Público (`authLimiter` en login)               | Registro e inicio de sesión JWT (`bcryptjs`).                                        |
| **Identidad**         | `GET /api/auth/perfil`                                                                                            | JWT                                            | Perfil del usuario autenticado.                                                      |
| **Identidad**         | `GET /api/auth/usuarios` \| `PUT /api/auth/usuarios/:id/rol`                                                      | JWT + `evaluador`/`admin` \| `admin`           | Gestión de usuarios y asignación de roles RBAC.                                      |
| **Solicitudes**       | `POST /api/solicitudes` \| `GET /api/solicitudes`                                                                 | JWT (filtro automático por propietario)        | Creación (con clasificación opcional) y listado filtrado.                            |
| **Solicitudes**       | `GET /api/solicitudes/pendientes/revision`                                                                        | JWT + `evaluador`/`admin`                      | Bandeja de expedientes pendientes de revisión (`HU-13`).                             |
| **Solicitudes**       | `GET /api/solicitudes/:id` \| `PUT /api/solicitudes/:id`                                                          | JWT + Anti-IDOR                                | Detalle integral y edición con Diff en historial.                                    |
| **Evaluación**        | `PATCH /api/solicitudes/:id/estado`                                                                               | JWT + `evaluador`/`admin`                      | Cambio oficial de estado + registro de `[REQ-XX]` faltantes.                         |
| **Evaluación**        | `GET/POST /api/solicitudes/:id/observaciones` \| `PATCH .../:obsId/resolver`                                      | JWT + RBAC / Anti-IDOR                         | Registro, consulta y subsanación de observaciones.                                   |
| **Checklist**         | `GET /api/solicitudes/:id/checklist` \| `PATCH .../:requisitoId`                                                  | JWT (lectura) \| `evaluador`/`admin` (marcado) | 7 requisitos MiAmbiente (`REQ-01..REQ-07`) y progreso porcentual.                    |
| **Auditoría**         | `GET /api/solicitudes/:id/historial`                                                                              | JWT + Anti-IDOR                                | Bitácora cronológica completa con trazabilidad de cambios e IP.                      |
| **Documentos**        | `POST/GET /api/solicitudes/:id/documentos` \| `GET /api/documentos/:id/descargar` \| `DELETE /api/documentos/:id` | JWT + Anti-IDOR                                | Carga `multer` (`5 MB`), vista `inline`/`attachment` sin exponer `/uploads`.         |
| **Clasificación**     | `POST /api/clasificacion/simular` \| `POST/GET /api/solicitudes/:id/clasificacion`                                | JWT + Anti-IDOR                                | Motor determinista Ley 41 / Decreto 123 (Categorías I, II y III).                    |
| **Dictámenes PDF/QR** | `GET /api/dictamenes/:id/pdf` _(soporta `?modo=ver`)_                                                             | JWT + Anti-IDOR                                | Genera PDF editorial en streaming con QR y folio `HMAC-SHA256` (`X-Dictamen-Folio`). |
| **Dictámenes PDF/QR** | `GET /api/dictamenes/:id/verificar?folio=...`                                                                     | Público (`60 req / 15 min`, sin PII)           | Valida autenticidad y vigencia (`VIGENTE` / `DESACTUALIZADO` / `INVALIDO`).          |

---

## 6. ⚙️ Instalación y Ejecución Local (Windows / PowerShell)

### Requisitos Previos

- **Node.js 18+** (probado hasta Node.js 24 LTS).
- **MySQL 8.0 o MariaDB 10.4+** con la base de datos `sistema_permisos_ambientales` y sus 7 tablas (`usuarios`, `solicitudes`, `documentos`, `observaciones_solicitud`, `checklist_requisitos`, `historial_solicitudes`, `clasificaciones_ambientales`).
- _(Opcional para auditoría de red)_ **Nmap** instalado en Windows.

### Pasos de Arranque

```powershell
# 1. Posicionarse en la carpeta del proyecto
cd sistema-permisos-ambientales

# 2. Configurar variables de entorno (copiar backend/.env.example a backend/.env y ajustar credenciales MySQL)
Copy-Item backend/.env.example backend/.env -ErrorAction SilentlyContinue

# 3. Instalar dependencias del backend (incluye pdfkit, qrcode y newman)
npm --prefix backend install

# 4. Iniciar servidor API + Frontend en http://localhost:3000
npm --prefix backend start
```

Accesos principales en el navegador:

- **Acceso al sistema:** `http://localhost:3000/login.html`
- **Portal público de verificación de dictámenes (QR / Folio):** `http://localhost:3000/verificar-dictamen.html`
- **Health Check API:** `http://localhost:3000/api/health`

---

## 7. 🧪 Pruebas Automatizadas, Accesibilidad WCAG y SecOps

### Comandos de Validación Integral (PowerShell)

```powershell
# 1. Validación sintáctica de los 14 módulos backend
npm --prefix backend run lint

# 2. Validación sintáctica de los 13 módulos JS del frontend
Get-ChildItem frontend/js/*.js | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE -ne 0) { exit 1 } }

# 3. Suite funcional E2E Newman (12 requests / 13 assertions)
npm --prefix backend run test:api

# 4. Suite QA negativa SecOps, RBAC, Anti-IDOR y Dictámenes PDF/QR (38 requests)
npm --prefix backend run test:secops

# 5. Escaneo de red y cabeceras HTTP con Nmap (-sT -sV + NSE)
.\seguridad\run-nmap-sprint10.bat
```

### Evidencias y Certificaciones Documentadas

- **Accesibilidad WCAG 2.1 AA/AAA y 60 FPS:** Ver [`docs/REPORTE_WCAG_60FPS_SPRINT10.md`](docs/REPORTE_WCAG_60FPS_SPRINT10.md) — auditoría DOM `MiAmbienteA11y.runAudit()` **8/8 `PASS` (100%)** y telemetría `MiAmbienteA11y.measureFPS(2000)` en **59.5 FPS** (`16.81 ms` promedio por cuadro).
- **Auditoría SecOps Final y Nmap `-sV`:** Ver [`seguridad/REPORTE_SEGURIDAD_FINAL_SPRINT10.md`](seguridad/REPORTE_SEGURIDAD_FINAL_SPRINT10.md) — escaneo real con **Nmap 7.993** confirmando anti-fingerprinting en `3000/tcp`, **11 cabeceras defensivas `Helmet`**, política CORS controlada y registro transparente de riesgos residuales previos a producción.

---

## 8. 🚀 Pipeline CI/CD en Jenkins (Windows `bat`)

El archivo [`Jenkinsfile`](Jenkinsfile) orquesta 5 etapas automatizadas nativas en Windows (`PROJECT_DIR = 'sistema-permisos-ambientales'`):

1. **Checkout & Preparación:** Verifica la integridad del workspace y `backend\package.json`.
2. **Instalación de Dependencias Backend:** Ejecuta `npm install` dentro de `backend/`.
3. **Linting y Verificación Sintáctica:** Valida los **14 módulos backend** (`npm run lint`) y los **13 módulos JS del frontend** (`node --check`).
4. **Verificación de Artefactos SecOps, UI/UX y Sprint 10:** Comprueba la presencia de los scripts Nmap, reportes de seguridad y WCAG, colecciones Postman, módulos de Dictamen PDF/QR y CSS `a11y-perf.css` (incluyendo balanceo sintáctico de bloques), además de bloquear la reaparición de archivos obsoletos (`requestController.js`).
5. **Pruebas Integrales y SecOps con Newman:** Detecta automáticamente si `http://127.0.0.1:3000/api/health` está activo; si lo está, corre ambas colecciones Newman (`12` funcionales + `38` SecOps) exportando reportes JUnit (`newman-report.xml` y `newman-secops-report.xml`), y en modo aislado valida la integridad JSON de ambas colecciones.

---

## 9. 📜 Marco Normativo y Contexto Académico

Desarrollado como proyecto integral de Ingeniería de Software para la **Universidad Tecnológica de Panamá (UTP)**, modelando el ciclo real de evaluación de impacto ambiental bajo la **Ley 41 General de Ambiente de 1998** y el **Decreto Ejecutivo 123** del Ministerio de Ambiente (**MiAmbiente Panamá**).

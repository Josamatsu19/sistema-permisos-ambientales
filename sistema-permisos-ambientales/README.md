# 🌿 Sistema Digital de Gestión y Evaluación de Permisos Ambientales (MiAmbiente)

![Estado del Proyecto](<https://img.shields.io/badge/Estado_(Sprints_0--8)-COMPLETADO-1e8449?style=for-the-badge&logo=checkmarx&logoColor=white>)
![Versión](https://img.shields.io/badge/Versi%C3%B3n-2.1.0--Sprint8-0f4c38?style=for-the-badge)
![Marco Legal](https://img.shields.io/badge/Normativa-Ley_41_de_1998_%7C_Decreto_123-12503b?style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.x-000000?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.0%20%7C%20MariaDB-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/Frontend-HTML5_%7C_CSS3_%7C_Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Jenkins CI/CD](https://img.shields.io/badge/CI%2FCD-Jenkins_%2B_Newman-D24939?style=for-the-badge&logo=jenkins&logoColor=white)
![SecOps](https://img.shields.io/badge/SecOps-Nmap_%2B_Helmet_%2B_RateLimit-2C3E50?style=for-the-badge&logo=owasp&logoColor=white)

> **Plataforma GovTech de Nueva Generación** diseñada para digitalizar, acelerar y transparentar el ciclo completo de evaluación de **Estudios de Impacto Ambiental (EsIA)** y permisos ambientales ante el Ministerio de Ambiente de Panamá (**MiAmbiente**), superando las limitaciones operativas y de experiencia de usuario de sistemas legados como **ESEVIA**.

---

## 1. 🎯 Visión y Propósito Ejecutivo

En la gestión ambiental tradicional bajo la **Ley 41 General de Ambiente de 1998**, los promotores de inversión, consultores ambientales y comunidades enfrentan un cuello de botella estructural: **los trámites de evaluación ambiental tardan entre 3 y 12 meses** debido al manejo de expedientes físicos, revisiones secuenciales desconectadas, falta de estandarización en los requisitos previos y opacidad sobre el estado real del trámite.

### ¿Cómo resuelve este problema nuestra plataforma?

1. **Desmaterialización y Ventanilla Única Digital:** Sustituye las carpetas físicas de cientos de folios por un expediente electrónico centralizado con carga validada de anexos técnicos (PDF, JPG, PNG hasta 5 MB) y descarga/vista previa protegida mediante JWT.
2. **Pre-Clasificación Ambiental Automatizada:** Incorpora un motor algorítmico determinista basado en el **Decreto Ejecutivo 123** que evalúa 7 vectores de impacto (extensión territorial, afectación hídrica, cobertura forestal, emisiones, cercanía al SINAP, riesgo social y residuos peligrosos) para dictaminar en milisegundos si el proyecto corresponde a **Categoría I, Categoría II o Categoría III**.
3. **Rigor Técnico mediante Checklist Legal Interactivo:** Estandariza la revisión interdisciplinaria con los 7 requisitos oficiales de MiAmbiente y cálculo porcentual de cumplimiento en tiempo real.
4. **Transparencia y Trazabilidad Inmutable (Auditoría 360°):** Cada creación, modificación de campo, carga o eliminación documental, observación técnica, subsanación y transición de estado queda registrada automáticamente en una bitácora de auditoría con sello de tiempo, autor, rol e IP de origen.
5. **Experiencia Bio-Inspirada de Alto Contraste (Sprint 8):** Sistema de diseño con tokens dinámicos Claro/Oscuro sin parpadeo inicial (_FOUC_), _Glassmorphism_ sutil, tarjetas KPI con anillos SVG animados, _Skeleton Loaders_, animaciones escalonadas (_Staggered Reveal_) y micro-interacciones reactivas accesibles.

---

## 2. 🏆 Estado Actual del Proyecto (Sprints 0 al 8 Completados)

El núcleo funcional, técnico, de calidad (QA), de seguridad (SecOps) y de experiencia de usuario base (**Sprints 0 al 8**) ha sido completado e integrado.

| Sprint       | Enfoque Estratégico                                | Referencia / Alcance                                             | Módulos y Entregables Principales                                                                                                                                                                                                                                                                       |                                     Estado                                      |
| :----------- | :------------------------------------------------- | :--------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-----------------------------------------------------------------------------: |
| **Sprint 0** | Fundación, Investigación y Arquitectura            | `HI-01` a `HI-07`, `HT-01` a `HT-03`, `HE-01` a `HE-03`, `HU-01` | Análisis del Caso 8 (Ley 41 de 1998), actores, arquitectura cliente-servidor en Node.js, modelo relacional inicial, configuración de Git/`.env`, herramientas (Postman, Nmap, Jenkins), mockups y Product Backlog priorizado.                                                                           | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 1** | Identidad, Autenticación y Seguridad de Acceso     | `HU-02` a `HU-04`, `HT-04` a `HT-09`, `HE-04`                    | Registro e inicio de sesión de usuarios, encriptación con `bcryptjs`, tokens `JWT`, protección de rutas con middleware, validaciones de entrada, pruebas iniciales en Postman y preparación de Jenkins CI.                                                                                              | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 2** | Gestión Integral de Solicitudes Ambientales        | `HU-05` a `HU-08`, `HT-10`, `HT-11`, `HE-05`                     | CRUD completo de solicitudes ambientales (creación, consulta de detalle, edición condicional por estado y listado personalizado), persistencia en MySQL, pruebas API e integración del repositorio con Jenkins.                                                                                         | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 3** | Gestión Documental y Consulta de Estados           | `HU-09` a `HU-12`, `HT-12`, `HT-13`                              | Carga multipropósito de anexos con `multer`, validación MIME (`PDF`, `JPG`, `PNG`) y límite de `5 MB`, descarga/visualización, eliminación controlada por estado, consulta de estado de solicitud y pruebas API documentales.                                                                           | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 4** | Evaluación Técnica y Flujo de Observaciones        | `HU-13` a `HU-17`, `HT-14`                                       | Bandeja especializada de solicitudes pendientes de revisión para evaluadores, emisión de observaciones técnicas/requerimientos legales, subsanación interactiva, actualización oficial de estados (`En Revisión`, `Con Observaciones`, `Aprobada`, `Rechazada`) y pruebas del flujo.                    | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 5** | Checklist Normativo y Control de Acceso (RBAC)     | `HU-18` a `HU-22`, `HT-15`                                       | Inicialización automática de los 7 requisitos oficiales de MiAmbiente por expediente, marcado interactivo de cumplimiento, barra de progreso porcentual en vivo, administración de roles y middleware de autorización (`solicitante`, `evaluador`, `admin`).                                            | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 6** | Auditoría, Historial y Seguridad Inicial (Nmap)    | `HU-23`, `HT-16` a `HT-20`, `HE-06`                              | Tabla y motor de trazabilidad automática (`historial_solicitudes`), línea de tiempo de cambios de datos, estados y observaciones en frontend, scripts de escaneo de puertos/cabeceras con Nmap y reporte diagnóstico de vulnerabilidades iniciales.                                                     | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 7** | Clasificación Ambiental, QA Integral y CI/CD       | `HU-24` a `HU-26`, `HT-21` a `HT-24`, `HE-07`                    | Motor de reglas de pre-clasificación ambiental (Categorías I, II y III con puntaje de impacto), simulador en vivo, suite automatizada de 12 pruebas E2E en Postman/Newman, hardening en `server.js` (`helmet`, `express-rate-limit`, `CORS`), reporte final Nmap y pipeline CI/CD.                      | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |
| **Sprint 8** | Core UI/UX Bio-Inspirado & Endurecimiento Integral | Roadmap Fase 1 (`v2.1.0-Sprint8`)                                | Tokens dinámicos Claro/Oscuro sin _FOUC_ (`theme-init.js` + `styles.css`), librería compartida (`ui.js`), _Glassmorphism_ sutil, tarjetas KPI con anillos SVG animados, _Skeleton Loaders_, _Staggered Reveal_, toasts, mitigación anti-XSS/anti-IDOR, descarga documental autenticada y `Jenkinsfile`. | ![COMPLETADO](https://img.shields.io/badge/COMPLETADO-1e8449?style=flat-square) |

---

## 3. 🏗️ Arquitectura y Stack Tecnológico

El sistema implementa una arquitectura monolítica modular en capas donde Express sirve tanto la API REST (`/api/*`) como el frontend estático Vanilla JS bajo el mismo origen (`localhost:3000`).

```mermaid
flowchart TB
    subgraph Cliente["💻 Capa de Presentación Bio-Inspirada (Frontend Vanilla JS - Sprint 8)"]
        UI_Core["Sistema de Diseño y Core UI<br/>(theme-init.js / ui.js / styles.css)"]
        UI_Auth["Módulo de Identidad<br/>(login.html / registro.html)"]
        UI_Dash["Dashboard + KPIs SVG + Skeletons<br/>(dashboard.html + RBAC)"]
        UI_Form["Creador + Simulador Ambiental<br/>(crear-solicitud.html)"]
        UI_Exp["Expediente, Checklist, Docs JWT y Timeline<br/>(editar-solicitud.html)"]
    end

    subgraph Seguridad_Red["🛡️ Capa de Hardening HTTP y Red (SecOps)"]
        Helmet["Helmet.js<br/>(Cabeceras HTTP Seguras)"]
        RateLimit["Express Rate Limit<br/>(Anti-Brute Force / Anti-DoS)"]
        CORS["Política CORS Restrictiva<br/>+ Límite Payload 2MB"]
    end

    subgraph Backend["⚙️ Capa de Negocio y API REST (Node.js + Express)"]
        MW_Auth["Middleware JWT & RBAC<br/>(authMiddleware.js)"]
        MW_Upload["Middleware Multer 5MB<br/>(uploadMiddleware.js)"]
        C_Auth["Controlador Usuarios/Roles<br/>(authController.js)"]
        C_Sol["Controlador Solicitudes/Checklist/Historial<br/>(solicitudController.js)"]
        C_Doc["Controlador Documental Autenticado<br/>(documentoController.js)"]
        C_Clas["Motor de Reglas MiAmbiente<br/>(clasificacionController.js)"]
    end

    subgraph Persistencia["🗄️ Capa de Datos y Almacenamiento"]
        MySQL[("Base de Datos MySQL / MariaDB<br/>7 Tablas Relacionales")]
        FS[("Repositorio Privado<br/>/backend/uploads (Solo vía JWT)")]
    end

    subgraph DevOps_Pipeline["🚀 Pipeline CI/CD & Auditoría Continua"]
        Git["GitHub Repository"]
        Jenkins["Jenkins Pipeline<br/>(Jenkinsfile)"]
        Newman["Postman + Newman CLI<br/>(12 Tests E2E Automatizados)"]
        Nmap["Nmap Security Scanner<br/>(Auditoría Puertos y Cabeceras)"]
    end

    UI_Core --> UI_Auth & UI_Dash & UI_Form & UI_Exp
    Cliente -->|apiFetch + Bearer JWT| Seguridad_Red
    Seguridad_Red --> MW_Auth
    MW_Auth --> C_Auth & C_Sol & C_Doc & C_Clas
    MW_Upload --> C_Doc
    C_Auth & C_Sol & C_Doc & C_Clas -->|Pool mysql2/promise| MySQL
    C_Doc -->|Lectura/Escritura Segura| FS

    Git -->|Webhook / Push| Jenkins
    Jenkins -->|Lint Backend + Frontend| Backend
    Jenkins -->|Etapa QA| Newman
    Jenkins -->|Etapa SecOps| Nmap
    Newman -->|Pruebas HTTP| Seguridad_Red
    Nmap -->|Escaneo TCP 3000/3306| Seguridad_Red
```

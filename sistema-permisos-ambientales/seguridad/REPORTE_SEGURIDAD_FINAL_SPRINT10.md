# Reporte Final de Seguridad y Aseguramiento de Calidad (SecOps / QA) — Sprint 10 (Track 5)

**Proyecto:** Sistema Digital de Gestión y Evaluación de Permisos Ambientales (MiAmbiente Panamá)  
**Marco Legal:** Ley 41 General de Ambiente de 1998 y Decreto Ejecutivo 123  
**Línea Base Evaluada:** `v2.2.0-Sprint9` (post-Tarea 6.5) + Artefactos Sprint 10  
**Rama / Track:** `feature/s10-qa-secops` (Track 5 — QA Negativo RBAC/SecOps y Auditoría Nmap `-sV`)  
**Fecha de Auditoría:** 3 de diciembre de 2026

---

## 1. Resumen Ejecutivo

El presente informe consolida la postura de seguridad (**SecOps**) y control de calidad (**QA**) alcanzada al cierre del **Sprint 10**, combinando tres fuentes de verificación complementarias:

1. **Escaneo de red, detección de versiones (`-sV`) y auditoría de cabeceras HTTP** ejecutado localmente con **Nmap 7.993** mediante `seguridad/run-nmap-sprint10.bat` el 3 de diciembre de 2026 (`00:31:46`).
2. **Suite QA negativa automatizada en Postman/Newman** (`postman/miambiente-secops-rbac.postman_collection.json`) con **32 solicitudes** que validan resistencia contra fallos de autenticación JWT, inyección SQL, escalada vertical RBAC (incluyendo la regla de Checklist de Tarea 6.5), acceso horizontal IDOR/BOLA, exposición de `/uploads` e inmutabilidad de estados finales.
3. **Revisión estática de arquitectura y código fuente** sobre los controladores, middlewares, servidor Express y módulos Vanilla JS del repositorio.

### Veredicto de Postura SecOps (Entorno de Desarrollo / Evaluación)

| Dimensión Evaluada                                             |         Estado          | Evidencia Principal                                                                                                   |
| :------------------------------------------------------------- | :---------------------: | :-------------------------------------------------------------------------------------------------------------------- |
| **Ocultamiento de Firma Tecnológica (_Anti-Fingerprinting_)**  |       **CUMPLE**        | Nmap `-sV` no logra identificar Express/Node.js en `3000/tcp` (`X-Powered-By` y `Server` ausentes).                   |
| **Cabeceras Defensivas HTTP (`Helmet`) y CORS**                |       **CUMPLE**        | 11 cabeceras de seguridad y política CORS estricta verificadas en vivo por Nmap (`GetRequest` / `HTTPOptions`).       |
| **Control de Acceso Vertical (RBAC) y Horizontal (Anti-IDOR)** |       **CUMPLE**        | 13 pruebas negativas de escalada vertical/horizontal bloqueadas con `HTTP 403` en Newman.                             |
| **Protección de Anexos Privados (`/uploads`)**                 |       **CUMPLE**        | Acceso público estático a `/uploads` eliminado (`HTTP 404`); descarga exclusiva por JWT (`HTTP 401` sin token).       |
| **Integridad y Flujo de Estados Finales**                      |       **CUMPLE**        | Bloqueo `HTTP 400` ante edición, reclasificación o alteración de observaciones en expedientes `Aprobada`/`Rechazada`. |
| **Preparación para Producción (Riesgos Residuales)**           | **CON RECOMENDACIONES** | Se documentan 5 acciones obligatorias previas a despliegue productivo (ver Sección 7).                                |

---

## 2. Evolución del Endurecimiento SecOps (Sprints 6 a 10)

| Fase                     | Controles de Seguridad Incorporados                                                                                                                                                                                                                                                                                                       |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sprint 6**             | Bitácora inmutable de auditoría (`historial_solicitudes` con usuario, rol, transición de estado e `ip_origen`), scripts iniciales Nmap (`run-nmap-inicial.bat/.sh`) y diagnóstico base (`REPORTE_SEGURIDAD_SPRINT6.md`).                                                                                                                  |
| **Sprint 7**             | Hardening de `backend/server.js`: `app.disable("x-powered-by")`, `helmet`, política `cors` controlada, `express-rate-limit` (`300 req/15 min` global en `/api/` y `40 req/15 min` en `/api/auth/login`), límite de payload `2mb` y reporte `REPORTE_SEGURIDAD_FINAL_SPRINT7.md`.                                                          |
| **Sprint 8**             | Cierre total del servicio estático público de `/uploads` (descarga/previsualización exclusiva vía `GET /api/documentos/:id/descargar` con JWT), corrección anti-IDOR en `resolverObservacion`, sanitización anti-XSS centralizada (`MiAmbienteUI.escapeHtml`), eliminación de `requestController.js` obsoleto y control anti-bucle `401`. |
| **Sprint 9 y Tarea 6.5** | Visor Split-Screen consumiendo anexos vía `Blob` autenticado con revocación de memoria (`URL.revokeObjectURL`), Diff Viewer LCS con escape HTML estricto y **restricción RBAC exclusiva de `evaluador`/`admin`** en `PATCH/PUT /api/solicitudes/:id/checklist/:requisitoId` (el `solicitante` conserva acceso de solo lectura).           |
| **Sprint 10**            | Dictamen PDF con doble sello criptográfico `HMAC-SHA256` (`crypto.timingSafeEqual`), verificador público anti-enumeración sin exposición de PII y rate-limiting dedicado (`60 req/15 min`, Track 3); suite QA negativa de 32 casos Newman y script Nmap `-sV` (Track 5).                                                                  |

---

## 3. Evidencia Empírica del Escaneo Nmap (`-sV`)

### 3.1. Parámetros de Ejecución

- **Script ejecutado:** `seguridad/run-nmap-sprint10.bat`
- **Herramienta:** `Nmap 7.993` (Windows)
- **Comando efectivo:**
  ```bat
  nmap -Pn -sT -sV --version-intensity 5 -p 3000,3306 --script=http-headers,http-security-headers,http-methods,http-title -oN seguridad\evidencias\nmap-sprint10-20261203-003145.txt 127.0.0.1
  ```
- **Objetivo y duración:** `localhost (127.0.0.1)` — Host activo (`0.00088 s` latencia), duración total `13.95 s`.

### 3.2. Superficie de Puertos y Servicios Detectados

| Puerto / Proto | Estado | Servicio / Versión (`-sV`)                             | Interpretación SecOps                                                                                                                                                                                                                                                                                                                  |
| :------------- | :----: | :----------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`3000/tcp`** | `open` | `ppp?` _(servicio no reconocido pese a retornar HTTP)_ | **Resultado positivo de anti-fingerprinting:** al suprimir `X-Powered-By: Express` y no emitir cabecera `Server`, Nmap `-sV` no identifica el stack Node.js/Express. Las sondas `GetRequest` y `HTTPOptions` confirman el servicio web endurecido y las sondas `Help`/`NCP` devuelven `HTTP/1.1 400 Bad Request` cerrando la conexión. |
| **`3306/tcp`** | `open` | `mysql` — `MariaDB 5.5.5-10.4.32`                      | **Hallazgo de entorno local (XAMPP):** servicio de base de datos activo para desarrollo local. En producción debe permanecer estrictamente aislado de redes externas (`bind-address = 127.0.0.1` o subred privada, sin acceso `root` sin contraseña y en rama MariaDB LTS vigente).                                                    |

### 3.3. Cabeceras HTTP Defensivas y CORS Verificadas en Vivo (`3000/tcp`)

Captura directa de la respuesta `GetRequest` (`HTTP/1.1 200 OK`) y `HTTPOptions` (`HTTP/1.1 204 No Content`) registradas por Nmap:

| Cabecera HTTP                       | Valor Observado en Nmap                                       | Función Defensiva                                                                  |
| :---------------------------------- | :------------------------------------------------------------ | :--------------------------------------------------------------------------------- |
| `X-Powered-By`                      | _(Ausente)_                                                   | Oculta la firma tecnológica `Express` (`app.disable("x-powered-by")`).             |
| `Cross-Origin-Opener-Policy`        | `same-origin`                                                 | Aísla el contexto de navegación contra ataques _cross-origin_.                     |
| `Cross-Origin-Resource-Policy`      | `same-origin`                                                 | Impide incrustación no autorizada de recursos desde terceros.                      |
| `Origin-Agent-Cluster`              | `?1`                                                          | Solicita aislamiento por origen en el proceso del navegador.                       |
| `Referrer-Policy`                   | `no-referrer`                                                 | Evita fuga de URLs o parámetros sensibles en cabeceras `Referer`.                  |
| `Strict-Transport-Security`         | `max-age=15552000; includeSubDomains`                         | Fuerza transporte HTTPS en navegadores tras despliegue sobre TLS.                  |
| `X-Content-Type-Options`            | `nosniff`                                                     | Bloquea _MIME-type sniffing_ en anexos y respuestas API.                           |
| `X-DNS-Prefetch-Control`            | `off`                                                         | Reduce fuga de metadatos DNS en el cliente.                                        |
| `X-Download-Options`                | `noopen`                                                      | Mitiga apertura insegura directa de descargas en clientes legados.                 |
| `X-Frame-Options`                   | `SAMEORIGIN`                                                  | Protege contra _Clickjacking_ permitiendo únicamente marcos del mismo origen.      |
| `X-Permitted-Cross-Domain-Policies` | `none`                                                        | Bloquea políticas cruzadas de plugins externos.                                    |
| `X-XSS-Protection`                  | `0`                                                           | Desactiva filtros XSS obsoletos del navegador (recomendación moderna de Helmet).   |
| `Access-Control-Allow-Methods`      | `GET,POST,PUT,PATCH,DELETE`                                   | Restringe explícitamente los verbos HTTP permitidos por CORS.                      |
| `Access-Control-Allow-Headers`      | `Content-Type,Authorization`                                  | Restringe cabeceras entrantes a JSON y JWT Bearer.                                 |
| `Access-Control-Expose-Headers`     | `Content-Disposition,X-Dictamen-Folio,X-Dictamen-Verify-Path` | Expone únicamente las cabeceras requeridas para descarga de PDF y verificación QR. |

---

## 4. Cobertura de la Suite QA Negativa Automatizada (Newman)

La colección **`postman/miambiente-secops-rbac.postman_collection.json`** ejecuta **32 solicitudes idempotentes** organizadas en 6 bloques temáticos, complementando la suite funcional principal (`sistema-permisos-ambientales.postman_collection.json`, 12/12):

| Bloque                               | Cantidad | Controles Validados                                                                                                                                                                                                                     | Resultado Esperado |
| :----------------------------------- | :------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------- |
| **A. Cabeceras SecOps y Setup**      |    7     | `/api/health` (ausencia `X-Powered-By`, presencia Helmet y `RateLimit-*`), registro aislado de `solicitanteA`, `solicitanteB`, `evaluador`, creación de expediente y observación base.                                                  | `200` / `201`      |
| **B. Auth, JWT y SQLi**              |    5     | Acceso sin JWT, JWT con firma manipulada, contraseña incorrecta sin fuga de _stack trace_, intento SQLi (`' OR '1'='1' --`) y contraseña débil (`< 6` caracteres).                                                                      | `401` / `400`      |
| **C. Escalada Vertical (RBAC)**      |    7     | `solicitante` bloqueado en `/auth/usuarios`, auto-promoción a `admin`, bandeja `HU-13`, cambio de estado, creación de observaciones y **marcado de checklist (Tarea 6.5)**; `evaluador` bloqueado al asignar roles (`admin` exclusivo). | `403 Forbidden`    |
| **D. Acceso Horizontal (Anti-IDOR)** |    6     | `solicitanteB` bloqueado al leer detalle, editar, consultar checklist, consultar historial, **resolver observaciones (Sprint 8)** y recalcular clasificación del expediente de `solicitanteA`.                                          | `403 Forbidden`    |
| **E. Protección Documental**         |    2     | Confirmación de cierre público de `/uploads/*` y requerimiento JWT en `/api/documentos/:id/descargar`.                                                                                                                                  | `404` / `401`      |
| **F. Validación e Inmutabilidad**    |    5     | Rechazo de estado fuera de catálogo (`400`), aprobación por evaluador (`200`) y bloqueo a `solicitanteA` al editar, reclasificar o modificar observaciones de expediente `Aprobada` (`400`).                                            | `400` / `200`      |

> **Nota sobre integración con Track 3:** Una vez fusionados los Tracks 3 y 5 en `main` (`v3.0.0-Sprint10`), la suite podrá ampliarse con un Bloque G para validar `/api/dictamenes/:id/pdf` sin token (`401`), anti-IDOR (`403`) y `/api/dictamenes/:id/verificar` con folio alterado (`404`) y cero PII.

---

## 5. Matriz de Cumplimiento OWASP API Security Top 10 (2023)

| Categoría OWASP API                                       | Riesgo                                                                    | Control Implementado en MiAmbiente                                                                                                                                             | Verificación                           |
| :-------------------------------------------------------- | :------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- |
| **API1: Broken Object Level Authorization (BOLA / IDOR)** | Acceso o modificación de expedientes, anexos u observaciones de terceros. | Validación estricta `Number(solicitud.usuario_id) === Number(req.usuario.id)` en solicitudes, documentos, checklist, historial, observaciones, clasificación y dictámenes PDF. | Bloque D (`D1`–`D6`) + pruebas Track 3 |
| **API2: Broken Authentication**                           | Suplantación de identidad, fuerza bruta o contraseñas inseguras.          | Contraseñas hasheadas con `bcryptjs` (10 rondas), tokens `JWT` firmados con expiración (`8h`), `authLimiter` (`40 req/15 min`) y manejo anti-bucle `401` en frontend.          | Bloque B (`B1`–`B5`)                   |
| **API3: Broken Object Property Level Authorization**      | Exposición de datos sensibles o manipulación masiva de propiedades.       | Consultas SQL con listas explícitas de columnas (nunca devuelve `password`), asignación controlada de campos y respuesta pública `/verificar` libre de PII.                    | Bloque A/B + auditoría Track 3         |
| **API4: Unrestricted Resource Consumption**               | Abuso de ancho de banda, DoS o carga de archivos maliciosos.              | `apiLimiter` (`300 req/15 min`), `verificarLimiter` (`60 req/15 min`), `express.json({ limit: "2mb" })` y `multer` limitado a `5 MB` solo `PDF/JPG/PNG`.                       | Bloque A1 + `uploadMiddleware.js`      |
| **API5: Broken Function Level Authorization (RBAC)**      | Ejecución de acciones administrativas o de evaluación por un promotor.    | Middleware `autorizarRoles("evaluador", "admin")` / `autorizarRoles("admin")` y refuerzo en controlador para Checklist (Tarea 6.5).                                            | Bloque C (`C1`–`C7`)                   |
| **API6: Unrestricted Access to Sensitive Business Flows** | Alteración de expedientes cerrados o saltos de flujo normativo.           | Validación de `ESTADOS_VALIDOS` y bloqueo de edición/reclasificación/observaciones/documentos para solicitantes en `ESTADOS_FINALES` (`Aprobada`, `Rechazada`).                | Bloque F (`F1`–`F5`)                   |
| **API8: Security Misconfiguration**                       | Cabeceras inseguras, exposición de archivos privados o fuga de banners.   | `helmet`, `app.disable("x-powered-by")`, CORS por lista blanca, cierre total de `/uploads` estático y `.gitignore` protegiendo `.env` y `uploads/`.                            | Nmap `-sV` + Bloques A1 y E1           |
| **Inyección (SQLi / XSS / Path Traversal)**               | Ejecución de SQL arbitrario, scripts en cliente o escape de directorio.   | 100% consultas parametrizadas (`?`) en `mysql2/promise`, `path.basename` en descargas/borrados y `MiAmbienteUI.escapeHtml` en toda interpolación DOM.                          | Bloque B4 + revisión estática          |

---

## 6. Seguridad Complementaria (Frontend y Dictámenes QR)

- **Anti-XSS en Frontend Vanilla JS:** Todas las tablas, tarjetas documentales, observaciones, _diffs_ LCS (`diff-viewer.js`), visor Split-Screen (`split-viewer.js`) y portal público (`verificar-dictamen.js`) escapan dinámicamente cualquier dato de usuario mediante `MiAmbienteUI.escapeHtml` y eliminan manejadores HTML _inline_ (`onclick`/`onchange`).
- **Integridad Criptográfica sin Cambios DDL (Track 3):** Los dictámenes PDF emplean un doble sello `HMAC-SHA256` (`MIA-AAAA-NNNNN-SIG_IDENTIDAD-SIG_ESTADO`) comparado con `crypto.timingSafeEqual`, lo que permite detectar tanto falsificaciones (`404` anti-enumeración) como documentos auténticos pero desactualizados tras cambios posteriores en el expediente.

---

## 7. Registro de Riesgos Residuales y Hoja de Ruta a Producción

Con rigor de ingeniería SecOps, se documentan cinco aspectos deliberadamente acotados al entorno académico/local que deben endurecerse antes de un despliegue productivo ante MiAmbiente:

|   #   | Riesgo Residual Identificado                                                                                                                                      | Severidad en Prod | Acción Correctiva Pre-Producción                                                                                                                                                                   |
| :---: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Autoselección de rol en `POST /api/auth/registro`:** Actualmente permite registrar `evaluador`/`admin` para facilitar pruebas académicas y suites Newman.       |     **Alta**      | Forzar `rol = "solicitante"` en el registro público y restringir creación/elevación de evaluadores y admins exclusivamente a un administrador autenticado.                                         |
| **2** | **`contentSecurityPolicy: false` en `helmet`:** Desactivado para simplificar estilos embebidos y visor `blob:` durante desarrollo.                                |     **Media**     | Habilitar una directiva CSP explícita en producción (`default-src 'self'; frame-src 'self' blob:; img-src 'self' data: blob:; object-src 'none'`).                                                 |
| **3** | **Transporte HTTP en claro (`localhost:3000`):** HSTS ya está presente en cabeceras, pero solo surte efecto real bajo TLS/HTTPS.                                  |     **Alta**      | Desplegar detrás de proxy inverso TLS 1.3 (Nginx / IIS / Caddy) con redirección HTTP → HTTPS y `CORS_ORIGIN` estricto con `NODE_ENV=production`.                                                   |
| **4** | **Base de datos local (`MariaDB 10.4.32` en `3306/tcp`):** Detectada por Nmap `-sV`; entorno XAMPP suele usar `root` sin contraseña.                              |     **Alta**      | Crear usuario MySQL/MariaDB dedicado con privilegios mínimos (`SELECT, INSERT, UPDATE, DELETE`), contraseña robusta, firewall bloqueando `3306` externo y versión MariaDB LTS actualizada.         |
| **5** | **Gestión de secretos y revocación de JWT:** Secretos en `.env` local con valor por defecto de respaldo en código y sin lista de revocación _logout_ en servidor. |     **Media**     | Exigir `JWT_SECRET` y `DICTAMEN_HMAC_SECRET` obligatorios por gestor de secretos (fallar al arrancar si faltan) e implementar rotación/revocación de tokens ante cierre de sesión o cambio de rol. |

---

## 8. Protocolo Reproducible de Validación SecOps y CI/CD

### Comandos Locales de Auditoría (PowerShell)

```powershell
# 1. Validación sintáctica de módulos backend
npm --prefix backend run lint

# 2. Suite funcional E2E (12/12)
npm --prefix backend run test:api

# 3. Suite QA negativa SecOps, RBAC y Anti-IDOR (32/32)
npx --prefix backend newman run postman/miambiente-secops-rbac.postman_collection.json --env-var baseUrl=http://localhost:3000

# 4. Escaneo de puertos, versiones (-sV) y cabeceras HTTP con Nmap
.\seguridad\run-nmap-sprint10.bat
```

### Integración en `Jenkinsfile` (Ensamblaje Final `v3.0.0-Sprint10`)

- **Etapa 4 (Verificación de Artefactos SecOps):** Validar presencia de `postman\miambiente-secops-rbac.postman_collection.json`, `seguridad\run-nmap-sprint10.bat` y `seguridad\REPORTE_SEGURIDAD_FINAL_SPRINT10.md`.
- **Etapa 5 (QA Automatizado con Newman):** Ejecutar secuencialmente la colección funcional (`sistema-permisos-ambientales.postman_collection.json`) y la colección negativa SecOps (`miambiente-secops-rbac.postman_collection.json`) con reporte JUnit exportable.

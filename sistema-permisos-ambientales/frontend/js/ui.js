/**
 * Sprint 8 & 9 - Core UI/UX & Utilidades Compartidas (MiAmbiente)
 * Espacio de nombres global: window.MiAmbienteUI
 * Incluye: Tema Claro/Oscuro, Toasts, escapeHtml (anti-XSS), apiFetch (anti-bucle 401),
 * fetchDocumentoBlob y descarga autenticada, uploadFileWithProgress (XHR para Drag & Drop),
 * Skeleton Loaders, Anillos SVG KPI y Staggered Reveal.
 */
(function (global) {
  "use strict";

  const API_URL = "/api";
  const THEME_STORAGE_KEY = "miambiente_theme";
  const KPI_RING_RADIUS = 26;
  const KPI_RING_CIRCUMFERENCE = 2 * Math.PI * KPI_RING_RADIUS;

  let revealObserver = null;

  /* =========================================================================
   * 1. SEGURIDAD (ANTI-XSS) Y FORMATEO
   * ========================================================================= */
  function escapeHtml(value) {
    if (value === null || typeof value === "undefined") return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateTime(dateInput) {
    if (!dateInput) return "-";
    const date = new Date(dateInput);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleString("es-PA", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatFileSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  /* =========================================================================
   * 2. GESTIÓN DE SESIÓN JWT, CAPA HTTP (apiFetch) Y ARCHIVOS CON PROGRESO
   * ========================================================================= */
  function parseJwtPayload(token) {
    try {
      const parts = String(token || "").split(".");
      if (parts.length !== 3) return null;
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64.padEnd(
        base64.length + ((4 - (base64.length % 4)) % 4),
        "=",
      );
      const jsonStr = decodeURIComponent(
        atob(padded)
          .split("")
          .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
          .join(""),
      );
      return JSON.parse(jsonStr);
    } catch (err) {
      return null;
    }
  }

  function isTokenValid(token) {
    if (!token) return false;
    const payload = parseJwtPayload(token);
    if (!payload) return false;
    if (typeof payload.exp === "number") {
      const nowSeconds = Math.floor(Date.now() / 1000);
      return payload.exp > nowSeconds + 15;
    }
    return true;
  }

  function clearSession() {
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
    } catch (err) {
      // Ignorar errores de almacenamiento restringido
    }
  }

  function getSession() {
    try {
      const token = localStorage.getItem("token");
      const usuarioRaw = localStorage.getItem("usuario");
      if (!token || !usuarioRaw) return null;
      if (!isTokenValid(token)) {
        clearSession();
        return null;
      }
      const usuario = JSON.parse(usuarioRaw);
      return { token, usuario };
    } catch (err) {
      clearSession();
      return null;
    }
  }

  function requireAuth() {
    const session = getSession();
    if (!session) {
      window.location.href = "login.html?expired=1";
      return null;
    }
    return session;
  }

  function redirectIfAuthenticated(target = "dashboard.html") {
    const session = getSession();
    if (session) {
      window.location.href = target;
      return true;
    }
    return false;
  }

  function buildApiUrl(endpoint) {
    return endpoint.startsWith("http")
      ? endpoint
      : `${API_URL}${endpoint.startsWith("/") ? endpoint : "/" + endpoint}`;
  }

  /**
   * Wrapper centralizado de fetch:
   * - Inyecta Authorization: Bearer automáticamente.
   * - Intercepta HTTP 401 limpiando sesión y redirigiendo sin bucles infinitos.
   */
  async function apiFetch(endpoint, options = {}) {
    const {
      auth = true,
      skipAuthRedirect = false,
      headers: customHeaders = {},
      ...fetchOptions
    } = options;

    const headers = { ...customHeaders };
    const isFormData =
      typeof FormData !== "undefined" && fetchOptions.body instanceof FormData;

    if (!isFormData && fetchOptions.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    if (auth) {
      const token = localStorage.getItem("token");
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    const url = buildApiUrl(endpoint);

    const response = await fetch(url, {
      ...fetchOptions,
      headers,
    });

    if (response.status === 401 && auth && !skipAuthRedirect) {
      clearSession();
      window.location.href = "login.html?expired=1";
      throw new Error("Sesión expirada. Redirigiendo al inicio de sesión...");
    }

    let data = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await response.json();
    }

    return { response, data, ok: response.ok && (!data || data.ok !== false) };
  }

  /**
   * Sprint 9: Subida multipart con progreso porcentual real vía XMLHttpRequest.
   * Mantiene autenticación Bearer JWT e intercepción de sesión expirada (401).
   */
  function uploadFileWithProgress(endpoint, formData, options = {}) {
    const { onProgress = null, auth = true, method = "POST" } = options;

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const url = buildApiUrl(endpoint);

      xhr.open(method, url, true);

      if (auth) {
        const token = localStorage.getItem("token");
        if (token) {
          xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        }
      }

      if (xhr.upload && typeof onProgress === "function") {
        xhr.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable && event.total > 0) {
            const percent = Math.min(
              100,
              Math.round((event.loaded / event.total) * 100),
            );
            onProgress({
              loaded: event.loaded,
              total: event.total,
              percent,
            });
          }
        });
      }

      xhr.addEventListener("load", () => {
        if (xhr.status === 401 && auth) {
          clearSession();
          window.location.href = "login.html?expired=1";
          reject(
            new Error("Sesión expirada. Redirigiendo al inicio de sesión..."),
          );
          return;
        }

        let data = null;
        try {
          if (xhr.responseText) {
            data = JSON.parse(xhr.responseText);
          }
        } catch (err) {
          data = null;
        }

        const isOk =
          xhr.status >= 200 && xhr.status < 300 && (!data || data.ok !== false);

        resolve({
          status: xhr.status,
          data,
          ok: isOk,
        });
      });

      xhr.addEventListener("error", () => {
        reject(new Error("Error de red al subir el documento."));
      });

      xhr.addEventListener("abort", () => {
        reject(new Error("La carga del documento fue cancelada."));
      });

      xhr.send(formData);
    });
  }

  /**
   * Sprint 9: Obtener Blob autenticado + ObjectURL gestionable para visor Split-Screen o descarga.
   */
  async function fetchDocumentoBlob(docId, modo = "ver") {
    const token = localStorage.getItem("token");
    if (!token) {
      clearSession();
      window.location.href = "login.html?expired=1";
      throw new Error("Sesión expirada. Redirigiendo al inicio de sesión...");
    }

    const endpoint = `${API_URL}/documentos/${encodeURIComponent(docId)}/descargar?modo=${encodeURIComponent(modo)}`;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
      clearSession();
      window.location.href = "login.html?expired=1";
      throw new Error("Sesión expirada. Redirigiendo al inicio de sesión...");
    }

    if (!response.ok) {
      let msg = "No se pudo acceder al documento.";
      try {
        const errData = await response.json();
        if (errData && errData.mensaje) msg = errData.mensaje;
      } catch (e) {
        // Mantener mensaje por defecto
      }
      throw new Error(msg);
    }

    const blob = await response.blob();
    const mimeType =
      response.headers.get("content-type") ||
      blob.type ||
      "application/octet-stream";
    const objectUrl = URL.createObjectURL(blob);

    return {
      blob,
      mimeType,
      objectUrl,
      revoke: () => URL.revokeObjectURL(objectUrl),
    };
  }

  /**
   * Sprint 8/9 SecOps: Abrir en nueva pestaña o descargar un anexo técnico con autenticación JWT.
   */
  async function abrirDocumentoAutenticado(
    docId,
    nombreOriginal,
    modo = "ver",
  ) {
    const recurso = await fetchDocumentoBlob(docId, modo);

    if (modo === "ver") {
      const popup = window.open(recurso.objectUrl, "_blank", "noopener");
      if (!popup) {
        const link = document.createElement("a");
        link.href = recurso.objectUrl;
        link.download = nombreOriginal || `documento-${docId}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } else {
      const link = document.createElement("a");
      link.href = recurso.objectUrl;
      link.download = nombreOriginal || `documento-${docId}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }

    setTimeout(() => recurso.revoke(), 60000);
  }

  /* =========================================================================
   * 3. MOTOR DE TEMA BIO-INSPIRADO (CLARO / OSCURO ALTO CONTRASTE)
   * ========================================================================= */
  function getTheme() {
    const attr = document.documentElement.getAttribute("data-theme");
    return attr === "dark" ? "dark" : "light";
  }

  function getSunIconSvg() {
    return (
      '<svg class="theme-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="4"></circle>' +
      '<path d="M12 2v2"></path><path d="M12 20v2"></path>' +
      '<path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path>' +
      '<path d="M2 12h2"></path><path d="M20 12h2"></path>' +
      '<path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path>' +
      "</svg>"
    );
  }

  function getMoonIconSvg() {
    return (
      '<svg class="theme-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>' +
      "</svg>"
    );
  }

  function updateThemeToggleButtons(theme) {
    const buttons = document.querySelectorAll("[data-theme-toggle]");
    const isDark = theme === "dark";

    buttons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isDark));
      btn.setAttribute(
        "aria-label",
        isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro",
      );
      btn.setAttribute(
        "title",
        isDark ? "Activar modo claro" : "Activar modo oscuro",
      );

      const compact = btn.hasAttribute("data-theme-compact");
      const labelText = isDark ? "Claro" : "Oscuro";
      btn.innerHTML = isDark
        ? `${getSunIconSvg()}${compact ? "" : `<span class="theme-toggle-text">${labelText}</span>`}`
        : `${getMoonIconSvg()}${compact ? "" : `<span class="theme-toggle-text">${labelText}</span>`}`;
    });
  }

  function setTheme(theme, persist = true) {
    const normalized = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", normalized);
    document.documentElement.style.colorScheme = normalized;

    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, normalized);
      } catch (err) {
        // Ignorar si almacenamiento no está disponible
      }
    }

    updateThemeToggleButtons(normalized);
  }

  function toggleTheme() {
    const nextTheme = getTheme() === "dark" ? "light" : "dark";
    document.documentElement.classList.add("theme-transitioning");
    setTheme(nextTheme, true);
    setTimeout(() => {
      document.documentElement.classList.remove("theme-transitioning");
    }, 320);
  }

  function initThemeControls() {
    const current = getTheme();
    updateThemeToggleButtons(current);

    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      if (btn.dataset.themeBound === "true") return;
      btn.dataset.themeBound = "true";
      btn.addEventListener("click", toggleTheme);
    });

    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const onSystemChange = (event) => {
        try {
          if (!localStorage.getItem(THEME_STORAGE_KEY)) {
            setTheme(event.matches ? "dark" : "light", false);
          }
        } catch (err) {
          // Ignorar
        }
      };

      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", onSystemChange);
      }
    }
  }

  /* =========================================================================
   * 4. NOTIFICACIONES TOAST Y ALERTAS CONTEXTUALES
   * ========================================================================= */
  function ensureToastContainer() {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      container.setAttribute("aria-live", "polite");
      container.setAttribute("aria-atomic", "false");
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(mensaje, tipo = "info", duracionMs = 4200) {
    const container = ensureToastContainer();
    const tiposValidos = ["success", "error", "warning", "info"];
    const tipoSeguro = tiposValidos.includes(tipo) ? tipo : "info";

    const iconos = {
      success: "✓",
      error: "!",
      warning: "▲",
      info: "i",
    };

    const toast = document.createElement("div");
    toast.className = `toast toast-${tipoSeguro}`;
    toast.setAttribute("role", tipoSeguro === "error" ? "alert" : "status");
    toast.innerHTML = `
      <span class="toast-icon" aria-hidden="true">${iconos[tipoSeguro]}</span>
      <span class="toast-message">${escapeHtml(mensaje)}</span>
      <button type="button" class="toast-close" aria-label="Cerrar notificación">&times;</button>
    `;

    const cerrar = () => {
      if (toast.classList.contains("toast-leaving")) return;
      toast.classList.add("toast-leaving");
      setTimeout(() => toast.remove(), 240);
    };

    toast.querySelector(".toast-close").addEventListener("click", cerrar);
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add("toast-visible");
    });

    if (duracionMs > 0) {
      setTimeout(cerrar, duracionMs);
    }
  }

  function showAlert(elementOrId, mensaje, tipo = "error", autoHideMs = 5000) {
    const el =
      typeof elementOrId === "string"
        ? document.getElementById(elementOrId)
        : elementOrId;

    if (el) {
      el.textContent = mensaje;
      el.className = `alert ${tipo === "success" ? "alert-success" : tipo === "warning" ? "alert-warning" : "alert-error"} alert-visible`;
      el.style.display = "flex";

      if (el._alertTimer) clearTimeout(el._alertTimer);
      if (autoHideMs > 0) {
        el._alertTimer = setTimeout(() => {
          el.style.display = "none";
          el.classList.remove("alert-visible");
        }, autoHideMs);
      }
    }

    showToast(mensaje, tipo);
  }

  /* =========================================================================
   * 5. MICRO-INTERACCIONES DE BOTONES Y BADGES
   * ========================================================================= */
  function setButtonLoading(button, isLoading, loadingText = "Procesando...") {
    if (!button) return;
    if (isLoading) {
      if (!button.dataset.originalHtml) {
        button.dataset.originalHtml = button.innerHTML;
      }
      button.disabled = true;
      button.classList.add("btn-loading");
      button.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`;
    } else {
      button.disabled = false;
      button.classList.remove("btn-loading");
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  function getEstadoBadgeClass(estado) {
    const normalizado = String(estado || "Enviada")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "-");
    return `badge estado-${normalizado}`;
  }

  function getCategoriaBadgeClass(categoria) {
    const texto = String(categoria || "");
    if (texto.includes("III")) return "badge cat-III";
    if (texto.includes("II")) return "badge cat-II";
    if (texto.includes("I")) return "badge cat-I";
    return "badge cat-Pendiente";
  }

  /* =========================================================================
   * 6. SKELETON LOADERS (SHIMMER)
   * ========================================================================= */
  function renderTableSkeleton(tbodyElement, rows = 5, columns = 8) {
    if (!tbodyElement) return;
    const htmlRows = [];

    for (let r = 0; r < rows; r += 1) {
      const cells = [];
      for (let c = 0; c < columns; c += 1) {
        if (c === 0) {
          cells.push(
            '<td><span class="skeleton skeleton-pill w-sm"></span></td>',
          );
        } else if (c === 1) {
          cells.push(
            '<td><span class="skeleton skeleton-line w-lg"></span><span class="skeleton skeleton-line w-md"></span></td>',
          );
        } else if (c === columns - 1) {
          cells.push('<td><span class="skeleton skeleton-btn"></span></td>');
        } else {
          cells.push(
            '<td><span class="skeleton skeleton-pill w-md"></span></td>',
          );
        }
      }
      htmlRows.push(`<tr class="skeleton-row">${cells.join("")}</tr>`);
    }

    tbodyElement.innerHTML = htmlRows.join("");
  }

  function setKpiCardsLoading(isLoading) {
    document.querySelectorAll(".kpi-card").forEach((card) => {
      card.classList.toggle("is-loading", Boolean(isLoading));
    });
  }

  function renderListSkeleton(containerElement, count = 3) {
    if (!containerElement) return;
    const items = [];
    for (let i = 0; i < count; i += 1) {
      items.push(`
        <div class="checklist-item skeleton-card-item">
          <div style="flex: 1;">
            <span class="skeleton skeleton-line w-lg"></span>
            <span class="skeleton skeleton-line w-md"></span>
          </div>
          <span class="skeleton skeleton-pill w-sm"></span>
        </div>
      `);
    }
    containerElement.innerHTML = items.join("");
  }

  function renderTimelineSkeleton(containerElement, count = 4) {
    if (!containerElement) return;
    const items = [];
    for (let i = 0; i < count; i += 1) {
      items.push(`
        <div class="timeline-item">
          <div class="timeline-meta">
            <span class="skeleton skeleton-line w-md"></span>
            <span class="skeleton skeleton-pill w-sm"></span>
          </div>
          <span class="skeleton skeleton-line w-full"></span>
        </div>
      `);
    }
    containerElement.innerHTML = items.join("");
  }

  /* =========================================================================
   * 7. TARJETAS KPI CON ANILLOS SVG ANIMADOS Y CONTADORES
   * ========================================================================= */
  function animateCounter(element, targetValue, durationMs = 680) {
    if (!element) return;
    const target = Math.max(0, Math.round(Number(targetValue) || 0));

    if (prefersReducedMotion()) {
      element.textContent = String(target);
      return;
    }

    const startValue = parseInt(element.textContent, 10) || 0;
    if (startValue === target) {
      element.textContent = String(target);
      return;
    }

    const startTime = performance.now();

    function step(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startValue + (target - startValue) * eased);
      element.textContent = String(current);
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }

  function updateKpiRing({ valueId, ringId, percentId, value, percentage }) {
    const valueEl = document.getElementById(valueId);
    const ringEl = document.getElementById(ringId);
    const pctEl = document.getElementById(percentId);

    const safePct = Math.max(
      0,
      Math.min(100, Math.round(Number(percentage) || 0)),
    );

    animateCounter(valueEl, value);

    if (pctEl) {
      pctEl.textContent = `${safePct}%`;
    }

    if (ringEl) {
      ringEl.style.strokeDasharray = `${KPI_RING_CIRCUMFERENCE.toFixed(2)}`;
      const offset = KPI_RING_CIRCUMFERENCE * (1 - safePct / 100);
      if (prefersReducedMotion()) {
        ringEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
      } else {
        requestAnimationFrame(() => {
          ringEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
        });
      }
    }
  }

  /* =========================================================================
   * 8. STAGGERED REVEAL (ANIMACIONES ESCALONADAS DE ENTRADA)
   * ========================================================================= */
  function applyStaggerReveal(elements, stepMs = 55) {
    const list = Array.from(elements || []);
    if (list.length === 0) return;

    if (prefersReducedMotion()) {
      list.forEach((el) => {
        el.classList.add("reveal-item", "is-visible");
      });
      return;
    }

    if (!revealObserver && typeof IntersectionObserver !== "undefined") {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.05, rootMargin: "0px 0px -20px 0px" },
      );
    }

    list.forEach((el, index) => {
      el.classList.add("reveal-item");
      el.style.setProperty(
        "--stagger-delay",
        `${Math.min(index, 12) * stepMs}ms`,
      );

      if (revealObserver) {
        revealObserver.observe(el);
      } else {
        requestAnimationFrame(() => el.classList.add("is-visible"));
      }
    });
  }

  function initAutoReveals() {
    const items = document.querySelectorAll("[data-reveal]");
    if (items.length > 0) {
      applyStaggerReveal(items, 60);
    }
  }

  /* =========================================================================
   * INICIALIZACIÓN AUTOMÁTICA AL CARGAR EL DOM
   * ========================================================================= */
  document.addEventListener("DOMContentLoaded", () => {
    initThemeControls();
    initAutoReveals();
  });

  global.MiAmbienteUI = {
    API_URL,
    KPI_RING_CIRCUMFERENCE,
    escapeHtml,
    formatDateTime,
    formatFileSize,
    prefersReducedMotion,
    isTokenValid,
    clearSession,
    getSession,
    requireAuth,
    redirectIfAuthenticated,
    apiFetch,
    uploadFileWithProgress,
    fetchDocumentoBlob,
    abrirDocumentoAutenticado,
    getTheme,
    setTheme,
    toggleTheme,
    initThemeControls,
    showToast,
    showAlert,
    setButtonLoading,
    getEstadoBadgeClass,
    getCategoriaBadgeClass,
    renderTableSkeleton,
    setKpiCardsLoading,
    renderListSkeleton,
    renderTimelineSkeleton,
    animateCounter,
    updateKpiRing,
    applyStaggerReveal,
  };
})(window);

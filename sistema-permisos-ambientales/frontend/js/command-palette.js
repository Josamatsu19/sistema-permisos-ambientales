/**
 * Sprint 10 (Track 2) — Paleta de Comandos Ultrarrápida (Ctrl + K / Cmd + K)
 * Espacio de nombres global: window.MiAmbienteCommandPalette
 * Vanilla JS ES6+ autocontenido (cero bundlers, cero librerías externas):
 * - Atajo global Ctrl+K / Cmd+K y disparadores [data-command-palette-trigger]
 * - Caché en memoria TTL 60s para proteger el rate-limit (300 req/15 min)
 * - Historial reciente por usuario en localStorage (máx. 5 ítems)
 * - Búsqueda instantánea normalizada/fuzzy + prefijos (#id, cat:, estado:, >)
 * - RBAC estricto (solicitante, evaluador, admin) y anti-XSS (MiAmbienteUI.escapeHtml)
 * - Accesibilidad WCAG 2.1 AA/AAA (dialog, combobox, listbox, aria-activedescendant, focus-trap)
 */
(function (global) {
  "use strict";

  const CACHE_TTL_MS = 60 * 1000;
  const RECENTS_STORAGE_KEY = "miambiente_cmd_recents_v1";
  const MAX_RECENTS = 5;
  const MAX_EXPEDIENTES_SIN_QUERY = 8;
  const MAX_EXPEDIENTES_CON_QUERY = 20;

  const FOCUSABLE_SELECTOR = [
    "button:not([disabled])",
    'input:not([disabled]):not([type="hidden"])',
    "a[href]",
    '[tabindex]:not([tabindex="-1"])',
  ].join(", ");

  const ICONS = {
    search:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
    refresh:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>',
    dashboard:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>',
    pending:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline></svg>',
    theme:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>',
    contrast:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 3v18"></path><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"></path></svg>',
    split:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><line x1="12" y1="4" x2="12" y2="20"></line></svg>',
    pdf: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="15" x2="15" y2="15"></line></svg>',
    shield:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>',
    file: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>',
    recent:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>',
    logout:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>',
    command:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>',
  };

  let initialized = false;
  let overlayEl = null;
  let dialogEl = null;
  let inputEl = null;
  let clearBtnEl = null;
  let refreshBtnEl = null;
  let listboxEl = null;
  let statusDotEl = null;
  let statusTextEl = null;
  let footerRoleEl = null;
  let liveRegionEl = null;
  let lastTriggerEl = null;

  const customCommands = [];

  const config = {
    sessionProvider: null,
    dataProvider: null,
    onNavigate: null,
  };

  const cache = {
    items: [],
    fetchedAt: 0,
    userId: null,
    inFlight: null,
    loading: false,
    error: null,
  };

  const state = {
    isOpen: false,
    query: "",
    flatOptions: [],
    activeIndex: -1,
  };

  /* =========================================================================
   * 1. HELPERS DEFENSIVOS, SEGURIDAD (ANTI-XSS) Y NORMALIZACIÓN
   * ========================================================================= */
  function getUI() {
    return global.MiAmbienteUI || null;
  }

  function esc(value) {
    const UI = getUI();
    if (UI && typeof UI.escapeHtml === "function") {
      return UI.escapeHtml(value);
    }
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function notify(mensaje, tipo = "info", duracion = 3200) {
    const UI = getUI();
    if (UI && typeof UI.showToast === "function") {
      UI.showToast(mensaje, tipo, duracion);
    }
  }

  function announce(mensaje) {
    const texto = String(mensaje || "").trim();
    if (!texto) return;

    if (
      global.MiAmbienteA11y &&
      typeof global.MiAmbienteA11y.announce === "function"
    ) {
      global.MiAmbienteA11y.announce(texto, "polite");
      return;
    }

    if (liveRegionEl) {
      liveRegionEl.textContent = "";
      global.requestAnimationFrame(() => {
        if (liveRegionEl) liveRegionEl.textContent = texto;
      });
    }
  }

  function getSessionSafe() {
    if (typeof config.sessionProvider === "function") {
      try {
        return config.sessionProvider() || null;
      } catch (err) {
        return null;
      }
    }

    const UI = getUI();
    if (UI && typeof UI.getSession === "function") {
      return UI.getSession();
    }

    try {
      const token = global.localStorage.getItem("token");
      const rawUser = global.localStorage.getItem("usuario");
      if (!token || !rawUser) return null;
      const usuario = JSON.parse(rawUser);
      if (!usuario || typeof usuario !== "object") return null;
      return { token, usuario };
    } catch (err) {
      return null;
    }
  }

  function getEstadoClass(estado) {
    const UI = getUI();
    if (UI && typeof UI.getEstadoBadgeClass === "function") {
      return UI.getEstadoBadgeClass(estado);
    }
    const clean = normalizarTexto(estado).replace(/\s+/g, "-");
    if (clean.includes("aprob")) return "badge estado-Aprobada";
    if (clean.includes("rech")) return "badge estado-Rechazada";
    if (clean.includes("obs")) return "badge estado-Con-Observaciones";
    if (clean.includes("rev")) return "badge estado-En-Revision";
    return "badge estado-Enviada";
  }

  function getCategoriaClass(categoria) {
    const UI = getUI();
    if (UI && typeof UI.getCategoriaBadgeClass === "function") {
      return UI.getCategoriaBadgeClass(categoria);
    }
    const cat = String(categoria || "");
    if (cat.includes("III")) return "badge cat-III";
    if (cat.includes("II")) return "badge cat-II";
    if (cat.includes("I")) return "badge cat-I";
    return "badge cat-Pendiente";
  }

  function normalizarTexto(texto) {
    return String(texto ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function normalizarCategoriaClave(categoria) {
    const norm = normalizarTexto(categoria);
    if (norm.includes("iii") || norm === "3") return "iii";
    if (norm.includes("ii") || norm === "2") return "ii";
    if (norm.includes("i") || norm === "1") return "i";
    return "pendiente";
  }

  function navigateTo(url) {
    if (typeof config.onNavigate === "function") {
      const handled = config.onNavigate(url);
      if (handled === true) return;
    }
    global.location.href = url;
  }

  function getCurrentExpedienteId() {
    try {
      const ruta = String(global.location.pathname || "").toLowerCase();
      if (!ruta.includes("editar-solicitud.html")) return null;
      const params = new URLSearchParams(global.location.search);
      const idRaw = String(params.get("id") || "").trim();
      if (!/^\d+$/.test(idRaw)) return null;
      return Number(idRaw);
    } catch (err) {
      return null;
    }
  }

  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return false;
    const style = global.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }

  /**
   * Resaltado seguro anti-XSS con mapa de índices para conservar tildes originales.
   */
  function highlightSafe(text, rawNeedle) {
    const original = String(text ?? "");
    const needle = normalizarTexto(rawNeedle);
    if (!needle || needle.length < 1) {
      return esc(original);
    }

    let norm = "";
    const indexMap = [];
    for (let i = 0; i < original.length; i += 1) {
      const stripped = original[i]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      for (let k = 0; k < stripped.length; k += 1) {
        norm += stripped[k];
        indexMap.push(i);
      }
    }

    const pos = norm.indexOf(needle);
    if (pos === -1) {
      return esc(original);
    }

    const startOrig = indexMap[pos];
    const endOrig = indexMap[pos + needle.length - 1] + 1;

    return (
      esc(original.slice(0, startOrig)) +
      `<mark class="cmd-match">${esc(original.slice(startOrig, endOrig))}</mark>` +
      esc(original.slice(endOrig))
    );
  }

  function scoreMatch(haystackNorm, tokenNorm) {
    if (!haystackNorm || !tokenNorm) return 0;
    if (haystackNorm === tokenNorm) return 100;
    if (haystackNorm.startsWith(tokenNorm)) return 75;

    const wordBoundary = haystackNorm.indexOf(` ${tokenNorm}`);
    if (wordBoundary !== -1) return 60;

    const subIdx = haystackNorm.indexOf(tokenNorm);
    if (subIdx !== -1) return Math.max(30, 52 - Math.min(20, subIdx));

    // Coincidencia fuzzy por subsecuencia ordenada
    let hIdx = 0;
    let consecutive = 0;
    let maxConsecutive = 0;
    for (let tIdx = 0; tIdx < tokenNorm.length; tIdx += 1) {
      const found = haystackNorm.indexOf(tokenNorm[tIdx], hIdx);
      if (found === -1) return 0;
      if (found === hIdx) {
        consecutive += 1;
        if (consecutive > maxConsecutive) maxConsecutive = consecutive;
      } else {
        consecutive = 1;
      }
      hIdx = found + 1;
    }

    return 12 + Math.min(14, maxConsecutive * 3);
  }

  /* =========================================================================
   * 2. HISTORIAL DE RECIENTES EN localStorage POR USUARIO (MÁX. 5 ÍTEMS)
   * ========================================================================= */
  function getUserKey(session) {
    if (!session || !session.usuario) return null;
    return String(
      session.usuario.id ?? session.usuario.email ?? session.usuario.rol ?? "",
    );
  }

  function readRecents(session) {
    const userKey = getUserKey(session);
    if (!userKey) return [];

    try {
      const raw = global.localStorage.getItem(RECENTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!parsed || String(parsed.userId) !== userKey) {
        // Cambio de usuario detectado: limpiar historial del usuario anterior
        global.localStorage.removeItem(RECENTS_STORAGE_KEY);
        return [];
      }
      return Array.isArray(parsed.items)
        ? parsed.items.slice(0, MAX_RECENTS)
        : [];
    } catch (err) {
      return [];
    }
  }

  function saveRecent(session, entry) {
    const userKey = getUserKey(session);
    if (!userKey || !entry || !entry.recentKey) return;

    const existing = readRecents(session).filter(
      (item) => item && item.recentKey !== entry.recentKey,
    );

    const next = [
      {
        recentKey: String(entry.recentKey),
        kind: entry.kind,
        refId: String(entry.refId),
        ts: Date.now(),
      },
      ...existing,
    ].slice(0, MAX_RECENTS);

    try {
      global.localStorage.setItem(
        RECENTS_STORAGE_KEY,
        JSON.stringify({ userId: userKey, items: next }),
      );
    } catch (err) {
      // Ignorar errores de cuota de localStorage
    }
  }

  /* =========================================================================
   * 3. CACHÉ EN MEMORIA CON TTL DE 60s Y PROTECCIÓN DE RATE-LIMIT
   * ========================================================================= */
  function isCacheValid(userKey) {
    if (!userKey) return false;
    if (cache.userId !== userKey) return false;
    if (!cache.fetchedAt) return false;
    return Date.now() - cache.fetchedAt < CACHE_TTL_MS;
  }

  function invalidateCacheIfUserChanged(userKey) {
    if (cache.userId && cache.userId !== userKey) {
      cache.items = [];
      cache.fetchedAt = 0;
      cache.error = null;
      cache.inFlight = null;
      cache.userId = userKey;
    }
  }

  async function loadExpedientes(options = {}) {
    const { force = false, silent = false } = options;
    const session = getSessionSafe();
    const userKey = getUserKey(session);

    if (!session || !userKey) {
      cache.items = [];
      cache.fetchedAt = 0;
      cache.userId = null;
      cache.error = null;
      return [];
    }

    invalidateCacheIfUserChanged(userKey);

    if (!force && isCacheValid(userKey)) {
      return cache.items;
    }

    if (cache.inFlight) {
      return cache.inFlight;
    }

    cache.loading = true;
    cache.error = null;
    updateIndexStatusUI();
    if (state.isOpen) {
      renderResults();
    }

    const runner = (async () => {
      try {
        let lista = [];

        if (typeof config.dataProvider === "function") {
          const result = await config.dataProvider(session);
          lista = Array.isArray(result) ? result : [];
        } else {
          const UI = getUI();
          if (UI && typeof UI.apiFetch === "function") {
            const { ok, data } = await UI.apiFetch("/solicitudes", {
              method: "GET",
            });
            if (!ok || !data) {
              throw new Error(
                (data && data.mensaje) ||
                  "No se pudieron cargar los expedientes ambientales.",
              );
            }
            lista = Array.isArray(data.solicitudes) ? data.solicitudes : [];
          } else {
            const resp = await global.fetch("/api/solicitudes", {
              method: "GET",
              headers: { Authorization: `Bearer ${session.token}` },
            });
            const data = await resp.json();
            if (!resp.ok || !data || !data.ok) {
              throw new Error(
                (data && data.mensaje) || "Error al consultar expedientes.",
              );
            }
            lista = Array.isArray(data.solicitudes) ? data.solicitudes : [];
          }
        }

        cache.items = lista;
        cache.fetchedAt = Date.now();
        cache.userId = userKey;
        cache.error = null;

        if (force && !silent) {
          notify(
            `Índice actualizado (${lista.length} ${lista.length === 1 ? "expediente" : "expedientes"}).`,
            "success",
            2600,
          );
        }

        return lista;
      } catch (error) {
        const msg =
          (error && error.message) ||
          "No se pudo sincronizar el índice de expedientes.";
        cache.error = msg;
        if (force && !silent && !msg.includes("Sesión expirada")) {
          notify(msg, "error", 3600);
        }
        return cache.items;
      } finally {
        cache.loading = false;
        cache.inFlight = null;
        updateIndexStatusUI();
        if (state.isOpen) {
          renderResults();
        }
      }
    })();

    cache.inFlight = runner;
    return runner;
  }

  /* =========================================================================
   * 4. CATÁLOGO DE COMANDOS (RBAC + CONTEXTO DE VISTA + EXTENSIBILIDAD)
   * ========================================================================= */
  function buildActionCommands(session) {
    const rol = String(
      (session && session.usuario && session.usuario.rol) || "solicitante",
    );
    const esEvaluadorOAdmin = rol === "evaluador" || rol === "admin";
    const UI = getUI();
    const temaActual =
      UI && typeof UI.getTheme === "function"
        ? UI.getTheme()
        : document.documentElement.getAttribute("data-theme") || "light";

    const commands = [
      {
        id: "nav-dashboard",
        title: "Ir al Panel Principal",
        subtitle: "Resumen KPI, filtros y listado general de solicitudes",
        keywords: "inicio dashboard panel expedientes solicitudes inicio",
        icon: "dashboard",
        shortcut: "G D",
        recordRecent: true,
        action: () => navigateTo("dashboard.html"),
      },
      {
        id: "nav-crear-solicitud",
        title: "Nueva Solicitud Ambiental",
        subtitle: "Abrir asistente Wizard de 4 pasos y Live Impact Meter",
        keywords: "crear nueva solicitud esia permiso wizard impacto",
        icon: "plus",
        shortcut: "G N",
        recordRecent: true,
        action: () => navigateTo("crear-solicitud.html"),
      },
    ];

    if (esEvaluadorOAdmin) {
      commands.push({
        id: "nav-pendientes-hu13",
        title: "Bandeja de Pendientes de Revisión (HU-13)",
        subtitle: "Solicitudes Enviadas, En Revisión y Con Observaciones",
        keywords: "pendientes revision bandeja evaluador hu-13 revisar cola",
        icon: "pending",
        badgeText: "RBAC Evaluador",
        badgeClass: "badge estado-En-Revision",
        recordRecent: true,
        action: () => {
          const btnPendientes = document.getElementById("btnVerPendientes");
          if (btnPendientes && isElementVisible(btnPendientes)) {
            const yaActivo =
              btnPendientes.getAttribute("aria-pressed") === "true";
            if (!yaActivo) {
              btnPendientes.click();
            } else {
              notify(
                "La Bandeja de Pendientes (HU-13) ya está activa.",
                "info",
              );
            }
            return;
          }
          navigateTo("dashboard.html");
        },
      });
    }

    commands.push({
      id: "nav-verificar-dictamen",
      title: "Verificar Dictamen Ambiental (QR / Folio)",
      subtitle: "Abrir portal público de validación criptográfica HMAC-SHA256",
      keywords: "verificar dictamen qr folio certificado autenticidad publico",
      icon: "shield",
      recordRecent: true,
      action: () => navigateTo("verificar-dictamen.html"),
    });

    // Comandos contextuales en vista de expediente (editar-solicitud.html)
    const expIdActual = getCurrentExpedienteId();
    if (
      global.MiAmbienteSplitViewer &&
      typeof global.MiAmbienteSplitViewer.open === "function" &&
      document.getElementById("btnAbrirSplitHeader")
    ) {
      commands.push({
        id: "ctx-split-viewer",
        title: "Abrir Visor Documental Split-Screen",
        subtitle:
          "Revisar anexos PDF/Imagen lado a lado con Checklist y Observaciones",
        keywords: "visor split screen documento pdf checklist revisar",
        icon: "split",
        badgeText: "Expediente",
        badgeClass: "badge estado-Enviada",
        recordRecent: false,
        action: () => {
          const trigger = document.getElementById("btnAbrirSplitHeader");
          if (trigger) trigger.click();
        },
      });
    }

    if (
      expIdActual &&
      global.MiAmbienteDictamenPDF &&
      typeof global.MiAmbienteDictamenPDF.descargarDictamenPdf === "function"
    ) {
      commands.push({
        id: "ctx-dictamen-pdf",
        title: `Descargar Dictamen PDF (Expediente #${expIdActual})`,
        subtitle: "Generar dictamen editorial en PDF con Código QR verificable",
        keywords: "descargar dictamen pdf qr constancia certificado imprimir",
        icon: "pdf",
        badgeText: "PDF + QR",
        badgeClass: "badge cat-I",
        recordRecent: false,
        action: () => {
          global.MiAmbienteDictamenPDF.descargarDictamenPdf(expIdActual, {
            modo: "descargar",
          }).catch(() => {});
        },
      });
    }

    commands.push({
      id: "ui-toggle-theme",
      title:
        temaActual === "dark"
          ? "Cambiar a Modo Claro"
          : "Cambiar a Modo Oscuro",
      subtitle: "Alternar paleta bio-inspirada de alto contraste",
      keywords: "tema oscuro claro dark light apariencia modo color",
      icon: "theme",
      recordRecent: true,
      action: () => {
        if (UI && typeof UI.toggleTheme === "function") {
          const nuevo = UI.toggleTheme();
          notify(
            nuevo === "dark" ? "Modo Oscuro activado." : "Modo Claro activado.",
            "info",
            2200,
          );
        } else {
          const actual =
            document.documentElement.getAttribute("data-theme") === "dark"
              ? "light"
              : "dark";
          document.documentElement.setAttribute("data-theme", actual);
          document.documentElement.style.colorScheme = actual;
        }
      },
    });

    if (
      global.MiAmbienteA11y &&
      typeof global.MiAmbienteA11y.toggleHighContrast === "function"
    ) {
      const altoActivo =
        document.documentElement.getAttribute("data-contrast") === "high";
      commands.push({
        id: "ui-toggle-contrast",
        title: altoActivo
          ? "Desactivar Alto Contraste WCAG AAA"
          : "Activar Alto Contraste WCAG AAA",
        subtitle:
          "Alternar modo de máxima legibilidad (>= 7:1 sin transparencias)",
        keywords: "accesibilidad wcag aaa contraste alto lectura visual",
        icon: "contrast",
        recordRecent: false,
        action: () => global.MiAmbienteA11y.toggleHighContrast(),
      });
    }

    commands.push({
      id: "data-refresh-index",
      title: "Refrescar Índice de Expedientes",
      subtitle:
        "Sincronizar inmediatamente la lista de solicitudes desde el servidor",
      keywords: "refrescar recargar actualizar indice cache sincronizar",
      icon: "refresh",
      keepOpen: true,
      recordRecent: false,
      action: () => {
        loadExpedientes({ force: true, silent: false });
      },
    });

    // Incluir comandos registrados dinámicamente mediante registerCommand()
    customCommands.forEach((cmd) => {
      if (Array.isArray(cmd.roles) && cmd.roles.length > 0) {
        if (!cmd.roles.includes(rol)) return;
      }
      commands.push(cmd);
    });

    commands.push({
      id: "auth-logout",
      title: "Cerrar Sesión",
      subtitle: `Finalizar sesión de ${session && session.usuario ? session.usuario.nombre || "usuario" : "usuario"}`,
      keywords: "cerrar sesion salir logout desconectar cuenta",
      icon: "logout",
      danger: true,
      recordRecent: false,
      action: () => {
        cache.items = [];
        cache.fetchedAt = 0;
        cache.userId = null;
        if (UI && typeof UI.clearSession === "function") {
          UI.clearSession();
        } else {
          try {
            global.localStorage.removeItem("token");
            global.localStorage.removeItem("usuario");
          } catch (err) {
            // Ignorar error de almacenamiento
          }
        }
        navigateTo("login.html");
      },
    });

    return commands;
  }

  /* =========================================================================
   * 5. MOTOR DE BÚSQUEDA (PREFIJOS #id, cat:, estado:, > + FUZZY)
   * ========================================================================= */
  function parseQuery(rawQuery) {
    const trimmed = String(rawQuery || "").trim();
    if (!trimmed) {
      return { mode: "all", term: "", highlightTerm: "" };
    }

    if (trimmed.startsWith(">")) {
      const rest = trimmed.slice(1).trim();
      return { mode: "actions", term: rest, highlightTerm: rest };
    }

    if (trimmed.startsWith("#")) {
      const rest = trimmed.slice(1).trim();
      return { mode: "id", term: rest, highlightTerm: rest };
    }

    const catMatch = trimmed.match(/^cat\s*:\s*(.*)$/i);
    if (catMatch) {
      const rest = catMatch[1].trim();
      return { mode: "cat", term: rest, highlightTerm: rest };
    }

    const estMatch = trimmed.match(/^estado\s*:\s*(.*)$/i);
    if (estMatch) {
      const rest = estMatch[1].trim();
      return { mode: "estado", term: rest, highlightTerm: rest };
    }

    return { mode: "all", term: trimmed, highlightTerm: trimmed };
  }

  function mapExpedienteToOption(sol, highlightTerm = "") {
    const idSeguro = Number(sol.id) || 0;
    const proyecto = String(sol.nombre_proyecto || `Expediente #${idSeguro}`);
    const sector = String(sol.sector || "Sin sector");
    const ubicacion = String(sol.ubicacion || "Sin ubicación");
    const solicitante = sol.solicitante_nombre
      ? ` • ${String(sol.solicitante_nombre)}`
      : "";
    const estado = String(sol.estado || "Enviada");
    const categoria = String(sol.categoria_ambiental || "Pendiente");
    const puntaje =
      sol.puntaje_impacto !== null && typeof sol.puntaje_impacto !== "undefined"
        ? ` (${Number(sol.puntaje_impacto)} pts)`
        : "";

    const subtitlePlain = `${sector} • ${ubicacion}${solicitante}`;

    return {
      kind: "expediente",
      id: `exp-${idSeguro}`,
      refId: String(idSeguro),
      recentKey: `expediente:${idSeguro}`,
      titleHtml: `#${esc(idSeguro)} — ${highlightSafe(proyecto, highlightTerm)}`,
      subtitleHtml: highlightSafe(subtitlePlain, highlightTerm),
      icon: "file",
      badges: [
        { text: estado, cssClass: getEstadoClass(estado) },
        {
          text: `${categoria}${puntaje}`,
          cssClass: getCategoriaClass(categoria),
        },
      ],
      recordRecent: true,
      execute: () => {
        navigateTo(`editar-solicitud.html?id=${encodeURIComponent(idSeguro)}`);
      },
    };
  }

  function mapCommandToOption(cmd, highlightTerm = "") {
    const badges = [];
    if (cmd.badgeText) {
      badges.push({
        text: cmd.badgeText,
        cssClass: cmd.badgeClass || "badge estado-Enviada",
      });
    }

    return {
      kind: "command",
      id: `cmd-${cmd.id}`,
      refId: String(cmd.id),
      recentKey: `command:${cmd.id}`,
      titleHtml: highlightSafe(cmd.title, highlightTerm),
      subtitleHtml: cmd.subtitle
        ? highlightSafe(cmd.subtitle, highlightTerm)
        : "",
      icon: cmd.icon || "command",
      danger: Boolean(cmd.danger),
      shortcut: cmd.shortcut || "",
      badges,
      keepOpen: Boolean(cmd.keepOpen),
      recordRecent: cmd.recordRecent !== false,
      execute: () => {
        if (typeof cmd.action === "function") {
          cmd.action();
        }
      },
    };
  }

  function filterActions(commands, parsed) {
    if (
      parsed.mode === "id" ||
      parsed.mode === "cat" ||
      parsed.mode === "estado"
    ) {
      return [];
    }

    const tokens = normalizarTexto(parsed.term).split(/\s+/).filter(Boolean);

    if (tokens.length === 0) {
      return commands.map((cmd) => mapCommandToOption(cmd, ""));
    }

    const scored = [];
    commands.forEach((cmd) => {
      const titleN = normalizarTexto(cmd.title);
      const subN = normalizarTexto(cmd.subtitle || "");
      const kwN = normalizarTexto(cmd.keywords || "");

      let total = 0;
      for (let i = 0; i < tokens.length; i += 1) {
        const tok = tokens[i];
        const sTitle = scoreMatch(titleN, tok) * 1.4;
        const sKw = scoreMatch(kwN, tok) * 1.1;
        const sSub = scoreMatch(subN, tok);
        const best = Math.max(sTitle, sKw, sSub);
        if (best === 0) return;
        total += best;
      }

      scored.push({ cmd, score: total });
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) =>
      mapCommandToOption(entry.cmd, tokens[0] || parsed.highlightTerm),
    );
  }

  function filterExpedientes(expedientes, parsed) {
    if (parsed.mode === "actions") {
      return [];
    }

    const lista = Array.isArray(expedientes) ? expedientes : [];
    const termNorm = normalizarTexto(parsed.term);

    if (parsed.mode === "id") {
      const filtered = lista.filter((sol) => {
        const idStr = String(sol.id ?? "");
        return !termNorm || idStr === termNorm || idStr.startsWith(termNorm);
      });
      filtered.sort((a, b) => {
        const aExact = String(a.id) === termNorm ? 1 : 0;
        const bExact = String(b.id) === termNorm ? 1 : 0;
        return bExact - aExact || Number(b.id) - Number(a.id);
      });
      return filtered
        .slice(0, MAX_EXPEDIENTES_CON_QUERY)
        .map((sol) => mapExpedienteToOption(sol, ""));
    }

    if (parsed.mode === "cat") {
      const targetKey = termNorm ? normalizarCategoriaClave(termNorm) : "";
      const filtered = lista.filter((sol) => {
        if (!termNorm) return true;
        const solKey = normalizarCategoriaClave(sol.categoria_ambiental);
        if (
          termNorm === "i" ||
          termNorm === "1" ||
          termNorm === "ii" ||
          termNorm === "2" ||
          termNorm === "iii" ||
          termNorm === "3"
        ) {
          return solKey === targetKey;
        }
        return (
          solKey.startsWith(termNorm) ||
          normalizarTexto(sol.categoria_ambiental || "pendiente").includes(
            termNorm,
          )
        );
      });
      return filtered
        .slice(0, MAX_EXPEDIENTES_CON_QUERY)
        .map((sol) => mapExpedienteToOption(sol, ""));
    }

    if (parsed.mode === "estado") {
      const filtered = lista.filter((sol) => {
        if (!termNorm) return true;
        return normalizarTexto(sol.estado || "").includes(termNorm);
      });
      return filtered
        .slice(0, MAX_EXPEDIENTES_CON_QUERY)
        .map((sol) => mapExpedienteToOption(sol, ""));
    }

    if (!termNorm) {
      return lista
        .slice(0, MAX_EXPEDIENTES_SIN_QUERY)
        .map((sol) => mapExpedienteToOption(sol, ""));
    }

    const tokens = termNorm.split(/\s+/).filter(Boolean);
    const scored = [];

    lista.forEach((sol) => {
      const idStr = String(sol.id ?? "");
      const fields = [
        { val: idStr, weight: 1.8 },
        { val: `#${idStr}`, weight: 1.8 },
        { val: normalizarTexto(sol.nombre_proyecto), weight: 1.5 },
        { val: normalizarTexto(sol.ubicacion), weight: 1.15 },
        { val: normalizarTexto(sol.sector), weight: 1.1 },
        { val: normalizarTexto(sol.estado), weight: 1.05 },
        {
          val: normalizarTexto(sol.categoria_ambiental || "pendiente"),
          weight: 1.05,
        },
        { val: normalizarTexto(sol.solicitante_nombre || ""), weight: 1.0 },
      ];

      let total = 0;
      for (let i = 0; i < tokens.length; i += 1) {
        const tok = tokens[i].replace(/^#/, "");
        let best = 0;
        for (let f = 0; f < fields.length; f += 1) {
          const pts = scoreMatch(fields[f].val, tok) * fields[f].weight;
          if (pts > best) best = pts;
        }
        if (best === 0) return;
        total += best;
      }

      scored.push({ sol, score: total });
    });

    scored.sort(
      (a, b) => b.score - a.score || Number(b.sol.id) - Number(a.sol.id),
    );
    return scored
      .slice(0, MAX_EXPEDIENTES_CON_QUERY)
      .map((entry) =>
        mapExpedienteToOption(entry.sol, tokens[0] || parsed.highlightTerm),
      );
  }

  function resolveRecentOptions(session, commands, expedientes) {
    const recents = readRecents(session);
    if (recents.length === 0) return [];

    const cmdMap = new Map(commands.map((c) => [String(c.id), c]));
    const expMap = new Map(
      (Array.isArray(expedientes) ? expedientes : []).map((s) => [
        String(s.id),
        s,
      ]),
    );

    const resolved = [];
    recents.forEach((item) => {
      if (item.kind === "command" && cmdMap.has(item.refId)) {
        const opt = mapCommandToOption(cmdMap.get(item.refId), "");
        opt.icon = "recent";
        opt.id = `recent-${opt.id}`;
        resolved.push(opt);
      } else if (item.kind === "expediente" && expMap.has(item.refId)) {
        const opt = mapExpedienteToOption(expMap.get(item.refId), "");
        opt.id = `recent-${opt.id}`;
        resolved.push(opt);
      }
    });

    return resolved;
  }

  /* =========================================================================
   * 6. MONTAJE LAZY DEL SHELL MODAL ARIA Y RENDERIZADO
   * ========================================================================= */
  function ensureMounted() {
    if (overlayEl) return overlayEl;

    const wrap = document.createElement("div");
    wrap.id = "cmdPaletteOverlay";
    wrap.className = "cmd-palette-overlay";
    wrap.setAttribute("aria-hidden", "true");

    wrap.innerHTML = `
      <div
        id="cmdPaletteDialog"
        class="cmd-palette-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos rápida"
      >
        <div class="cmd-palette-header">
          <span class="cmd-search-icon">${ICONS.search}</span>
          <input
            type="text"
            id="cmdPaletteInput"
            class="cmd-palette-input"
            role="combobox"
            aria-label="Buscar expedientes, comandos o filtros"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="cmdPaletteListbox"
            autocomplete="off"
            spellcheck="false"
            placeholder="Buscar expediente (#ID, proyecto, ubicación) o comando..."
          />
          <div class="cmd-header-actions">
            <button
              type="button"
              id="cmdBtnClear"
              class="cmd-icon-btn cmd-clear-btn"
              aria-label="Limpiar búsqueda"
              title="Limpiar búsqueda"
            >
              ×
            </button>
            <button
              type="button"
              id="cmdBtnRefresh"
              class="cmd-icon-btn"
              aria-label="Refrescar índice de expedientes"
              title="Refrescar índice de expedientes"
            >
              ${ICONS.refresh}
            </button>
            <button
              type="button"
              id="cmdBtnClose"
              class="cmd-icon-btn"
              aria-label="Cerrar paleta de comandos"
              title="Cerrar (Esc)"
            >
              Esc
            </button>
          </div>
        </div>

        <div class="cmd-palette-subbar">
          <div class="cmd-prefix-chips" role="group" aria-label="Prefijos de búsqueda rápida">
            <button type="button" class="cmd-prefix-chip" data-cmd-prefix="#">#ID</button>
            <button type="button" class="cmd-prefix-chip" data-cmd-prefix="cat:">cat:III</button>
            <button type="button" class="cmd-prefix-chip" data-cmd-prefix="estado:">estado:obs</button>
            <button type="button" class="cmd-prefix-chip" data-cmd-prefix=">">&gt; Acciones</button>
          </div>
          <span class="cmd-index-status">
            <span id="cmdStatusDot" class="cmd-status-dot" aria-hidden="true"></span>
            <span id="cmdStatusText">Listo</span>
          </span>
        </div>

        <div
          id="cmdPaletteListbox"
          class="cmd-palette-body"
          role="listbox"
          aria-label="Resultados de comandos y expedientes"
        ></div>

        <div class="cmd-palette-footer">
          <div class="cmd-footer-hints">
            <span class="cmd-hint-item"><kbd class="cmd-kbd">↑</kbd><kbd class="cmd-kbd">↓</kbd> Navegar</span>
            <span class="cmd-hint-item"><kbd class="cmd-kbd">↵</kbd> Ejecutar</span>
            <span class="cmd-hint-item"><kbd class="cmd-kbd">Esc</kbd> Cerrar</span>
          </div>
          <span id="cmdFooterRole" class="cmd-footer-role"></span>
        </div>

        <div id="cmdPaletteLive" class="sr-only" aria-live="polite" aria-atomic="true"></div>
      </div>
    `;

    document.body.appendChild(wrap);

    overlayEl = wrap;
    dialogEl = wrap.querySelector("#cmdPaletteDialog");
    inputEl = wrap.querySelector("#cmdPaletteInput");
    clearBtnEl = wrap.querySelector("#cmdBtnClear");
    refreshBtnEl = wrap.querySelector("#cmdBtnRefresh");
    listboxEl = wrap.querySelector("#cmdPaletteListbox");
    statusDotEl = wrap.querySelector("#cmdStatusDot");
    statusTextEl = wrap.querySelector("#cmdStatusText");
    footerRoleEl = wrap.querySelector("#cmdFooterRole");
    liveRegionEl = wrap.querySelector("#cmdPaletteLive");

    bindDialogEvents();
    return overlayEl;
  }

  function updateIndexStatusUI() {
    if (!statusDotEl || !statusTextEl) return;

    statusDotEl.classList.remove("is-loading", "is-error");
    if (refreshBtnEl) {
      refreshBtnEl.classList.toggle("is-spinning", cache.loading);
      refreshBtnEl.disabled = cache.loading;
    }

    if (cache.loading) {
      statusDotEl.classList.add("is-loading");
      statusTextEl.textContent = "Sincronizando expedientes...";
    } else if (cache.error) {
      statusDotEl.classList.add("is-error");
      statusTextEl.textContent = "Error al cargar expedientes";
    } else if (cache.fetchedAt > 0) {
      const count = cache.items.length;
      statusTextEl.textContent = `${count} ${count === 1 ? "expediente" : "expedientes"} en caché`;
    } else {
      statusTextEl.textContent = "Índice en espera";
    }
  }

  function renderOptionHtml(opt, flatIdx, isActive) {
    const iconSvg = ICONS[opt.icon] || ICONS.command;
    const iconDangerClass = opt.danger ? "cmd-option-icon--danger" : "";

    const badgesHtml = Array.isArray(opt.badges)
      ? opt.badges
          .map((b) => `<span class="${esc(b.cssClass)}">${esc(b.text)}</span>`)
          .join("")
      : "";

    const shortcutHtml = opt.shortcut
      ? `<kbd class="cmd-kbd">${esc(opt.shortcut)}</kbd>`
      : "";

    return `
      <div
        id="cmd-option-${flatIdx}"
        class="cmd-option ${isActive ? "is-active" : ""}"
        role="option"
        aria-selected="${isActive ? "true" : "false"}"
        data-cmd-index="${flatIdx}"
      >
        <div class="cmd-option-left">
          <span class="cmd-option-icon ${iconDangerClass}">${iconSvg}</span>
          <div class="cmd-option-content">
            <span class="cmd-option-title">${opt.titleHtml}</span>
            ${
              opt.subtitleHtml
                ? `<span class="cmd-option-subtitle">${opt.subtitleHtml}</span>`
                : ""
            }
          </div>
        </div>
        <div class="cmd-option-meta">
          ${badgesHtml}
          ${shortcutHtml}
          <span class="cmd-option-enter" aria-hidden="true">↵</span>
        </div>
      </div>
    `;
  }

  function renderSkeletonBlock() {
    const rows = Array.from({ length: 3 })
      .map(
        () => `
          <div class="cmd-skeleton-item" aria-hidden="true">
            <span class="cmd-skeleton-box cmd-skeleton-avatar"></span>
            <div class="cmd-skeleton-lines">
              <span class="cmd-skeleton-box cmd-skeleton-line-lg"></span>
              <span class="cmd-skeleton-box cmd-skeleton-line-sm"></span>
            </div>
          </div>
        `,
      )
      .join("");

    return `
      <div class="cmd-group">
        <div class="cmd-group-label">
          <span>Expedientes Ambientales</span>
          <span class="cmd-group-count">Cargando...</span>
        </div>
        <div class="cmd-skeleton-list">${rows}</div>
      </div>
    `;
  }

  function renderResults() {
    if (!listboxEl) return;

    const session = getSessionSafe();
    const parsed = parseQuery(state.query);
    const commands = buildActionCommands(session);

    const recentOpts = !state.query.trim()
      ? resolveRecentOptions(session, commands, cache.items)
      : [];
    const actionOpts = filterActions(commands, parsed);
    const expOpts = filterExpedientes(cache.items, parsed);

    const groups = [];
    if (recentOpts.length > 0) {
      groups.push({ id: "recientes", label: "Recientes", items: recentOpts });
    }
    if (actionOpts.length > 0) {
      groups.push({
        id: "acciones",
        label: "Acciones y Navegación Rápida",
        items: actionOpts,
      });
    }
    if (expOpts.length > 0) {
      groups.push({
        id: "expedientes",
        label: "Expedientes Ambientales",
        items: expOpts,
      });
    }

    const flat = [];
    groups.forEach((g) => {
      g.items.forEach((item) => flat.push(item));
    });

    state.flatOptions = flat;
    if (flat.length === 0) {
      state.activeIndex = -1;
    } else if (state.activeIndex < 0 || state.activeIndex >= flat.length) {
      state.activeIndex = 0;
    }

    let html = "";

    if (cache.error && parsed.mode !== "actions") {
      html += `
        <div class="cmd-error-banner" role="alert">
          <span>${esc(cache.error)}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-cmd-retry="true">
            Reintentar
          </button>
        </div>
      `;
    }

    let cursor = 0;
    groups.forEach((g) => {
      const groupLabelId = `cmd-group-label-${g.id}`;
      const optionsHtml = g.items
        .map((opt) => {
          const idx = cursor;
          cursor += 1;
          return renderOptionHtml(opt, idx, idx === state.activeIndex);
        })
        .join("");

      html += `
        <div class="cmd-group" role="group" aria-labelledby="${groupLabelId}">
          <div id="${groupLabelId}" class="cmd-group-label">
            <span>${esc(g.label)}</span>
            <span class="cmd-group-count">${g.items.length}</span>
          </div>
          ${optionsHtml}
        </div>
      `;
    });

    if (cache.loading && expOpts.length === 0 && parsed.mode !== "actions") {
      html += renderSkeletonBlock();
    }

    if (flat.length === 0 && !cache.loading) {
      html += `
        <div class="cmd-empty-state">
          <strong>Sin resultados para "${esc(state.query.trim())}"</strong>
          <p>
            Pruebe buscando por número de expediente (<code>#13</code>),
            categoría (<code>cat:III</code>), estado (<code>estado:obs</code>) o
            acciones (<code>&gt;</code>).
          </p>
          <button type="button" class="btn btn-secondary btn-sm" data-cmd-reset-query="true">
            Limpiar búsqueda
          </button>
        </div>
      `;
    }

    listboxEl.innerHTML = html;
    syncActiveDescendant();

    if (clearBtnEl) {
      clearBtnEl.classList.toggle("is-visible", state.query.length > 0);
    }

    if (state.query.trim()) {
      announce(
        `${flat.length} ${flat.length === 1 ? "resultado disponible" : "resultados disponibles"}.`,
      );
    }
  }

  function syncActiveDescendant(shouldScroll = false) {
    if (!inputEl || !listboxEl) return;

    const options = listboxEl.querySelectorAll(".cmd-option");
    options.forEach((node) => {
      const idx = Number(node.dataset.cmdIndex);
      const active = idx === state.activeIndex;
      node.classList.toggle("is-active", active);
      node.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (
      state.activeIndex >= 0 &&
      state.activeIndex < state.flatOptions.length
    ) {
      const activeId = `cmd-option-${state.activeIndex}`;
      inputEl.setAttribute("aria-activedescendant", activeId);

      if (shouldScroll) {
        const activeNode = document.getElementById(activeId);
        if (activeNode && typeof activeNode.scrollIntoView === "function") {
          activeNode.scrollIntoView({ block: "nearest" });
        }
      }
    } else {
      inputEl.removeAttribute("aria-activedescendant");
    }
  }

  function moveSelection(nextIndex) {
    const total = state.flatOptions.length;
    if (total === 0) return;

    let wrapped = nextIndex;
    if (wrapped < 0) wrapped = total - 1;
    if (wrapped >= total) wrapped = 0;

    state.activeIndex = wrapped;
    syncActiveDescendant(true);
  }

  function executeOptionAt(index) {
    if (index < 0 || index >= state.flatOptions.length) return;
    const option = state.flatOptions[index];
    if (!option) return;

    const session = getSessionSafe();
    if (option.recordRecent && session) {
      saveRecent(session, option);
    }

    if (!option.keepOpen) {
      close();
    }

    try {
      option.execute();
    } catch (error) {
      notify("No se pudo ejecutar el comando seleccionado.", "error");
    }
  }

  /* =========================================================================
   * 7. EVENTOS DEL DIÁLOGO, FOCUS TRAP Y ATAJOS GLOBALES
   * ========================================================================= */
  function bindDialogEvents() {
    const btnClose = overlayEl.querySelector("#cmdBtnClose");

    overlayEl.addEventListener("click", (event) => {
      if (event.target === overlayEl) {
        close();
      }
    });

    btnClose.addEventListener("click", close);

    clearBtnEl.addEventListener("click", () => {
      state.query = "";
      state.activeIndex = 0;
      inputEl.value = "";
      renderResults();
      inputEl.focus();
    });

    refreshBtnEl.addEventListener("click", () => {
      loadExpedientes({ force: true, silent: false });
      inputEl.focus();
    });

    overlayEl.querySelectorAll("[data-cmd-prefix]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const prefix = chip.dataset.cmdPrefix || "";
        state.query = prefix;
        state.activeIndex = 0;
        inputEl.value = prefix;
        renderResults();
        inputEl.focus();
      });
    });

    inputEl.addEventListener("input", () => {
      state.query = inputEl.value;
      state.activeIndex = 0;
      renderResults();
    });

    listboxEl.addEventListener("click", (event) => {
      const retryBtn = event.target.closest("[data-cmd-retry]");
      if (retryBtn) {
        loadExpedientes({ force: true, silent: false });
        inputEl.focus();
        return;
      }

      const resetBtn = event.target.closest("[data-cmd-reset-query]");
      if (resetBtn) {
        state.query = "";
        state.activeIndex = 0;
        inputEl.value = "";
        renderResults();
        inputEl.focus();
        return;
      }

      const optionEl = event.target.closest(".cmd-option");
      if (!optionEl) return;
      const idx = Number(optionEl.dataset.cmdIndex);
      if (Number.isInteger(idx)) {
        executeOptionAt(idx);
      }
    });

    listboxEl.addEventListener("mousemove", (event) => {
      const optionEl = event.target.closest(".cmd-option");
      if (!optionEl) return;
      const idx = Number(optionEl.dataset.cmdIndex);
      if (Number.isInteger(idx) && idx !== state.activeIndex) {
        state.activeIndex = idx;
        syncActiveDescendant(false);
      }
    });

    dialogEl.addEventListener("keydown", handleDialogKeydown);
  }

  function handleDialogKeydown(event) {
    if (!state.isOpen) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveSelection(state.activeIndex + 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveSelection(state.activeIndex - 1);
      return;
    }

    if (event.key === "Home" && document.activeElement !== inputEl) {
      event.preventDefault();
      moveSelection(0);
      return;
    }

    if (event.key === "End" && document.activeElement !== inputEl) {
      event.preventDefault();
      moveSelection(state.flatOptions.length - 1);
      return;
    }

    if (event.key === "Enter" && document.activeElement === inputEl) {
      event.preventDefault();
      if (state.activeIndex >= 0) {
        executeOptionAt(state.activeIndex);
      }
      return;
    }

    // Focus Trap estricto dentro del diálogo modal
    if (event.key === "Tab") {
      const focusables = Array.from(
        dialogEl.querySelectorAll(FOCUSABLE_SELECTOR),
      ).filter(isElementVisible);

      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;

      if (event.shiftKey) {
        if (current === first || !dialogEl.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !dialogEl.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function handleGlobalKeydown(event) {
    if (event.altKey) return;
    const isModifier = event.ctrlKey || event.metaKey;
    if (!isModifier) return;
    if (String(event.key || "").toLowerCase() !== "k") return;

    const session = getSessionSafe();
    if (!session) return;

    event.preventDefault();
    toggle();
  }

  function handleGlobalTriggerClick(event) {
    const trigger = event.target.closest("[data-command-palette-trigger]");
    if (!trigger) return;

    const session = getSessionSafe();
    if (!session) {
      notify(
        "Inicie sesión para usar la paleta de comandos rápida.",
        "warning",
      );
      return;
    }

    event.preventDefault();
    open();
  }

  /* =========================================================================
   * 8. API PÚBLICA (open, close, toggle, isOpen, registerCommand, refreshIndex)
   * ========================================================================= */
  function open(initialQuery = "") {
    const session = getSessionSafe();
    if (!session) return false;

    ensureMounted();
    if (!state.isOpen) {
      lastTriggerEl =
        document.activeElement && document.activeElement !== document.body
          ? document.activeElement
          : null;
    }

    state.isOpen = true;
    state.query = typeof initialQuery === "string" ? initialQuery : "";
    state.activeIndex = 0;

    inputEl.value = state.query;
    inputEl.setAttribute("aria-expanded", "true");

    if (footerRoleEl && session.usuario) {
      const rol = String(session.usuario.rol || "solicitante");
      const nombre = String(session.usuario.nombre || "Usuario");
      footerRoleEl.textContent = `${rol} • ${nombre}`;
    }

    overlayEl.classList.add("is-open");
    overlayEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");

    updateIndexStatusUI();
    renderResults();

    // Carga diferida respetando caché TTL de 60s
    loadExpedientes({ force: false, silent: true });

    global.requestAnimationFrame(() => {
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
      }
    });

    announce(
      "Paleta de comandos abierta. Escriba para buscar o pulse Escape para cerrar.",
    );
    return true;
  }

  function close() {
    if (!state.isOpen || !overlayEl) return;

    state.isOpen = false;
    overlayEl.classList.remove("is-open");
    overlayEl.setAttribute("aria-hidden", "true");
    if (inputEl) {
      inputEl.setAttribute("aria-expanded", "false");
    }

    // No liberar body.modal-open si el Visor Split-Screen sigue abierto debajo
    const splitOpen = Boolean(
      global.MiAmbienteSplitViewer &&
      typeof global.MiAmbienteSplitViewer.isOpen === "function" &&
      global.MiAmbienteSplitViewer.isOpen(),
    );
    if (!splitOpen) {
      document.body.classList.remove("modal-open");
    }

    if (
      lastTriggerEl &&
      document.body.contains(lastTriggerEl) &&
      typeof lastTriggerEl.focus === "function"
    ) {
      try {
        lastTriggerEl.focus();
      } catch (err) {
        // Ignorar si el elemento ya no es enfocable
      }
    }
    lastTriggerEl = null;
    announce("Paleta de comandos cerrada.");
  }

  function toggle() {
    if (state.isOpen) {
      close();
      return false;
    }
    return open();
  }

  function isOpen() {
    return state.isOpen;
  }

  function registerCommand(cmd) {
    if (!cmd || typeof cmd !== "object") {
      throw new Error("registerCommand requiere un objeto de comando válido.");
    }

    const id = String(cmd.id || "").trim();
    const title = String(cmd.title || "").trim();
    if (!id || !title || typeof cmd.action !== "function") {
      throw new Error(
        "El comando debe incluir id (string), title (string) y action (function).",
      );
    }

    const normalized = {
      id,
      title,
      subtitle: cmd.subtitle ? String(cmd.subtitle) : "",
      keywords: cmd.keywords ? String(cmd.keywords) : "",
      icon: cmd.icon && ICONS[cmd.icon] ? cmd.icon : "command",
      shortcut: cmd.shortcut ? String(cmd.shortcut) : "",
      badgeText: cmd.badgeText ? String(cmd.badgeText) : "",
      badgeClass: cmd.badgeClass
        ? String(cmd.badgeClass)
        : "badge estado-Enviada",
      roles: Array.isArray(cmd.roles) ? cmd.roles.slice() : null,
      danger: Boolean(cmd.danger),
      keepOpen: Boolean(cmd.keepOpen),
      recordRecent: cmd.recordRecent !== false,
      action: cmd.action,
    };

    const existingIdx = customCommands.findIndex((c) => c.id === id);
    if (existingIdx !== -1) {
      customCommands[existingIdx] = normalized;
    } else {
      customCommands.push(normalized);
    }

    if (state.isOpen) {
      renderResults();
    }

    // Retornar función de limpieza opcional
    return () => {
      const idx = customCommands.findIndex((c) => c.id === id);
      if (idx !== -1) {
        customCommands.splice(idx, 1);
        if (state.isOpen) renderResults();
      }
    };
  }

  function refreshIndex() {
    return loadExpedientes({ force: true, silent: false });
  }

  /**
   * Configuración opcional para pruebas en sandbox (demo-command-palette.html)
   * o integraciones avanzadas sin modificar el flujo por defecto.
   */
  function configure(options = {}) {
    if (typeof options.sessionProvider !== "undefined") {
      config.sessionProvider = options.sessionProvider;
    }
    if (typeof options.dataProvider !== "undefined") {
      config.dataProvider = options.dataProvider;
    }
    if (typeof options.onNavigate !== "undefined") {
      config.onNavigate = options.onNavigate;
    }
    // Invalidar caché si se cambia proveedor de datos/sesión
    cache.items = [];
    cache.fetchedAt = 0;
    cache.userId = null;
    cache.error = null;
    if (state.isOpen) {
      updateIndexStatusUI();
      renderResults();
      loadExpedientes({ force: true, silent: true });
    }
  }

  /* =========================================================================
   * 9. AUTO-INICIALIZACIÓN SEGURA
   * ========================================================================= */
  function init() {
    if (initialized) return;
    initialized = true;

    document.addEventListener("keydown", handleGlobalKeydown);
    document.addEventListener("click", handleGlobalTriggerClick);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.MiAmbienteCommandPalette = {
    CACHE_TTL_MS,
    open,
    close,
    toggle,
    isOpen,
    registerCommand,
    refreshIndex,
    configure,
  };
})(window);

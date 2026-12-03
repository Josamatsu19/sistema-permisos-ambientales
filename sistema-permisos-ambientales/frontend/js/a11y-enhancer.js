/**
 * Sprint 10 (Track 4) — Certificación WCAG 2.1 AA/AAA y Telemetría 60 FPS
 * Espacio de nombres global: window.MiAmbienteA11y
 * Mejora progresiva 100% desacoplada (Vanilla JS ES6+, cero bundlers):
 * - Skip Link + Landmark <main>
 * - Live Announcer (aria-live polite/assertive)
 * - Control persistente de Alto Contraste AAA (data-contrast="high")
 * - Focus Trap universal para modales ([role="dialog"][aria-modal="true"])
 * - Navegación por teclado con flechas (tablist, wizard-stepper, filter-chips)
 * - Sincronización ARIA de barras de progreso y campos obligatorios
 * - Herramientas de certificación QA: runAudit() y measureFPS()
 */
(function (global) {
  "use strict";

  const CONTRAST_STORAGE_KEY = "miambiente_contrast";
  const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    'input:not([disabled]):not([type="hidden"])',
    "select:not([disabled])",
    "textarea:not([disabled])",
    "summary",
    "iframe",
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]',
  ].join(", ");

  let initialized = false;
  let livePoliteEl = null;
  let liveAssertiveEl = null;
  let contrastButtons = [];
  let activeModalEl = null;
  let lastFocusedBeforeModal = null;
  let domObserver = null;
  let themeObserver = null;
  let syncRafId = 0;

  /* =========================================================================
   * 1. UTILIDADES DEFENSIVAS DE ALMACENAMIENTO Y VISIBILIDAD
   * ========================================================================= */
  function readStorage(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (err) {
      // Ignorar errores en modo privado restrictivo
    }
  }

  function prefersMoreContrast() {
    return (
      typeof global.matchMedia === "function" &&
      global.matchMedia("(prefers-contrast: more)").matches
    );
  }

  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return false;
    const style = global.getComputedStyle(el);
    if (
      !style ||
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.pointerEvents === "none"
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }

  function getFocusableElements(container) {
    if (!container) return [];
    const candidates = Array.from(
      container.querySelectorAll(FOCUSABLE_SELECTOR),
    );
    return candidates.filter((el) => {
      if (el.disabled) return false;
      if (el.closest('[aria-hidden="true"], [hidden]')) return false;
      return isElementVisible(el);
    });
  }

  /* =========================================================================
   * 2. LIVE ANNOUNCER PARA LECTORES DE PANTALLA (WCAG 4.1.3)
   * ========================================================================= */
  function ensureLiveRegions() {
    if (!document.body) return;

    if (!livePoliteEl || !document.body.contains(livePoliteEl)) {
      livePoliteEl = document.getElementById("miambienteA11yPolite");
      if (!livePoliteEl) {
        livePoliteEl = document.createElement("div");
        livePoliteEl.id = "miambienteA11yPolite";
        livePoliteEl.className = "sr-only";
        livePoliteEl.setAttribute("role", "status");
        livePoliteEl.setAttribute("aria-live", "polite");
        livePoliteEl.setAttribute("aria-atomic", "true");
        document.body.appendChild(livePoliteEl);
      }
    }

    if (!liveAssertiveEl || !document.body.contains(liveAssertiveEl)) {
      liveAssertiveEl = document.getElementById("miambienteA11yAssertive");
      if (!liveAssertiveEl) {
        liveAssertiveEl = document.createElement("div");
        liveAssertiveEl.id = "miambienteA11yAssertive";
        liveAssertiveEl.className = "sr-only";
        liveAssertiveEl.setAttribute("role", "alert");
        liveAssertiveEl.setAttribute("aria-live", "assertive");
        liveAssertiveEl.setAttribute("aria-atomic", "true");
        document.body.appendChild(liveAssertiveEl);
      }
    }
  }

  function announce(mensaje, prioridad = "polite") {
    const texto = String(mensaje || "").trim();
    if (!texto) return;

    ensureLiveRegions();
    const target = prioridad === "assertive" ? liveAssertiveEl : livePoliteEl;
    if (!target) return;

    // Limpiar y reescribir en el siguiente frame garantiza relectura en NVDA/VoiceOver
    target.textContent = "";
    global.requestAnimationFrame(() => {
      target.textContent = texto;
    });
  }

  /* =========================================================================
   * 3. SKIP LINK Y LANDMARK PRINCIPAL (WCAG 2.4.1)
   * ========================================================================= */
  function setupSkipLinkAndMain() {
    if (!document.body) return;

    const mainEl =
      document.querySelector("main") || document.querySelector('[role="main"]');
    if (mainEl) {
      if (!mainEl.id) {
        mainEl.id = "main-content";
      }
      if (!mainEl.hasAttribute("tabindex")) {
        mainEl.setAttribute("tabindex", "-1");
      }
    }

    const targetId = mainEl ? mainEl.id : "main-content";
    let skipLink = document.querySelector(".skip-link");

    if (!skipLink && mainEl) {
      skipLink = document.createElement("a");
      skipLink.className = "skip-link";
      skipLink.href = `#${targetId}`;
      skipLink.textContent = "Saltar al contenido principal";
      document.body.insertBefore(skipLink, document.body.firstChild);
    }

    if (skipLink && skipLink.dataset.a11yBound !== "true") {
      skipLink.dataset.a11yBound = "true";
      skipLink.addEventListener("click", (event) => {
        const destino = document.getElementById(targetId);
        if (!destino) return;
        event.preventDefault();
        destino.focus({ preventScroll: false });
        destino.scrollIntoView({ block: "start" });
      });
    }
  }

  /* =========================================================================
   * 4. MODO ALTO CONTRASTE WCAG AAA (PERSISTENTE + BOTÓN COMPACTO)
   * ========================================================================= */
  function getInitialContrastMode() {
    const saved = readStorage(CONTRAST_STORAGE_KEY);
    if (saved === "high" || saved === "normal") {
      return saved;
    }
    return prefersMoreContrast() ? "high" : "normal";
  }

  function updateContrastButtonsUI(mode) {
    const isHigh = mode === "high";
    contrastButtons = contrastButtons.filter((btn) =>
      document.body.contains(btn),
    );

    contrastButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isHigh));
      btn.setAttribute(
        "aria-label",
        isHigh
          ? "Desactivar modo alto contraste WCAG AAA"
          : "Activar modo alto contraste WCAG AAA",
      );
      btn.title = isHigh
        ? "Alto contraste AAA activo (clic para modo estándar)"
        : "Activar modo de alto contraste WCAG AAA";
    });
  }

  function applyContrastMode(mode, options = {}) {
    const { persist = false, announceChange = false } = options;
    const nextMode = mode === "high" ? "high" : "normal";

    document.documentElement.setAttribute("data-contrast", nextMode);

    if (persist) {
      writeStorage(CONTRAST_STORAGE_KEY, nextMode);
    }

    updateContrastButtonsUI(nextMode);

    if (announceChange) {
      const msg =
        nextMode === "high"
          ? "Modo de alto contraste WCAG AAA activado."
          : "Modo de contraste estándar restaurado.";
      announce(msg, "polite");
      if (
        global.MiAmbienteUI &&
        typeof global.MiAmbienteUI.showToast === "function"
      ) {
        global.MiAmbienteUI.showToast(msg, "info", 2600);
      }
    }

    return nextMode;
  }

  function toggleHighContrast() {
    const current = document.documentElement.getAttribute("data-contrast");
    const next = current === "high" ? "normal" : "high";
    return applyContrastMode(next, { persist: true, announceChange: true });
  }

  function createContrastButton(isFloating) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = isFloating
      ? "contrast-toggle contrast-toggle-floating"
      : "contrast-toggle";
    btn.setAttribute("data-contrast-toggle", "true");
    btn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"></circle>
        <path d="M12 3v18"></path>
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"></path>
      </svg>
      <span class="contrast-toggle-label">AAA</span>
    `;
    btn.addEventListener("click", toggleHighContrast);
    return btn;
  }

  function mountContrastToggles() {
    const existing = Array.from(
      document.querySelectorAll("[data-contrast-toggle]"),
    );
    if (existing.length > 0) {
      contrastButtons = existing;
      existing.forEach((btn) => {
        if (btn.dataset.a11yBound !== "true") {
          btn.dataset.a11yBound = "true";
          btn.addEventListener("click", toggleHighContrast);
        }
      });
      return;
    }

    const themeToggles = Array.from(
      document.querySelectorAll("[data-theme-toggle]"),
    );
    themeToggles.forEach((themeBtn) => {
      if (!themeBtn.parentNode) return;
      const isFloating = themeBtn.classList.contains("theme-toggle-floating");
      const btn = createContrastButton(isFloating);
      btn.dataset.a11yBound = "true";
      themeBtn.parentNode.insertBefore(btn, themeBtn);
      contrastButtons.push(btn);
    });
  }

  /* =========================================================================
   * 5. FOCUS TRAP UNIVERSAL PARA MODALES (WCAG 2.1.2 / 2.4.3)
   * ========================================================================= */
  function findActiveModal() {
    const dialogs = Array.from(
      document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
    );
    for (let i = dialogs.length - 1; i >= 0; i -= 1) {
      if (isElementVisible(dialogs[i])) {
        return dialogs[i];
      }
    }
    return null;
  }

  function syncActiveModalState() {
    const visibleModal = findActiveModal();

    if (visibleModal && visibleModal !== activeModalEl) {
      if (!activeModalEl) {
        lastFocusedBeforeModal =
          document.activeElement && document.activeElement !== document.body
            ? document.activeElement
            : null;
      }
      activeModalEl = visibleModal;

      const labelId = visibleModal.getAttribute("aria-labelledby");
      const labelEl = labelId ? document.getElementById(labelId) : null;
      const titleText =
        (labelEl && labelEl.textContent) ||
        visibleModal.getAttribute("aria-label") ||
        "Ventana modal";
      announce(
        `Diálogo abierto: ${titleText.trim()}. Pulse Escape para cerrar.`,
        "polite",
      );

      if (!visibleModal.contains(document.activeElement)) {
        const focusables = getFocusableElements(visibleModal);
        if (focusables.length > 0) {
          focusables[0].focus();
        }
      }
      return;
    }

    if (!visibleModal && activeModalEl) {
      activeModalEl = null;
      announce("Diálogo cerrado.", "polite");

      if (
        lastFocusedBeforeModal &&
        document.body.contains(lastFocusedBeforeModal) &&
        typeof lastFocusedBeforeModal.focus === "function" &&
        (document.activeElement === document.body || !document.activeElement)
      ) {
        try {
          lastFocusedBeforeModal.focus();
        } catch (err) {
          // Ignorar si ya no es enfocable
        }
      }
      lastFocusedBeforeModal = null;
    }
  }

  function handleModalFocusTrapKeydown(event) {
    if (!activeModalEl) return;

    if (!isElementVisible(activeModalEl)) {
      syncActiveModalState();
      return;
    }

    if (event.key !== "Tab") return;

    const focusables = getFocusableElements(activeModalEl);
    if (focusables.length === 0) {
      event.preventDefault();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = document.activeElement;

    if (event.shiftKey) {
      if (current === first || !activeModalEl.contains(current)) {
        event.preventDefault();
        last.focus();
      }
    } else if (current === last || !activeModalEl.contains(current)) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleModalFocusIn(event) {
    if (!activeModalEl) return;
    if (!isElementVisible(activeModalEl)) {
      syncActiveModalState();
      return;
    }
    if (activeModalEl.contains(event.target)) return;

    const focusables = getFocusableElements(activeModalEl);
    if (focusables.length > 0) {
      focusables[0].focus();
    }
  }

  /* =========================================================================
   * 6. NAVEGACIÓN POR FLECHAS EN CONTROLES COMPUESTOS (WCAG 2.1.1)
   * ========================================================================= */
  function handleCompositeKeyboardNavigation(event) {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;

    const target = event.target;
    if (!target || target.tagName !== "BUTTON") return;

    const group = target.closest(
      '[role="tablist"], .wizard-stepper, .filter-chips',
    );
    if (!group) return;

    const buttons = Array.from(
      group.querySelectorAll("button:not([disabled])"),
    ).filter(isElementVisible);
    if (buttons.length < 2) return;

    const currentIndex = buttons.indexOf(target);
    if (currentIndex === -1) return;

    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % buttons.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = buttons.length - 1;
    }

    if (nextIndex !== currentIndex) {
      event.preventDefault();
      buttons[nextIndex].focus();
    }
  }

  /* =========================================================================
   * 7. SINCRONIZACIÓN ARIA (PROGRESSBAR, FORMULARIOS, WIZARD Y TEMA)
   * ========================================================================= */
  function syncProgressBars() {
    const wraps = document.querySelectorAll(".progress-wrap");
    wraps.forEach((wrap) => {
      if (wrap.getAttribute("aria-hidden") === "true") return;

      const bar = wrap.querySelector(".progress-bar");
      if (!bar) return;

      if (!wrap.hasAttribute("role")) {
        wrap.setAttribute("role", "progressbar");
      }
      if (!wrap.hasAttribute("aria-valuemin")) {
        wrap.setAttribute("aria-valuemin", "0");
      }
      if (!wrap.hasAttribute("aria-valuemax")) {
        wrap.setAttribute("aria-valuemax", "100");
      }
      if (
        !wrap.hasAttribute("aria-label") &&
        !wrap.hasAttribute("aria-labelledby")
      ) {
        wrap.setAttribute("aria-label", "Progreso de cumplimiento");
      }

      const widthStr = bar.style.width || "0%";
      const parsed = parseFloat(widthStr);
      const valueNow = Number.isFinite(parsed)
        ? Math.max(0, Math.min(100, Math.round(parsed)))
        : 0;

      if (wrap.getAttribute("aria-valuenow") !== String(valueNow)) {
        wrap.setAttribute("aria-valuenow", String(valueNow));
      }
    });
  }

  function syncRequiredFieldsAndTables() {
    document
      .querySelectorAll("input[required], select[required], textarea[required]")
      .forEach((field) => {
        if (!field.hasAttribute("aria-required")) {
          field.setAttribute("aria-required", "true");
        }
      });

    document.querySelectorAll(".table-responsive").forEach((wrapper) => {
      if (!wrapper.hasAttribute("tabindex")) {
        wrapper.setAttribute("tabindex", "0");
      }
      if (!wrapper.hasAttribute("role")) {
        wrapper.setAttribute("role", "region");
      }
      if (!wrapper.hasAttribute("aria-label")) {
        wrapper.setAttribute("aria-label", "Tabla desplazable de registros");
      }
    });
  }

  function scheduleDomSync() {
    if (syncRafId) return;
    syncRafId = global.requestAnimationFrame(() => {
      syncRafId = 0;
      syncProgressBars();
      syncRequiredFieldsAndTables();
      syncActiveModalState();
    });
  }

  function setupObservers() {
    if (
      !domObserver &&
      typeof global.MutationObserver === "function" &&
      document.body
    ) {
      domObserver = new global.MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i += 1) {
          const target = mutations[i].target;
          if (target === livePoliteEl || target === liveAssertiveEl) {
            continue;
          }
          scheduleDomSync();
          break;
        }
      });

      domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "class",
          "style",
          "hidden",
          "aria-hidden",
          "aria-current",
        ],
      });
    }

    if (!themeObserver && typeof global.MutationObserver === "function") {
      let lastTheme =
        document.documentElement.getAttribute("data-theme") || "light";
      themeObserver = new global.MutationObserver(() => {
        const currentTheme =
          document.documentElement.getAttribute("data-theme") || "light";
        if (currentTheme !== lastTheme) {
          lastTheme = currentTheme;
          announce(
            currentTheme === "dark"
              ? "Tema oscuro activado."
              : "Tema claro activado.",
            "polite",
          );
        }
      });

      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }
  }

  /* =========================================================================
   * 8. HERRAMIENTAS DE CERTIFICACIÓN QA: runAudit() Y measureFPS()
   * ========================================================================= */
  function hasAccessibleLabel(el) {
    if (!el) return false;
    if (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")) {
      return true;
    }
    if (el.id) {
      const escapedId =
        global.CSS && typeof global.CSS.escape === "function"
          ? global.CSS.escape(el.id)
          : el.id.replace(/"/g, '\\"');
      if (document.querySelector(`label[for="${escapedId}"]`)) {
        return true;
      }
    }
    if (el.closest("label")) return true;
    if (
      el.tagName === "BUTTON" &&
      String(el.textContent || "").trim().length > 0
    ) {
      return true;
    }
    return false;
  }

  function runAudit() {
    const checks = [];
    const addCheck = (id, criterio, pasado, detalle) => {
      checks.push({ id, criterio, estado: pasado ? "PASS" : "WARN", detalle });
    };

    const lang = document.documentElement.getAttribute("lang") || "";
    addCheck(
      "WCAG-3.1.1",
      "Idioma de página (lang)",
      lang.toLowerCase().startsWith("es"),
      lang ? `lang="${lang}"` : "Falta atributo lang en <html>",
    );

    const hasMain = Boolean(document.querySelector('main, [role="main"]'));
    addCheck(
      "WCAG-1.3.1",
      "Landmark <main> presente",
      hasMain,
      hasMain ? "Landmark principal detectado" : "No se encontró <main>",
    );

    const hasSkip = Boolean(document.querySelector(".skip-link"));
    addCheck(
      "WCAG-2.4.1",
      "Enlace Saltar al Contenido (Skip Link)",
      hasSkip,
      hasSkip ? "Skip link activo" : "No se encontró .skip-link",
    );

    const imgsSinAlt = Array.from(document.querySelectorAll("img")).filter(
      (img) => !img.hasAttribute("alt"),
    );
    addCheck(
      "WCAG-1.1.1",
      "Texto alternativo en imágenes",
      imgsSinAlt.length === 0,
      imgsSinAlt.length === 0
        ? "Todas las imágenes cuentan con atributo alt"
        : `${imgsSinAlt.length} imagen(es) sin atributo alt`,
    );

    const controlesSinEtiqueta = Array.from(
      document.querySelectorAll(
        'input:not([type="hidden"]), select, textarea, button',
      ),
    )
      .filter(isElementVisible)
      .filter((el) => !hasAccessibleLabel(el));

    addCheck(
      "WCAG-4.1.2",
      "Nombre accesible en controles visibles",
      controlesSinEtiqueta.length === 0,
      controlesSinEtiqueta.length === 0
        ? "100% de controles visibles etiquetados"
        : `${controlesSinEtiqueta.length} control(es) visible(s) sin etiqueta accesible`,
    );

    const progressSinRole = Array.from(
      document.querySelectorAll(".progress-wrap"),
    ).filter(
      (el) =>
        el.getAttribute("aria-hidden") !== "true" &&
        el.getAttribute("role") !== "progressbar",
    );
    addCheck(
      "WCAG-4.1.2-PROG",
      "Semántica ARIA en barras de progreso",
      progressSinRole.length === 0,
      progressSinRole.length === 0
        ? "Todas las barras visibles exponen role=progressbar"
        : `${progressSinRole.length} barra(s) sin role=progressbar`,
    );

    const liveOk = Boolean(livePoliteEl && liveAssertiveEl);
    addCheck(
      "WCAG-4.1.3",
      "Región Live Announcer (aria-live)",
      liveOk,
      liveOk
        ? "Regiones polite y assertive montadas"
        : "Falta región aria-live",
    );

    const a11yCssLoaded = Array.from(document.styleSheets || []).some(
      (sheet) => {
        try {
          return Boolean(sheet.href && sheet.href.includes("a11y-perf.css"));
        } catch (err) {
          return false;
        }
      },
    );
    addCheck(
      "PERF-A11Y-CSS",
      "Hoja a11y-perf.css cargada",
      a11yCssLoaded,
      a11yCssLoaded
        ? "a11y-perf.css activa en el documento"
        : "a11y-perf.css aún no enlazada en esta vista",
    );

    const passed = checks.filter((c) => c.estado === "PASS").length;
    const reporte = {
      url: global.location ? global.location.pathname : "",
      tema: document.documentElement.getAttribute("data-theme") || "light",
      contraste:
        document.documentElement.getAttribute("data-contrast") || "normal",
      aprobados: passed,
      total: checks.length,
      puntajePorcentaje: Math.round((passed / checks.length) * 100),
      checks,
      controlesSinEtiqueta,
    };

    return reporte;
  }

  function measureFPS(durationMs = 2000) {
    const duracion = Math.max(500, Math.min(10000, Number(durationMs) || 2000));

    return new Promise((resolve) => {
      const frameTimes = [];
      let startTs = 0;
      let prevTs = 0;

      function step(now) {
        if (!startTs) {
          startTs = now;
          prevTs = now;
          global.requestAnimationFrame(step);
          return;
        }

        const delta = now - prevTs;
        prevTs = now;
        if (delta > 0) {
          frameTimes.push(delta);
        }

        if (now - startTs < duracion) {
          global.requestAnimationFrame(step);
          return;
        }

        const totalFrames = frameTimes.length;
        const totalTime = frameTimes.reduce((acc, v) => acc + v, 0);
        const avgFrameMs = totalFrames > 0 ? totalTime / totalFrames : 0;
        const avgFps = avgFrameMs > 0 ? 1000 / avgFrameMs : 0;
        const maxFrameMs = totalFrames > 0 ? Math.max(...frameTimes) : 0;
        const droppedFrames = frameTimes.filter((ms) => ms > 20).length;

        resolve({
          duracionMs: Math.round(now - startTs),
          totalFrames,
          avgFps: Number(avgFps.toFixed(1)),
          avgFrameMs: Number(avgFrameMs.toFixed(2)),
          maxFrameMs: Number(maxFrameMs.toFixed(2)),
          droppedFrames,
          cumple60Fps:
            avgFps >= 55 && droppedFrames <= Math.ceil(totalFrames * 0.05),
        });
      }

      global.requestAnimationFrame(step);
    });
  }

  /* =========================================================================
   * 9. INICIALIZACIÓN ÚNICA Y API PÚBLICA
   * ========================================================================= */
  function init() {
    if (initialized) return;
    initialized = true;

    ensureLiveRegions();
    setupSkipLinkAndMain();
    mountContrastToggles();
    applyContrastMode(getInitialContrastMode(), {
      persist: false,
      announceChange: false,
    });
    syncProgressBars();
    syncRequiredFieldsAndTables();
    syncActiveModalState();
    setupObservers();

    document.addEventListener("keydown", handleModalFocusTrapKeydown, true);
    document.addEventListener("keydown", handleCompositeKeyboardNavigation);
    document.addEventListener("focusin", handleModalFocusIn);

    // Responder si el usuario cambia la preferencia de contraste del sistema operativo
    if (typeof global.matchMedia === "function") {
      const media = global.matchMedia("(prefers-contrast: more)");
      const onMediaChange = (event) => {
        if (!readStorage(CONTRAST_STORAGE_KEY)) {
          applyContrastMode(event.matches ? "high" : "normal", {
            persist: false,
            announceChange: false,
          });
        }
      };
      if (typeof media.addEventListener === "function") {
        media.addEventListener("change", onMediaChange);
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.MiAmbienteA11y = {
    CONTRAST_STORAGE_KEY,
    init,
    announce,
    applyContrastMode,
    toggleHighContrast,
    syncProgressBars,
    runAudit,
    measureFPS,
  };
})(window);

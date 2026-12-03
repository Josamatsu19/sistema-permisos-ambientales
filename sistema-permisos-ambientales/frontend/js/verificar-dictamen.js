/**
 * Sprint 10 (Track 3) - Portal Público de Verificación de Dictámenes Ambientales
 * Soporta verificación automática mediante parámetros QR (?id=...&folio=...)
 * y consulta manual sin requerir autenticación JWT.
 */
document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI || null;
  const FOLIO_REGEX = /^MIA-\d{4}-\d{5}-[A-F0-9]{8}-[A-F0-9]{8}$/;

  const formVerificar = document.getElementById("formVerificarDictamen");
  const inputExpedienteId = document.getElementById("expediente_id");
  const inputFolio = document.getElementById("folio_dictamen");
  const btnVerificar = document.getElementById("btnVerificarDictamen");
  const btnLimpiar = document.getElementById("btnLimpiarConsulta");
  const alertaEl = document.getElementById("alertaVerificacion");
  const panelResultado = document.getElementById("panelResultadoVerificacion");
  const navEnlacePortal = document.getElementById("navEnlacePortal");

  let activeController = null;
  let ultimaConsulta = { id: "", folio: "" };

  /* =========================================================================
   * 1. HELPERS DEFENSIVOS (ANTI-XSS Y FORMATEO)
   * ========================================================================= */
  function esc(value) {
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

  function formatDate(dateInput) {
    if (!dateInput) return "No registrada";
    if (UI && typeof UI.formatDateTime === "function") {
      return UI.formatDateTime(dateInput);
    }
    const d = new Date(dateInput);
    return Number.isNaN(d.getTime())
      ? "No registrada"
      : d.toLocaleString("es-PA");
  }

  function getEstadoClass(estado) {
    if (UI && typeof UI.getEstadoBadgeClass === "function") {
      return UI.getEstadoBadgeClass(estado);
    }
    return "badge estado-Enviada";
  }

  function getCategoriaClass(categoria) {
    if (UI && typeof UI.getCategoriaBadgeClass === "function") {
      return UI.getCategoriaBadgeClass(categoria);
    }
    return "badge cat-Pendiente";
  }

  function mostrarAlerta(mensaje, tipo = "error") {
    if (UI && typeof UI.showAlert === "function") {
      UI.showAlert(alertaEl, mensaje, tipo);
      return;
    }
    alertaEl.textContent = mensaje;
    alertaEl.className = `alert alert-${tipo}`;
    alertaEl.style.display = "flex";
  }

  function ocultarAlerta() {
    alertaEl.style.display = "none";
    alertaEl.textContent = "";
  }

  function mostrarToast(mensaje, tipo = "info", duracion = 3800) {
    if (UI && typeof UI.showToast === "function") {
      UI.showToast(mensaje, tipo, duracion);
    }
  }

  function setLoading(isLoading) {
    if (UI && typeof UI.setButtonLoading === "function") {
      UI.setButtonLoading(btnVerificar, isLoading, "Verificando folio...");
    } else {
      btnVerificar.disabled = isLoading;
      btnVerificar.textContent = isLoading
        ? "Verificando folio..."
        : "Verificar Dictamen";
    }
  }

  function normalizarId(raw) {
    const limpio = String(raw ?? "").trim();
    if (!/^\d+$/.test(limpio)) return null;
    const num = Number(limpio);
    return Number.isSafeInteger(num) && num > 0 ? String(num) : null;
  }

  function normalizarFolio(raw) {
    return String(raw ?? "")
      .trim()
      .replace(/\s+/g, "")
      .toUpperCase();
  }

  function ajustarEnlaceNavbar() {
    if (!navEnlacePortal) return;
    try {
      const token = window.localStorage.getItem("token");
      if (token && token.split(".").length === 3) {
        navEnlacePortal.href = "dashboard.html";
        navEnlacePortal.textContent = "Ir al Panel";
      }
    } catch (err) {
      // Mantener enlace por defecto a login.html
    }
  }

  function sincronizarUrlNavegador(id, folio) {
    if (!window.history || typeof window.history.replaceState !== "function") {
      return;
    }
    const params = new URLSearchParams();
    if (id) params.set("id", id);
    if (folio) params.set("folio", folio);
    const query = params.toString();
    const nuevaUrl = query
      ? `${window.location.pathname}?${query}`
      : window.location.pathname;
    window.history.replaceState({}, document.title, nuevaUrl);
  }

  /* =========================================================================
   * 2. ICONOS SVG DE VEREDICTO
   * ========================================================================= */
  function obtenerIconoEstado(tipo) {
    if (tipo === "vigente") {
      return `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <polyline points="9 12 11 14 15 10"></polyline>
        </svg>
      `;
    }
    if (tipo === "desactualizado") {
      return `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
          <line x1="12" y1="9" x2="12" y2="13"></line>
          <line x1="12" y1="17" x2="12.01" y2="17"></line>
        </svg>
      `;
    }
    return `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
        <line x1="9.5" y1="9.5" x2="14.5" y2="14.5"></line>
        <line x1="14.5" y1="9.5" x2="9.5" y2="14.5"></line>
      </svg>
    `;
  }

  /* =========================================================================
   * 3. RENDERIZADO DE ESTADOS (CARGANDO, VÁLIDO/DESACTUALIZADO, INVÁLIDO)
   * ========================================================================= */
  function renderSkeletonCarga() {
    panelResultado.classList.add("is-visible");
    panelResultado.innerHTML = `
      <div class="verify-skeleton-wrap" aria-label="Consultando registro oficial de MiAmbiente">
        <span class="skeleton skeleton-pill w-md" style="margin-bottom: 0.9rem"></span>
        <span class="skeleton skeleton-line w-lg" style="height: 18px; margin-bottom: 0.7rem"></span>
        <span class="skeleton skeleton-line w-full" style="margin-bottom: 1.2rem"></span>
        <div class="wizard-summary-grid">
          <div class="summary-tile">
            <span class="skeleton skeleton-line w-sm"></span>
            <span class="skeleton skeleton-line w-md"></span>
          </div>
          <div class="summary-tile">
            <span class="skeleton skeleton-line w-sm"></span>
            <span class="skeleton skeleton-line w-md"></span>
          </div>
          <div class="summary-tile">
            <span class="skeleton skeleton-line w-sm"></span>
            <span class="skeleton skeleton-line w-md"></span>
          </div>
        </div>
      </div>
    `;
  }

  function renderResultadoAutentico(data) {
    const d = data.dictamen || {};
    const vigente = Boolean(data.vigente);
    const tipoBanner = vigente ? "vigente" : "desactualizado";
    const tituloVeredicto = vigente
      ? "Dictamen Auténtico y Vigente"
      : "Dictamen Auténtico — Versión Anterior del Expediente";
    const badgeTexto = vigente ? "AUTÉNTICO Y VIGENTE" : "DESACTUALIZADO";
    const badgeClase = vigente
      ? "badge estado-Aprobada"
      : "badge estado-Con-Observaciones";

    const progreso = d.progreso_checklist || {
      porcentaje_avance: 0,
      requisitos_cumplidos: 0,
      total_requisitos: 0,
      requisitos_pendientes: 0,
      listo_para_aprobacion: false,
    };
    const pct = Math.max(
      0,
      Math.min(100, Number(progreso.porcentaje_avance) || 0),
    );
    const cumplidos = Number(progreso.requisitos_cumplidos) || 0;
    const totales = Number(progreso.total_requisitos) || 0;

    const categoria = d.categoria_ambiental || "Pendiente";
    const puntajeTexto =
      d.puntaje_impacto !== null && typeof d.puntaje_impacto !== "undefined"
        ? ` (${Number(d.puntaje_impacto)} pts)`
        : "";
    const tipoDocActual = d.tipo_documento_actual || "Dictamen Ambiental";

    const avisoDesactualizadoHtml = !vigente
      ? `
        <div class="lock-banner" style="background: var(--warning-bg); color: var(--warning-text); border-color: var(--warning-border);" role="note">
          <span>
            <strong>Atención:</strong> El documento PDF correspondiente a este folio fue emitido legítimamente por MiAmbiente, pero el expediente registró cambios posteriores (estado, clasificación, checklist o datos del proyecto). La información mostrada abajo corresponde al <strong>estado oficial vigente actual</strong>.
          </span>
        </div>
      `
      : "";

    panelResultado.classList.add("is-visible");
    panelResultado.innerHTML = `
      <div class="verify-status-banner verify-status-banner--${tipoBanner}">
        <div class="verify-status-main">
          <span class="verify-status-icon">${obtenerIconoEstado(tipoBanner)}</span>
          <div style="min-width: 0">
            <div class="toolbar-actions" style="margin-bottom: 0.35rem">
              <span class="${badgeClase}">${badgeTexto}</span>
              <span class="badge ${d.es_resolucion_final ? "estado-Aprobada" : "estado-Enviada"}">
                ${esc(tipoDocActual)}
              </span>
            </div>
            <h2 class="verify-status-title">${esc(tituloVeredicto)}</h2>
            <p class="verify-status-desc">${esc(data.mensaje || "")}</p>
          </div>
        </div>
        <div>
          <span class="verify-folio-pill" title="Folio verificado">
            ${esc(d.folio_verificado || ultimaConsulta.folio)}
          </span>
        </div>
      </div>

      <div class="verify-result-body">
        ${avisoDesactualizadoHtml}

        <h3 class="verify-section-title">Datos Oficiales Registrados en MiAmbiente</h3>
        <div class="wizard-summary-grid">
          <div class="summary-tile">
            <small>ID de Expediente</small>
            <strong>#${Number(d.expediente_id) || 0}</strong>
          </div>
          <div class="summary-tile">
            <small>Estado Oficial Vigente</small>
            <span class="${getEstadoClass(d.estado)}">${esc(d.estado || "Enviada")}</span>
          </div>
          <div class="summary-tile">
            <small>Clasificación Ambiental</small>
            <span class="${getCategoriaClass(categoria)}">${esc(categoria)}${esc(puntajeTexto)}</span>
          </div>
          <div class="summary-tile">
            <small>Nombre del Proyecto</small>
            <strong>${esc(d.nombre_proyecto || "Sin especificar")}</strong>
          </div>
          <div class="summary-tile">
            <small>Sector Productivo</small>
            <strong>${esc(d.sector || "Sin especificar")}</strong>
          </div>
          <div class="summary-tile">
            <small>Ubicación Geográfica</small>
            <strong>${esc(d.ubicacion || "Sin especificar")}</strong>
          </div>
          <div class="summary-tile">
            <small>Tipo de Trámite Ambiental</small>
            <strong>${esc(d.tipo_permiso || "Estudio de Impacto Ambiental (EsIA)")}</strong>
          </div>
          <div class="summary-tile">
            <small>Fecha de Apertura</small>
            <strong>${esc(formatDate(d.fecha_creacion))}</strong>
          </div>
          <div class="summary-tile">
            <small>Última Actualización Oficial</small>
            <strong>${esc(formatDate(d.fecha_actualizacion))}</strong>
          </div>
        </div>

        <div class="verify-checklist-box">
          <div class="verify-checklist-head">
            <strong style="font-size: 0.9rem; color: var(--primary)">
              Cumplimiento del Checklist Legal MiAmbiente (REQ-01 a REQ-07)
            </strong>
            <div class="toolbar-actions">
              <span class="badge ${pct === 100 ? "estado-Aprobada" : "estado-Enviada"}">
                ${pct}% (${cumplidos}/${totales} verificados)
              </span>
              <span class="badge ${progreso.listo_para_aprobacion ? "estado-Aprobada" : "estado-Con-Observaciones"}">
                ${progreso.listo_para_aprobacion ? "Requisitos completos" : "En verificación"}
              </span>
            </div>
          </div>
          <div class="progress-wrap" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance de verificación del checklist legal">
            <div class="progress-bar" style="width: ${pct}%"></div>
          </div>
        </div>

        <div class="verify-privacy-note" role="note">
          <span>
            <strong>Protección de Datos Personales:</strong> Por privacidad y seguridad institucional, esta verificación pública omite los datos personales del promotor, evaluadores asignados, descripción técnica detallada, documentos adjuntos y observaciones internas del expediente.
          </span>
        </div>

        <div class="verify-result-footer">
          <span class="verify-timestamp">
            Consulta verificada el ${esc(formatDate(d.verificado_en || new Date().toISOString()))}
          </span>
          <div class="toolbar-actions verify-no-print">
            <button type="button" class="btn btn-secondary btn-sm" data-verify-action="copiar">
              Copiar Enlace
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-verify-action="imprimir">
              Imprimir Constancia
            </button>
            <button type="button" class="btn btn-primary btn-sm" data-verify-action="nueva">
              Nueva Consulta
            </button>
          </div>
        </div>
      </div>
    `;

    if (UI && typeof UI.applyStaggerReveal === "function") {
      UI.applyStaggerReveal(
        panelResultado.querySelectorAll(".summary-tile"),
        32,
      );
    }
  }

  function renderResultadoInvalido({
    titulo,
    mensaje,
    folioConsultado,
    esRateLimit = false,
  }) {
    const tipoBanner = esRateLimit ? "desactualizado" : "invalido";
    const badgeTexto = esRateLimit
      ? "LÍMITE DE CONSULTAS"
      : "NO VERIFICABLE / INVÁLIDO";
    const badgeClase = esRateLimit
      ? "badge estado-Con-Observaciones"
      : "badge estado-Rechazada";

    panelResultado.classList.add("is-visible");
    panelResultado.innerHTML = `
      <div class="verify-status-banner verify-status-banner--${tipoBanner}">
        <div class="verify-status-main">
          <span class="verify-status-icon">${obtenerIconoEstado(tipoBanner)}</span>
          <div style="min-width: 0">
            <div class="toolbar-actions" style="margin-bottom: 0.35rem">
              <span class="${badgeClase}">${badgeTexto}</span>
            </div>
            <h2 class="verify-status-title">${esc(titulo)}</h2>
            <p class="verify-status-desc">${esc(mensaje)}</p>
          </div>
        </div>
        ${
          folioConsultado
            ? `<div><span class="verify-folio-pill">${esc(folioConsultado)}</span></div>`
            : ""
        }
      </div>

      <div class="verify-result-body">
        <h3 class="verify-section-title">Recomendaciones de Verificación</h3>
        <ul class="verify-tips-list">
          <li>Verifique que el <strong>ID de Expediente</strong> coincida exactamente con el número impreso en el encabezado del dictamen PDF.</li>
          <li>Confirme que el <strong>Folio Oficial</strong> incluya todos sus guiones y bloques hexadecimales (<code>MIA-AAAA-NNNNN-XXXXXXXX-YYYYYYYY</code>).</li>
          <li>Si escaneó el código QR de una copia impresa y el documento sigue marcándose como inválido, es posible que el archivo haya sido alterado o no haya sido emitido por MiAmbiente.</li>
        </ul>

        <div class="verify-result-footer">
          <span class="verify-timestamp">
            Consulta procesada el ${esc(formatDate(new Date().toISOString()))}
          </span>
          <div class="toolbar-actions verify-no-print">
            <button type="button" class="btn btn-primary btn-sm" data-verify-action="nueva">
              Intentar otra consulta
            </button>
          </div>
        </div>
      </div>
    `;
  }

  /* =========================================================================
   * 4. CONSUMO DEL ENDPOINT PÚBLICO GET /api/dictamenes/:id/verificar
   * ========================================================================= */
  async function consultarDictamen(rawId, rawFolio, options = {}) {
    const { actualizarUrl = true } = options;
    ocultarAlerta();

    const id = normalizarId(rawId);
    const folio = normalizarFolio(rawFolio);

    if (!id) {
      mostrarAlerta(
        "Ingrese un ID de expediente válido (número entero positivo).",
        "error",
      );
      inputExpedienteId.focus();
      return;
    }

    if (!folio) {
      mostrarAlerta(
        "Ingrese el folio verificable del dictamen para continuar.",
        "error",
      );
      inputFolio.focus();
      return;
    }

    if (!FOLIO_REGEX.test(folio)) {
      mostrarAlerta(
        "El formato del folio no es válido. Debe seguir el patrón MIA-AAAA-NNNNN-XXXXXXXX-YYYYYYYY.",
        "error",
      );
      inputFolio.focus();
      return;
    }

    inputExpedienteId.value = id;
    inputFolio.value = folio;
    ultimaConsulta = { id, folio };

    if (actualizarUrl) {
      sincronizarUrlNavegador(id, folio);
    }

    if (activeController) {
      activeController.abort();
    }
    activeController = new AbortController();

    setLoading(true);
    renderSkeletonCarga();

    try {
      const endpoint = `/api/dictamenes/${encodeURIComponent(id)}/verificar?folio=${encodeURIComponent(folio)}`;
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
        signal: activeController.signal,
      });

      let data = null;
      try {
        data = await response.json();
      } catch (err) {
        data = null;
      }

      if (response.status === 429) {
        renderResultadoInvalido({
          titulo: "Límite temporal de verificaciones alcanzado",
          mensaje:
            (data && data.mensaje) ||
            "Demasiadas consultas desde esta dirección IP. Espere unos minutos e intente nuevamente.",
          folioConsultado: folio,
          esRateLimit: true,
        });
        return;
      }

      if (response.ok && data && data.ok && data.autentico && data.dictamen) {
        renderResultadoAutentico(data);
        mostrarToast(
          data.vigente
            ? "Dictamen verificado: auténtico y vigente."
            : "Dictamen auténtico con actualizaciones posteriores en el expediente.",
          data.vigente ? "success" : "warning",
          3600,
        );
        return;
      }

      renderResultadoInvalido({
        titulo: "No se pudo verificar la autenticidad del dictamen",
        mensaje:
          (data && data.mensaje) ||
          "El folio proporcionado no corresponde a un dictamen válido emitido por MiAmbiente.",
        folioConsultado: folio,
      });
    } catch (error) {
      if (error && error.name === "AbortError") return;
      renderResultadoInvalido({
        titulo: "Error de comunicación con el servidor",
        mensaje:
          "No fue posible conectar con el servicio de verificación de MiAmbiente. Intente nuevamente en unos instantes.",
        folioConsultado: folio,
      });
    } finally {
      setLoading(false);
    }
  }

  /* =========================================================================
   * 5. ACCIONES INTERACTIVAS (COPIAR ENLACE, IMPRIMIR, LIMPIAR)
   * ========================================================================= */
  async function copiarEnlaceActual() {
    const urlActual = window.location.href;
    try {
      if (
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(urlActual);
      } else {
        const temp = document.createElement("textarea");
        temp.value = urlActual;
        temp.setAttribute("readonly", "readonly");
        temp.style.position = "fixed";
        temp.style.top = "-9999px";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        temp.remove();
      }
      mostrarToast(
        "Enlace de verificación copiado al portapapeles.",
        "success",
      );
    } catch (err) {
      mostrarToast(
        "No se pudo copiar el enlace automáticamente. Cópielo desde la barra de direcciones.",
        "warning",
      );
    }
  }

  function limpiarConsulta() {
    ocultarAlerta();
    inputExpedienteId.value = "";
    inputFolio.value = "";
    ultimaConsulta = { id: "", folio: "" };
    panelResultado.classList.remove("is-visible");
    panelResultado.innerHTML = "";
    sincronizarUrlNavegador("", "");
    inputExpedienteId.focus();
  }

  /* =========================================================================
   * 6. ENLACE DE EVENTOS E INICIALIZACIÓN AUTOMÁTICA POR QR
   * ========================================================================= */
  inputFolio.addEventListener("input", () => {
    const pos = inputFolio.selectionStart;
    const upper = inputFolio.value.toUpperCase();
    if (inputFolio.value !== upper) {
      inputFolio.value = upper;
      if (typeof pos === "number") {
        inputFolio.setSelectionRange(pos, pos);
      }
    }
  });

  formVerificar.addEventListener("submit", (event) => {
    event.preventDefault();
    consultarDictamen(inputExpedienteId.value, inputFolio.value, {
      actualizarUrl: true,
    });
  });

  btnLimpiar.addEventListener("click", limpiarConsulta);

  panelResultado.addEventListener("click", (event) => {
    const actionBtn = event.target.closest("[data-verify-action]");
    if (!actionBtn) return;

    const action = actionBtn.dataset.verifyAction;
    if (action === "copiar") {
      copiarEnlaceActual();
    } else if (action === "imprimir") {
      window.print();
    } else if (action === "nueva") {
      limpiarConsulta();
    }
  });

  // Inicialización de vista: ajustar botón de acceso y disparar consulta si viene de un QR
  ajustarEnlaceNavbar();

  const params = new URLSearchParams(window.location.search);
  const idParam = params.get("id");
  const folioParam = params.get("folio");

  if (idParam) {
    inputExpedienteId.value = String(idParam).trim();
  }
  if (folioParam) {
    inputFolio.value = normalizarFolio(folioParam);
  }

  if (idParam && folioParam) {
    consultarDictamen(idParam, folioParam, { actualizarUrl: false });
  } else if (idParam && !folioParam) {
    mostrarAlerta(
      "Expediente prellenado. Ingrese el Folio Oficial impreso en el dictamen PDF para completar la verificación.",
      "warning",
    );
    inputFolio.focus();
  }
});

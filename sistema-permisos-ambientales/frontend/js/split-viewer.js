/**
 * Sprint 9 + Tarea 6.5 - Visor Documental Split-Screen (Documento + Checklist/Observaciones)
 * Espacio de nombres global: window.MiAmbienteSplitViewer
 * Permite revisar PDFs e imágenes (autenticados vía JWT Blob) lado a lado con el
 * Checklist Normativo (editable solo para evaluador/admin; consulta para solicitante)
 * y las Observaciones sin cambiar de pestaña ni exponer /uploads.
 */
(function (global) {
  "use strict";

  const MIN_ZOOM = 50;
  const MAX_ZOOM = 250;
  const ZOOM_STEP = 25;

  let overlayEl = null;
  let lastTriggerEl = null;
  let activeBlobResource = null;
  let loadSequence = 0;

  const state = {
    isOpen: false,
    tituloExpediente: "Expediente Ambiental",
    documentos: [],
    activeDocId: null,
    checklist: [],
    progreso: null,
    observaciones: [],
    soloLectura: false,
    puedeEditarChecklist: false,
    puedeCrearObservacion: false,
    activeEvalTab: "checklist",
    mobilePane: "doc",
    zoom: 100,
    callbacks: {
      onToggleChecklist: null,
      onToggleObservacion: null,
      onAddObservacion: null,
    },
  };

  function getUI() {
    return global.MiAmbienteUI;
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

  function revokeActiveBlob() {
    if (activeBlobResource && typeof activeBlobResource.revoke === "function") {
      try {
        activeBlobResource.revoke();
      } catch (err) {
        // Ignorar errores de revocación redundante
      }
    }
    activeBlobResource = null;
  }

  function getDocumentoActivo() {
    if (!state.documentos.length) return null;
    const found = state.documentos.find(
      (d) => Number(d.id) === Number(state.activeDocId),
    );
    return found || state.documentos[0];
  }

  function getActiveDocIndex() {
    if (!state.documentos.length) return -1;
    return state.documentos.findIndex(
      (d) => Number(d.id) === Number(state.activeDocId),
    );
  }

  function isImageMime(mimeType, fileName) {
    const mime = String(mimeType || "").toLowerCase();
    if (mime.startsWith("image/")) return true;
    return /\.(jpg|jpeg|png|webp|gif)$/i.test(String(fileName || ""));
  }

  function isPdfMime(mimeType, fileName) {
    const mime = String(mimeType || "").toLowerCase();
    if (mime === "application/pdf") return true;
    return /\.pdf$/i.test(String(fileName || ""));
  }

  /* =========================================================================
   * 1. MONTAJE LAZY DEL SHELL MODAL EN EL DOM
   * ========================================================================= */
  function ensureModalMounted() {
    if (overlayEl) return overlayEl;

    const div = document.createElement("div");
    div.id = "splitViewerOverlay";
    div.className = "split-modal-overlay";
    div.setAttribute("role", "dialog");
    div.setAttribute("aria-modal", "true");
    div.setAttribute("aria-labelledby", "splitModalTitle");

    div.innerHTML = `
      <div class="split-modal-shell">
        <header class="split-modal-header">
          <div class="split-modal-title-group">
            <span class="badge badge-rol">Split-Screen</span>
            <h2 id="splitModalTitle" class="split-modal-title">Revisión Documental</h2>
          </div>

          <div class="split-header-controls">
            <button
              type="button"
              id="splitBtnDocPrev"
              class="btn btn-secondary btn-sm"
              title="Documento anterior"
              aria-label="Documento anterior"
            >
              ‹
            </button>
            <select
              id="splitDocSelect"
              class="split-doc-select"
              aria-label="Seleccionar documento del expediente"
            ></select>
            <button
              type="button"
              id="splitBtnDocNext"
              class="btn btn-secondary btn-sm"
              title="Siguiente documento"
              aria-label="Siguiente documento"
            >
              ›
            </button>

            <div
              id="splitZoomControls"
              class="split-zoom-group"
              style="display: none"
              aria-label="Controles de zoom de imagen"
            >
              <button
                type="button"
                id="splitZoomOut"
                class="btn btn-secondary btn-sm"
                title="Alejar"
                aria-label="Alejar imagen"
              >
                −
              </button>
              <span id="splitZoomLabel" class="split-zoom-label">100%</span>
              <button
                type="button"
                id="splitZoomIn"
                class="btn btn-secondary btn-sm"
                title="Acercar"
                aria-label="Acercar imagen"
              >
                +
              </button>
              <button
                type="button"
                id="splitZoomReset"
                class="btn btn-secondary btn-sm"
                title="Restablecer zoom"
              >
                1:1
              </button>
            </div>

            <button
              type="button"
              id="splitBtnOpenTab"
              class="btn btn-secondary btn-sm"
              title="Abrir en nueva pestaña"
            >
              Pestaña
            </button>
            <button
              type="button"
              id="splitBtnDownload"
              class="btn btn-secondary btn-sm"
              title="Descargar archivo"
            >
              Descargar
            </button>
            <button
              type="button"
              id="splitBtnClose"
              class="btn btn-danger btn-sm"
              aria-label="Cerrar visor Split-Screen"
            >
              Cerrar (Esc)
            </button>
          </div>
        </header>

        <!-- Selector de panel visible únicamente en pantallas <= 960px -->
        <div class="split-mobile-tabs" role="tablist" aria-label="Cambiar panel móvil">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-split-mobile-pane="doc"
            aria-selected="true"
          >
            Documento
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-split-mobile-pane="eval"
            aria-selected="false"
          >
            Checklist y Observaciones
          </button>
        </div>

        <div id="splitModalBody" class="split-modal-body" data-mobile-pane="doc">
          <!-- PANEL IZQUIERDO: VISOR DOCUMENTAL -->
          <section class="split-doc-pane" aria-label="Visor de documento adjunto">
            <div id="splitDocInfoBar" class="split-doc-infobar">
              <span id="splitDocMetaLeft">Sin documento seleccionado</span>
              <span id="splitDocMetaRight"></span>
            </div>
            <div id="splitDocStage" class="split-doc-stage"></div>
          </section>

          <!-- PANEL DERECHO: EVALUACIÓN EN VIVO (CHECKLIST + OBSERVACIONES) -->
          <aside class="split-eval-pane" aria-label="Evaluación técnica sincronizada">
            <div class="split-eval-tabs" role="tablist">
              <button
                type="button"
                id="splitTabChecklist"
                class="split-tab-btn is-active"
                data-split-eval-tab="checklist"
                role="tab"
                aria-selected="true"
              >
                Checklist Legal
              </button>
              <button
                type="button"
                id="splitTabObservaciones"
                class="split-tab-btn"
                data-split-eval-tab="observaciones"
                role="tab"
                aria-selected="false"
              >
                Observaciones
              </button>
            </div>

            <div id="splitEvalSummary" class="split-eval-summary"></div>
            <div id="splitEvalScroll" class="split-eval-scroll"></div>
          </aside>
        </div>
      </div>
    `;

    document.body.appendChild(div);
    overlayEl = div;
    bindStaticEvents();
    return overlayEl;
  }

  /* =========================================================================
   * 2. ENLACE DE EVENTOS DEL MODAL
   * ========================================================================= */
  function bindStaticEvents() {
    const btnClose = overlayEl.querySelector("#splitBtnClose");
    const docSelect = overlayEl.querySelector("#splitDocSelect");
    const btnPrev = overlayEl.querySelector("#splitBtnDocPrev");
    const btnNext = overlayEl.querySelector("#splitBtnDocNext");
    const btnZoomOut = overlayEl.querySelector("#splitZoomOut");
    const btnZoomIn = overlayEl.querySelector("#splitZoomIn");
    const btnZoomReset = overlayEl.querySelector("#splitZoomReset");
    const btnOpenTab = overlayEl.querySelector("#splitBtnOpenTab");
    const btnDownload = overlayEl.querySelector("#splitBtnDownload");
    const evalScroll = overlayEl.querySelector("#splitEvalScroll");

    btnClose.addEventListener("click", close);

    overlayEl.addEventListener("click", (event) => {
      if (event.target === overlayEl) {
        close();
      }
    });

    docSelect.addEventListener("change", () => {
      const selectedId = Number(docSelect.value);
      if (selectedId && selectedId !== Number(state.activeDocId)) {
        state.activeDocId = selectedId;
        state.zoom = 100;
        syncDocSelectorUI();
        cargarDocumentoActivo();
      }
    });

    btnPrev.addEventListener("click", () => navegarDocumento(-1));
    btnNext.addEventListener("click", () => navegarDocumento(1));

    btnZoomOut.addEventListener("click", () =>
      ajustarZoom(state.zoom - ZOOM_STEP),
    );
    btnZoomIn.addEventListener("click", () =>
      ajustarZoom(state.zoom + ZOOM_STEP),
    );
    btnZoomReset.addEventListener("click", () => ajustarZoom(100));

    btnOpenTab.addEventListener("click", () =>
      ejecutarAccionArchivo("ver", btnOpenTab),
    );
    btnDownload.addEventListener("click", () =>
      ejecutarAccionArchivo("descargar", btnDownload),
    );

    overlayEl.querySelectorAll("[data-split-eval-tab]").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        const nextTab = tabBtn.dataset.splitEvalTab;
        if (!nextTab || nextTab === state.activeEvalTab) return;
        state.activeEvalTab = nextTab;
        syncEvalTabsUI();
        renderEvalPanel();
      });
    });

    overlayEl.querySelectorAll("[data-split-mobile-pane]").forEach((mobBtn) => {
      mobBtn.addEventListener("click", () => {
        const pane = mobBtn.dataset.splitMobilePane;
        if (!pane) return;
        state.mobilePane = pane;
        syncMobilePaneUI();
      });
    });

    // Delegación Checklist (solo activo para evaluador/admin)
    evalScroll.addEventListener("change", async (event) => {
      const checkbox = event.target.closest("input[data-split-requisito-id]");
      if (!checkbox) return;

      const reqId = Number(checkbox.dataset.splitRequisitoId);
      const checked = checkbox.checked;
      if (!reqId || !state.puedeEditarChecklist) {
        checkbox.checked = !checked;
        return;
      }

      const handler = state.callbacks.onToggleChecklist;
      if (typeof handler !== "function") return;

      checkbox.disabled = true;
      try {
        const result = await handler(reqId, checked);
        if (result === false) {
          checkbox.checked = !checked;
          checkbox.disabled = false;
        } else if (result && typeof result === "object") {
          updateState({
            checklist: result.checklist || state.checklist,
            progreso: result.progreso || state.progreso,
          });
        }
      } catch (err) {
        checkbox.checked = !checked;
        checkbox.disabled = false;
      }
    });

    // Delegación Observaciones (subsanar/reabrir)
    evalScroll.addEventListener("click", async (event) => {
      const obsBtn = event.target.closest("[data-split-obs-id]");
      if (!obsBtn) return;

      const obsId = Number(obsBtn.dataset.splitObsId);
      const nextResuelta = obsBtn.dataset.nextResuelta === "true";
      const handler = state.callbacks.onToggleObservacion;
      if (!obsId || state.soloLectura || typeof handler !== "function") return;

      const UI = getUI();
      if (UI) UI.setButtonLoading(obsBtn, true, "Guardando...");
      try {
        const result = await handler(obsId, nextResuelta);
        if (result === false && UI) {
          UI.setButtonLoading(obsBtn, false);
        }
      } catch (err) {
        if (UI) UI.setButtonLoading(obsBtn, false);
      }
    });

    // Formulario rápido de Observación dentro del visor (evaluador/admin)
    evalScroll.addEventListener("submit", async (event) => {
      const form = event.target.closest("#splitFormNuevaObservacion");
      if (!form) return;
      event.preventDefault();

      const handler = state.callbacks.onAddObservacion;
      if (!state.puedeCrearObservacion || typeof handler !== "function") return;

      const selectTipo = form.querySelector("#splitTipoObservacion");
      const inputComentario = form.querySelector("#splitComentarioObservacion");
      const submitBtn = form.querySelector("#splitBtnGuardarObservacion");

      const tipo = selectTipo ? selectTipo.value : "Observación Técnica";
      const comentario = inputComentario ? inputComentario.value.trim() : "";

      if (!comentario) {
        const UI = getUI();
        if (UI) {
          UI.showToast(
            "Escriba el detalle de la observación antes de registrar.",
            "warning",
          );
        }
        if (inputComentario) inputComentario.focus();
        return;
      }

      const UI = getUI();
      if (UI) UI.setButtonLoading(submitBtn, true, "Registrando...");

      try {
        const ok = await handler(tipo, comentario);
        if (ok && inputComentario) {
          inputComentario.value = "";
        }
      } finally {
        if (UI && submitBtn && document.body.contains(submitBtn)) {
          UI.setButtonLoading(submitBtn, false);
        }
      }
    });

    document.addEventListener("keydown", handleGlobalKeydown);
  }

  function handleGlobalKeydown(event) {
    if (!state.isOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  /* =========================================================================
   * 3. RENDERIZADO Y CARGA DEL VISOR DOCUMENTAL (IZQUIERDA)
   * ========================================================================= */
  function syncDocSelectorUI() {
    const docSelect = overlayEl.querySelector("#splitDocSelect");
    const btnPrev = overlayEl.querySelector("#splitBtnDocPrev");
    const btnNext = overlayEl.querySelector("#splitBtnDocNext");
    const btnOpenTab = overlayEl.querySelector("#splitBtnOpenTab");
    const btnDownload = overlayEl.querySelector("#splitBtnDownload");

    if (!state.documentos.length) {
      docSelect.innerHTML = `<option value="">Sin documentos adjuntos</option>`;
      docSelect.disabled = true;
      btnPrev.disabled = true;
      btnNext.disabled = true;
      btnOpenTab.disabled = true;
      btnDownload.disabled = true;
      return;
    }

    const activeDoc = getDocumentoActivo();
    state.activeDocId = activeDoc ? activeDoc.id : null;

    docSelect.disabled = false;
    docSelect.innerHTML = state.documentos
      .map((doc, idx) => {
        const selected =
          Number(doc.id) === Number(state.activeDocId) ? "selected" : "";
        return `<option value="${Number(doc.id)}" ${selected}>${idx + 1}/${state.documentos.length} — ${esc(doc.nombre_original)}</option>`;
      })
      .join("");

    const idx = getActiveDocIndex();
    btnPrev.disabled = idx <= 0;
    btnNext.disabled = idx < 0 || idx >= state.documentos.length - 1;
    btnOpenTab.disabled = false;
    btnDownload.disabled = false;
  }

  function navegarDocumento(delta) {
    if (!state.documentos.length) return;
    const idx = getActiveDocIndex();
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= state.documentos.length) return;

    state.activeDocId = state.documentos[nextIdx].id;
    state.zoom = 100;
    syncDocSelectorUI();
    cargarDocumentoActivo();
  }

  function toggleZoomControls(visible) {
    const zoomGroup = overlayEl.querySelector("#splitZoomControls");
    const zoomLabel = overlayEl.querySelector("#splitZoomLabel");
    zoomGroup.style.display = visible ? "inline-flex" : "none";
    zoomLabel.textContent = `${state.zoom}%`;
  }

  function ajustarZoom(nuevoZoom) {
    state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nuevoZoom));
    const zoomLabel = overlayEl.querySelector("#splitZoomLabel");
    if (zoomLabel) zoomLabel.textContent = `${state.zoom}%`;

    const imgEl = overlayEl.querySelector("#splitImgPreview");
    if (imgEl) {
      imgEl.style.transform = `scale(${state.zoom / 100})`;
    }
  }

  async function ejecutarAccionArchivo(modo, buttonEl) {
    const doc = getDocumentoActivo();
    if (!doc) return;

    if (
      activeBlobResource &&
      Number(activeBlobResource.docId) === Number(doc.id) &&
      activeBlobResource.objectUrl
    ) {
      if (modo === "ver") {
        const popup = window.open(
          activeBlobResource.objectUrl,
          "_blank",
          "noopener",
        );
        if (popup) return;
      } else {
        const link = document.createElement("a");
        link.href = activeBlobResource.objectUrl;
        link.download = doc.nombre_original || `documento-${doc.id}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
    }

    const UI = getUI();
    if (!UI) return;

    UI.setButtonLoading(
      buttonEl,
      true,
      modo === "ver" ? "Abriendo..." : "Bajando...",
    );
    try {
      await UI.abrirDocumentoAutenticado(doc.id, doc.nombre_original, modo);
    } catch (error) {
      UI.showToast(error.message || "No se pudo acceder al archivo.", "error");
    } finally {
      UI.setButtonLoading(buttonEl, false);
    }
  }

  async function cargarDocumentoActivo() {
    const stageEl = overlayEl.querySelector("#splitDocStage");
    const metaLeft = overlayEl.querySelector("#splitDocMetaLeft");
    const metaRight = overlayEl.querySelector("#splitDocMetaRight");
    const UI = getUI();

    const doc = getDocumentoActivo();
    revokeActiveBlob();
    toggleZoomControls(false);

    if (!doc) {
      metaLeft.textContent = "Sin documentos adjuntos en este expediente";
      metaRight.textContent = "";
      stageEl.innerHTML = `
        <div class="split-doc-placeholder">
          <h3>Aún no hay anexos técnicos</h3>
          <p style="margin-top: 0.45rem">
            Arrastre un archivo PDF, JPG o PNG en la zona de carga del expediente para revisarlo aquí lado a lado con los requisitos legales.
          </p>
        </div>
      `;
      return;
    }

    const sizeText = UI
      ? UI.formatFileSize(doc.tamano_bytes)
      : `${Math.round((Number(doc.tamano_bytes) || 0) / 1024)} KB`;
    const dateText = UI ? UI.formatDateTime(doc.fecha_subida) : "";

    metaLeft.textContent = `${doc.tipo_documento || "Anexo Técnico"} • ${doc.nombre_original}`;
    metaRight.textContent = `${sizeText}${dateText ? ` • ${dateText}` : ""}`;

    stageEl.innerHTML = `
      <div class="split-doc-placeholder">
        <span class="btn-spinner" style="width: 28px; height: 28px; margin-bottom: 0.75rem" aria-hidden="true"></span>
        <p>Cargando documento autenticado con JWT...</p>
      </div>
    `;

    const currentToken = ++loadSequence;

    try {
      const recurso = await UI.fetchDocumentoBlob(doc.id, "ver");

      if (currentToken !== loadSequence || !state.isOpen) {
        recurso.revoke();
        return;
      }

      activeBlobResource = { ...recurso, docId: doc.id };
      const mime = recurso.mimeType || doc.tipo_mime || "";

      if (isPdfMime(mime, doc.nombre_original)) {
        toggleZoomControls(false);
        stageEl.innerHTML = `
          <iframe
            class="split-pdf-frame"
            src="${recurso.objectUrl}#view=FitH"
            title="Vista previa PDF de ${esc(doc.nombre_original)}"
          ></iframe>
        `;
      } else if (isImageMime(mime, doc.nombre_original)) {
        state.zoom = 100;
        toggleZoomControls(true);
        stageEl.innerHTML = `
          <img
            id="splitImgPreview"
            class="split-img-preview"
            src="${recurso.objectUrl}"
            alt="${esc(doc.nombre_original)}"
          />
        `;
      } else {
        toggleZoomControls(false);
        stageEl.innerHTML = `
          <div class="split-doc-placeholder">
            <h3>Vista previa no embebible para este formato</h3>
            <p style="margin-top: 0.45rem">
              Utilice los botones <strong>Pestaña</strong> o <strong>Descargar</strong> en la barra superior para abrir <strong>${esc(doc.nombre_original)}</strong>.
            </p>
          </div>
        `;
      }
    } catch (error) {
      if (currentToken !== loadSequence || !state.isOpen) return;
      if (String(error.message || "").includes("Sesión expirada")) return;

      stageEl.innerHTML = `
        <div class="split-doc-placeholder">
          <h3 style="color: var(--danger)">No se pudo cargar el documento</h3>
          <p style="margin-top: 0.45rem">${esc(error.message || "Error al solicitar el archivo.")}</p>
        </div>
      `;
    }
  }

  /* =========================================================================
   * 4. RENDERIZADO DEL PANEL DE EVALUACIÓN (DERECHA: CHECKLIST / OBSERVACIONES)
   * ========================================================================= */
  function syncEvalTabsUI() {
    const tabChecklist = overlayEl.querySelector("#splitTabChecklist");
    const tabObs = overlayEl.querySelector("#splitTabObservaciones");
    const obsAbiertas = state.observaciones.filter(
      (o) => Number(o.resuelta) !== 1,
    ).length;

    tabChecklist.textContent = `Checklist Legal (${state.progreso ? state.progreso.porcentaje_avance : 0}%)`;
    tabObs.textContent = `Observaciones (${state.observaciones.length}${obsAbiertas > 0 ? ` • ${obsAbiertas}` : ""})`;

    const isChecklist = state.activeEvalTab === "checklist";
    tabChecklist.classList.toggle("is-active", isChecklist);
    tabChecklist.setAttribute("aria-selected", String(isChecklist));
    tabObs.classList.toggle("is-active", !isChecklist);
    tabObs.setAttribute("aria-selected", String(!isChecklist));
  }

  function syncMobilePaneUI() {
    const bodyEl = overlayEl.querySelector("#splitModalBody");
    bodyEl.setAttribute("data-mobile-pane", state.mobilePane);

    overlayEl.querySelectorAll("[data-split-mobile-pane]").forEach((btn) => {
      const active = btn.dataset.splitMobilePane === state.mobilePane;
      btn.classList.toggle("btn-primary", active);
      btn.classList.toggle("btn-secondary", !active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function renderEvalPanel() {
    syncEvalTabsUI();

    const summaryEl = overlayEl.querySelector("#splitEvalSummary");
    const scrollEl = overlayEl.querySelector("#splitEvalScroll");
    const UI = getUI();

    if (state.activeEvalTab === "checklist") {
      const progreso = state.progreso || {
        porcentaje_avance: 0,
        requisitos_cumplidos: 0,
        total_requisitos: state.checklist.length,
        listo_para_aprobacion: false,
      };
      const pct = Number(progreso.porcentaje_avance) || 0;

      summaryEl.innerHTML = `
        <div class="toolbar-actions" style="justify-content: space-between; margin-bottom: 0.45rem">
          <strong style="font-size: 0.86rem; color: var(--primary)">Avance de Cumplimiento Normativo</strong>
          <span class="badge ${pct === 100 ? "estado-Aprobada" : "estado-Enviada"}">
            ${pct}% (${Number(progreso.requisitos_cumplidos) || 0}/${Number(progreso.total_requisitos) || 0})
          </span>
        </div>
        <div class="progress-wrap">
          <div class="progress-bar" style="width: ${pct}%"></div>
        </div>
      `;

      if (!state.checklist.length) {
        scrollEl.innerHTML = `<p class="empty-state">No hay requisitos configurados para este expediente.</p>`;
        return;
      }

      const notaInformativa = !state.puedeEditarChecklist
        ? `<div class="checklist-readonly-note" role="note">
             <span>
               <strong>Documentos exigidos (solo consulta):</strong> únicamente el evaluador técnico de MiAmbiente puede verificar y marcar requisitos como cumplidos.
             </span>
           </div>`
        : "";

      const itemsHtml = state.checklist
        .map((item) => {
          const reqId = Number(item.id) || 0;
          const cumplido = Number(item.cumplido) === 1;
          const verificado = item.verificado_por_nombre
            ? `<br /><span class="checklist-desc">Verificado por: ${esc(item.verificado_por_nombre)}</span>`
            : "";

          if (!state.puedeEditarChecklist) {
            return `
              <div class="checklist-item checklist-item--readonly ${cumplido ? "cumplido" : ""}">
                <div>
                  <div class="checklist-label checklist-label--readonly">
                    <span
                      class="checklist-status-icon ${cumplido ? "checklist-status-icon--done" : "checklist-status-icon--pending"}"
                      aria-hidden="true"
                    >
                      ${cumplido ? "✓" : "!"}
                    </span>
                    <span>
                      <strong>[${esc(item.codigo_requisito)}] ${esc(item.nombre_requisito)}</strong><br />
                      <span class="checklist-desc">${esc(item.descripcion_requisito || "")}</span>
                      ${verificado}
                    </span>
                  </div>
                </div>
                <span class="badge ${cumplido ? "estado-Aprobada" : "estado-Con-Observaciones"}">
                  ${cumplido ? "Verificado" : "Pendiente"}
                </span>
              </div>
            `;
          }

          return `
            <div class="checklist-item ${cumplido ? "cumplido" : ""}">
              <div>
                <label class="checklist-label">
                  <input
                    type="checkbox"
                    data-split-requisito-id="${reqId}"
                    ${cumplido ? "checked" : ""}
                    style="margin-top: 0.2rem"
                  />
                  <span>
                    <strong>[${esc(item.codigo_requisito)}] ${esc(item.nombre_requisito)}</strong><br />
                    <span class="checklist-desc">${esc(item.descripcion_requisito || "")}</span>
                    ${verificado}
                  </span>
                </label>
              </div>
              <span class="badge ${cumplido ? "estado-Aprobada" : "estado-Con-Observaciones"}">
                ${cumplido ? "Cumplido" : "Pendiente"}
              </span>
            </div>
          `;
        })
        .join("");

      scrollEl.innerHTML = `${notaInformativa}${itemsHtml}`;
      return;
    }

    // Pestaña Observaciones
    const abiertas = state.observaciones.filter(
      (o) => Number(o.resuelta) !== 1,
    ).length;

    summaryEl.innerHTML = `
      <div class="toolbar-actions" style="justify-content: space-between">
        <strong style="font-size: 0.86rem; color: var(--primary)">Hallazgos y Subsanaciones</strong>
        <span class="badge ${abiertas > 0 ? "estado-Con-Observaciones" : "estado-Aprobada"}">
          ${state.observaciones.length} total${abiertas > 0 ? ` • ${abiertas} abiertas` : ""}
        </span>
      </div>
    `;

    const formEvaluadorHtml = state.puedeCrearObservacion
      ? `
        <form id="splitFormNuevaObservacion" class="panel-soft" novalidate>
          <h4>Registrar Observación desde Visor</h4>
          <div class="form-group">
            <label for="splitTipoObservacion">Tipo de Hallazgo</label>
            <select id="splitTipoObservacion" class="form-control">
              <option value="Observación Técnica">Observación Técnica</option>
              <option value="Requerimiento Legal">Requerimiento Legal</option>
              <option value="Subsanación">Subsanación</option>
            </select>
          </div>
          <div class="form-group">
            <label for="splitComentarioObservacion">Detalle del Hallazgo</label>
            <textarea
              id="splitComentarioObservacion"
              rows="2"
              class="form-control"
              placeholder="Anote páginas, firmas faltantes o correcciones técnicas..."
              required
            ></textarea>
          </div>
          <button
            type="submit"
            id="splitBtnGuardarObservacion"
            class="btn btn-warning btn-sm"
          >
            Registrar Observación
          </button>
        </form>
      `
      : "";

    const listaObsHtml = !state.observaciones.length
      ? `<p class="empty-state" style="padding: 1.2rem 0.5rem">No hay observaciones registradas en este expediente.</p>`
      : state.observaciones
          .map((obs) => {
            const obsId = Number(obs.id) || 0;
            const resuelta = Number(obs.resuelta) === 1;
            const fecha = UI ? UI.formatDateTime(obs.fecha_creacion) : "";

            const actionBtn = state.soloLectura
              ? `<span class="badge ${resuelta ? "estado-Aprobada" : "estado-Con-Observaciones"}">${resuelta ? "Subsanada" : "Pendiente"}</span>`
              : `<button
                   type="button"
                   class="btn ${resuelta ? "btn-secondary" : "btn-primary"} btn-sm"
                   data-split-obs-id="${obsId}"
                   data-next-resuelta="${resuelta ? "false" : "true"}"
                 >
                   ${resuelta ? "Reabrir" : "Subsanada"}
                 </button>`;

            return `
              <div class="checklist-item ${resuelta ? "cumplido" : ""}">
                <div>
                  <div class="toolbar-actions" style="gap: 0.4rem">
                    <span class="badge ${resuelta ? "estado-Aprobada" : "estado-Con-Observaciones"}">${esc(obs.tipo || "Observación Técnica")}</span>
                    <strong>${esc(obs.autor_nombre || "Usuario")}</strong>
                    <span class="checklist-desc">${esc(fecha)}</span>
                  </div>
                  <p class="timeline-detail" style="margin-top: 0.4rem">${esc(obs.comentario || "")}</p>
                </div>
                <div class="doc-actions">${actionBtn}</div>
              </div>
            `;
          })
          .join("");

    scrollEl.innerHTML = `${formEvaluadorHtml}${listaObsHtml}`;
  }

  /* =========================================================================
   * 5. API PÚBLICA: open / updateState / close / isOpen
   * ========================================================================= */
  function open(config = {}) {
    ensureModalMounted();
    lastTriggerEl = document.activeElement;

    state.isOpen = true;
    state.tituloExpediente = config.tituloExpediente || "Revisión Documental";
    state.documentos = Array.isArray(config.documentos)
      ? config.documentos.slice()
      : [];
    state.activeDocId =
      config.documentoInicialId ||
      (state.documentos[0] ? state.documentos[0].id : null);
    state.checklist = Array.isArray(config.checklist)
      ? config.checklist.slice()
      : [];
    state.progreso = config.progreso || null;
    state.observaciones = Array.isArray(config.observaciones)
      ? config.observaciones.slice()
      : [];
    state.soloLectura = Boolean(config.soloLectura);
    state.puedeEditarChecklist =
      typeof config.puedeEditarChecklist === "boolean"
        ? config.puedeEditarChecklist
        : !state.soloLectura;
    state.puedeCrearObservacion = Boolean(config.puedeCrearObservacion);
    state.activeEvalTab = config.tabInicial || "checklist";
    state.mobilePane = "doc";
    state.zoom = 100;
    state.callbacks = {
      onToggleChecklist: config.onToggleChecklist || null,
      onToggleObservacion: config.onToggleObservacion || null,
      onAddObservacion: config.onAddObservacion || null,
    };

    overlayEl.querySelector("#splitModalTitle").textContent =
      state.tituloExpediente;

    syncDocSelectorUI();
    syncMobilePaneUI();
    renderEvalPanel();

    overlayEl.classList.add("is-open");
    document.body.classList.add("modal-open");

    cargarDocumentoActivo();

    const closeBtn = overlayEl.querySelector("#splitBtnClose");
    if (closeBtn) closeBtn.focus();
  }

  function updateState(partial = {}) {
    if (!overlayEl) return;

    const prevDocId = state.activeDocId;
    let shouldReloadDoc = false;

    if (typeof partial.tituloExpediente === "string") {
      state.tituloExpediente = partial.tituloExpediente;
      overlayEl.querySelector("#splitModalTitle").textContent =
        state.tituloExpediente;
    }

    if (Array.isArray(partial.documentos)) {
      state.documentos = partial.documentos.slice();
      const stillExists = state.documentos.some(
        (d) => Number(d.id) === Number(prevDocId),
      );
      if (!stillExists) {
        state.activeDocId = state.documentos[0] ? state.documentos[0].id : null;
        shouldReloadDoc = true;
      }
      syncDocSelectorUI();
    }

    if (Array.isArray(partial.checklist)) {
      state.checklist = partial.checklist.slice();
    }

    if (typeof partial.progreso !== "undefined") {
      state.progreso = partial.progreso;
    }

    if (Array.isArray(partial.observaciones)) {
      state.observaciones = partial.observaciones.slice();
    }

    if (typeof partial.soloLectura === "boolean") {
      state.soloLectura = partial.soloLectura;
    }

    if (typeof partial.puedeEditarChecklist === "boolean") {
      state.puedeEditarChecklist = partial.puedeEditarChecklist;
    }

    if (typeof partial.puedeCrearObservacion === "boolean") {
      state.puedeCrearObservacion = partial.puedeCrearObservacion;
    }

    if (state.isOpen) {
      renderEvalPanel();
      if (shouldReloadDoc) {
        cargarDocumentoActivo();
      }
    }
  }

  function close() {
    if (!state.isOpen || !overlayEl) return;

    state.isOpen = false;
    loadSequence += 1;
    revokeActiveBlob();

    overlayEl.classList.remove("is-open");
    document.body.classList.remove("modal-open");

    const stageEl = overlayEl.querySelector("#splitDocStage");
    if (stageEl) stageEl.innerHTML = "";

    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
      try {
        lastTriggerEl.focus();
      } catch (err) {
        // Ignorar si el elemento ya no está en el DOM
      }
    }
    lastTriggerEl = null;
  }

  function isOpen() {
    return state.isOpen;
  }

  global.MiAmbienteSplitViewer = {
    open,
    updateState,
    close,
    isOpen,
  };
})(window);

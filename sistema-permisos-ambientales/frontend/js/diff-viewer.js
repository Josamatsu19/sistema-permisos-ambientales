/**
 * Sprint 9 + Tarea 6.5 - Timeline Cinematográfica, Diff Viewer y Requisitos Faltantes
 * Espacio de nombres global: window.MiAmbienteDiffViewer
 * Transforma la bitácora de historial_solicitudes en una línea de tiempo filtrable
 * con diffs visuales a nivel de campo y palabra (LCS) y tarjeta destacada de
 * documentos/requisitos faltantes cuando una solicitud se envía a corrección.
 */
(function (global) {
  "use strict";

  const MAX_LCS_TOKENS = 140;

  const ETIQUETAS_CAMPOS = {
    nombre_proyecto: "Nombre del Proyecto",
    ubicacion: "Ubicación Geográfica",
    sector: "Sector Productivo",
    tipo_permiso: "Tipo de Permiso",
    descripcion: "Descripción Técnica",
    categoria_ambiental: "Categoría Ambiental",
    puntaje_impacto: "Puntaje de Impacto",
    estado: "Estado del Expediente",
  };

  const DEFINICION_FILTROS = [
    { key: "todos", label: "Todos" },
    { key: "con_diff", label: "Con Diff" },
    { key: "faltantes", label: "Docs Faltantes" },
    { key: "estado", label: "Estados" },
    { key: "edicion", label: "Ediciones" },
    { key: "documento", label: "Documentos" },
    { key: "checklist", label: "Checklist" },
    { key: "clasificacion", label: "Clasificación" },
    { key: "observacion", label: "Observaciones" },
  ];

  // Estado por contenedor de lista para conservar el filtro activo en refrescos
  const mountRegistry = new WeakMap();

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

  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  /* =========================================================================
   * 1. CLASIFICADOR SEMÁNTICO DE EVENTOS DE AUDITORÍA
   * ========================================================================= */
  function clasificarEvento(entry) {
    const accion = normalizarTexto(entry && entry.accion);

    if (accion.includes("creacion")) {
      return {
        categoria: "creacion",
        etiqueta: "Creación",
        cssClass: "timeline-event--creacion",
      };
    }

    if (accion.includes("cambio de estado")) {
      return {
        categoria: "estado",
        etiqueta: "Estado",
        cssClass: "timeline-event--estado",
      };
    }

    if (accion.includes("edicion")) {
      return {
        categoria: "edicion",
        etiqueta: "Edición",
        cssClass: "timeline-event--edicion",
      };
    }

    if (accion.includes("documento")) {
      return {
        categoria: "documento",
        etiqueta: "Documento",
        cssClass: "timeline-event--documento",
      };
    }

    if (accion.includes("checklist")) {
      return {
        categoria: "checklist",
        etiqueta: "Checklist",
        cssClass: "timeline-event--checklist",
      };
    }

    if (accion.includes("clasificacion")) {
      return {
        categoria: "clasificacion",
        etiqueta: "Clasificación",
        cssClass: "timeline-event--clasificacion",
      };
    }

    if (
      accion.includes("observacion") ||
      accion.includes("requerimiento") ||
      accion.includes("subsanacion") ||
      accion.includes("dictamen")
    ) {
      return {
        categoria: "observacion",
        etiqueta: "Observación",
        cssClass: "timeline-event--observacion",
      };
    }

    return {
      categoria: "estado",
      etiqueta: "Evento",
      cssClass: "timeline-event--estado",
    };
  }

  /* =========================================================================
   * 2. EXTRACTOR DE DOCUMENTOS/REQUISITOS FALTANTES (TAREA 6.5)
   * ========================================================================= */
  function extraerDocumentosFaltantes(entry) {
    const detalle = String((entry && entry.detalle) || "");
    const regexFaltantes =
      /Documentos\/requisitos pendientes por adjuntar o revisar\s*\((\d+)\):\s*([\s\S]+?)\.?\s*$/i;
    const match = detalle.match(regexFaltantes);

    if (!match) {
      return {
        detalleBase: detalle,
        faltantes: [],
      };
    }

    const bloqueListado = match[2] || "";
    const detalleBase = detalle.slice(0, match.index).trim();

    const faltantes = bloqueListado
      .split(/\s*;\s*/)
      .map((fragmento) => fragmento.trim())
      .filter(Boolean)
      .map((fragmento) => {
        const parsed = fragmento.match(/^\[([^\]]+)\]\s*(.+)$/);
        if (parsed) {
          return {
            codigo: parsed[1].trim(),
            nombre: parsed[2].replace(/\.$/, "").trim(),
          };
        }
        return {
          codigo: "REQ",
          nombre: fragmento.replace(/\.$/, "").trim(),
        };
      });

    return {
      detalleBase,
      faltantes,
    };
  }

  function renderMissingDocsCard(faltantes) {
    if (!Array.isArray(faltantes) || faltantes.length === 0) return "";

    const itemsHtml = faltantes
      .map(
        (item) => `
          <li class="missing-docs-item">
            <span class="missing-docs-code">${esc(item.codigo)}</span>
            <span>${esc(item.nombre)}</span>
          </li>
        `,
      )
      .join("");

    return `
      <div class="missing-docs-card" aria-label="Documentos y requisitos pendientes por adjuntar o revisar">
        <div class="missing-docs-header">
          <span>Documentos / Requisitos Faltantes por Adjuntar o Revisar</span>
          <span>${faltantes.length} ${faltantes.length === 1 ? "pendiente" : "pendientes"}</span>
        </div>
        <ul class="missing-docs-list">
          ${itemsHtml}
        </ul>
      </div>
    `;
  }

  /* =========================================================================
   * 3. EXTRACTOR DE DIFFS ESTRUCTURADOS (SPRINT 9 + RETROCOMPATIBILIDAD 6-8)
   * ========================================================================= */
  function extraerDiffs(entry) {
    if (!entry) return [];

    const diffs = [];
    const detalle = String(entry.detalle || "");
    const estadoAnt = entry.estado_anterior
      ? String(entry.estado_anterior)
      : null;
    const estadoNuevo = entry.estado_nuevo ? String(entry.estado_nuevo) : null;

    if (estadoAnt && estadoNuevo && estadoAnt !== estadoNuevo) {
      diffs.push({
        campo: ETIQUETAS_CAMPOS.estado,
        anterior: estadoAnt,
        nuevo: estadoNuevo,
      });
    } else if (
      !estadoAnt &&
      estadoNuevo &&
      normalizarTexto(entry.accion).includes("creacion")
    ) {
      diffs.push({
        campo: "Apertura de Expediente",
        anterior: "Sin registrar",
        nuevo: estadoNuevo,
      });
    }

    const regexCampos = /([a-zA-Z0-9_]+)\s*:\s*"([^"]*)"\s*->\s*"([^"]*)"/g;
    let match = regexCampos.exec(detalle);
    while (match !== null) {
      const clave = match[1];
      const anterior = match[2];
      const nuevo = match[3];
      diffs.push({
        campo: ETIQUETAS_CAMPOS[clave] || clave,
        anterior: anterior || "(vacío)",
        nuevo: nuevo || "(vacío)",
      });
      match = regexCampos.exec(detalle);
    }

    const matchChecklist = detalle.match(
      /Requisito\s+([A-Z0-9-]+)\s*\(([^)]+)\)\s+marcado\s+como\s+(CUMPLIDO|PENDIENTE)/i,
    );
    if (matchChecklist) {
      const codigo = matchChecklist[1];
      const nombreReq = matchChecklist[2];
      const estadoFinal = matchChecklist[3].toUpperCase();
      const estadoPrevio =
        estadoFinal === "CUMPLIDO" ? "PENDIENTE" : "CUMPLIDO";
      diffs.push({
        campo: `[${codigo}] ${nombreReq}`,
        anterior: estadoPrevio,
        nuevo: estadoFinal,
      });
    }

    const matchObs = detalle.match(
      /Observaci[oó]n\s+#(\d+)\s+marcada\s+como\s+(RESUELTA|PENDIENTE)/i,
    );
    if (matchObs) {
      const obsNum = matchObs[1];
      const estadoFinal = matchObs[2].toUpperCase();
      const estadoPrevio =
        estadoFinal === "RESUELTA" ? "PENDIENTE" : "RESUELTA";
      diffs.push({
        campo: `Observación #${obsNum}`,
        anterior: estadoPrevio,
        nuevo: estadoFinal,
      });
    }

    if (
      diffs.length === 0 &&
      normalizarTexto(entry.accion).includes("clasificacion")
    ) {
      const matchClasLegacy = detalle.match(
        /:\s*(Categor[ií]a\s+I{1,3})\s*\((\d+\s*pts)\)/i,
      );
      if (matchClasLegacy) {
        diffs.push({
          campo: "Clasificación Ambiental",
          anterior: "Evaluación previa / Pendiente",
          nuevo: `${matchClasLegacy[1]} (${matchClasLegacy[2]})`,
        });
      }
    }

    if (
      /descripcion actualizada/i.test(detalle) &&
      !diffs.some((d) => d.campo === ETIQUETAS_CAMPOS.descripcion)
    ) {
      diffs.push({
        campo: ETIQUETAS_CAMPOS.descripcion,
        anterior: "Versión anterior registrada",
        nuevo: "Descripción técnica actualizada",
      });
    }

    return diffs;
  }

  /* =========================================================================
   * 4. ALGORITMO WORD-DIFF (LCS) CON ESCAPE ANTI-XSS
   * ========================================================================= */
  function computeWordDiff(oldText, newText) {
    const aStr = String(oldText ?? "");
    const bStr = String(newText ?? "");

    if (aStr === bStr) {
      const safe = esc(aStr);
      return { oldHtml: safe, newHtml: safe };
    }

    const aTokens = aStr.split(/(\s+)/).filter((t) => t.length > 0);
    const bTokens = bStr.split(/(\s+)/).filter((t) => t.length > 0);

    if (aTokens.length > MAX_LCS_TOKENS || bTokens.length > MAX_LCS_TOKENS) {
      return {
        oldHtml: `<span class="diff-del">${esc(aStr)}</span>`,
        newHtml: `<span class="diff-add">${esc(bStr)}</span>`,
      };
    }

    const n = aTokens.length;
    const m = bTokens.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        if (aTokens[i] === bTokens[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    const oldParts = [];
    const newParts = [];
    let i = 0;
    let j = 0;

    while (i < n && j < m) {
      if (aTokens[i] === bTokens[j]) {
        const safeEq = esc(aTokens[i]);
        oldParts.push(safeEq);
        newParts.push(safeEq);
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        const tok = aTokens[i];
        oldParts.push(
          /^\s+$/.test(tok)
            ? esc(tok)
            : `<span class="diff-del">${esc(tok)}</span>`,
        );
        i += 1;
      } else {
        const tok = bTokens[j];
        newParts.push(
          /^\s+$/.test(tok)
            ? esc(tok)
            : `<span class="diff-add">${esc(tok)}</span>`,
        );
        j += 1;
      }
    }

    while (i < n) {
      const tok = aTokens[i];
      oldParts.push(
        /^\s+$/.test(tok)
          ? esc(tok)
          : `<span class="diff-del">${esc(tok)}</span>`,
      );
      i += 1;
    }

    while (j < m) {
      const tok = bTokens[j];
      newParts.push(
        /^\s+$/.test(tok)
          ? esc(tok)
          : `<span class="diff-add">${esc(tok)}</span>`,
      );
      j += 1;
    }

    return {
      oldHtml: oldParts.join(""),
      newHtml: newParts.join(""),
    };
  }

  function renderDiffCard(diffs) {
    if (!Array.isArray(diffs) || diffs.length === 0) return "";

    const rowsHtml = diffs
      .map((diff) => {
        const compared = computeWordDiff(diff.anterior, diff.nuevo);
        return `
          <div class="diff-row">
            <span class="diff-field-name">${esc(diff.campo)}</span>
            <div class="diff-grid">
              <div class="diff-col diff-col--old">
                <span class="diff-col-label">− Anterior</span>
                <div>${compared.oldHtml}</div>
              </div>
              <div class="diff-col diff-col--new">
                <span class="diff-col-label">+ Nuevo</span>
                <div>${compared.newHtml}</div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="diff-card" aria-label="Comparación visual de cambios">
        <div class="diff-header">
          <span>Comparador de Cambios (Diff Viewer)</span>
          <span>${diffs.length} ${diffs.length === 1 ? "cambio" : "cambios"}</span>
        </div>
        ${rowsHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 5. FILTRADO Y RENDERIZADO DE LA LÍNEA DE TIEMPO CINEMATOGRÁFICA
   * ========================================================================= */
  function prepararEventos(historial) {
    const lista = Array.isArray(historial) ? historial : [];
    return lista.map((entry) => {
      const clasificacion = clasificarEvento(entry);
      const diffs = extraerDiffs(entry);
      const { detalleBase, faltantes } = extraerDocumentosFaltantes(entry);
      return {
        raw: entry,
        ...clasificacion,
        diffs,
        tieneDiff: diffs.length > 0,
        detalleBase,
        faltantes,
        tieneFaltantes: faltantes.length > 0,
      };
    });
  }

  function coincideFiltro(evento, filtro) {
    if (!filtro || filtro === "todos") return true;
    if (filtro === "con_diff") return evento.tieneDiff;
    if (filtro === "faltantes") return evento.tieneFaltantes;
    if (filtro === "estado") {
      return evento.categoria === "estado" || evento.categoria === "creacion";
    }
    return evento.categoria === filtro;
  }

  function calcularContadores(eventos) {
    const counts = {};
    DEFINICION_FILTROS.forEach((f) => {
      counts[f.key] = eventos.filter((ev) => coincideFiltro(ev, f.key)).length;
    });
    return counts;
  }

  function renderFilterBar(toolbarEl, eventos, activeFilter) {
    if (!toolbarEl) return;

    const counts = calcularContadores(eventos);
    const chipsHtml = DEFINICION_FILTROS.map((f) => {
      const count = counts[f.key] || 0;
      const isActive = activeFilter === f.key;
      return `
        <button
          type="button"
          class="filter-chip ${isActive ? "is-active" : ""}"
          data-timeline-filter="${esc(f.key)}"
          aria-pressed="${String(isActive)}"
        >
          <span>${esc(f.label)}</span>
          <span class="filter-chip-count">${count}</span>
        </button>
      `;
    }).join("");

    toolbarEl.innerHTML = `<div class="filter-chips" role="group" aria-label="Filtrar línea de tiempo">${chipsHtml}</div>`;
  }

  function renderEventosLista(listEl, eventos, activeFilter) {
    if (!listEl) return;

    const UI = getUI();
    const filtrados = eventos.filter((ev) => coincideFiltro(ev, activeFilter));

    if (eventos.length === 0) {
      listEl.innerHTML = `<p class="empty-state" style="padding: 1.1rem">Sin registros en la bitácora de auditoría.</p>`;
      return;
    }

    if (filtrados.length === 0) {
      listEl.innerHTML = `<p class="empty-state" style="padding: 1.1rem">No hay eventos registrados para el filtro seleccionado.</p>`;
      return;
    }

    listEl.innerHTML = filtrados
      .map((ev) => {
        const h = ev.raw;
        const accion = esc(h.accion || "Evento");
        const usuarioNombre = esc(h.usuario_nombre || "Sistema");
        const usuarioRol = esc(h.usuario_rol || "sistema");
        const fecha = esc(
          UI
            ? UI.formatDateTime(h.fecha_registro)
            : String(h.fecha_registro || ""),
        );
        const ipTexto = h.ip_origen ? ` • IP: ${esc(h.ip_origen)}` : "";
        const detalleTexto = ev.tieneFaltantes
          ? ev.detalleBase
          : h.detalle || "";

        const estadoAnt = h.estado_anterior ? String(h.estado_anterior) : null;
        const estadoNuevo = h.estado_nuevo ? String(h.estado_nuevo) : null;
        const mostrarTransicion =
          (estadoAnt || estadoNuevo) && estadoAnt !== estadoNuevo;

        let transicionHtml = "";
        if (mostrarTransicion) {
          const badgeAnt = estadoAnt
            ? `<span class="${UI ? UI.getEstadoBadgeClass(estadoAnt) : "badge"}">${esc(estadoAnt)}</span>`
            : `<span class="badge estado-Borrador">Inicial</span>`;
          const badgeNuevo = estadoNuevo
            ? `<span class="${UI ? UI.getEstadoBadgeClass(estadoNuevo) : "badge"}">${esc(estadoNuevo)}</span>`
            : `<span class="badge estado-Borrador">-</span>`;

          transicionHtml = `
            <div class="timeline-transition">
              <span>Transición:</span>
              ${badgeAnt}
              <span class="timeline-arrow" aria-hidden="true">→</span>
              ${badgeNuevo}
            </div>
          `;
        }

        const missingDocsHtml = renderMissingDocsCard(ev.faltantes);
        const diffCardHtml = renderDiffCard(ev.diffs);

        return `
          <article class="timeline-item ${ev.cssClass}">
            <div class="timeline-meta">
              <div class="timeline-title-wrap">
                <span class="timeline-type-pill">${esc(ev.etiqueta)}</span>
                <strong>${accion}</strong>
                <span>• ${usuarioNombre} (${usuarioRol})${ipTexto}</span>
              </div>
              <span>${fecha}</span>
            </div>
            ${transicionHtml}
            ${detalleTexto ? `<p class="timeline-detail">${esc(detalleTexto)}</p>` : ""}
            ${missingDocsHtml}
            ${diffCardHtml}
          </article>
        `;
      })
      .join("");

    if (UI && typeof UI.applyStaggerReveal === "function") {
      UI.applyStaggerReveal(listEl.querySelectorAll(".timeline-item"), 38);
    }
  }

  function bindToolbarEvents(toolbarEl, listEl) {
    if (!toolbarEl || toolbarEl.dataset.diffTimelineBound === "true") return;
    toolbarEl.dataset.diffTimelineBound = "true";

    toolbarEl.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-timeline-filter]");
      if (!chip) return;

      const nextFilter = chip.dataset.timelineFilter || "todos";
      const currentState = mountRegistry.get(listEl);
      if (!currentState || currentState.activeFilter === nextFilter) return;

      currentState.activeFilter = nextFilter;
      renderFilterBar(toolbarEl, currentState.eventos, nextFilter);
      renderEventosLista(listEl, currentState.eventos, nextFilter);
    });
  }

  function render(options = {}) {
    const {
      toolbarEl = null,
      listEl = null,
      historial = [],
      activeFilter,
    } = options;

    if (!listEl) return;

    const prevState = mountRegistry.get(listEl);
    const filtroEfectivo =
      typeof activeFilter === "string"
        ? activeFilter
        : prevState
          ? prevState.activeFilter
          : "todos";

    const eventos = prepararEventos(historial);

    mountRegistry.set(listEl, {
      toolbarEl,
      eventos,
      activeFilter: filtroEfectivo,
    });

    bindToolbarEvents(toolbarEl, listEl);
    renderFilterBar(toolbarEl, eventos, filtroEfectivo);
    renderEventosLista(listEl, eventos, filtroEfectivo);
  }

  global.MiAmbienteDiffViewer = {
    clasificarEvento,
    extraerDocumentosFaltantes,
    renderMissingDocsCard,
    extraerDiffs,
    computeWordDiff,
    renderDiffCard,
    render,
  };
})(window);

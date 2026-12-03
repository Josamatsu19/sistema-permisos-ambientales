document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;
  const SplitViewer = window.MiAmbienteSplitViewer;
  const DiffViewer = window.MiAmbienteDiffViewer;
  const DictamenPDF = window.MiAmbienteDictamenPDF || null;
  const A11y = window.MiAmbienteA11y || null;

  const session = UI.requireAuth();
  if (!session) return;

  const ESTADOS_FINALES = ["Aprobada", "Rechazada"];
  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
  const TIPOS_MIME_VALIDOS = [
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
  ];
  const EXTENSIONES_VALIDAS = /\.(pdf|jpe?g|png)$/i;

  const usuarioActual = session.usuario;
  const esEvaluadorOAdmin =
    usuarioActual.rol === "evaluador" || usuarioActual.rol === "admin";
  // Tarea 6.5 (Protección de Datos RBAC): Solo evaluador/admin pueden marcar requisitos del checklist
  const puedeEditarChecklist = esEvaluadorOAdmin;

  const params = new URLSearchParams(window.location.search);
  const solicitudIdActual = params.get("id");

  if (!solicitudIdActual) {
    window.location.href = "dashboard.html";
    return;
  }

  // Estado reactivo compartido entre la vista principal y el Visor Split-Screen
  const expedienteState = {
    solicitud: null,
    documentos: [],
    checklist: [],
    progreso: null,
    observaciones: [],
    soloLectura: false,
    ultimoFolioEmitido: "",
  };

  let archivoSeleccionado = null;
  let dragDepth = 0;

  // Referencias DOM principales
  const navUsuarioDetalle = document.getElementById("navUsuarioDetalle");
  const navRolDetalle = document.getElementById("navRolDetalle");
  const bannerEstadoFinal = document.getElementById("bannerEstadoFinal");
  const panelEvaluadorRevision = document.getElementById(
    "panelEvaluadorRevision",
  );
  const btnAbrirSplitHeader = document.getElementById("btnAbrirSplitHeader");
  const btnAbrirSplitDocs = document.getElementById("btnAbrirSplitDocs");
  const barraDictamenExpediente = document.getElementById(
    "barraDictamenExpediente",
  );
  const badgeUltimoFolio = document.getElementById("badgeUltimoFolio");
  const accionesDictamenPdf = document.getElementById("accionesDictamenPdf");

  const formEditarSolicitud = document.getElementById("formEditarSolicitud");
  const btnGuardarCambios = document.getElementById("btnGuardarCambios");

  const formClasificacion = document.getElementById("formClasificacion");
  const btnGuardarClasificacion = document.getElementById(
    "btnGuardarClasificacion",
  );
  const resumenClasificacionBox = document.getElementById(
    "resumenClasificacionBox",
  );
  const tituloDictamenClasificacion = document.getElementById(
    "tituloDictamenClasificacion",
  );
  const badgeDictamenDetalle = document.getElementById("badgeDictamenDetalle");
  const barraClasificacionDetalle = document.getElementById(
    "barraClasificacionDetalle",
  );
  const textoDictamenClasificacion = document.getElementById(
    "textoDictamenClasificacion",
  );

  // Referencias Dropzone Magnética + Progreso Real
  const formSubirDocumento = document.getElementById("formSubirDocumento");
  const dropzoneEl = document.getElementById("dropzoneDocumentos");
  const inputArchivo = document.getElementById("archivo_adjunto");
  const previewBox = document.getElementById("dropzoneFilePreview");
  const previewFileType = document.getElementById("previewFileType");
  const previewFileName = document.getElementById("previewFileName");
  const previewFileSize = document.getElementById("previewFileSize");
  const btnQuitarArchivo = document.getElementById("btnQuitarArchivo");
  const uploadProgressBox = document.getElementById("uploadProgressBox");
  const uploadProgressLabel = document.getElementById("uploadProgressLabel");
  const uploadProgressPct = document.getElementById("uploadProgressPct");
  const uploadProgressBar = document.getElementById("uploadProgressBar");
  const btnSubirDocumento = document.getElementById("btnSubirDocumento");
  const listaDocumentos = document.getElementById("listaDocumentos");
  const badgeTotalDocumentos = document.getElementById("badgeTotalDocumentos");

  // Referencias Checklist, Observaciones y Timeline
  const contenedorChecklist = document.getElementById("contenedorChecklist");
  const badgeProgresoChecklist = document.getElementById(
    "badgeProgresoChecklist",
  );
  const barraProgresoChecklist = document.getElementById(
    "barraProgresoChecklist",
  );

  const formCambiarEstado = document.getElementById("formCambiarEstado");
  const btnActualizarEstado = document.getElementById("btnActualizarEstado");
  const formNuevaObservacion = document.getElementById("formNuevaObservacion");
  const btnRegistrarObservacion = document.getElementById(
    "btnRegistrarObservacion",
  );
  const listaObservaciones = document.getElementById("listaObservaciones");
  const badgeTotalObservaciones = document.getElementById(
    "badgeTotalObservaciones",
  );

  const btnRefrescarHistorial = document.getElementById(
    "btnRefrescarHistorial",
  );
  const timelineToolbar = document.getElementById("timelineToolbar");
  const contenedorHistorial = document.getElementById("contenedorHistorial");

  // Inicializar identidad en navbar y panel de evaluador
  navUsuarioDetalle.textContent = usuarioActual.nombre || "Usuario";
  navRolDetalle.textContent = usuarioActual.rol || "solicitante";

  if (esEvaluadorOAdmin) {
    panelEvaluadorRevision.style.display = "block";
  }

  /* =========================================================================
   * DICTAMEN EDITORIAL PDF + QR VERIFICABLE (SPRINT 10 — TRACK 3)
   * ========================================================================= */
  function actualizarBadgeFolio(folio, desactualizado = false) {
    if (!badgeUltimoFolio) return;

    if (!folio) {
      badgeUltimoFolio.style.display = "none";
      badgeUltimoFolio.textContent = "";
      return;
    }

    badgeUltimoFolio.style.display = "inline-flex";
    if (desactualizado) {
      badgeUltimoFolio.textContent = `Folio previo: ${folio} (re-emitir para versión vigente)`;
      badgeUltimoFolio.className = "badge estado-Con-Observaciones";
    } else {
      badgeUltimoFolio.textContent = `Folio vigente: ${folio}`;
      badgeUltimoFolio.className = "badge estado-Aprobada";
    }
  }

  function marcarFolioDesactualizadoSiAplica() {
    if (expedienteState.ultimoFolioEmitido) {
      actualizarBadgeFolio(expedienteState.ultimoFolioEmitido, true);
    }
  }

  function inicializarBarraDictamenPdf() {
    if (!accionesDictamenPdf) return;

    if (!DictamenPDF || typeof DictamenPDF.crearBotonesAccion !== "function") {
      if (barraDictamenExpediente) {
        barraDictamenExpediente.style.display = "none";
      }
      return;
    }

    accionesDictamenPdf.innerHTML = "";
    const botones = DictamenPDF.crearBotonesAccion(solicitudIdActual, {
      mostrarVistaPrevia: true,
      mostrarVerificar: true,
      mostrarCopiar: true,
      compacto: true,
      onGenerado: (resultado) => {
        if (resultado && resultado.folio) {
          expedienteState.ultimoFolioEmitido = resultado.folio;
          actualizarBadgeFolio(resultado.folio, false);
          if (A11y && typeof A11y.announce === "function") {
            A11y.announce(
              `Dictamen ambiental PDF emitido con folio ${resultado.folio}.`,
              "polite",
            );
          }
        }
        // Refrescar la bitácora para mostrar el evento "Emisión de Dictamen Ambiental PDF"
        cargarHistorial(false);
      },
    });
    accionesDictamenPdf.appendChild(botones);
  }

  inicializarBarraDictamenPdf();

  // Enlace de formularios y disparadores Split-Screen
  formEditarSolicitud.addEventListener("submit", actualizarDatosProyecto);
  formClasificacion.addEventListener("submit", guardarClasificacion);
  formSubirDocumento.addEventListener("submit", subirDocumentoAdjunto);
  formCambiarEstado.addEventListener("submit", cambiarEstadoExpediente);
  formNuevaObservacion.addEventListener("submit", registrarObservacion);
  btnRefrescarHistorial.addEventListener("click", () => cargarHistorial(true));

  btnAbrirSplitHeader.addEventListener("click", () => abrirSplitScreen());
  btnAbrirSplitDocs.addEventListener("click", () => abrirSplitScreen());

  /* =========================================================================
   * ZONA DRAG & DROP MAGNÉTICA (SPRINT 9)
   * ========================================================================= */
  function obtenerEtiquetaTipoArchivo(file) {
    const mime = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    if (mime === "application/pdf" || name.endsWith(".pdf")) return "PDF";
    if (mime === "image/png" || name.endsWith(".png")) return "PNG";
    return "JPG";
  }

  function limpiarArchivoSeleccionado() {
    archivoSeleccionado = null;
    inputArchivo.value = "";
    previewBox.classList.remove("is-visible");
    previewFileName.textContent = "";
    previewFileSize.textContent = "";
  }

  function seleccionarArchivo(file) {
    if (!file) return;

    if (expedienteState.soloLectura) {
      UI.showAlert(
        "alertaDetalle",
        "No se pueden adjuntar archivos en un expediente en estado final.",
        "warning",
      );
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      limpiarArchivoSeleccionado();
      UI.showAlert(
        "alertaDetalle",
        "El archivo excede el tamaño máximo permitido de 5 MB.",
        "error",
      );
      return;
    }

    const mimeValido = file.type && TIPOS_MIME_VALIDOS.includes(file.type);
    const extValida = EXTENSIONES_VALIDAS.test(file.name || "");
    if (!mimeValido && !extValida) {
      limpiarArchivoSeleccionado();
      UI.showAlert(
        "alertaDetalle",
        "Formato no permitido. Solo se aceptan archivos PDF, JPG y PNG.",
        "error",
      );
      return;
    }

    archivoSeleccionado = file;
    previewFileType.textContent = obtenerEtiquetaTipoArchivo(file);
    previewFileName.textContent = file.name;
    previewFileSize.textContent = UI.formatFileSize(file.size);
    previewBox.classList.add("is-visible");
  }

  dropzoneEl.addEventListener("click", () => {
    if (expedienteState.soloLectura) return;
    inputArchivo.click();
  });

  dropzoneEl.addEventListener("keydown", (event) => {
    if (expedienteState.soloLectura) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      inputArchivo.click();
    }
  });

  inputArchivo.addEventListener("change", () => {
    if (inputArchivo.files && inputArchivo.files.length > 0) {
      seleccionarArchivo(inputArchivo.files[0]);
    }
  });

  dropzoneEl.addEventListener("dragenter", (event) => {
    event.preventDefault();
    if (expedienteState.soloLectura) return;
    dragDepth += 1;
    dropzoneEl.classList.add("is-dragover");
  });

  dropzoneEl.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (expedienteState.soloLectura) return;
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
    dropzoneEl.classList.add("is-dragover");
  });

  dropzoneEl.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dropzoneEl.classList.remove("is-dragover");
    }
  });

  dropzoneEl.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropzoneEl.classList.remove("is-dragover");

    if (expedienteState.soloLectura) return;
    const files = event.dataTransfer ? event.dataTransfer.files : null;
    if (files && files.length > 0) {
      seleccionarArchivo(files[0]);
    }
  });

  btnQuitarArchivo.addEventListener("click", limpiarArchivoSeleccionado);

  /* =========================================================================
   * DELEGACIÓN DE EVENTOS (DOCUMENTOS, CHECKLIST Y OBSERVACIONES)
   * ========================================================================= */
  listaDocumentos.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-doc-action]");
    if (!button) return;

    const action = button.dataset.docAction;
    const docId = Number(button.dataset.docId);
    const docName = button.dataset.docName || `documento-${docId}`;
    if (!docId) return;

    if (action === "split") {
      abrirSplitScreen(docId, "checklist");
      return;
    }

    if (action === "ver" || action === "descargar") {
      UI.setButtonLoading(
        button,
        true,
        action === "ver" ? "Abriendo..." : "Bajando...",
      );
      try {
        await UI.abrirDocumentoAutenticado(docId, docName, action);
      } catch (error) {
        UI.showAlert(
          "alertaDetalle",
          error.message || "No se pudo abrir el documento.",
          "error",
        );
      } finally {
        UI.setButtonLoading(button, false);
      }
      return;
    }

    if (action === "eliminar") {
      await eliminarDocumento(docId, button);
    }
  });

  contenedorChecklist.addEventListener("change", (event) => {
    const checkbox = event.target.closest("input[data-requisito-id]");
    if (!checkbox) return;
    const requisitoId = Number(checkbox.dataset.requisitoId);
    if (!requisitoId) return;
    alternarRequisitoChecklist(requisitoId, checkbox.checked, checkbox);
  });

  listaObservaciones.addEventListener("click", (event) => {
    const button = event.target.closest("[data-obs-id]");
    if (!button) return;
    const obsId = Number(button.dataset.obsId);
    const nextResuelta = button.dataset.nextResuelta === "true";
    if (!obsId) return;
    marcarObservacionResuelta(obsId, nextResuelta, button);
  });

  /* =========================================================================
   * SINCRONIZACIÓN CON VISOR SPLIT-SCREEN (SPRINT 9 + TAREA 6.5)
   * ========================================================================= */
  function obtenerTituloExpediente() {
    if (!expedienteState.solicitud) return `Expediente #${solicitudIdActual}`;
    return `Expediente #${expedienteState.solicitud.id}: ${expedienteState.solicitud.nombre_proyecto}`;
  }

  function sincronizarSplitViewer() {
    if (!SplitViewer || !SplitViewer.isOpen()) return;
    SplitViewer.updateState({
      tituloExpediente: obtenerTituloExpediente(),
      documentos: expedienteState.documentos,
      checklist: expedienteState.checklist,
      progreso: expedienteState.progreso,
      observaciones: expedienteState.observaciones,
      soloLectura: expedienteState.soloLectura,
      puedeEditarChecklist,
      puedeCrearObservacion: esEvaluadorOAdmin,
    });
  }

  function abrirSplitScreen(docIdInicial = null, tabInicial = "checklist") {
    if (!SplitViewer) return;

    SplitViewer.open({
      tituloExpediente: obtenerTituloExpediente(),
      documentos: expedienteState.documentos,
      documentoInicialId: docIdInicial,
      checklist: expedienteState.checklist,
      progreso: expedienteState.progreso,
      observaciones: expedienteState.observaciones,
      soloLectura: expedienteState.soloLectura,
      puedeEditarChecklist,
      puedeCrearObservacion: esEvaluadorOAdmin,
      tabInicial,
      onToggleChecklist: async (reqId, cumplido) =>
        ejecutarToggleChecklist(reqId, cumplido),
      onToggleObservacion: async (obsId, resuelta) =>
        ejecutarToggleObservacion(obsId, resuelta),
      onAddObservacion: async (tipo, comentario) =>
        ejecutarRegistrarObservacion(tipo, comentario),
    });
  }

  /* =========================================================================
   * ESTADO SOLO LECTURA Y VISUALIZACIÓN DE DICTAMEN
   * ========================================================================= */
  function aplicarModoSoloLectura(solicitud) {
    expedienteState.soloLectura =
      usuarioActual.rol === "solicitante" &&
      ESTADOS_FINALES.includes(solicitud.estado);

    if (expedienteState.soloLectura) {
      bannerEstadoFinal.textContent = `Este expediente se encuentra en estado oficial "${solicitud.estado}". En este estado final, el promotor únicamente puede consultar, revisar en Split-Screen y descargar su dictamen oficial PDF o anexos registrados.`;
      bannerEstadoFinal.style.display = "flex";
      dropzoneEl.classList.add("is-disabled");
      dropzoneEl.setAttribute("aria-disabled", "true");
      dropzoneEl.setAttribute("tabindex", "-1");
      limpiarArchivoSeleccionado();
    } else {
      bannerEstadoFinal.style.display = "none";
      dropzoneEl.classList.remove("is-disabled");
      dropzoneEl.removeAttribute("aria-disabled");
      dropzoneEl.setAttribute("tabindex", "0");
    }

    [formEditarSolicitud, formClasificacion, formSubirDocumento].forEach(
      (form) => {
        if (!form) return;
        form
          .querySelectorAll("input, select, textarea, button")
          .forEach((control) => {
            control.disabled = expedienteState.soloLectura;
          });
      },
    );
  }

  function actualizarVisualDictamen(clasificacion) {
    if (!clasificacion) {
      tituloDictamenClasificacion.textContent =
        "Sin evaluación registrada aún.";
      badgeDictamenDetalle.textContent = "Pendiente";
      badgeDictamenDetalle.className = "badge cat-Pendiente";
      resumenClasificacionBox.style.borderLeftColor = "var(--primary-light)";
      barraClasificacionDetalle.style.width = "0%";
      textoDictamenClasificacion.textContent =
        "Complete la matriz ambiental inferior para calcular el puntaje de impacto y la categoría oficial preliminar.";
      return;
    }

    const cat = String(clasificacion.categoria_resultante || "Pendiente");
    const puntaje = Number(clasificacion.puntaje_total) || 0;
    const pctBarra = Math.max(4, Math.min(100, Math.round(puntaje)));

    tituloDictamenClasificacion.textContent = `Resultado Oficial Preliminar (${puntaje} pts)`;
    badgeDictamenDetalle.textContent = cat;
    badgeDictamenDetalle.className = UI.getCategoriaBadgeClass(cat);
    textoDictamenClasificacion.textContent =
      clasificacion.justificacion_tecnica || "";

    if (cat.includes("III")) {
      resumenClasificacionBox.style.borderLeftColor = "var(--danger)";
      barraClasificacionDetalle.style.background = "var(--danger)";
    } else if (cat.includes("II")) {
      resumenClasificacionBox.style.borderLeftColor = "var(--warning)";
      barraClasificacionDetalle.style.background = "var(--warning)";
    } else {
      resumenClasificacionBox.style.borderLeftColor = "var(--success)";
      barraClasificacionDetalle.style.background =
        "linear-gradient(90deg, var(--primary-light), var(--accent))";
    }

    requestAnimationFrame(() => {
      barraClasificacionDetalle.style.width = `${pctBarra}%`;
    });
  }

  /* =========================================================================
   * CARGA INTEGRAL DEL EXPEDIENTE
   * ========================================================================= */
  async function cargarExpedienteCompleto(mostrarSkeletons = false) {
    if (mostrarSkeletons) {
      UI.renderListSkeleton(listaDocumentos, 2);
      UI.renderListSkeleton(contenedorChecklist, 5);
      UI.renderListSkeleton(listaObservaciones, 2);
    }

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}`,
        { method: "GET" },
      );

      if (!ok || !data || !data.solicitud) {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "No se pudo cargar la solicitud.",
          "error",
        );
        return;
      }

      const s = data.solicitud;
      expedienteState.solicitud = s;
      expedienteState.documentos = data.documentos || [];
      expedienteState.checklist = data.checklist || [];
      expedienteState.progreso = data.progreso_checklist || null;
      expedienteState.observaciones = data.observaciones || [];

      document.getElementById("tituloExpediente").textContent =
        `Expediente #${s.id}: ${s.nombre_proyecto}`;
      document.getElementById("subtituloExpediente").textContent =
        `Promotor: ${s.solicitante_nombre || "Usuario"} (${s.solicitante_email || ""}) • Creado: ${UI.formatDateTime(s.fecha_creacion)}`;

      const badgeEst = document.getElementById("badgeEstadoActual");
      badgeEst.textContent = `Estado: ${s.estado}`;
      badgeEst.className = UI.getEstadoBadgeClass(s.estado);

      const badgeCat = document.getElementById("badgeCategoriaActual");
      badgeCat.textContent =
        s.puntaje_impacto !== null && typeof s.puntaje_impacto !== "undefined"
          ? `${s.categoria_ambiental} (${s.puntaje_impacto} pts)`
          : s.categoria_ambiental || "Pendiente";
      badgeCat.className = UI.getCategoriaBadgeClass(s.categoria_ambiental);

      // Llenar formulario de datos del proyecto
      document.getElementById("edit_nombre_proyecto").value =
        s.nombre_proyecto || "";
      document.getElementById("edit_sector").value = s.sector || "";
      document.getElementById("edit_ubicacion").value = s.ubicacion || "";
      document.getElementById("edit_tipo_permiso").value = s.tipo_permiso || "";
      document.getElementById("edit_descripcion").value = s.descripcion || "";
      document.getElementById("nuevo_estado_revision").value =
        s.estado || "Enviada";

      // Llenar clasificación ambiental si existe
      if (data.clasificacion_ambiental) {
        const c = data.clasificacion_ambiental;
        document.getElementById("clas_hectareas").value =
          c.extension_hectareas ?? 0;
        document.getElementById("clas_hidrica").value =
          c.afectacion_hidrica || "ninguna";
        document.getElementById("clas_forestal").value =
          c.afectacion_forestal || "ninguna";
        document.getElementById("clas_emisiones").value =
          c.nivel_emisiones || "ninguno";
        document.getElementById("clas_areas").value =
          c.cercania_areas_protegidas || "mayor_5km";
        document.getElementById("clas_social").value =
          c.riesgo_social || "bajo";
        document.getElementById("clas_residuos").checked = Boolean(
          c.manejo_residuos_peligrosos,
        );
      }
      actualizarVisualDictamen(data.clasificacion_ambiental || null);

      aplicarModoSoloLectura(s);
      renderizarDocumentos(expedienteState.documentos);
      renderizarChecklist(expedienteState.checklist, expedienteState.progreso);
      renderizarObservaciones(expedienteState.observaciones);
      sincronizarSplitViewer();
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error de comunicación al cargar los datos del expediente.",
          "error",
        );
      }
    }
  }

  /* =========================================================================
   * MUTACIONES DE DATOS GENERALES Y CLASIFICACIÓN
   * ========================================================================= */
  async function actualizarDatosProyecto(e) {
    e.preventDefault();
    if (expedienteState.soloLectura) return;

    const payload = {
      nombre_proyecto: document
        .getElementById("edit_nombre_proyecto")
        .value.trim(),
      sector: document.getElementById("edit_sector").value.trim(),
      ubicacion: document.getElementById("edit_ubicacion").value.trim(),
      tipo_permiso: document.getElementById("edit_tipo_permiso").value.trim(),
      descripcion: document.getElementById("edit_descripcion").value.trim(),
    };

    if (
      !payload.nombre_proyecto ||
      !payload.sector ||
      !payload.ubicacion ||
      !payload.descripcion
    ) {
      UI.showAlert(
        "alertaDetalle",
        "Complete todos los campos obligatorios del proyecto antes de guardar.",
        "error",
      );
      return;
    }

    UI.setButtonLoading(btnGuardarCambios, true, "Guardando...");

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        },
      );

      if (ok && data) {
        marcarFolioDesactualizadoSiAplica();
        UI.showAlert(
          "alertaDetalle",
          "Datos del proyecto actualizados correctamente.",
          "success",
        );
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "No se pudo actualizar la solicitud.",
          "error",
        );
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error al guardar los cambios del proyecto.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnGuardarCambios, false);
    }
  }

  async function guardarClasificacion(e) {
    e.preventDefault();
    if (expedienteState.soloLectura) return;

    const hectareas = parseFloat(
      document.getElementById("clas_hectareas").value,
    );
    if (!Number.isFinite(hectareas) || hectareas < 0) {
      UI.showAlert(
        "alertaDetalle",
        "Ingrese una extensión válida en hectáreas (mayor o igual a 0).",
        "error",
      );
      return;
    }

    const payload = {
      extension_hectareas: hectareas,
      afectacion_hidrica: document.getElementById("clas_hidrica").value,
      afectacion_forestal: document.getElementById("clas_forestal").value,
      nivel_emisiones: document.getElementById("clas_emisiones").value,
      cercania_areas_protegidas: document.getElementById("clas_areas").value,
      riesgo_social: document.getElementById("clas_social").value,
      manejo_residuos_peligrosos:
        document.getElementById("clas_residuos").checked,
    };

    UI.setButtonLoading(btnGuardarClasificacion, true, "Evaluando...");

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/clasificacion`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );

      if (ok && data) {
        marcarFolioDesactualizadoSiAplica();
        UI.showAlert("alertaDetalle", data.mensaje, "success");
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "Error al calcular clasificación.",
          "error",
        );
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error de conexión al evaluar la clasificación ambiental.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnGuardarClasificacion, false);
    }
  }

  /* =========================================================================
   * DOCUMENTOS ADJUNTOS (TARJETA ANTI-OVERFLOW TAREA 6.5 + SPLIT-SCREEN)
   * ========================================================================= */
  function renderizarDocumentos(documentos) {
    const lista = Array.isArray(documentos) ? documentos : [];
    badgeTotalDocumentos.textContent = `${lista.length} ${lista.length === 1 ? "archivo" : "archivos"}`;

    if (lista.length === 0) {
      listaDocumentos.innerHTML = `<p class="empty-state" style="padding: 1.1rem 0.5rem">No hay documentos adjuntos todavía. Arrastre un archivo arriba para comenzar.</p>`;
      return;
    }

    listaDocumentos.innerHTML = lista
      .map((doc) => {
        const docId = Number(doc.id) || 0;
        const nombreSeguro = UI.escapeHtml(doc.nombre_original);
        const tipoSeguro = UI.escapeHtml(doc.tipo_documento || "Anexo Técnico");
        const tamanoTexto = UI.formatFileSize(doc.tamano_bytes);
        const fechaTexto = UI.escapeHtml(UI.formatDateTime(doc.fecha_subida));

        const botonEliminar = expedienteState.soloLectura
          ? ""
          : `<button
               type="button"
               class="btn btn-danger btn-sm"
               data-doc-action="eliminar"
               data-doc-id="${docId}"
               data-doc-name="${nombreSeguro}"
             >
               Eliminar
             </button>`;

        return `
          <div class="checklist-item doc-item">
            <div class="doc-item-header">
              <strong class="doc-item-title">${nombreSeguro}</strong>
              <span class="checklist-desc">
                ${tipoSeguro} • ${tamanoTexto} • ${fechaTexto}
              </span>
            </div>
            <div class="doc-actions">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                data-doc-action="split"
                data-doc-id="${docId}"
                data-doc-name="${nombreSeguro}"
                title="Revisar lado a lado con el checklist"
              >
                Revisar
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-doc-action="ver"
                data-doc-id="${docId}"
                data-doc-name="${nombreSeguro}"
              >
                Pestaña
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-doc-action="descargar"
                data-doc-id="${docId}"
                data-doc-name="${nombreSeguro}"
              >
                Descargar
              </button>
              ${botonEliminar}
            </div>
          </div>
        `;
      })
      .join("");

    UI.applyStaggerReveal(
      listaDocumentos.querySelectorAll(".checklist-item"),
      40,
    );
  }

  async function subirDocumentoAdjunto(e) {
    e.preventDefault();
    if (expedienteState.soloLectura) return;

    const archivo =
      archivoSeleccionado ||
      (inputArchivo.files && inputArchivo.files.length > 0
        ? inputArchivo.files[0]
        : null);

    if (!archivo) {
      UI.showAlert(
        "alertaDetalle",
        "Arrastre o seleccione un archivo PDF, JPG o PNG para adjuntar.",
        "error",
      );
      return;
    }

    const tipoDoc = document.getElementById("tipo_documento").value;
    const formData = new FormData();
    formData.append("archivo", archivo);
    formData.append("tipo_documento", tipoDoc);

    UI.setButtonLoading(btnSubirDocumento, true, "Subiendo...");
    uploadProgressBox.classList.add("is-visible");
    uploadProgressLabel.textContent = `Subiendo "${archivo.name}"...`;
    uploadProgressPct.textContent = "0%";
    uploadProgressBar.style.width = "0%";

    try {
      const { ok, data } = await UI.uploadFileWithProgress(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/documentos`,
        formData,
        {
          onProgress: ({ percent }) => {
            uploadProgressPct.textContent = `${percent}%`;
            uploadProgressBar.style.width = `${percent}%`;
            if (percent >= 100) {
              uploadProgressLabel.textContent =
                "Procesando y registrando en bitácora...";
            }
          },
        },
      );

      if (ok && data) {
        limpiarArchivoSeleccionado();
        UI.showAlert(
          "alertaDetalle",
          "Documento adjuntado exitosamente.",
          "success",
        );
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "Error al adjuntar documento.",
          "error",
        );
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          error.message || "Error de red al subir el archivo.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnSubirDocumento, false);
      setTimeout(() => {
        uploadProgressBox.classList.remove("is-visible");
        uploadProgressBar.style.width = "0%";
        uploadProgressPct.textContent = "0%";
      }, 450);
    }
  }

  async function eliminarDocumento(docId, buttonEl) {
    UI.setButtonLoading(buttonEl, true, "Borrando...");

    try {
      const { ok, data } = await UI.apiFetch(
        `/documentos/${encodeURIComponent(docId)}`,
        { method: "DELETE" },
      );

      if (ok && data) {
        UI.showAlert(
          "alertaDetalle",
          "Documento eliminado correctamente.",
          "success",
        );
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "No se pudo eliminar el documento.",
          "error",
        );
        UI.setButtonLoading(buttonEl, false);
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error al intentar eliminar el documento.",
          "error",
        );
        UI.setButtonLoading(buttonEl, false);
      }
    }
  }

  /* =========================================================================
   * CHECKLIST NORMATIVO (SOLO CONSULTA PARA SOLICITANTE — TAREA 6.5)
   * ========================================================================= */
  function renderizarChecklist(items, progreso) {
    const lista = Array.isArray(items) ? items : [];
    const pct = progreso ? Number(progreso.porcentaje_avance) || 0 : 0;
    const cumplidos = progreso ? Number(progreso.requisitos_cumplidos) || 0 : 0;
    const totales = progreso ? Number(progreso.total_requisitos) || 0 : 0;

    badgeProgresoChecklist.textContent = `${pct}% (${cumplidos}/${totales})`;
    badgeProgresoChecklist.className =
      pct === 100 ? "badge estado-Aprobada" : "badge estado-Enviada";

    requestAnimationFrame(() => {
      barraProgresoChecklist.style.width = `${pct}%`;
    });

    if (lista.length === 0) {
      contenedorChecklist.innerHTML = `<p class="empty-state" style="padding: 1rem">Sin requisitos configurados.</p>`;
      return;
    }

    const notaInformativaHtml = !puedeEditarChecklist
      ? `<div class="checklist-readonly-note" role="note">
           <span>
             <strong>Guía de documentos requeridos:</strong> Estos son los requisitos oficiales que debe adjuntar para la evaluación. Por protección de datos, solo el evaluador técnico de MiAmbiente puede marcar su verificación.
           </span>
         </div>`
      : "";

    const itemsHtml = lista
      .map((item) => {
        const reqId = Number(item.id) || 0;
        const cumplido = Number(item.cumplido) === 1;
        const codigo = UI.escapeHtml(item.codigo_requisito);
        const nombre = UI.escapeHtml(item.nombre_requisito);
        const descripcion = UI.escapeHtml(item.descripcion_requisito || "");
        const verificadoPor = item.verificado_por_nombre
          ? `<br /><span class="checklist-desc">Verificado por: ${UI.escapeHtml(item.verificado_por_nombre)}</span>`
          : "";

        if (!puedeEditarChecklist) {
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
                    <strong>[${codigo}] ${nombre}</strong><br />
                    <span class="checklist-desc">${descripcion}</span>
                    ${verificadoPor}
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
                  data-requisito-id="${reqId}"
                  ${cumplido ? "checked" : ""}
                  style="margin-top: 0.22rem"
                />
                <span>
                  <strong>[${codigo}] ${nombre}</strong><br />
                  <span class="checklist-desc">${descripcion}</span>
                  ${verificadoPor}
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

    contenedorChecklist.innerHTML = `${notaInformativaHtml}${itemsHtml}`;

    UI.applyStaggerReveal(
      contenedorChecklist.querySelectorAll(".checklist-item"),
      35,
    );
  }

  async function ejecutarToggleChecklist(requisitoId, cumplido) {
    if (!puedeEditarChecklist) {
      UI.showToast(
        "Solo el evaluador técnico o administrador puede verificar requisitos del checklist.",
        "warning",
      );
      return false;
    }

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/checklist/${encodeURIComponent(requisitoId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ cumplido }),
        },
      );

      if (ok && data) {
        expedienteState.checklist = data.checklist || [];
        expedienteState.progreso = data.progreso || null;
        marcarFolioDesactualizadoSiAplica();
        renderizarChecklist(
          expedienteState.checklist,
          expedienteState.progreso,
        );
        sincronizarSplitViewer();
        UI.showToast(
          data.mensaje || "Requisito del checklist actualizado.",
          "success",
          2800,
        );
        cargarHistorial(false);
        return {
          checklist: expedienteState.checklist,
          progreso: expedienteState.progreso,
        };
      }

      UI.showAlert(
        "alertaDetalle",
        (data && data.mensaje) || "Error al actualizar requisito.",
        "error",
      );
      return false;
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error de comunicación al actualizar el checklist.",
          "error",
        );
      }
      return false;
    }
  }

  async function alternarRequisitoChecklist(requisitoId, cumplido, checkboxEl) {
    if (!puedeEditarChecklist) {
      checkboxEl.checked = !cumplido;
      return;
    }

    checkboxEl.disabled = true;
    const resultado = await ejecutarToggleChecklist(requisitoId, cumplido);
    if (!resultado) {
      checkboxEl.checked = !cumplido;
      checkboxEl.disabled = false;
    }
  }

  /* =========================================================================
   * REVISIÓN TÉCNICA Y OBSERVACIONES (SINCRONIZADAS CON SPLIT-SCREEN)
   * ========================================================================= */
  function renderizarObservaciones(observaciones) {
    const lista = Array.isArray(observaciones) ? observaciones : [];
    const abiertas = lista.filter((o) => Number(o.resuelta) !== 1).length;
    badgeTotalObservaciones.textContent = `${lista.length} obs${abiertas > 0 ? ` • ${abiertas} abiertas` : ""}`;
    badgeTotalObservaciones.className =
      abiertas > 0 ? "badge estado-Con-Observaciones" : "badge estado-Aprobada";

    if (lista.length === 0) {
      badgeTotalObservaciones.className = "badge estado-Borrador";
      listaObservaciones.innerHTML = `<p class="empty-state" style="padding: 1.1rem 0.5rem">No existen observaciones registradas para esta solicitud.</p>`;
      return;
    }

    listaObservaciones.innerHTML = lista
      .map((obs) => {
        const obsId = Number(obs.id) || 0;
        const resuelta = Number(obs.resuelta) === 1;
        const tipo = UI.escapeHtml(obs.tipo || "Observación Técnica");
        const autor = UI.escapeHtml(obs.autor_nombre || "Usuario");
        const rol = UI.escapeHtml(obs.autor_rol || "");
        const fecha = UI.escapeHtml(UI.formatDateTime(obs.fecha_creacion));
        const comentario = UI.escapeHtml(obs.comentario || "");

        const accionHtml = expedienteState.soloLectura
          ? `<span class="badge ${resuelta ? "estado-Aprobada" : "estado-Con-Observaciones"}">${resuelta ? "Subsanada" : "Pendiente"}</span>`
          : `<button
               type="button"
               class="btn ${resuelta ? "btn-secondary" : "btn-primary"} btn-sm"
               data-obs-id="${obsId}"
               data-next-resuelta="${resuelta ? "false" : "true"}"
             >
               ${resuelta ? "Reabrir" : "Marcar Subsanada"}
             </button>`;

        return `
          <div class="checklist-item ${resuelta ? "cumplido" : ""}">
            <div>
              <div class="toolbar-actions" style="gap: 0.45rem">
                <span class="badge ${resuelta ? "estado-Aprobada" : "estado-Con-Observaciones"}">${tipo}</span>
                <strong>${autor} (${rol})</strong>
                <span class="checklist-desc">${fecha}</span>
              </div>
              <p class="timeline-detail" style="margin-top: 0.45rem">${comentario}</p>
            </div>
            <div class="doc-actions">${accionHtml}</div>
          </div>
        `;
      })
      .join("");

    UI.applyStaggerReveal(
      listaObservaciones.querySelectorAll(".checklist-item"),
      40,
    );
  }

  async function cambiarEstadoExpediente(e) {
    e.preventDefault();
    const estado = document.getElementById("nuevo_estado_revision").value;
    const inputDictamen = document.getElementById("comentario_dictamen");
    const comentario = inputDictamen.value.trim();

    UI.setButtonLoading(btnActualizarEstado, true, "Actualizando...");

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/estado`,
        {
          method: "PATCH",
          body: JSON.stringify({ estado, comentario }),
        },
      );

      if (ok && data) {
        inputDictamen.value = "";
        marcarFolioDesactualizadoSiAplica();
        UI.showAlert("alertaDetalle", data.mensaje, "success");
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "Error al cambiar estado.",
          "error",
        );
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error de comunicación al cambiar el estado.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnActualizarEstado, false);
    }
  }

  async function ejecutarRegistrarObservacion(tipo, comentario) {
    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/observaciones`,
        {
          method: "POST",
          body: JSON.stringify({ tipo, comentario }),
        },
      );

      if (ok && data) {
        UI.showAlert(
          "alertaDetalle",
          "Observación registrada y trazabilidad actualizada.",
          "success",
        );
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
        return true;
      }

      UI.showAlert(
        "alertaDetalle",
        (data && data.mensaje) || "Error al registrar observación.",
        "error",
      );
      return false;
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error al registrar la observación.",
          "error",
        );
      }
      return false;
    }
  }

  async function registrarObservacion(e) {
    e.preventDefault();
    const tipo = document.getElementById("tipo_observacion").value;
    const inputComentario = document.getElementById("comentario_observacion");
    const comentario = inputComentario.value.trim();

    if (!comentario) {
      UI.showAlert(
        "alertaDetalle",
        "Ingrese el detalle de la observación técnica o requerimiento.",
        "error",
      );
      inputComentario.focus();
      return;
    }

    UI.setButtonLoading(btnRegistrarObservacion, true, "Registrando...");
    try {
      const exito = await ejecutarRegistrarObservacion(tipo, comentario);
      if (exito) {
        inputComentario.value = "";
      }
    } finally {
      UI.setButtonLoading(btnRegistrarObservacion, false);
    }
  }

  async function ejecutarToggleObservacion(obsId, resuelta) {
    if (expedienteState.soloLectura) return false;

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/observaciones/${encodeURIComponent(obsId)}/resolver`,
        {
          method: "PATCH",
          body: JSON.stringify({ resuelta }),
        },
      );

      if (ok && data) {
        UI.showAlert("alertaDetalle", data.mensaje, "success");
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
        return true;
      }

      UI.showAlert(
        "alertaDetalle",
        (data && data.mensaje) || "No se pudo actualizar la observación.",
        "error",
      );
      return false;
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error al actualizar la observación.",
          "error",
        );
      }
      return false;
    }
  }

  async function marcarObservacionResuelta(obsId, resuelta, buttonEl) {
    UI.setButtonLoading(buttonEl, true, "Actualizando...");
    const ok = await ejecutarToggleObservacion(obsId, resuelta);
    if (!ok) {
      UI.setButtonLoading(buttonEl, false);
    }
  }

  /* =========================================================================
   * LÍNEA DE TIEMPO CINEMATOGRÁFICA + DIFF VIEWER + FALTANTES (SPRINT 9 / 6.5)
   * ========================================================================= */
  async function cargarHistorial(mostrarSkeleton = false) {
    if (mostrarSkeleton) {
      UI.renderTimelineSkeleton(contenedorHistorial, 4);
      UI.setButtonLoading(btnRefrescarHistorial, true, "Actualizando...");
    }

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/historial`,
        { method: "GET" },
      );

      if (!ok || !data) {
        contenedorHistorial.innerHTML = `<p class="empty-state" style="padding: 1rem">No se pudo cargar el historial.</p>`;
        return;
      }

      const historial = Array.isArray(data.historial) ? data.historial : [];
      if (DiffViewer && typeof DiffViewer.render === "function") {
        DiffViewer.render({
          toolbarEl: timelineToolbar,
          listEl: contenedorHistorial,
          historial,
        });
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        contenedorHistorial.innerHTML = `<p class="empty-state" style="padding: 1rem">Error de conexión al cargar el historial.</p>`;
      }
    } finally {
      if (mostrarSkeleton) {
        UI.setButtonLoading(btnRefrescarHistorial, false);
      }
    }
  }

  // Carga inicial paralela con Skeleton Loaders
  cargarExpedienteCompleto(true);
  cargarHistorial(true);
});

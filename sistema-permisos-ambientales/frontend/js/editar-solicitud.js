document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;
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

  const usuarioActual = session.usuario;
  const params = new URLSearchParams(window.location.search);
  const solicitudIdActual = params.get("id");

  if (!solicitudIdActual) {
    window.location.href = "dashboard.html";
    return;
  }

  let expedienteSoloLectura = false;

  // Referencias DOM principales
  const navUsuarioDetalle = document.getElementById("navUsuarioDetalle");
  const navRolDetalle = document.getElementById("navRolDetalle");
  const bannerEstadoFinal = document.getElementById("bannerEstadoFinal");
  const panelEvaluadorRevision = document.getElementById(
    "panelEvaluadorRevision",
  );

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

  const formSubirDocumento = document.getElementById("formSubirDocumento");
  const btnSubirDocumento = document.getElementById("btnSubirDocumento");
  const listaDocumentos = document.getElementById("listaDocumentos");
  const badgeTotalDocumentos = document.getElementById("badgeTotalDocumentos");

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
  const contenedorHistorial = document.getElementById("contenedorHistorial");

  // Inicializar identidad en navbar y panel de evaluador
  navUsuarioDetalle.textContent = usuarioActual.nombre || "Usuario";
  navRolDetalle.textContent = usuarioActual.rol || "solicitante";

  if (usuarioActual.rol === "evaluador" || usuarioActual.rol === "admin") {
    panelEvaluadorRevision.style.display = "block";
  }

  // Enlace de formularios
  formEditarSolicitud.addEventListener("submit", actualizarDatosProyecto);
  formClasificacion.addEventListener("submit", guardarClasificacion);
  formSubirDocumento.addEventListener("submit", subirDocumentoAdjunto);
  formCambiarEstado.addEventListener("submit", cambiarEstadoExpediente);
  formNuevaObservacion.addEventListener("submit", registrarObservacion);
  btnRefrescarHistorial.addEventListener("click", () => cargarHistorial(true));

  // Delegación de eventos en Documentos (Ver / Descargar autenticados con JWT y Eliminar)
  listaDocumentos.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-doc-action]");
    if (!button) return;

    const action = button.dataset.docAction;
    const docId = Number(button.dataset.docId);
    const docName = button.dataset.docName || `documento-${docId}`;
    if (!docId) return;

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

  // Delegación de eventos en Checklist
  contenedorChecklist.addEventListener("change", (event) => {
    const checkbox = event.target.closest("input[data-requisito-id]");
    if (!checkbox) return;
    const requisitoId = Number(checkbox.dataset.requisitoId);
    if (!requisitoId) return;
    alternarRequisitoChecklist(requisitoId, checkbox.checked, checkbox);
  });

  // Delegación de eventos en Observaciones
  listaObservaciones.addEventListener("click", (event) => {
    const button = event.target.closest("[data-obs-id]");
    if (!button) return;
    const obsId = Number(button.dataset.obsId);
    const nextResuelta = button.dataset.nextResuelta === "true";
    if (!obsId) return;
    marcarObservacionResuelta(obsId, nextResuelta, button);
  });

  function aplicarModoSoloLectura(solicitud) {
    expedienteSoloLectura =
      usuarioActual.rol === "solicitante" &&
      ESTADOS_FINALES.includes(solicitud.estado);

    if (expedienteSoloLectura) {
      bannerEstadoFinal.textContent = `Este expediente se encuentra en estado oficial "${solicitud.estado}". En este estado final, el promotor únicamente puede consultar y descargar la información registrada.`;
      bannerEstadoFinal.style.display = "flex";
    } else {
      bannerEstadoFinal.style.display = "none";
    }

    [formEditarSolicitud, formClasificacion, formSubirDocumento].forEach(
      (form) => {
        if (!form) return;
        form
          .querySelectorAll("input, select, textarea, button")
          .forEach((control) => {
            control.disabled = expedienteSoloLectura;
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
      renderizarDocumentos(data.documentos || []);
      renderizarChecklist(data.checklist || [], data.progreso_checklist);
      renderizarObservaciones(data.observaciones || []);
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

  async function actualizarDatosProyecto(e) {
    e.preventDefault();
    if (expedienteSoloLectura) return;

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
    if (expedienteSoloLectura) return;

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

  function renderizarDocumentos(documentos) {
    const lista = Array.isArray(documentos) ? documentos : [];
    badgeTotalDocumentos.textContent = `${lista.length} ${lista.length === 1 ? "archivo" : "archivos"}`;

    if (lista.length === 0) {
      listaDocumentos.innerHTML = `<p class="empty-state" style="padding: 1.1rem 0.5rem">No hay documentos adjuntos todavía.</p>`;
      return;
    }

    listaDocumentos.innerHTML = lista
      .map((doc) => {
        const docId = Number(doc.id) || 0;
        const nombreSeguro = UI.escapeHtml(doc.nombre_original);
        const tipoSeguro = UI.escapeHtml(doc.tipo_documento || "Anexo Técnico");
        const tamanoKb = Math.max(
          1,
          Math.round((Number(doc.tamano_bytes) || 0) / 1024),
        );
        const fechaTexto = UI.escapeHtml(UI.formatDateTime(doc.fecha_subida));

        const botonEliminar = expedienteSoloLectura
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
          <div class="checklist-item">
            <div>
              <strong>${nombreSeguro}</strong><br />
              <span class="checklist-desc">
                ${tipoSeguro} • ${tamanoKb} KB • ${fechaTexto}
              </span>
            </div>
            <div class="doc-actions">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-doc-action="ver"
                data-doc-id="${docId}"
                data-doc-name="${nombreSeguro}"
              >
                Ver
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
    if (expedienteSoloLectura) return;

    const inputArchivo = document.getElementById("archivo_adjunto");
    const tipoDoc = document.getElementById("tipo_documento").value;

    if (!inputArchivo.files || inputArchivo.files.length === 0) {
      UI.showAlert(
        "alertaDetalle",
        "Seleccione un archivo PDF, JPG o PNG para adjuntar.",
        "error",
      );
      return;
    }

    const archivo = inputArchivo.files[0];

    if (archivo.size > MAX_FILE_SIZE_BYTES) {
      UI.showAlert(
        "alertaDetalle",
        "El archivo excede el tamaño máximo permitido de 5 MB.",
        "error",
      );
      return;
    }

    if (archivo.type && !TIPOS_MIME_VALIDOS.includes(archivo.type)) {
      UI.showAlert(
        "alertaDetalle",
        "Formato no permitido. Solo se aceptan archivos PDF, JPG y PNG.",
        "error",
      );
      return;
    }

    const formData = new FormData();
    formData.append("archivo", archivo);
    formData.append("tipo_documento", tipoDoc);

    UI.setButtonLoading(btnSubirDocumento, true, "Subiendo...");

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/documentos`,
        {
          method: "POST",
          body: formData,
        },
      );

      if (ok && data) {
        inputArchivo.value = "";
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
          "Error de red al subir el archivo.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnSubirDocumento, false);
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

    contenedorChecklist.innerHTML = lista
      .map((item) => {
        const reqId = Number(item.id) || 0;
        const cumplido = Number(item.cumplido) === 1;
        const codigo = UI.escapeHtml(item.codigo_requisito);
        const nombre = UI.escapeHtml(item.nombre_requisito);
        const descripcion = UI.escapeHtml(item.descripcion_requisito || "");
        const verificadoPor = item.verificado_por_nombre
          ? `<br /><span class="checklist-desc">Verificado por: ${UI.escapeHtml(item.verificado_por_nombre)}</span>`
          : "";

        return `
          <div class="checklist-item ${cumplido ? "cumplido" : ""}">
            <div>
              <label class="checklist-label">
                <input
                  type="checkbox"
                  data-requisito-id="${reqId}"
                  ${cumplido ? "checked" : ""}
                  ${expedienteSoloLectura ? "disabled" : ""}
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

    UI.applyStaggerReveal(
      contenedorChecklist.querySelectorAll(".checklist-item"),
      35,
    );
  }

  async function alternarRequisitoChecklist(requisitoId, cumplido, checkboxEl) {
    if (expedienteSoloLectura) {
      checkboxEl.checked = !cumplido;
      return;
    }

    checkboxEl.disabled = true;

    try {
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/checklist/${encodeURIComponent(requisitoId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ cumplido }),
        },
      );

      if (ok && data) {
        renderizarChecklist(data.checklist, data.progreso);
        UI.showToast(
          data.mensaje || "Requisito del checklist actualizado.",
          "success",
          2800,
        );
        cargarHistorial(false);
      } else {
        checkboxEl.checked = !cumplido;
        checkboxEl.disabled = false;
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "Error al actualizar requisito.",
          "error",
        );
      }
    } catch (error) {
      checkboxEl.checked = !cumplido;
      checkboxEl.disabled = false;
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error de comunicación al actualizar el checklist.",
          "error",
        );
      }
    }
  }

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

        const accionHtml = expedienteSoloLectura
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
      const { ok, data } = await UI.apiFetch(
        `/solicitudes/${encodeURIComponent(solicitudIdActual)}/observaciones`,
        {
          method: "POST",
          body: JSON.stringify({ tipo, comentario }),
        },
      );

      if (ok && data) {
        inputComentario.value = "";
        UI.showAlert(
          "alertaDetalle",
          "Observación registrada y trazabilidad actualizada.",
          "success",
        );
        await Promise.all([
          cargarExpedienteCompleto(false),
          cargarHistorial(false),
        ]);
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "Error al registrar observación.",
          "error",
        );
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error al registrar la observación.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnRegistrarObservacion, false);
    }
  }

  async function marcarObservacionResuelta(obsId, resuelta, buttonEl) {
    UI.setButtonLoading(buttonEl, true, "Actualizando...");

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
      } else {
        UI.showAlert(
          "alertaDetalle",
          (data && data.mensaje) || "No se pudo actualizar la observación.",
          "error",
        );
        UI.setButtonLoading(buttonEl, false);
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDetalle",
          "Error al actualizar la observación.",
          "error",
        );
        UI.setButtonLoading(buttonEl, false);
      }
    }
  }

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
      if (historial.length === 0) {
        contenedorHistorial.innerHTML = `<p class="empty-state" style="padding: 1rem">Sin registros en la bitácora.</p>`;
        return;
      }

      contenedorHistorial.innerHTML = historial
        .map((h) => {
          const accion = UI.escapeHtml(h.accion || "Evento");
          const usuarioNombre = UI.escapeHtml(h.usuario_nombre || "Sistema");
          const usuarioRol = UI.escapeHtml(h.usuario_rol || "sistema");
          const fecha = UI.escapeHtml(UI.formatDateTime(h.fecha_registro));
          const estadoAnt = UI.escapeHtml(h.estado_anterior || "Inicial");
          const estadoNuevo = UI.escapeHtml(h.estado_nuevo || "-");
          const detalle = UI.escapeHtml(h.detalle || "");

          const transicionHtml =
            h.estado_anterior || h.estado_nuevo
              ? `<div class="timeline-transition">
                   Transición: <strong>${estadoAnt}</strong> → <strong>${estadoNuevo}</strong>
                 </div>`
              : "";

          return `
            <article class="timeline-item">
              <div class="timeline-meta">
                <span><strong>${accion}</strong> • Por: ${usuarioNombre} (${usuarioRol})</span>
                <span>${fecha}</span>
              </div>
              ${transicionHtml}
              <p class="timeline-detail">${detalle}</p>
            </article>
          `;
        })
        .join("");

      UI.applyStaggerReveal(
        contenedorHistorial.querySelectorAll(".timeline-item"),
        45,
      );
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

document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;
  const ImpactMeter = window.MiAmbienteImpactMeter;
  const session = UI.requireAuth();
  if (!session) return;

  const usuario = session.usuario;
  const navNombre = document.getElementById("navNombreUsuario");
  const navRol = document.getElementById("navRolUsuario");
  if (navNombre) navNombre.textContent = usuario.nombre || "Usuario";
  if (navRol) navRol.textContent = usuario.rol || "solicitante";

  // Referencias del Wizard
  const formCrear = document.getElementById("formCrearSolicitud");
  const alertaCrear = document.getElementById("alertaCrear");
  const stepButtons = Array.from(
    document.querySelectorAll("[data-wizard-step]"),
  );
  const wizardPanes = Array.from(document.querySelectorAll("[data-pane]"));
  const btnPrev = document.getElementById("btnWizardPrev");
  const btnNext = document.getElementById("btnWizardNext");
  const btnGuardar = document.getElementById("btnGuardarSolicitud");
  const summaryGrid = document.getElementById("wizardSummaryGrid");

  // Referencias del Slider/Input sincronizado de Hectáreas
  const sliderHectareas = document.getElementById("extension_hectareas_slider");
  const inputHectareas = document.getElementById("extension_hectareas");

  // Referencias de verificación autoritativa (Paso 4)
  const cajaVerificacion = document.getElementById("cajaVerificacionServidor");
  const badgeCategoria = document.getElementById("simCategoriaBadge");
  const badgeEstadoServidor = document.getElementById("badgeEstadoServidor");
  const btnReverificar = document.getElementById("btnReverificarServidor");
  const barraProgreso = document.getElementById("simBarraProgreso");
  const textoPuntaje = document.getElementById("simPuntajeTexto");
  const textoJustificacion = document.getElementById("simJustificacionTexto");

  // Referencias del Live Impact Meter lateral
  const meterRefs = {
    cardEl: document.getElementById("liveImpactMeterCard"),
    arcEl: document.getElementById("meterGaugeArc"),
    scoreEl: document.getElementById("meterScoreValue"),
    categoryBadgeEl: document.getElementById("meterCategoryBadge"),
    summaryEl: document.getElementById("meterSummaryText"),
    criticalAlertEl: document.getElementById("meterCriticalAlert"),
    factorsListEl: document.getElementById("meterFactorsList"),
  };

  let pasoActual = 1;
  let maxPasoCompletado = 0;
  let ultimaFirmaVerificada = null;
  let ultimoDictamenLocal = null;

  const camposMatriz = [
    "afectacion_hidrica",
    "afectacion_forestal",
    "nivel_emisiones",
    "cercania_areas_protegidas",
    "riesgo_social",
    "manejo_residuos_peligrosos",
  ];

  // Sincronización bidireccional Slider <-> Input numérico de Hectáreas
  sliderHectareas.addEventListener("input", () => {
    inputHectareas.value = sliderHectareas.value;
    actualizarMedidorEnVivo();
  });

  inputHectareas.addEventListener("input", () => {
    const val = parseFloat(inputHectareas.value);
    if (Number.isFinite(val)) {
      sliderHectareas.value = String(Math.min(100, Math.max(0, val)));
    }
    actualizarMedidorEnVivo();
  });

  // Reactividad en vivo para los demás 6 factores
  camposMatriz.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", () => {
      actualizarMedidorEnVivo();
    });
  });

  // Navegación del Wizard
  btnPrev.addEventListener("click", () => {
    if (pasoActual > 1) {
      irAPaso(pasoActual - 1);
    }
  });

  btnNext.addEventListener("click", () => {
    if (validarPaso(pasoActual)) {
      maxPasoCompletado = Math.max(maxPasoCompletado, pasoActual);
      irAPaso(pasoActual + 1);
    }
  });

  stepButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const destino = Number(btn.dataset.wizardStep);
      if (!destino || destino === pasoActual) return;

      if (destino < pasoActual) {
        irAPaso(destino);
        return;
      }

      // Validar todos los pasos previos al destino
      for (let p = 1; p < destino; p += 1) {
        if (!validarPaso(p)) {
          irAPaso(p);
          return;
        }
        maxPasoCompletado = Math.max(maxPasoCompletado, p);
      }

      irAPaso(destino);
    });
  });

  // Evitar envío prematuro con tecla Enter en pasos 1..3 (salvo dentro de textarea)
  formCrear.addEventListener("keydown", (event) => {
    if (
      event.key === "Enter" &&
      pasoActual < 4 &&
      event.target &&
      event.target.tagName !== "TEXTAREA"
    ) {
      event.preventDefault();
      if (validarPaso(pasoActual)) {
        maxPasoCompletado = Math.max(maxPasoCompletado, pasoActual);
        irAPaso(pasoActual + 1);
      }
    }
  });

  btnReverificar.addEventListener("click", () => {
    ultimaFirmaVerificada = null;
    verificarConServidor();
  });

  formCrear.addEventListener("submit", guardarSolicitud);

  function obtenerDatosCuestionario() {
    const rawHectareas = parseFloat(inputHectareas.value);
    const extension_hectareas =
      Number.isFinite(rawHectareas) && rawHectareas >= 0 ? rawHectareas : 0;

    return {
      extension_hectareas,
      afectacion_hidrica: document.getElementById("afectacion_hidrica").value,
      afectacion_forestal: document.getElementById("afectacion_forestal").value,
      nivel_emisiones: document.getElementById("nivel_emisiones").value,
      cercania_areas_protegidas: document.getElementById(
        "cercania_areas_protegidas",
      ).value,
      riesgo_social: document.getElementById("riesgo_social").value,
      manejo_residuos_peligrosos: document.getElementById(
        "manejo_residuos_peligrosos",
      ).checked,
    };
  }

  function actualizarMedidorEnVivo() {
    const cuestionario = obtenerDatosCuestionario();
    ultimoDictamenLocal = ImpactMeter.calcularDictamenLocal(cuestionario);
    ImpactMeter.renderMeter(meterRefs, ultimoDictamenLocal);

    // Si el usuario modificó algo después de verificar en servidor, invalidar firma
    const firmaActual = JSON.stringify(cuestionario);
    if (ultimaFirmaVerificada && firmaActual !== ultimaFirmaVerificada) {
      ultimaFirmaVerificada = null;
      if (badgeEstadoServidor) {
        badgeEstadoServidor.textContent = "Pendiente de re-verificación";
        badgeEstadoServidor.className = "badge estado-Con-Observaciones";
      }
    }

    if (pasoActual === 4) {
      renderizarResumenPaso4();
      pintarDictamenPaso4(ultimoDictamenLocal);
    }
  }

  function validarPaso(paso) {
    alertaCrear.style.display = "none";

    if (paso === 1) {
      const inputNombre = document.getElementById("nombre_proyecto");
      const inputUbicacion = document.getElementById("ubicacion");
      const inputDescripcion = document.getElementById("descripcion");

      if (!inputNombre.value.trim()) {
        UI.showAlert(
          alertaCrear,
          "Ingrese el nombre del proyecto para continuar al Paso 2.",
          "error",
        );
        inputNombre.focus();
        return false;
      }

      if (!inputUbicacion.value.trim()) {
        UI.showAlert(
          alertaCrear,
          "Ingrese la ubicación geográfica del proyecto (Provincia, Distrito, Corregimiento).",
          "error",
        );
        inputUbicacion.focus();
        return false;
      }

      if (!inputDescripcion.value.trim()) {
        UI.showAlert(
          alertaCrear,
          "Describa brevemente el alcance técnico del proyecto antes de continuar.",
          "error",
        );
        inputDescripcion.focus();
        return false;
      }
    }

    if (paso === 2) {
      const hectareasVal = parseFloat(inputHectareas.value);
      if (!Number.isFinite(hectareasVal) || hectareasVal < 0) {
        UI.showAlert(
          alertaCrear,
          "Ingrese un área de intervención válida en hectáreas (mayor o igual a 0).",
          "error",
        );
        inputHectareas.focus();
        return false;
      }
    }

    return true;
  }

  function irAPaso(nuevoPaso) {
    pasoActual = Math.max(1, Math.min(4, nuevoPaso));

    wizardPanes.forEach((pane) => {
      const num = Number(pane.dataset.pane);
      pane.classList.toggle("is-active", num === pasoActual);
    });

    stepButtons.forEach((btn) => {
      const num = Number(btn.dataset.wizardStep);
      const esActivo = num === pasoActual;
      const esCompletado = num < pasoActual || num <= maxPasoCompletado;

      btn.classList.toggle("is-active", esActivo);
      btn.classList.toggle("is-completed", !esActivo && esCompletado);

      if (esActivo) {
        btn.setAttribute("aria-current", "step");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    btnPrev.style.display = pasoActual > 1 ? "inline-flex" : "none";
    btnNext.style.display = pasoActual < 4 ? "inline-flex" : "none";
    btnGuardar.style.display = pasoActual === 4 ? "inline-flex" : "none";

    if (pasoActual === 4) {
      renderizarResumenPaso4();
      pintarDictamenPaso4(ultimoDictamenLocal);
      verificarConServidor();
    }

    if (window.scrollY > 140) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function renderizarResumenPaso4() {
    const nombre = UI.escapeHtml(
      document.getElementById("nombre_proyecto").value.trim(),
    );
    const sector = UI.escapeHtml(document.getElementById("sector").value);
    const ubicacion = UI.escapeHtml(
      document.getElementById("ubicacion").value.trim(),
    );
    const permiso = UI.escapeHtml(
      document.getElementById("tipo_permiso").value,
    );
    const descripcion = UI.escapeHtml(
      document.getElementById("descripcion").value.trim(),
    );
    const cuestionario = obtenerDatosCuestionario();

    summaryGrid.innerHTML = `
      <div class="summary-tile">
        <small>Proyecto</small>
        <strong>${nombre || "Sin especificar"}</strong>
      </div>
      <div class="summary-tile">
        <small>Sector Productivo</small>
        <strong>${sector}</strong>
      </div>
      <div class="summary-tile">
        <small>Ubicación Geográfica</small>
        <strong>${ubicacion || "Sin especificar"}</strong>
      </div>
      <div class="summary-tile">
        <small>Tipo de Trámite</small>
        <strong>${permiso}</strong>
      </div>
      <div class="summary-tile">
        <small>Área y Residuos Peligrosos</small>
        <strong>${cuestionario.extension_hectareas} ha • ${cuestionario.manejo_residuos_peligrosos ? "Con residuos peligrosos" : "Sin residuos peligrosos"}</strong>
      </div>
      <div class="summary-tile">
        <small>Descripción Técnica</small>
        <strong>${descripcion.length > 120 ? `${descripcion.slice(0, 120)}…` : descripcion || "Sin descripción"}</strong>
      </div>
    `;
  }

  function pintarDictamenPaso4(dictamen) {
    if (!dictamen) return;
    const cat = String(dictamen.categoria_resultante || "Pendiente");
    const puntaje = Number(dictamen.puntaje_total) || 0;
    const pctBarra = Math.max(4, Math.min(100, Math.round(puntaje)));

    badgeCategoria.textContent = cat;
    badgeCategoria.className = UI.getCategoriaBadgeClass(cat);
    textoPuntaje.textContent = `Puntaje de Impacto: ${puntaje} pts`;
    textoJustificacion.textContent = dictamen.justificacion_tecnica || "";

    if (cat.includes("III")) {
      cajaVerificacion.style.borderLeftColor = "var(--danger)";
      barraProgreso.style.background = "var(--danger)";
    } else if (cat.includes("II")) {
      cajaVerificacion.style.borderLeftColor = "var(--warning)";
      barraProgreso.style.background = "var(--warning)";
    } else {
      cajaVerificacion.style.borderLeftColor = "var(--success)";
      barraProgreso.style.background =
        "linear-gradient(90deg, var(--primary-light), var(--accent))";
    }

    requestAnimationFrame(() => {
      barraProgreso.style.width = `${pctBarra}%`;
    });
  }

  async function verificarConServidor() {
    const cuestionario = obtenerDatosCuestionario();
    const firma = JSON.stringify(cuestionario);
    if (firma === ultimaFirmaVerificada) return;

    badgeEstadoServidor.textContent = "Verificando con API...";
    badgeEstadoServidor.className = "badge estado-Enviada";
    UI.setButtonLoading(btnReverificar, true, "Validando...");

    try {
      const { ok, data } = await UI.apiFetch("/clasificacion/simular", {
        method: "POST",
        body: JSON.stringify(cuestionario),
      });

      if (ok && data && data.simulacion) {
        ultimaFirmaVerificada = firma;
        pintarDictamenPaso4(data.simulacion);
        badgeEstadoServidor.textContent = "Verificado por Servidor MiAmbiente";
        badgeEstadoServidor.className = "badge estado-Aprobada";
      } else {
        badgeEstadoServidor.textContent = "Estimación local activa";
        badgeEstadoServidor.className = "badge estado-Con-Observaciones";
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        badgeEstadoServidor.textContent = "Estimación local (sin conexión)";
        badgeEstadoServidor.className = "badge estado-Con-Observaciones";
      }
    } finally {
      UI.setButtonLoading(btnReverificar, false);
    }
  }

  async function guardarSolicitud(e) {
    e.preventDefault();
    alertaCrear.style.display = "none";

    if (!validarPaso(1)) {
      irAPaso(1);
      return;
    }

    if (!validarPaso(2)) {
      irAPaso(2);
      return;
    }

    const payload = {
      nombre_proyecto: document.getElementById("nombre_proyecto").value.trim(),
      sector: document.getElementById("sector").value,
      ubicacion: document.getElementById("ubicacion").value.trim(),
      tipo_permiso: document.getElementById("tipo_permiso").value,
      descripcion: document.getElementById("descripcion").value.trim(),
      cuestionario_ambiental: obtenerDatosCuestionario(),
    };

    UI.setButtonLoading(btnGuardar, true, "Registrando expediente...");

    try {
      const { ok, data } = await UI.apiFetch("/solicitudes", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!ok || !data || !data.solicitud) {
        UI.showAlert(
          alertaCrear,
          (data && data.mensaje) || "Error al registrar la solicitud.",
          "error",
        );
        UI.setButtonLoading(btnGuardar, false);
        return;
      }

      const solicitudId = data.solicitud.id;
      const categoria = data.solicitud.categoria_ambiental || "Pendiente";

      UI.showAlert(
        alertaCrear,
        `Solicitud #${solicitudId} creada con éxito (${categoria}). Redirigiendo al expediente...`,
        "success",
        3000,
      );

      setTimeout(() => {
        window.location.href = `editar-solicitud.html?id=${encodeURIComponent(solicitudId)}`;
      }, 900);
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          alertaCrear,
          "Error de conexión con el servidor al registrar la solicitud.",
          "error",
        );
        UI.setButtonLoading(btnGuardar, false);
      }
    }
  }

  // Inicialización inmediata del Live Impact Meter con valores por defecto
  actualizarMedidorEnVivo();
});

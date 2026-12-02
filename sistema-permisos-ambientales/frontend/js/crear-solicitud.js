document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;
  const session = UI.requireAuth();
  if (!session) return;

  const usuario = session.usuario;
  const navNombre = document.getElementById("navNombreUsuario");
  const navRol = document.getElementById("navRolUsuario");
  if (navNombre) navNombre.textContent = usuario.nombre || "Usuario";
  if (navRol) navRol.textContent = usuario.rol || "solicitante";

  const formCrear = document.getElementById("formCrearSolicitud");
  const alertaCrear = document.getElementById("alertaCrear");
  const btnSimular = document.getElementById("btnSimularClasificacion");
  const btnGuardar = document.getElementById("btnGuardarSolicitud");
  const cajaResultado = document.getElementById("cajaResultadoSimulacion");
  const badgeCategoria = document.getElementById("simCategoriaBadge");
  const textoPuntaje = document.getElementById("simPuntajeTexto");
  const barraProgreso = document.getElementById("simBarraProgreso");
  const textoJustificacion = document.getElementById("simJustificacionTexto");
  const avisoDesactualizado = document.getElementById(
    "simEstadoDesactualizado",
  );

  const camposMatriz = [
    "extension_hectareas",
    "afectacion_hidrica",
    "afectacion_forestal",
    "nivel_emisiones",
    "cercania_areas_protegidas",
    "riesgo_social",
    "manejo_residuos_peligrosos",
  ];

  let simulacionActiva = false;

  camposMatriz.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const evento =
      el.tagName === "INPUT" && el.type === "number" ? "input" : "change";
    el.addEventListener(evento, () => {
      if (simulacionActiva && avisoDesactualizado) {
        avisoDesactualizado.style.display = "block";
      }
    });
  });

  btnSimular.addEventListener("click", simularClasificacion);
  formCrear.addEventListener("submit", guardarSolicitud);

  function obtenerDatosCuestionario() {
    const rawHectareas = parseFloat(
      document.getElementById("extension_hectareas").value,
    );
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

  function aplicarEstiloCategoria(categoria, puntaje) {
    const texto = String(categoria || "");
    const porcentajeBarra = Math.max(
      4,
      Math.min(100, Math.round(Number(puntaje) || 0)),
    );

    badgeCategoria.textContent = texto || "Pendiente";
    badgeCategoria.className = UI.getCategoriaBadgeClass(texto);

    if (texto.includes("III")) {
      cajaResultado.style.borderLeftColor = "var(--danger)";
      barraProgreso.style.background = "var(--danger)";
    } else if (texto.includes("II")) {
      cajaResultado.style.borderLeftColor = "var(--warning)";
      barraProgreso.style.background = "var(--warning)";
    } else {
      cajaResultado.style.borderLeftColor = "var(--success)";
      barraProgreso.style.background =
        "linear-gradient(90deg, var(--primary-light), var(--accent))";
    }

    requestAnimationFrame(() => {
      barraProgreso.style.width = `${porcentajeBarra}%`;
    });
  }

  async function simularClasificacion() {
    const cuestionario = obtenerDatosCuestionario();
    UI.setButtonLoading(btnSimular, true, "Calculando...");

    try {
      const { ok, data } = await UI.apiFetch("/clasificacion/simular", {
        method: "POST",
        body: JSON.stringify(cuestionario),
      });

      if (!ok || !data || !data.simulacion) {
        UI.showAlert(
          alertaCrear,
          (data && data.mensaje) ||
            "No se pudo calcular la simulación ambiental.",
          "error",
        );
        return;
      }

      const sim = data.simulacion;
      const puntaje = Number(sim.puntaje_total) || 0;

      textoPuntaje.textContent = `Puntaje de Impacto: ${puntaje} pts`;
      textoJustificacion.textContent = sim.justificacion_tecnica || "";

      if (avisoDesactualizado) {
        avisoDesactualizado.style.display = "none";
      }

      cajaResultado.style.display = "block";
      aplicarEstiloCategoria(sim.categoria_resultante, puntaje);
      simulacionActiva = true;

      UI.showToast(
        `Simulación lista: ${sim.categoria_resultante} (${puntaje} pts).`,
        "info",
        3500,
      );
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          alertaCrear,
          "Error de conexión al simular la clasificación ambiental.",
          "error",
        );
      }
    } finally {
      UI.setButtonLoading(btnSimular, false);
    }
  }

  async function guardarSolicitud(e) {
    e.preventDefault();
    alertaCrear.style.display = "none";

    const inputNombre = document.getElementById("nombre_proyecto");
    const inputUbicacion = document.getElementById("ubicacion");
    const inputDescripcion = document.getElementById("descripcion");
    const inputHectareas = document.getElementById("extension_hectareas");

    const nombre_proyecto = inputNombre.value.trim();
    const sector = document.getElementById("sector").value;
    const ubicacion = inputUbicacion.value.trim();
    const tipo_permiso = document.getElementById("tipo_permiso").value;
    const descripcion = inputDescripcion.value.trim();
    const hectareasVal = parseFloat(inputHectareas.value);

    if (!nombre_proyecto || !ubicacion || !descripcion) {
      UI.showAlert(
        alertaCrear,
        "Complete todos los campos obligatorios del proyecto antes de continuar.",
        "error",
      );
      if (!nombre_proyecto) inputNombre.focus();
      else if (!ubicacion) inputUbicacion.focus();
      else inputDescripcion.focus();
      return;
    }

    if (!Number.isFinite(hectareasVal) || hectareasVal < 0) {
      UI.showAlert(
        alertaCrear,
        "Ingrese un área de intervención válida en hectáreas (mayor o igual a 0).",
        "error",
      );
      inputHectareas.focus();
      return;
    }

    const payload = {
      nombre_proyecto,
      sector,
      ubicacion,
      tipo_permiso,
      descripcion,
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
});

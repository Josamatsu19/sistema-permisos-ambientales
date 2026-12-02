document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;
  const session = UI.requireAuth();
  if (!session) return;

  const usuario = session.usuario;
  let modoPendientesActivo = false;

  const navNombre = document.getElementById("navNombreUsuario");
  const navRol = document.getElementById("navRolUsuario");
  const btnVerPendientes = document.getElementById("btnVerPendientes");
  const seccionAdminUsuarios = document.getElementById("seccionAdminUsuarios");
  const filtroEstado = document.getElementById("filtroEstado");
  const filtroCategoria = document.getElementById("filtroCategoria");
  const btnAplicarFiltros = document.getElementById("btnAplicarFiltros");
  const btnLimpiarFiltros = document.getElementById("btnLimpiarFiltros");
  const btnCerrarSesion = document.getElementById("btnCerrarSesion");
  const badgeVistaActiva = document.getElementById("badgeVistaActiva");
  const tablaSolicitudes = document.getElementById("tablaSolicitudes");
  const tablaUsuariosAdmin = document.getElementById("tablaUsuariosAdmin");

  navNombre.textContent = usuario.nombre || "Usuario";
  navRol.textContent = usuario.rol || "solicitante";

  if (usuario.rol === "evaluador" || usuario.rol === "admin") {
    btnVerPendientes.style.display = "inline-flex";
  }

  if (usuario.rol === "admin") {
    seccionAdminUsuarios.style.display = "block";
    cargarUsuariosAdmin();
  }

  btnCerrarSesion.addEventListener("click", () => {
    UI.clearSession();
    window.location.href = "login.html";
  });

  btnAplicarFiltros.addEventListener("click", () => {
    actualizarEstadoVistaPendientes(false);
    cargarSolicitudes();
  });

  btnLimpiarFiltros.addEventListener("click", () => {
    filtroEstado.value = "";
    filtroCategoria.value = "";
    actualizarEstadoVistaPendientes(false);
    cargarSolicitudes();
  });

  btnVerPendientes.addEventListener("click", () => {
    if (modoPendientesActivo) {
      actualizarEstadoVistaPendientes(false);
      cargarSolicitudes();
    } else {
      filtroEstado.value = "";
      filtroCategoria.value = "";
      actualizarEstadoVistaPendientes(true);
      cargarPendientesRevision();
    }
  });

  // Delegación de eventos para actualizar roles de usuario sin handlers inline
  tablaUsuariosAdmin.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action='guardar-rol']");
    if (!button) return;
    const usuarioId = Number(button.dataset.userId);
    if (!usuarioId) return;
    cambiarRolUsuario(usuarioId, button);
  });

  function actualizarEstadoVistaPendientes(activo) {
    modoPendientesActivo = Boolean(activo);
    btnVerPendientes.setAttribute("aria-pressed", String(modoPendientesActivo));

    if (modoPendientesActivo) {
      btnVerPendientes.textContent = "Ver Todas las Solicitudes";
      btnVerPendientes.classList.remove("btn-warning");
      btnVerPendientes.classList.add("btn-secondary");
      badgeVistaActiva.textContent = "Bandeja Pendientes (HU-13)";
      badgeVistaActiva.className = "badge estado-En-Revision";
    } else {
      btnVerPendientes.textContent = "Ver Pendientes de Revisión (HU-13)";
      btnVerPendientes.classList.remove("btn-secondary");
      btnVerPendientes.classList.add("btn-warning");
      badgeVistaActiva.textContent =
        filtroEstado.value || filtroCategoria.value
          ? "Vista Filtrada"
          : "Vista General";
      badgeVistaActiva.className = "badge estado-Enviada";
    }
  }

  function calcularPorcentaje(parte, total) {
    if (!total || total <= 0) return 0;
    return Math.round((parte / total) * 100);
  }

  function actualizarKPIs(solicitudes) {
    const lista = Array.isArray(solicitudes) ? solicitudes : [];
    const total = lista.length;

    const pendientes = lista.filter((s) =>
      ["Enviada", "En Revisión"].includes(s.estado),
    ).length;
    const conObservaciones = lista.filter(
      (s) => s.estado === "Con Observaciones",
    ).length;
    const aprobadas = lista.filter((s) => s.estado === "Aprobada").length;

    const sumaChecklist = lista.reduce(
      (acc, s) => acc + (Number(s.porcentaje_checklist) || 0),
      0,
    );
    const promedioChecklist = total > 0 ? Math.round(sumaChecklist / total) : 0;

    UI.updateKpiRing({
      valueId: "kpiTotal",
      ringId: "kpiRingTotal",
      percentId: "kpiPctTotal",
      value: total,
      percentage: promedioChecklist,
    });

    UI.updateKpiRing({
      valueId: "kpiPendientes",
      ringId: "kpiRingPendientes",
      percentId: "kpiPctPendientes",
      value: pendientes,
      percentage: calcularPorcentaje(pendientes, total),
    });

    UI.updateKpiRing({
      valueId: "kpiObservaciones",
      ringId: "kpiRingObservaciones",
      percentId: "kpiPctObservaciones",
      value: conObservaciones,
      percentage: calcularPorcentaje(conObservaciones, total),
    });

    UI.updateKpiRing({
      valueId: "kpiAprobadas",
      ringId: "kpiRingAprobadas",
      percentId: "kpiPctAprobadas",
      value: aprobadas,
      percentage: calcularPorcentaje(aprobadas, total),
    });

    const captionTotal = document.getElementById("kpiCaptionTotal");
    if (captionTotal) {
      captionTotal.textContent =
        total > 0
          ? `Checklist prom.: ${promedioChecklist}%`
          : "Sin expedientes activos";
    }
  }

  function renderizarTablaSolicitudes(solicitudes) {
    const lista = Array.isArray(solicitudes) ? solicitudes : [];

    if (lista.length === 0) {
      tablaSolicitudes.innerHTML = `
        <tr>
          <td colspan="8" class="empty-state">
            No se encontraron solicitudes ambientales registradas con los filtros actuales.
          </td>
        </tr>
      `;
      return;
    }

    tablaSolicitudes.innerHTML = lista
      .map((s) => {
        const idSeguro = Number(s.id) || 0;
        const porcentaje = Math.max(
          0,
          Math.min(100, Number(s.porcentaje_checklist) || 0),
        );
        const puntajeTexto =
          s.puntaje_impacto !== null && typeof s.puntaje_impacto !== "undefined"
            ? ` (${Number(s.puntaje_impacto)} pts)`
            : "";

        const totalDocs = Number(s.total_documentos) || 0;
        const totalObs =
          Number(s.total_observaciones ?? s.observaciones_abiertas) || 0;
        const obsAbiertas =
          typeof s.observaciones_abiertas !== "undefined" &&
          Number(s.observaciones_abiertas) > 0
            ? ` (${Number(s.observaciones_abiertas)} abiertas)`
            : "";

        const nombreProyecto = UI.escapeHtml(s.nombre_proyecto);
        const sector = UI.escapeHtml(s.sector);
        const ubicacion = UI.escapeHtml(s.ubicacion);
        const solicitanteNombre = UI.escapeHtml(
          s.solicitante_nombre || "Usuario",
        );
        const solicitanteEmail = UI.escapeHtml(s.solicitante_email || "");
        const estadoTexto = UI.escapeHtml(s.estado || "Enviada");
        const categoriaTexto = UI.escapeHtml(
          s.categoria_ambiental || "Pendiente",
        );

        return `
          <tr>
            <td><strong>#${idSeguro}</strong></td>
            <td>
              <strong>${nombreProyecto}</strong><br />
              <span class="table-subtext">${sector} • ${ubicacion}</span>
            </td>
            <td>
              ${solicitanteNombre}<br />
              <span class="table-subtext">${solicitanteEmail}</span>
            </td>
            <td>
              <span class="${UI.getEstadoBadgeClass(s.estado)}">${estadoTexto}</span>
            </td>
            <td>
              <span class="${UI.getCategoriaBadgeClass(s.categoria_ambiental)}">
                ${categoriaTexto}${puntajeTexto}
              </span>
            </td>
            <td style="min-width: 145px">
              <small><strong>${porcentaje}%</strong> completado</small>
              <div class="progress-wrap">
                <div class="progress-bar" style="width: ${porcentaje}%"></div>
              </div>
            </td>
            <td>
              <span>${totalDocs} docs</span><br />
              <span class="table-subtext">${totalObs} obs${obsAbiertas}</span>
            </td>
            <td>
              <a
                href="editar-solicitud.html?id=${encodeURIComponent(idSeguro)}"
                class="btn btn-primary btn-sm"
              >
                Gestionar
              </a>
            </td>
          </tr>
        `;
      })
      .join("");

    UI.applyStaggerReveal(tablaSolicitudes.querySelectorAll("tr"), 38);
  }

  async function cargarSolicitudes() {
    const estado = filtroEstado.value;
    const categoria = filtroCategoria.value;

    const params = new URLSearchParams();
    if (estado) params.append("estado", estado);
    if (categoria) params.append("categoria_ambiental", categoria);

    const query = params.toString();
    const endpoint = query ? `/solicitudes?${query}` : "/solicitudes";

    UI.setKpiCardsLoading(true);
    UI.renderTableSkeleton(tablaSolicitudes, 5, 8);

    try {
      const { ok, data } = await UI.apiFetch(endpoint, { method: "GET" });

      if (!ok || !data) {
        UI.showAlert(
          "alertaDashboard",
          (data && data.mensaje) || "Error al cargar solicitudes ambientales.",
          "error",
        );
        renderizarTablaSolicitudes([]);
        actualizarKPIs([]);
        return;
      }

      const lista = data.solicitudes || [];
      renderizarTablaSolicitudes(lista);
      actualizarKPIs(lista);
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDashboard",
          "Error de comunicación con el servidor al cargar los expedientes.",
          "error",
        );
        renderizarTablaSolicitudes([]);
        actualizarKPIs([]);
      }
    } finally {
      UI.setKpiCardsLoading(false);
    }
  }

  async function cargarPendientesRevision() {
    UI.setKpiCardsLoading(true);
    UI.renderTableSkeleton(tablaSolicitudes, 4, 8);

    try {
      const { ok, data } = await UI.apiFetch(
        "/solicitudes/pendientes/revision",
        { method: "GET" },
      );

      if (!ok || !data) {
        UI.showAlert(
          "alertaDashboard",
          (data && data.mensaje) ||
            "No se pudieron consultar las solicitudes pendientes.",
          "error",
        );
        actualizarEstadoVistaPendientes(false);
        return;
      }

      const lista = data.solicitudes || [];
      renderizarTablaSolicitudes(lista);
      actualizarKPIs(lista);
      UI.showToast(
        `Mostrando ${data.total ?? lista.length} solicitudes pendientes de revisión técnica (HU-13).`,
        "info",
        3800,
      );
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDashboard",
          "Error al consultar pendientes de revisión.",
          "error",
        );
      }
    } finally {
      UI.setKpiCardsLoading(false);
    }
  }

  async function cargarUsuariosAdmin() {
    UI.renderTableSkeleton(tablaUsuariosAdmin, 3, 5);

    try {
      const { ok, data } = await UI.apiFetch("/auth/usuarios", {
        method: "GET",
      });

      if (!ok || !data || !Array.isArray(data.usuarios)) {
        tablaUsuariosAdmin.innerHTML = `
          <tr>
            <td colspan="5" class="empty-state">
              No se pudo cargar la lista de usuarios.
            </td>
          </tr>
        `;
        return;
      }

      tablaUsuariosAdmin.innerHTML = data.usuarios
        .map((u) => {
          const userId = Number(u.id) || 0;
          const nombre = UI.escapeHtml(u.nombre);
          const email = UI.escapeHtml(u.email);
          const rolActual = UI.escapeHtml(u.rol);

          return `
            <tr>
              <td>#${userId}</td>
              <td><strong>${nombre}</strong></td>
              <td>${email}</td>
              <td><span class="badge estado-Enviada">${rolActual}</span></td>
              <td>
                <div class="toolbar-actions">
                  <select
                    id="selectRol_${userId}"
                    class="form-control"
                    style="max-width: 165px; padding: 0.38rem 0.65rem"
                    aria-label="Seleccionar rol para ${nombre}"
                  >
                    <option value="solicitante" ${u.rol === "solicitante" ? "selected" : ""}>solicitante</option>
                    <option value="evaluador" ${u.rol === "evaluador" ? "selected" : ""}>evaluador</option>
                    <option value="admin" ${u.rol === "admin" ? "selected" : ""}>admin</option>
                  </select>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    data-action="guardar-rol"
                    data-user-id="${userId}"
                  >
                    Guardar
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join("");

      UI.applyStaggerReveal(tablaUsuariosAdmin.querySelectorAll("tr"), 35);
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        console.error("Error cargando usuarios:", error);
      }
    }
  }

  async function cambiarRolUsuario(usuarioId, buttonEl) {
    const selectEl = document.getElementById(`selectRol_${usuarioId}`);
    if (!selectEl) return;
    const nuevoRol = selectEl.value;

    UI.setButtonLoading(buttonEl, true, "Guardando...");

    try {
      const { ok, data } = await UI.apiFetch(
        `/auth/usuarios/${usuarioId}/rol`,
        {
          method: "PUT",
          body: JSON.stringify({ rol: nuevoRol }),
        },
      );

      if (ok && data) {
        UI.showAlert("alertaDashboard", data.mensaje, "success");
        await cargarUsuariosAdmin();
      } else {
        UI.showAlert(
          "alertaDashboard",
          (data && data.mensaje) || "No se pudo actualizar el rol.",
          "error",
        );
        UI.setButtonLoading(buttonEl, false);
      }
    } catch (error) {
      if (!String(error.message || "").includes("Sesión expirada")) {
        UI.showAlert(
          "alertaDashboard",
          "Error de conexión al cambiar el rol del usuario.",
          "error",
        );
        UI.setButtonLoading(buttonEl, false);
      }
    }
  }

  cargarSolicitudes();
});

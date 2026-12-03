/**
 * Sprint 10 (Track 3) - Cliente Desacoplado de Dictamen Ambiental PDF y Verificación QR
 * Espacio de nombres global: window.MiAmbienteDictamenPDF
 * Permite descargar o previsualizar dictámenes PDF autenticados vía JWT (Blob),
 * extraer el folio criptográfico emitido por el servidor y copiar/abrir enlaces
 * de verificación QR sin acoplarse a una vista HTML específica.
 */
(function (global) {
  "use strict";

  const API_BASE = "/api/dictamenes";
  const VERIFY_PAGE_PATH = "/verificar-dictamen.html";
  const FOLIO_REGEX = /^MIA-\d{4}-\d{5}-[A-F0-9]{8}-[A-F0-9]{8}$/i;

  // Caché en memoria por expediente para reutilizar el último folio emitido en la sesión
  const folioCache = new Map();
  let redirigiendoPor401 = false;

  /* =========================================================================
   * 1. UTILIDADES DEFENSIVAS E INTEGRACIÓN CON MiAmbienteUI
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

  function notificar(mensaje, tipo = "info", duracion = 3800) {
    const UI = getUI();
    if (UI && typeof UI.showToast === "function") {
      UI.showToast(mensaje, tipo, duracion);
    }
  }

  function setButtonLoadingSafe(buttonEl, isLoading, loadingText) {
    if (!buttonEl) return;
    const UI = getUI();
    if (UI && typeof UI.setButtonLoading === "function") {
      UI.setButtonLoading(buttonEl, isLoading, loadingText);
      return;
    }

    if (isLoading) {
      if (!buttonEl.dataset.originalLabel) {
        buttonEl.dataset.originalLabel = buttonEl.textContent || "";
      }
      buttonEl.disabled = true;
      if (loadingText) buttonEl.textContent = loadingText;
    } else {
      buttonEl.disabled = false;
      if (typeof buttonEl.dataset.originalLabel === "string") {
        buttonEl.textContent = buttonEl.dataset.originalLabel;
        delete buttonEl.dataset.originalLabel;
      }
    }
  }

  function obtenerTokenJwt() {
    try {
      return global.localStorage.getItem("token") || "";
    } catch (err) {
      return "";
    }
  }

  function manejarSesionExpirada() {
    if (redirigiendoPor401) return;
    redirigiendoPor401 = true;

    const UI = getUI();
    if (UI && typeof UI.clearSession === "function") {
      UI.clearSession();
    } else {
      try {
        global.localStorage.removeItem("token");
        global.localStorage.removeItem("usuario");
      } catch (err) {
        // Ignorar errores de almacenamiento
      }
    }

    const rutaActual = String(global.location.pathname || "").toLowerCase();
    if (!rutaActual.endsWith("/login.html") && rutaActual !== "/login.html") {
      global.location.href = "login.html?expired=1";
    }
  }

  function normalizarSolicitudId(solicitudId) {
    const raw = String(solicitudId ?? "").trim();
    if (!/^\d+$/.test(raw)) return null;
    const num = Number(raw);
    if (!Number.isSafeInteger(num) || num <= 0) return null;
    return num;
  }

  function normalizarFolio(folio) {
    const limpio = String(folio || "")
      .trim()
      .toUpperCase();
    return FOLIO_REGEX.test(limpio) ? limpio : "";
  }

  function extraerNombreArchivo(contentDisposition, solicitudId, folio) {
    const fallback = folio
      ? `Dictamen_MiAmbiente_Exp_${solicitudId}_${folio}.pdf`
      : `Dictamen_MiAmbiente_Exp_${solicitudId}.pdf`;

    if (!contentDisposition) return fallback;

    const matchUtf8 = contentDisposition.match(
      /filename\*=UTF-8''([^;\r\n]+)/i,
    );
    if (matchUtf8 && matchUtf8[1]) {
      try {
        return decodeURIComponent(matchUtf8[1]).replace(/["/\\<>:|?*]/g, "_");
      } catch (err) {
        // Continuar con regex estándar
      }
    }

    const matchStd = contentDisposition.match(/filename="?([^";\r\n]+)"?/i);
    if (matchStd && matchStd[1]) {
      return matchStd[1].trim().replace(/["/\\<>:|?*]/g, "_");
    }

    return fallback;
  }

  /* =========================================================================
   * 2. CONSTRUCCIÓN DE URLS Y CACHÉ DE FOLIOS
   * ========================================================================= */
  function obtenerUltimoFolio(solicitudId) {
    const id = normalizarSolicitudId(solicitudId);
    if (!id) return null;
    return folioCache.get(id) || null;
  }

  function construirUrlVerificacion(solicitudId, folio, verifyPath) {
    const origin =
      global.location &&
      global.location.origin &&
      global.location.origin !== "null"
        ? global.location.origin
        : "";

    if (
      typeof verifyPath === "string" &&
      verifyPath.startsWith(VERIFY_PAGE_PATH)
    ) {
      return `${origin}${verifyPath}`;
    }

    const id = normalizarSolicitudId(solicitudId);
    const params = new URLSearchParams();
    if (id) params.set("id", String(id));

    const folioValido = normalizarFolio(folio);
    if (folioValido) params.set("folio", folioValido);

    const query = params.toString();
    return `${origin}${VERIFY_PAGE_PATH}${query ? `?${query}` : ""}`;
  }

  function resolverDatosVerificacion(solicitudId, folio) {
    const id = normalizarSolicitudId(solicitudId);
    const cached = id ? folioCache.get(id) : null;
    const folioEfectivo =
      normalizarFolio(folio) || (cached ? cached.folio : "");
    const verifyPath =
      !folio && cached && cached.verifyPath ? cached.verifyPath : null;

    return {
      solicitudId: id,
      folio: folioEfectivo,
      verifyUrl: construirUrlVerificacion(id, folioEfectivo, verifyPath),
    };
  }

  /* =========================================================================
   * 3. DESCARGA / PREVISUALIZACIÓN AUTENTICADA DE PDF (JWT -> BLOB)
   * ========================================================================= */
  async function obtenerDictamenPdfBlob(solicitudId, options = {}) {
    const id = normalizarSolicitudId(solicitudId);
    if (!id) {
      throw new Error("ID de expediente inválido para emitir el dictamen PDF.");
    }

    const token = obtenerTokenJwt();
    if (!token) {
      manejarSesionExpirada();
      throw new Error("Sesión expirada. Inicie sesión nuevamente.");
    }

    const modo =
      String(options.modo || "descargar").toLowerCase() === "ver"
        ? "ver"
        : "descargar";
    const endpoint = `${API_BASE}/${encodeURIComponent(id)}/pdf?modo=${encodeURIComponent(modo)}`;

    const response = await global.fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/pdf, application/json",
      },
      cache: "no-store",
    });

    if (response.status === 401) {
      manejarSesionExpirada();
      throw new Error("Sesión expirada. Inicie sesión nuevamente.");
    }

    if (!response.ok) {
      let mensajeError = `No se pudo generar el dictamen PDF (HTTP ${response.status}).`;
      try {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = await response.json();
          if (data && data.mensaje) {
            mensajeError = data.mensaje;
          }
        }
      } catch (err) {
        // Mantener mensaje por defecto
      }
      throw new Error(mensajeError);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/pdf")) {
      throw new Error(
        "La respuesta del servidor no corresponde a un documento PDF válido.",
      );
    }

    const folio = normalizarFolio(response.headers.get("X-Dictamen-Folio"));
    const verifyPath = response.headers.get("X-Dictamen-Verify-Path") || "";
    const verifyUrl = construirUrlVerificacion(id, folio, verifyPath);
    const fileName = extraerNombreArchivo(
      response.headers.get("Content-Disposition"),
      id,
      folio,
    );

    const blob = await response.blob();
    const objectUrl = global.URL.createObjectURL(blob);

    if (folio) {
      folioCache.set(id, {
        solicitudId: id,
        folio,
        verifyPath,
        verifyUrl,
        fileName,
        generadoEn: new Date().toISOString(),
      });
    }

    return {
      ok: true,
      solicitudId: id,
      folio,
      verifyPath,
      verifyUrl,
      fileName,
      blob,
      objectUrl,
      revoke: () => {
        try {
          global.URL.revokeObjectURL(objectUrl);
        } catch (err) {
          // Ignorar revocaciones redundantes
        }
      },
    };
  }

  function dispararDescargaBlob(objectUrl, fileName) {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function descargarDictamenPdf(solicitudId, options = {}) {
    const {
      modo = "descargar",
      buttonEl = null,
      silent = false,
      loadingText,
    } = options;

    const esVistaInline = String(modo).toLowerCase() === "ver";
    const textoCarga =
      loadingText ||
      (esVistaInline ? "Generando PDF..." : "Descargando PDF...");

    setButtonLoadingSafe(buttonEl, true, textoCarga);

    try {
      const recurso = await obtenerDictamenPdfBlob(solicitudId, {
        modo: esVistaInline ? "ver" : "descargar",
      });

      if (esVistaInline) {
        const nuevaPestana = global.open(
          recurso.objectUrl,
          "_blank",
          "noopener",
        );

        if (nuevaPestana) {
          if (!silent) {
            notificar(
              recurso.folio
                ? `Dictamen PDF abierto (${recurso.folio}).`
                : "Dictamen ambiental PDF abierto en nueva pestaña.",
              "success",
            );
          }
          global.setTimeout(recurso.revoke, 60000);
        } else {
          // Fallback limpio si el navegador bloqueó el popup
          dispararDescargaBlob(recurso.objectUrl, recurso.fileName);
          if (!silent) {
            notificar(
              "El navegador bloqueó la vista emergente; el dictamen PDF se descargó automáticamente.",
              "warning",
              4500,
            );
          }
          global.setTimeout(recurso.revoke, 2500);
        }
      } else {
        dispararDescargaBlob(recurso.objectUrl, recurso.fileName);
        if (!silent) {
          notificar(
            recurso.folio
              ? `Dictamen PDF descargado • Folio: ${recurso.folio}`
              : "Dictamen ambiental PDF descargado correctamente.",
            "success",
          );
        }
        global.setTimeout(recurso.revoke, 2500);
      }

      return {
        ok: true,
        solicitudId: recurso.solicitudId,
        folio: recurso.folio,
        verifyPath: recurso.verifyPath,
        verifyUrl: recurso.verifyUrl,
        fileName: recurso.fileName,
      };
    } catch (error) {
      const mensaje =
        (error && error.message) ||
        "No se pudo generar el dictamen ambiental en PDF.";
      if (!silent && !mensaje.includes("Sesión expirada")) {
        notificar(mensaje, "error", 4800);
      }
      throw error;
    } finally {
      setButtonLoadingSafe(buttonEl, false);
    }
  }

  /* =========================================================================
   * 4. ACCIONES DE VERIFICACIÓN QR (COPIAR ENLACE / ABRIR PORTAL)
   * ========================================================================= */
  async function copiarTextoPortapapeles(texto) {
    if (
      global.navigator &&
      global.navigator.clipboard &&
      typeof global.navigator.clipboard.writeText === "function"
    ) {
      await global.navigator.clipboard.writeText(texto);
      return true;
    }

    const textarea = document.createElement("textarea");
    textarea.value = texto;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    let copiado = false;
    try {
      copiado = document.execCommand("copy");
    } finally {
      textarea.remove();
    }
    return copiado;
  }

  async function copiarEnlaceVerificacion(solicitudId, folio, options = {}) {
    const { silent = false } = options;
    const datos = resolverDatosVerificacion(solicitudId, folio);

    if (!datos.solicitudId) {
      const err = new Error(
        "Se requiere un ID de expediente válido para construir el enlace de verificación.",
      );
      if (!silent) notificar(err.message, "error");
      throw err;
    }

    try {
      const ok = await copiarTextoPortapapeles(datos.verifyUrl);
      if (!ok) {
        throw new Error(
          "El navegador no permitió copiar el enlace automáticamente.",
        );
      }

      if (!silent) {
        notificar(
          datos.folio
            ? `Enlace de verificación QR copiado (${datos.folio}).`
            : "Enlace del portal de verificación copiado. Genere el PDF para incluir el folio completo.",
          datos.folio ? "success" : "info",
          4200,
        );
      }

      return {
        ok: true,
        ...datos,
      };
    } catch (error) {
      if (!silent) {
        notificar(
          "No se pudo copiar el enlace al portapapeles en este navegador.",
          "warning",
        );
      }
      throw error;
    }
  }

  function abrirVerificacion(solicitudId, folio) {
    const datos = resolverDatosVerificacion(solicitudId, folio);
    const pestana = global.open(
      datos.verifyUrl,
      "_blank",
      "noopener,noreferrer",
    );

    if (!pestana) {
      notificar(
        "El navegador bloqueó la pestaña de verificación. Habilite ventanas emergentes o copie el enlace.",
        "warning",
      );
    }

    return datos;
  }

  /* =========================================================================
   * 5. HELPERS DESACOPLADOS DE MONTAJE EN UI (PARA ENSAMBLAJE FINAL)
   * ========================================================================= */
  function crearBotonesAccion(solicitudId, options = {}) {
    const id = normalizarSolicitudId(solicitudId);
    const {
      mostrarVistaPrevia = true,
      mostrarVerificar = true,
      mostrarCopiar = true,
      compacto = true,
      onGenerado = null,
    } = options;

    const contenedor = document.createElement("div");
    contenedor.className = "toolbar-actions";
    contenedor.setAttribute("role", "group");
    contenedor.setAttribute(
      "aria-label",
      `Acciones de dictamen PDF para expediente ${id || ""}`,
    );

    const sizeClass = compacto ? "btn-sm" : "";

    const btnDescargar = document.createElement("button");
    btnDescargar.type = "button";
    btnDescargar.className = `btn btn-primary ${sizeClass}`.trim();
    btnDescargar.textContent = "Dictamen PDF";
    btnDescargar.title = "Descargar Dictamen Ambiental en PDF con Código QR";
    btnDescargar.addEventListener("click", async () => {
      try {
        const res = await descargarDictamenPdf(id, {
          modo: "descargar",
          buttonEl: btnDescargar,
        });
        if (typeof onGenerado === "function") onGenerado(res);
      } catch (err) {
        // Error ya notificado por descargarDictamenPdf
      }
    });
    contenedor.appendChild(btnDescargar);

    if (mostrarVistaPrevia) {
      const btnVer = document.createElement("button");
      btnVer.type = "button";
      btnVer.className = `btn btn-secondary ${sizeClass}`.trim();
      btnVer.textContent = "Ver PDF";
      btnVer.title = "Abrir vista previa del Dictamen PDF en una nueva pestaña";
      btnVer.addEventListener("click", async () => {
        try {
          const res = await descargarDictamenPdf(id, {
            modo: "ver",
            buttonEl: btnVer,
          });
          if (typeof onGenerado === "function") onGenerado(res);
        } catch (err) {
          // Error ya notificado
        }
      });
      contenedor.appendChild(btnVer);
    }

    if (mostrarVerificar) {
      const btnVerificar = document.createElement("button");
      btnVerificar.type = "button";
      btnVerificar.className = `btn btn-secondary ${sizeClass}`.trim();
      btnVerificar.textContent = "Verificar QR";
      btnVerificar.title = "Abrir portal público de verificación de dictámenes";
      btnVerificar.addEventListener("click", () => {
        abrirVerificacion(id);
      });
      contenedor.appendChild(btnVerificar);
    }

    if (mostrarCopiar) {
      const btnCopiar = document.createElement("button");
      btnCopiar.type = "button";
      btnCopiar.className = `btn btn-secondary ${sizeClass}`.trim();
      btnCopiar.textContent = "Copiar Enlace QR";
      btnCopiar.title = "Copiar enlace de verificación pública al portapapeles";
      btnCopiar.addEventListener("click", async () => {
        try {
          await copiarEnlaceVerificacion(id);
        } catch (err) {
          // Error ya notificado
        }
      });
      contenedor.appendChild(btnCopiar);
    }

    return contenedor;
  }

  /**
   * Delegación declarativa opcional para botones con atributos:
   * data-dictamen-action="descargar|ver|verificar|copiar"
   * data-solicitud-id="13"
   * data-folio="MIA-..." (opcional)
   */
  function vincularContenedor(rootEl = document) {
    if (!rootEl || rootEl.dataset?.dictamenPdfBound === "true") return;
    if (rootEl.dataset) {
      rootEl.dataset.dictamenPdfBound = "true";
    }

    rootEl.addEventListener("click", async (event) => {
      const trigger = event.target.closest("[data-dictamen-action]");
      if (!trigger) return;

      const action = String(trigger.dataset.dictamenAction || "").toLowerCase();
      const solId = trigger.dataset.solicitudId;
      const folio = trigger.dataset.folio || "";

      try {
        if (action === "descargar" || action === "ver") {
          await descargarDictamenPdf(solId, {
            modo: action,
            buttonEl: trigger,
          });
        } else if (action === "copiar") {
          await copiarEnlaceVerificacion(solId, folio);
        } else if (action === "verificar") {
          abrirVerificacion(solId, folio);
        }
      } catch (err) {
        // Las notificaciones al usuario ya se manejan en cada operación
      }
    });
  }

  global.MiAmbienteDictamenPDF = {
    API_BASE,
    VERIFY_PAGE_PATH,
    FOLIO_REGEX,
    normalizarFolio,
    obtenerUltimoFolio,
    construirUrlVerificacion,
    obtenerDictamenPdfBlob,
    descargarDictamenPdf,
    copiarEnlaceVerificacion,
    abrirVerificacion,
    crearBotonesAccion,
    vincularContenedor,
    // Helper seguro para integradores
    escapeHtml: esc,
  };
})(window);

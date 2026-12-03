const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");
const pool = require("../config/database");
const { registrarHistorial } = require("./solicitudController");

const ESTADOS_FINALES = ["Aprobada", "Rechazada"];
const FOLIO_REGEX = /^MIA-(\d{4})-(\d{5})-([A-F0-9]{8})-([A-F0-9]{8})$/;

const COLORES_PDF = {
  primary: "#0F4C38",
  primaryLight: "#1E7A56",
  accent: "#7EC850",
  surfaceSoft: "#F4FAF6",
  surfaceWhite: "#FFFFFF",
  border: "#CFE0D5",
  borderStrong: "#B4CDBD",
  text: "#0F2C22",
  textStrong: "#081E17",
  muted: "#476257",
  successBg: "#E8F7EE",
  successText: "#0F5132",
  successBorder: "#9CDBB5",
  warningBg: "#FEF5E7",
  warningText: "#7D4C05",
  warningBorder: "#F8D49D",
  dangerBg: "#FDECEC",
  dangerText: "#7F1D1D",
  dangerBorder: "#F5B7B1",
  infoBg: "#E8F4FC",
  infoText: "#154360",
  infoBorder: "#AED6F1",
};

const ETIQUETAS_HIDRICO = {
  ninguna: "Ninguna",
  baja: "Baja (cruces menores / sin desvío)",
  media: "Media (captación o descarga tratada)",
  alta: "Alta (desvío de cauce / humedales)",
};

const ETIQUETAS_FORESTAL = {
  ninguna: "Ninguna (área intervenida)",
  baja: "Baja (rastrojo / vegetación secundaria)",
  media: "Media (bosque secundario maduro)",
  alta: "Alta (bosque primario / especies protegidas)",
};

const ETIQUETAS_EMISIONES = {
  ninguno: "Ninguno",
  bajo: "Bajo",
  medio: "Medio",
  alto: "Alto",
};

const ETIQUETAS_SINAP = {
  mayor_5km: "Mayor a 5 km de distancia",
  entre_1_5km: "Entre 1 km y 5 km (amortiguamiento)",
  menor_1km: "Menor a 1 km de distancia",
  dentro_area: "Dentro de Área Protegida SINAP",
};

const ETIQUETAS_SOCIAL = {
  bajo: "Bajo",
  medio: "Medio",
  alto: "Alto",
};

/**
 * Derivación de clave HMAC con separación de dominio.
 * Permite rotación independiente vía DICTAMEN_HMAC_SECRET sin romper entornos existentes.
 */
function obtenerClaveHmac() {
  const secretoBase =
    process.env.DICTAMEN_HMAC_SECRET ||
    process.env.JWT_SECRET ||
    "miambiente_secreto_super_seguro_ley41_2026";

  return crypto
    .createHmac("sha256", secretoBase)
    .update("miambiente:dictamen:v1")
    .digest();
}

function parsearIdSolicitud(rawId) {
  const texto = String(rawId || "").trim();
  if (!/^\d+$/.test(texto)) return null;
  const num = Number(texto);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

function normalizarTextoFirma(valor) {
  return String(valor ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normalizarFechaIso(fecha) {
  if (!fecha) return "1970-01-01T00:00:00.000Z";
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) return "1970-01-01T00:00:00.000Z";
  return d.toISOString();
}

function compararHexSeguro(hexA, hexB) {
  const a = String(hexA || "").toUpperCase();
  const b = String(hexB || "").toUpperCase();
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

/**
 * Sanitiza texto para compatibilidad estricta con fuentes WinAnsi de PDFKit,
 * preservando tildes y eñes del español y evitando glifos corruptos.
 */
function sanitizarTextoPdf(valor, maxLen = 0) {
  let texto = String(valor ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u2713|\u2714/g, "OK")
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF\u2013\u2014\u2022]/g, "")
    .trim();

  if (maxLen > 0 && texto.length > maxLen) {
    texto = `${texto.slice(0, maxLen - 3).trim()}...`;
  }
  return texto;
}

function formatearFechaLegible(fecha) {
  if (!fecha) return "No registrada";
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) return "No registrada";

  try {
    return sanitizarTextoPdf(
      d.toLocaleString("es-PA", {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }),
    );
  } catch (err) {
    return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }
}

function calcularProgresoChecklist(items) {
  const lista = Array.isArray(items) ? items : [];
  const total = lista.length;
  const cumplidos = lista.filter((item) => Number(item.cumplido) === 1).length;
  const obligatorios = lista.filter((item) => Number(item.obligatorio) === 1);
  const obligatoriosCumplidos = obligatorios.filter(
    (item) => Number(item.cumplido) === 1,
  ).length;
  const porcentaje = total > 0 ? Math.round((cumplidos / total) * 100) : 0;

  return {
    total_requisitos: total,
    requisitos_cumplidos: cumplidos,
    requisitos_pendientes: total - cumplidos,
    obligatorios_totales: obligatorios.length,
    obligatorios_cumplidos: obligatoriosCumplidos,
    listo_para_aprobacion:
      obligatorios.length > 0 && obligatoriosCumplidos === obligatorios.length,
    porcentaje_avance: porcentaje,
  };
}

/**
 * Genera el folio determinista de doble sello HMAC-SHA256 sin modificar tablas MySQL:
 * MIA-{AÑO}-{ID_5D}-{SIG_IDENTIDAD}-{SIG_ESTADO}
 */
function generarFirmasFolio(solicitud, progresoChecklist) {
  const clave = obtenerClaveHmac();
  const fechaIso = normalizarFechaIso(solicitud.fecha_creacion);
  const fechaObj = new Date(fechaIso);
  const anio = String(
    Number.isNaN(fechaObj.getTime())
      ? new Date().getUTCFullYear()
      : fechaObj.getUTCFullYear(),
  );
  const idPadded = String(Number(solicitud.id)).padStart(5, "0");

  // Sello 1: Identidad inmutable del expediente (usuario_id participa pero nunca se expone)
  const payloadIdentidad = [
    "ID",
    Number(solicitud.id),
    fechaIso,
    Number(solicitud.usuario_id),
  ].join("|");

  const sigIdentidad = crypto
    .createHmac("sha256", clave)
    .update(payloadIdentidad)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();

  // Sello 2: Fotografía del estado oficial vigente del dictamen
  const categoria = solicitud.categoria_ambiental || "Pendiente";
  const puntaje =
    solicitud.puntaje_impacto !== null &&
    typeof solicitud.puntaje_impacto !== "undefined"
      ? String(solicitud.puntaje_impacto)
      : "NA";
  const avanceChecklist = `${progresoChecklist.requisitos_cumplidos}/${progresoChecklist.total_requisitos}`;

  const payloadEstado = [
    "ST",
    Number(solicitud.id),
    String(solicitud.estado || "Enviada"),
    String(categoria),
    puntaje,
    avanceChecklist,
    normalizarTextoFirma(solicitud.nombre_proyecto),
    normalizarTextoFirma(solicitud.ubicacion),
    normalizarTextoFirma(solicitud.tipo_permiso),
  ].join("|");

  const sigEstado = crypto
    .createHmac("sha256", clave)
    .update(payloadEstado)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();

  return {
    anio,
    idPadded,
    sigIdentidad,
    sigEstado,
    folio: `MIA-${anio}-${idPadded}-${sigIdentidad}-${sigEstado}`,
  };
}

/**
 * Construye una URL base segura para incrustar en el código QR, mitigando Host Header Injection.
 */
function construirBaseUrlPublica(req) {
  const configured = String(process.env.PUBLIC_APP_URL || "").trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch (err) {
      // Continuar con fallback seguro
    }
  }

  const hostHeader = String(req.get("host") || "").trim();
  const hostValido = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(hostHeader);
  if (hostValido) {
    const protocol = req.protocol === "https" ? "https" : "http";
    return `${protocol}://${hostHeader}`;
  }

  const port = process.env.PORT || 3000;
  return `http://localhost:${port}`;
}

function obtenerTipoDocumentoPorEstado(estado) {
  const esFinal = ESTADOS_FINALES.includes(String(estado || ""));
  return {
    esResolucionFinal: esFinal,
    tituloDocumento: esFinal
      ? "DICTAMEN AMBIENTAL OFICIAL"
      : "CONSTANCIA / DICTAMEN PRELIMINAR",
  };
}

function obtenerPaletaEstado(estado) {
  const est = String(estado || "");
  if (est === "Aprobada") {
    return {
      bg: COLORES_PDF.successBg,
      text: COLORES_PDF.successText,
      border: COLORES_PDF.successBorder,
    };
  }
  if (est === "Rechazada") {
    return {
      bg: COLORES_PDF.dangerBg,
      text: COLORES_PDF.dangerText,
      border: COLORES_PDF.dangerBorder,
    };
  }
  if (est === "En Revisión" || est === "Con Observaciones") {
    return {
      bg: COLORES_PDF.warningBg,
      text: COLORES_PDF.warningText,
      border: COLORES_PDF.warningBorder,
    };
  }
  return {
    bg: COLORES_PDF.infoBg,
    text: COLORES_PDF.infoText,
    border: COLORES_PDF.infoBorder,
  };
}

function obtenerPaletaCategoria(categoria) {
  const cat = String(categoria || "");
  if (cat.includes("III")) {
    return {
      bg: COLORES_PDF.dangerBg,
      text: COLORES_PDF.dangerText,
      border: COLORES_PDF.dangerBorder,
    };
  }
  if (cat.includes("II")) {
    return {
      bg: COLORES_PDF.warningBg,
      text: COLORES_PDF.warningText,
      border: COLORES_PDF.warningBorder,
    };
  }
  if (cat.includes("I")) {
    return {
      bg: COLORES_PDF.successBg,
      text: COLORES_PDF.successText,
      border: COLORES_PDF.successBorder,
    };
  }
  return {
    bg: COLORES_PDF.surfaceSoft,
    text: COLORES_PDF.muted,
    border: COLORES_PDF.border,
  };
}

/**
 * Carga consolidada (solo lectura) del expediente para generación de PDF.
 */
async function obtenerExpedienteCompletoParaPdf(solicitudId) {
  const [solicitudes] = await pool.query(
    `SELECT s.*,
            u.nombre AS solicitante_nombre,
            u.email AS solicitante_email,
            ev.nombre AS evaluador_nombre,
            (SELECT COUNT(*) FROM documentos d WHERE d.solicitud_id = s.id) AS total_documentos,
            (SELECT COUNT(*) FROM observaciones_solicitud o WHERE o.solicitud_id = s.id) AS total_observaciones,
            (SELECT COUNT(*) FROM observaciones_solicitud o WHERE o.solicitud_id = s.id AND o.resuelta = 0) AS observaciones_abiertas
     FROM solicitudes s
     INNER JOIN usuarios u ON s.usuario_id = u.id
     LEFT JOIN usuarios ev ON s.evaluador_asignado_id = ev.id
     WHERE s.id = ?`,
    [solicitudId],
  );

  if (solicitudes.length === 0) {
    return null;
  }

  const [clasificaciones] = await pool.query(
    `SELECT c.*, u.nombre AS evaluado_por_nombre, u.rol AS evaluado_por_rol
     FROM clasificaciones_ambientales c
     LEFT JOIN usuarios u ON c.usuario_id = u.id
     WHERE c.solicitud_id = ?`,
    [solicitudId],
  );

  const [checklist] = await pool.query(
    `SELECT c.id, c.codigo_requisito, c.nombre_requisito, c.obligatorio, c.cumplido,
            c.fecha_verificacion, u.nombre AS verificado_por_nombre
     FROM checklist_requisitos c
     LEFT JOIN usuarios u ON c.verificado_por = u.id
     WHERE c.solicitud_id = ?
     ORDER BY c.id ASC`,
    [solicitudId],
  );

  return {
    solicitud: solicitudes[0],
    clasificacion: clasificaciones[0] || null,
    checklist,
    progreso: calcularProgresoChecklist(checklist),
  };
}

/**
 * Helpers de maquetación editorial con PDFKit
 */
function asegurarEspacio(doc, alturaNecesaria) {
  const limiteInferior = doc.page.height - 62;
  if (doc.y + alturaNecesaria > limiteInferior) {
    doc.addPage();
  }
}

function dibujarTituloSeccion(doc, numero, titulo) {
  asegurarEspacio(doc, 36);
  const x = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const y = doc.y + 4;

  doc.save();
  doc.rect(x, y, 4, 16).fill(COLORES_PDF.primaryLight);
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(COLORES_PDF.primary)
    .text(`${numero}. ${sanitizarTextoPdf(titulo)}`, x + 10, y + 2, {
      width: width - 10,
    });
  doc
    .moveTo(x, y + 21)
    .lineTo(x + width, y + 21)
    .lineWidth(0.75)
    .strokeColor(COLORES_PDF.border)
    .stroke();
  doc.restore();

  doc.y = y + 28;
}

function dibujarPill(doc, x, y, texto, paleta, maxWidth = 170) {
  const contenido = sanitizarTextoPdf(texto);
  doc.save();
  doc.font("Helvetica-Bold").fontSize(8.5);
  const textWidth = Math.min(doc.widthOfString(contenido), maxWidth - 14);
  const pillW = Math.min(maxWidth, textWidth + 16);
  const pillH = 18;

  doc
    .roundedRect(x, y, pillW, pillH, 9)
    .fillAndStroke(paleta.bg, paleta.border);
  doc.fillColor(paleta.text).text(contenido, x + 8, y + 4.5, {
    width: pillW - 16,
    ellipsis: true,
    lineBreak: false,
  });
  doc.restore();
  return pillW;
}

function dibujarFilaPares(doc, camposIzq, camposDer) {
  const x = doc.page.margins.left;
  const totalWidth =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const gap = 14;
  const colW = (totalWidth - gap) / 2;

  const calcularAlturaCelda = (campo) => {
    if (!campo) return 0;
    doc.font("Helvetica").fontSize(9);
    const valHeight = doc.heightOfString(sanitizarTextoPdf(campo.valor), {
      width: colW - 12,
    });
    return Math.max(28, 15 + valHeight + 6);
  };

  const filas = Math.max(camposIzq.length, camposDer.length);
  for (let i = 0; i < filas; i += 1) {
    const izq = camposIzq[i] || null;
    const der = camposDer[i] || null;
    const rowH = Math.max(calcularAlturaCelda(izq), calcularAlturaCelda(der));

    asegurarEspacio(doc, rowH + 6);
    const y = doc.y;

    const pintarCelda = (campo, cx) => {
      if (!campo) return;
      doc.save();
      doc
        .roundedRect(cx, y, colW, rowH, 4)
        .fillAndStroke(COLORES_PDF.surfaceSoft, COLORES_PDF.border);
      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(COLORES_PDF.muted)
        .text(sanitizarTextoPdf(campo.etiqueta).toUpperCase(), cx + 7, y + 5, {
          width: colW - 14,
          lineBreak: false,
        });
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLORES_PDF.textStrong)
        .text(sanitizarTextoPdf(campo.valor), cx + 7, y + 16, {
          width: colW - 14,
        });
      doc.restore();
    };

    pintarCelda(izq, x);
    pintarCelda(der, x + colW + gap);
    doc.y = y + rowH + 6;
  }
}

/**
 * Construye el PDF editorial institucional y lo envía por streaming HTTP.
 */
function transmitirPdfEditorial({
  res,
  expediente,
  firmas,
  qrBuffer,
  urlVerificacion,
  usuarioEmisor,
  fechaEmision,
}) {
  const { solicitud, clasificacion, checklist, progreso } = expediente;
  const { esResolucionFinal, tituloDocumento } = obtenerTipoDocumentoPorEstado(
    solicitud.estado,
  );

  const doc = new PDFDocument({
    size: "LETTER",
    margins: { top: 44, bottom: 44, left: 44, right: 44 },
    bufferPages: true,
    info: {
      Title: `${tituloDocumento} - Expediente #${solicitud.id}`,
      Author: "Ministerio de Ambiente de Panamá (MiAmbiente)",
      Subject: `Folio ${firmas.folio} - ${sanitizarTextoPdf(solicitud.nombre_proyecto)}`,
      Creator: "Sistema Digital de Permisos Ambientales - MiAmbiente",
    },
  });

  doc.on("error", (err) => {
    console.error("Error durante el streaming de PDFKit:", err.message);
    if (!res.headersSent) {
      res.status(500).json({
        ok: false,
        mensaje: "Error al generar el documento PDF del dictamen.",
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  doc.pipe(res);

  const left = doc.page.margins.left;
  const contentW =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;

  // =========================================================================
  // 1. ENCABEZADO INSTITUCIONAL BIO-INSPIRADO
  // =========================================================================
  const headerY = 34;
  const headerH = 74;

  doc.save();
  doc
    .roundedRect(left, headerY, contentW, headerH, 8)
    .fill(COLORES_PDF.primary);
  doc.rect(left, headerY + headerH - 5, contentW, 5).fill(COLORES_PDF.accent);

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#D9F99D")
    .text(
      "REPÚBLICA DE PANAMÁ  •  VENTANILLA ÚNICA AMBIENTAL",
      left + 16,
      headerY + 12,
      {
        width: contentW - 220,
        lineBreak: false,
      },
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor("#FFFFFF")
    .text("MINISTERIO DE AMBIENTE (MiAmbiente)", left + 16, headerY + 25, {
      width: contentW - 220,
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(8.2)
    .fillColor("#E6F4EE")
    .text(
      "Marco Legal: Ley 41 General de Ambiente de 1998  •  Decreto Ejecutivo 123",
      left + 16,
      headerY + 47,
      { width: contentW - 220, lineBreak: false },
    );

  // Recuadro derecho con tipo de documento según estado del expediente
  const badgeBoxW = 196;
  const badgeBoxX = left + contentW - badgeBoxW - 14;
  const badgeBoxY = headerY + 12;
  doc
    .roundedRect(badgeBoxX, badgeBoxY, badgeBoxW, 46, 6)
    .fill(esResolucionFinal ? "#146144" : "#1B5E47");
  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor("#BEF264")
    .text(tituloDocumento, badgeBoxX + 8, badgeBoxY + 9, {
      width: badgeBoxW - 16,
      align: "center",
    });
  doc
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .fillColor("#FFFFFF")
    .text(`EXPEDIENTE #${solicitud.id}`, badgeBoxX + 8, badgeBoxY + 26, {
      width: badgeBoxW - 16,
      align: "center",
      lineBreak: false,
    });
  doc.restore();

  doc.y = headerY + headerH + 12;

  // =========================================================================
  // 2. BANDA DE METADATOS, FOLIO, ESTADO Y CATEGORÍA
  // =========================================================================
  const metaY = doc.y;
  const metaH = 56;
  doc.save();
  doc
    .roundedRect(left, metaY, contentW, metaH, 6)
    .fillAndStroke(COLORES_PDF.surfaceSoft, COLORES_PDF.borderStrong);

  // Columna 1: Folio y Emisión
  doc
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .fillColor(COLORES_PDF.muted)
    .text("FOLIO CRIPTOGRÁFICO VERIFICABLE", left + 12, metaY + 8, {
      width: 225,
      lineBreak: false,
    });
  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(COLORES_PDF.primary)
    .text(firmas.folio, left + 12, metaY + 20, {
      width: 225,
      lineBreak: false,
    });
  doc
    .font("Helvetica")
    .fontSize(7.8)
    .fillColor(COLORES_PDF.muted)
    .text(
      `Emitido: ${formatearFechaLegible(fechaEmision)}`,
      left + 12,
      metaY + 36,
      {
        width: 225,
        lineBreak: false,
      },
    );

  // Columna 2: Estado Oficial
  const col2X = left + 245;
  doc
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .fillColor(COLORES_PDF.muted)
    .text("ESTADO DEL EXPEDIENTE", col2X, metaY + 8, {
      width: 130,
      lineBreak: false,
    });
  dibujarPill(
    doc,
    col2X,
    metaY + 22,
    solicitud.estado || "Enviada",
    obtenerPaletaEstado(solicitud.estado),
    130,
  );

  // Columna 3: Categoría Ambiental
  const col3X = left + 382;
  const catTexto = solicitud.categoria_ambiental || "Pendiente";
  const puntajeTexto =
    solicitud.puntaje_impacto !== null &&
    typeof solicitud.puntaje_impacto !== "undefined"
      ? `${catTexto} (${solicitud.puntaje_impacto} pts)`
      : catTexto;

  doc
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .fillColor(COLORES_PDF.muted)
    .text("CLASIFICACIÓN AMBIENTAL", col3X, metaY + 8, {
      width: 138,
      lineBreak: false,
    });
  dibujarPill(
    doc,
    col3X,
    metaY + 22,
    puntajeTexto,
    obtenerPaletaCategoria(catTexto),
    138,
  );
  doc.restore();

  doc.y = metaY + metaH + 8;

  // Aviso claro cuando el expediente está aún en trámite
  if (!esResolucionFinal) {
    const noticeY = doc.y;
    const noticeH = 26;
    doc.save();
    doc
      .roundedRect(left, noticeY, contentW, noticeH, 4)
      .fillAndStroke(COLORES_PDF.warningBg, COLORES_PDF.warningBorder);
    doc
      .font("Helvetica-Bold")
      .fontSize(7.8)
      .fillColor(COLORES_PDF.warningText)
      .text(
        "AVISO DE TRÁMITE EN CURSO: Esta constancia refleja el estado preliminar actual del expediente y no constituye resolución definitiva de aprobación o rechazo.",
        left + 10,
        noticeY + 6,
        { width: contentW - 20 },
      );
    doc.restore();
    doc.y = noticeY + noticeH + 8;
  }

  // =========================================================================
  // 3. SECCIÓN 1 — FICHA TÉCNICA DEL PROYECTO
  // =========================================================================
  dibujarTituloSeccion(doc, "1", "Ficha Técnica del Proyecto y Expediente");

  dibujarFilaPares(
    doc,
    [
      {
        etiqueta: "Nombre del Proyecto",
        valor: solicitud.nombre_proyecto || "Sin especificar",
      },
      {
        etiqueta: "Ubicación Geográfica",
        valor: solicitud.ubicacion || "Sin especificar",
      },
      {
        etiqueta: "Promotor / Titular",
        valor: `${solicitud.solicitante_nombre || "Usuario"} (${solicitud.solicitante_email || "-"})`,
      },
      {
        etiqueta: "Fecha de Apertura",
        valor: formatearFechaLegible(solicitud.fecha_creacion),
      },
    ],
    [
      {
        etiqueta: "Sector Productivo",
        valor: solicitud.sector || "Sin especificar",
      },
      {
        etiqueta: "Tipo de Trámite Ambiental",
        valor: solicitud.tipo_permiso || "Estudio de Impacto Ambiental (EsIA)",
      },
      {
        etiqueta: "Evaluador Técnico Asignado",
        valor: solicitud.evaluador_nombre || "Pendiente de asignación",
      },
      {
        etiqueta: "Última Actualización / Resumen",
        valor: `${formatearFechaLegible(solicitud.fecha_actualizacion)} • ${Number(solicitud.total_documentos) || 0} anexos • ${Number(solicitud.observaciones_abiertas) || 0} obs. abiertas`,
      },
    ],
  );

  // Bloque de Descripción Técnica
  const descTexto = sanitizarTextoPdf(
    solicitud.descripcion || "Sin descripción técnica registrada.",
    1050,
  );
  doc.font("Helvetica").fontSize(8.8);
  const descTextH = doc.heightOfString(descTexto, { width: contentW - 18 });
  const descBoxH = Math.max(36, 18 + descTextH + 8);
  asegurarEspacio(doc, descBoxH + 8);

  const descY = doc.y;
  doc.save();
  doc
    .roundedRect(left, descY, contentW, descBoxH, 4)
    .fillAndStroke(COLORES_PDF.surfaceWhite, COLORES_PDF.border);
  doc
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .fillColor(COLORES_PDF.muted)
    .text("DESCRIPCIÓN TÉCNICA DEL PROYECTO", left + 9, descY + 6, {
      width: contentW - 18,
      lineBreak: false,
    });
  doc
    .font("Helvetica")
    .fontSize(8.8)
    .fillColor(COLORES_PDF.text)
    .text(descTexto, left + 9, descY + 18, { width: contentW - 18 });
  doc.restore();
  doc.y = descY + descBoxH + 10;

  // =========================================================================
  // 4. SECCIÓN 2 — DICTAMEN DE CLASIFICACIÓN AMBIENTAL (DECRETO 123)
  // =========================================================================
  dibujarTituloSeccion(
    doc,
    "2",
    "Dictamen de Clasificación Ambiental (Decreto Ejecutivo 123)",
  );

  if (clasificacion) {
    dibujarFilaPares(
      doc,
      [
        {
          etiqueta: "Extensión Territorial",
          valor: `${clasificacion.extension_hectareas ?? 0} hectáreas`,
        },
        {
          etiqueta: "Afectación Forestal y Biodiversidad",
          valor:
            ETIQUETAS_FORESTAL[clasificacion.afectacion_forestal] ||
            clasificacion.afectacion_forestal ||
            "Ninguna",
        },
        {
          etiqueta: "Proximidad al SINAP",
          valor:
            ETIQUETAS_SINAP[clasificacion.cercania_areas_protegidas] ||
            clasificacion.cercania_areas_protegidas ||
            "Mayor a 5 km",
        },
        {
          etiqueta: "Manejo de Residuos Peligrosos",
          valor:
            Number(clasificacion.manejo_residuos_peligrosos) === 1
              ? "Sí incluye sustancias/residuos peligrosos"
              : "No aplica",
        },
      ],
      [
        {
          etiqueta: "Afectación a Cuerpos Hídricos",
          valor:
            ETIQUETAS_HIDRICO[clasificacion.afectacion_hidrica] ||
            clasificacion.afectacion_hidrica ||
            "Ninguna",
        },
        {
          etiqueta: "Nivel de Emisiones, Ruido y Efluentes",
          valor:
            ETIQUETAS_EMISIONES[clasificacion.nivel_emisiones] ||
            clasificacion.nivel_emisiones ||
            "Ninguno",
        },
        {
          etiqueta: "Riesgo Socioambiental",
          valor:
            ETIQUETAS_SOCIAL[clasificacion.riesgo_social] ||
            clasificacion.riesgo_social ||
            "Bajo",
        },
        {
          etiqueta: "Evaluación Registrada",
          valor: `${formatearFechaLegible(clasificacion.fecha_evaluacion)}${clasificacion.evaluado_por_nombre ? ` • ${clasificacion.evaluado_por_nombre}` : ""}`,
        },
      ],
    );

    const justificacion = sanitizarTextoPdf(
      clasificacion.justificacion_tecnica ||
        "Sin justificación técnica detallada.",
      1200,
    );
    const paletaCat = obtenerPaletaCategoria(
      clasificacion.categoria_resultante,
    );
    doc.font("Helvetica").fontSize(8.6);
    const justTextH = doc.heightOfString(justificacion, {
      width: contentW - 22,
    });
    const justBoxH = Math.max(42, 20 + justTextH + 8);
    asegurarEspacio(doc, justBoxH + 10);

    const justY = doc.y;
    doc.save();
    doc
      .roundedRect(left, justY, contentW, justBoxH, 4)
      .fillAndStroke(COLORES_PDF.surfaceSoft, COLORES_PDF.border);
    doc.rect(left, justY, 4, justBoxH).fill(paletaCat.text);
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(paletaCat.text)
      .text(
        `JUSTIFICACIÓN TÉCNICA NORMATIVA — ${sanitizarTextoPdf(clasificacion.categoria_resultante)} (${clasificacion.puntaje_total} pts)`,
        left + 12,
        justY + 7,
        { width: contentW - 22, lineBreak: false },
      );
    doc
      .font("Helvetica")
      .fontSize(8.6)
      .fillColor(COLORES_PDF.text)
      .text(justificacion, left + 12, justY + 20, { width: contentW - 22 });
    doc.restore();
    doc.y = justY + justBoxH + 10;
  } else {
    asegurarEspacio(doc, 34);
    const emptyY = doc.y;
    doc.save();
    doc
      .roundedRect(left, emptyY, contentW, 30, 4)
      .fillAndStroke(COLORES_PDF.surfaceSoft, COLORES_PDF.border);
    doc
      .font("Helvetica-Oblique")
      .fontSize(8.8)
      .fillColor(COLORES_PDF.muted)
      .text(
        "Este expediente aún no cuenta con una matriz de clasificación ambiental registrada en el sistema.",
        left + 10,
        emptyY + 10,
        { width: contentW - 20 },
      );
    doc.restore();
    doc.y = emptyY + 38;
  }

  // =========================================================================
  // 5. SECCIÓN 3 — RESUMEN DEL CHECKLIST LEGAL (REQ-01..REQ-07)
  // =========================================================================
  dibujarTituloSeccion(
    doc,
    "3",
    "Cumplimiento del Checklist Normativo MiAmbiente (REQ-01 a REQ-07)",
  );

  asegurarEspacio(doc, 38);
  const progY = doc.y;
  const pct = progreso.porcentaje_avance;
  doc.save();
  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(COLORES_PDF.textStrong)
    .text(
      `Avance de verificación legal: ${pct}% (${progreso.requisitos_cumplidos} de ${progreso.total_requisitos} requisitos verificados)`,
      left,
      progY,
      { width: contentW - 140, lineBreak: false },
    );
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(
      progreso.listo_para_aprobacion
        ? COLORES_PDF.successText
        : COLORES_PDF.warningText,
    )
    .text(
      progreso.listo_para_aprobacion
        ? "COMPLETO PARA RESOLUCIÓN"
        : `${progreso.requisitos_pendientes} PENDIENTE(S)`,
      left + contentW - 140,
      progY,
      { width: 140, align: "right", lineBreak: false },
    );

  // Barra de progreso gráfica
  const barY = progY + 14;
  doc.roundedRect(left, barY, contentW, 8, 4).fill(COLORES_PDF.border);
  if (pct > 0) {
    doc
      .roundedRect(left, barY, Math.max(8, (contentW * pct) / 100), 8, 4)
      .fill(COLORES_PDF.primaryLight);
  }
  doc.restore();
  doc.y = barY + 16;

  // Cabecera de tabla checklist
  const colCodW = 54;
  const colEstW = 78;
  const colVerW = 115;
  const colNomW = contentW - colCodW - colEstW - colVerW;

  const dibujarEncabezadoChecklist = () => {
    asegurarEspacio(doc, 24);
    const thY = doc.y;
    doc.save();
    doc.rect(left, thY, contentW, 20).fill(COLORES_PDF.primary);
    doc.font("Helvetica-Bold").fontSize(7.8).fillColor("#FFFFFF");
    doc.text("CÓDIGO", left + 6, thY + 6, {
      width: colCodW - 8,
      lineBreak: false,
    });
    doc.text("REQUISITO LEGAL", left + colCodW + 4, thY + 6, {
      width: colNomW - 8,
      lineBreak: false,
    });
    doc.text("ESTADO", left + colCodW + colNomW + 4, thY + 6, {
      width: colEstW - 8,
      lineBreak: false,
    });
    doc.text(
      "VERIFICADO POR",
      left + colCodW + colNomW + colEstW + 4,
      thY + 6,
      {
        width: colVerW - 8,
        lineBreak: false,
      },
    );
    doc.restore();
    doc.y = thY + 20;
  };

  if (checklist.length > 0) {
    dibujarEncabezadoChecklist();

    checklist.forEach((item, index) => {
      const cumplido = Number(item.cumplido) === 1;
      const nombreLimpio = sanitizarTextoPdf(item.nombre_requisito);
      const verificador = cumplido
        ? sanitizarTextoPdf(
            item.verificado_por_nombre || "Evaluador MiAmbiente",
          )
        : "Sin verificar";

      doc.font("Helvetica").fontSize(8.2);
      const nomH = doc.heightOfString(nombreLimpio, { width: colNomW - 10 });
      const verH = doc.heightOfString(verificador, { width: colVerW - 10 });
      const rowH = Math.max(20, Math.max(nomH, verH) + 8);

      if (doc.y + rowH > doc.page.height - 62) {
        doc.addPage();
        dibujarEncabezadoChecklist();
      }

      const ry = doc.y;
      const bgColor =
        index % 2 === 0 ? COLORES_PDF.surfaceWhite : COLORES_PDF.surfaceSoft;

      doc.save();
      doc
        .rect(left, ry, contentW, rowH)
        .fillAndStroke(bgColor, COLORES_PDF.border);

      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(COLORES_PDF.primary)
        .text(sanitizarTextoPdf(item.codigo_requisito), left + 6, ry + 5, {
          width: colCodW - 8,
          lineBreak: false,
        });

      doc
        .font("Helvetica")
        .fontSize(8.2)
        .fillColor(COLORES_PDF.text)
        .text(nombreLimpio, left + colCodW + 4, ry + 5, {
          width: colNomW - 10,
        });

      doc
        .font("Helvetica-Bold")
        .fontSize(7.8)
        .fillColor(cumplido ? COLORES_PDF.successText : COLORES_PDF.warningText)
        .text(
          cumplido ? "VERIFICADO" : "PENDIENTE",
          left + colCodW + colNomW + 4,
          ry + 5,
          { width: colEstW - 8, lineBreak: false },
        );

      doc
        .font("Helvetica")
        .fontSize(7.8)
        .fillColor(COLORES_PDF.muted)
        .text(verificador, left + colCodW + colNomW + colEstW + 4, ry + 5, {
          width: colVerW - 10,
        });
      doc.restore();

      doc.y = ry + rowH;
    });
    doc.y += 12;
  } else {
    asegurarEspacio(doc, 28);
    doc
      .font("Helvetica-Oblique")
      .fontSize(8.5)
      .fillColor(COLORES_PDF.muted)
      .text("No hay requisitos de checklist registrados para este expediente.");
    doc.y += 10;
  }

  // =========================================================================
  // 6. SECCIÓN 4 — SELLO DE AUDITORÍA Y VERIFICACIÓN DIGITAL QR
  // =========================================================================
  const qrBoxH = 138;
  asegurarEspacio(doc, qrBoxH + 34);
  dibujarTituloSeccion(
    doc,
    "4",
    "Sello de Auditoría y Verificación Digital QR",
  );

  const boxY = doc.y;
  doc.save();
  doc
    .roundedRect(left, boxY, contentW, qrBoxH, 6)
    .fillAndStroke(COLORES_PDF.surfaceSoft, COLORES_PDF.primaryLight);

  // Código QR a la izquierda
  const qrSize = 110;
  const qrX = left + 14;
  const qrY = boxY + 14;
  doc
    .roundedRect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 4)
    .fillAndStroke(COLORES_PDF.surfaceWhite, COLORES_PDF.border);
  doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

  // Metadatos del sello a la derecha
  const infoX = qrX + qrSize + 18;
  const infoW = contentW - (infoX - left) - 14;

  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(COLORES_PDF.primary)
    .text("CERTIFICACIÓN DE INTEGRIDAD DIGITAL", infoX, boxY + 13, {
      width: infoW,
      lineBreak: false,
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(8.4)
    .fillColor(COLORES_PDF.textStrong)
    .text(`Folio Oficial: ${firmas.folio}`, infoX, boxY + 28, {
      width: infoW,
    });

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLORES_PDF.text)
    .text(
      `Algoritmo: HMAC-SHA256 (Doble sello Identidad ${firmas.sigIdentidad} + Estado ${firmas.sigEstado})`,
      infoX,
      boxY + 42,
      { width: infoW },
    );

  doc.text(
    `Emitido por: ${sanitizarTextoPdf(usuarioEmisor.nombre || "Usuario")} (${sanitizarTextoPdf(usuarioEmisor.rol || "solicitante")}) • ${formatearFechaLegible(fechaEmision)}`,
    infoX,
    boxY + 55,
    { width: infoW },
  );

  doc
    .font("Helvetica-Bold")
    .fontSize(7.6)
    .fillColor(COLORES_PDF.primaryLight)
    .text("Portal de Verificación en Línea:", infoX, boxY + 72, {
      width: infoW,
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(7.6)
    .fillColor(COLORES_PDF.infoText)
    .text(sanitizarTextoPdf(urlVerificacion), infoX, boxY + 83, {
      width: infoW,
    });

  doc
    .font("Helvetica-Oblique")
    .fontSize(7.4)
    .fillColor(COLORES_PDF.muted)
    .text(
      "Escanee el código QR o consulte manualmente con el ID de expediente y folio para validar autenticidad y vigencia frente a los registros oficiales de MiAmbiente sin exponer datos privados del titular.",
      infoX,
      boxY + 105,
      { width: infoW },
    );
  doc.restore();

  // =========================================================================
  // 7. PIE DE PÁGINA NUMERADO EN TODAS LAS PÁGINAS (BUFFER PAGES)
  // =========================================================================
  const rango = doc.bufferedPageRange();
  for (let i = 0; i < rango.count; i += 1) {
    doc.switchToPage(rango.start + i);
    const pageH = doc.page.height;
    const pageW = doc.page.width;
    const footerY = pageH - 32;

    doc.save();
    doc
      .moveTo(left, footerY - 6)
      .lineTo(pageW - doc.page.margins.right, footerY - 6)
      .lineWidth(0.5)
      .strokeColor(COLORES_PDF.border)
      .stroke();

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(COLORES_PDF.muted)
      .text(
        `MiAmbiente Panamá • Sistema Digital de Permisos Ambientales • Folio: ${firmas.folio}`,
        left,
        footerY,
        { width: contentW - 85, lineBreak: false },
      );

    doc.text(
      `Página ${i + 1} de ${rango.count}`,
      left + contentW - 85,
      footerY,
      { width: 85, align: "right", lineBreak: false },
    );
    doc.restore();
  }

  doc.end();
}

/**
 * Sprint 10 - Track 3: Generar y descargar Dictamen Ambiental PDF con Código QR
 * GET /api/dictamenes/:id/pdf  (Soporta ?modo=ver para visualización inline)
 */
const generarDictamenPdf = async (req, res) => {
  try {
    const solicitudId = parsearIdSolicitud(req.params.id);
    if (!solicitudId) {
      return res.status(400).json({
        ok: false,
        mensaje: "El ID de la solicitud debe ser un número entero positivo.",
      });
    }

    const expediente = await obtenerExpedienteCompletoParaPdf(solicitudId);
    if (!expediente) {
      return res.status(404).json({
        ok: false,
        mensaje: "La solicitud ambiental indicada no existe.",
      });
    }

    const { solicitud, progreso } = expediente;

    // Control de acceso estricto (anti-IDOR / RBAC)
    if (
      req.usuario.rol === "solicitante" &&
      Number(solicitud.usuario_id) !== Number(req.usuario.id)
    ) {
      return res.status(403).json({
        ok: false,
        mensaje:
          "No tiene autorización para generar el dictamen PDF de este expediente.",
      });
    }

    const firmas = generarFirmasFolio(solicitud, progreso);
    const verifyPath = `/verificar-dictamen.html?id=${encodeURIComponent(solicitud.id)}&folio=${encodeURIComponent(firmas.folio)}`;
    const baseUrl = construirBaseUrlPublica(req);
    const urlVerificacion = `${baseUrl}${verifyPath}`;

    const qrBuffer = await QRCode.toBuffer(urlVerificacion, {
      type: "png",
      errorCorrectionLevel: "M",
      margin: 1,
      width: 240,
      color: {
        dark: COLORES_PDF.primary,
        light: "#FFFFFF",
      },
    });

    const fechaEmision = new Date();
    const { tituloDocumento } = obtenerTipoDocumentoPorEstado(solicitud.estado);

    // Registrar emisión del dictamen en historial_solicitudes (trazabilidad sin cambiar esquema)
    await registrarHistorial({
      solicitud_id: solicitud.id,
      usuario_id: req.usuario.id,
      accion: "Emisión de Dictamen Ambiental PDF",
      estado_anterior: solicitud.estado,
      estado_nuevo: solicitud.estado,
      detalle: `Se generó "${tituloDocumento}" con folio verificable ${firmas.folio}.`,
      ip_origen: req.ip,
    });

    const modo = String(req.query.modo || "descargar").toLowerCase();
    const disposicion =
      modo === "ver" || modo === "inline" ? "inline" : "attachment";
    const nombreArchivo = `Dictamen_MiAmbiente_Exp_${solicitud.id}_${firmas.folio}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `${disposicion}; filename="${nombreArchivo}"`,
    );
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("X-Dictamen-Folio", firmas.folio);
    res.setHeader("X-Dictamen-Verify-Path", verifyPath);

    return transmitirPdfEditorial({
      res,
      expediente,
      firmas,
      qrBuffer,
      urlVerificacion,
      usuarioEmisor: req.usuario,
      fechaEmision,
    });
  } catch (error) {
    console.error("Error en generarDictamenPdf:", error);
    if (!res.headersSent) {
      return res.status(500).json({
        ok: false,
        mensaje: "Error interno al generar el dictamen ambiental en PDF.",
      });
    }
    return undefined;
  }
};

/**
 * Sprint 10 - Track 3: Verificación pública de autenticidad y vigencia de un dictamen
 * GET /api/dictamenes/:id/verificar?folio=MIA-YYYY-NNNNN-XXXXXXXX-YYYYYYYY
 * Respuesta endurecida: cero datos personales/privados del promotor o evaluadores.
 */
const verificarDictamenPublico = async (req, res) => {
  try {
    const solicitudId = parsearIdSolicitud(req.params.id);
    const folioRecibido = String(req.query.folio || "")
      .trim()
      .toUpperCase();

    if (!solicitudId || !folioRecibido) {
      return res.status(400).json({
        ok: false,
        autentico: false,
        vigente: false,
        estado_verificacion: "PARAMETROS_INVALIDOS",
        mensaje:
          "Debe proporcionar el ID del expediente y el folio oficial del dictamen.",
      });
    }

    const match = folioRecibido.match(FOLIO_REGEX);
    if (!match) {
      return res.status(400).json({
        ok: false,
        autentico: false,
        vigente: false,
        estado_verificacion: "FORMATO_INVALIDO",
        mensaje:
          "El formato del folio no es válido. Formato esperado: MIA-AAAA-NNNNN-XXXXXXXX-YYYYYYYY.",
      });
    }

    const [, folioAnio, folioIdPadded, folioSigIdentidad, folioSigEstado] =
      match;

    const respuestaInvalida = {
      ok: false,
      autentico: false,
      vigente: false,
      estado_verificacion: "INVALIDO",
      mensaje:
        "El folio proporcionado no corresponde a un dictamen válido emitido por MiAmbiente.",
    };

    // Validación temprana de consistencia entre ID de ruta y ID incrustado en el folio
    if (Number(folioIdPadded) !== solicitudId) {
      return res.status(404).json(respuestaInvalida);
    }

    // Consulta estrictamente de solo lectura sin exponer PII
    const [solicitudes] = await pool.query(
      `SELECT id, usuario_id, nombre_proyecto, sector, ubicacion, tipo_permiso,
              estado, categoria_ambiental, puntaje_impacto,
              fecha_creacion, fecha_actualizacion
       FROM solicitudes
       WHERE id = ?`,
      [solicitudId],
    );

    if (solicitudes.length === 0) {
      return res.status(404).json(respuestaInvalida);
    }

    const solicitud = solicitudes[0];

    const [checklist] = await pool.query(
      `SELECT obligatorio, cumplido
       FROM checklist_requisitos
       WHERE solicitud_id = ?`,
      [solicitudId],
    );

    const [clasificaciones] = await pool.query(
      `SELECT fecha_evaluacion
       FROM clasificaciones_ambientales
       WHERE solicitud_id = ?`,
      [solicitudId],
    );

    const progreso = calcularProgresoChecklist(checklist);
    const esperado = generarFirmasFolio(solicitud, progreso);

    const identidadValida =
      folioAnio === esperado.anio &&
      compararHexSeguro(folioSigIdentidad, esperado.sigIdentidad);

    if (!identidadValida) {
      return res.status(404).json(respuestaInvalida);
    }

    const vigente = compararHexSeguro(folioSigEstado, esperado.sigEstado);
    const { esResolucionFinal, tituloDocumento } =
      obtenerTipoDocumentoPorEstado(solicitud.estado);

    return res.status(200).json({
      ok: true,
      autentico: true,
      vigente,
      estado_verificacion: vigente ? "VIGENTE" : "DESACTUALIZADO",
      mensaje: vigente
        ? "Dictamen auténtico y vigente. Coincide con el registro oficial actual de MiAmbiente."
        : "El folio fue emitido legítimamente por MiAmbiente, pero el expediente ha registrado actualizaciones posteriores a su emisión.",
      dictamen: {
        expediente_id: Number(solicitud.id),
        folio_verificado: folioRecibido,
        tipo_documento_actual: tituloDocumento,
        es_resolucion_final: esResolucionFinal,
        nombre_proyecto: solicitud.nombre_proyecto,
        sector: solicitud.sector,
        ubicacion: solicitud.ubicacion,
        tipo_permiso: solicitud.tipo_permiso,
        estado: solicitud.estado,
        categoria_ambiental: solicitud.categoria_ambiental || "Pendiente",
        puntaje_impacto:
          solicitud.puntaje_impacto !== null &&
          typeof solicitud.puntaje_impacto !== "undefined"
            ? Number(solicitud.puntaje_impacto)
            : null,
        fecha_evaluacion_ambiental: clasificaciones[0]
          ? clasificaciones[0].fecha_evaluacion
          : null,
        progreso_checklist: progreso,
        fecha_creacion: solicitud.fecha_creacion,
        fecha_actualizacion: solicitud.fecha_actualizacion,
        verificado_en: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Error en verificarDictamenPublico:", error);
    return res.status(500).json({
      ok: false,
      autentico: false,
      vigente: false,
      estado_verificacion: "ERROR_SERVIDOR",
      mensaje: "Error interno al verificar el folio del dictamen ambiental.",
    });
  }
};

module.exports = {
  generarDictamenPdf,
  verificarDictamenPublico,
  generarFirmasFolio,
  calcularProgresoChecklist,
};

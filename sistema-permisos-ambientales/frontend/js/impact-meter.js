/**
 * Sprint 9 - Motor de Medición Ambiental en Tiempo Real (Live Impact Meter)
 * Espacio de nombres global: window.MiAmbienteImpactMeter
 * Espejo determinista 1:1 de backend/controllers/clasificacionController.js
 * (Ley 41 de 1998 y Decreto Ejecutivo 123) para respuesta instantánea a 60 FPS
 * sin consumir cuota de rate-limiting en cada movimiento del usuario.
 */
(function (global) {
  "use strict";

  const GAUGE_RADIUS = 92;
  const GAUGE_ARC_LENGTH = Math.PI * GAUGE_RADIUS; // ~289.03

  const MAPA_HIDRICO = {
    ninguna: { pts: 0, label: "Ninguna" },
    baja: { pts: 5, label: "Baja" },
    media: { pts: 15, label: "Media" },
    alta: { pts: 25, label: "Alta" },
  };

  const MAPA_FORESTAL = {
    ninguna: { pts: 0, label: "Ninguna" },
    baja: { pts: 5, label: "Baja" },
    media: { pts: 15, label: "Media" },
    alta: { pts: 20, label: "Alta" },
  };

  const MAPA_EMISIONES = {
    ninguno: { pts: 0, label: "Ninguno" },
    bajo: { pts: 4, label: "Bajo" },
    medio: { pts: 10, label: "Medio" },
    alto: { pts: 15, label: "Alto" },
  };

  const MAPA_AREAS = {
    mayor_5km: { pts: 0, label: "> 5 km" },
    entre_1_5km: { pts: 10, label: "1 - 5 km" },
    menor_1km: { pts: 20, label: "< 1 km" },
    dentro_area: { pts: 35, label: "Dentro de SINAP" },
  };

  const MAPA_SOCIAL = {
    bajo: { pts: 2, label: "Bajo" },
    medio: { pts: 8, label: "Medio" },
    alto: { pts: 15, label: "Alto" },
  };

  function escapeText(value) {
    if (
      global.MiAmbienteUI &&
      typeof global.MiAmbienteUI.escapeHtml === "function"
    ) {
      return global.MiAmbienteUI.escapeHtml(value);
    }
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Calcula el dictamen ambiental preliminar localmente con paridad exacta al backend.
   */
  function calcularDictamenLocal(datos) {
    const input = datos || {};
    let puntaje = 0;
    const razones = [];
    const reglasCriticas = [];

    // 1. Extensión del proyecto en hectáreas (máx. 25 pts)
    const hectareasRaw = parseFloat(input.extension_hectareas);
    const hectareas =
      Number.isFinite(hectareasRaw) && hectareasRaw >= 0 ? hectareasRaw : 0;
    let ptsHectareas = 3;

    if (hectareas > 50) {
      ptsHectareas = 25;
      razones.push(
        `Extensión mayor a 50 ha (${hectareas} ha) genera alteración territorial significativa (+25 pts).`,
      );
    } else if (hectareas >= 10) {
      ptsHectareas = 15;
      razones.push(
        `Extensión intermedia de ${hectareas} ha con impacto moderado de uso de suelo (+15 pts).`,
      );
    } else if (hectareas >= 2) {
      ptsHectareas = 8;
      razones.push(
        `Extensión menor (${hectareas} ha) de impacto localizado (+8 pts).`,
      );
    } else {
      ptsHectareas = 3;
      razones.push(
        `Extensión reducida (${hectareas} ha) de bajo impacto espacial (+3 pts).`,
      );
    }
    puntaje += ptsHectareas;

    // 2. Afectación hídrica (máx. 25 pts)
    const hidricaInfo =
      MAPA_HIDRICO[input.afectacion_hidrica] || MAPA_HIDRICO.ninguna;
    puntaje += hidricaInfo.pts;
    if (hidricaInfo.pts >= 15) {
      razones.push(
        `Afectación hídrica ${String(input.afectacion_hidrica).toUpperCase()} requiere plan de manejo de cuencas (+${hidricaInfo.pts} pts).`,
      );
    }

    // 3. Afectación forestal y biodiversidad (máx. 20 pts)
    const forestalInfo =
      MAPA_FORESTAL[input.afectacion_forestal] || MAPA_FORESTAL.ninguna;
    puntaje += forestalInfo.pts;
    if (forestalInfo.pts >= 15) {
      razones.push(
        `Intervención sobre cobertura boscosa (${String(input.afectacion_forestal).toUpperCase()}) sujeta a compensación ecológica (+${forestalInfo.pts} pts).`,
      );
    }

    // 4. Emisiones, ruido y efluentes (máx. 15 pts)
    const emisionesInfo =
      MAPA_EMISIONES[input.nivel_emisiones] || MAPA_EMISIONES.ninguno;
    puntaje += emisionesInfo.pts;
    if (emisionesInfo.pts >= 10) {
      razones.push(
        `Emisiones/efluentes de nivel ${String(input.nivel_emisiones).toUpperCase()} requieren monitoreo continuo (+${emisionesInfo.pts} pts).`,
      );
    }

    // 5. Proximidad a áreas protegidas SINAP (máx. 35 pts)
    const areasInfo =
      MAPA_AREAS[input.cercania_areas_protegidas] || MAPA_AREAS.mayor_5km;
    puntaje += areasInfo.pts;
    if (
      input.cercania_areas_protegidas === "dentro_area" ||
      input.cercania_areas_protegidas === "menor_1km"
    ) {
      razones.push(
        `Proximidad crítica a Área Protegida SINAP (${input.cercania_areas_protegidas}) (+${areasInfo.pts} pts).`,
      );
    }

    // 6. Riesgo socioambiental (máx. 15 pts)
    const socialInfo = MAPA_SOCIAL[input.riesgo_social] || MAPA_SOCIAL.bajo;
    puntaje += socialInfo.pts;
    if (socialInfo.pts >= 8) {
      razones.push(
        `Riesgo social ${String(input.riesgo_social).toUpperCase()} exige proceso de participación ciudadana (+${socialInfo.pts} pts).`,
      );
    }

    // 7. Manejo de residuos peligrosos (máx. 15 pts)
    const residuosPeligrosos = Boolean(
      input.manejo_residuos_peligrosos === true ||
      input.manejo_residuos_peligrosos === 1 ||
      input.manejo_residuos_peligrosos === "1" ||
      input.manejo_residuos_peligrosos === "true",
    );
    const ptsResiduos = residuosPeligrosos ? 15 : 0;
    puntaje += ptsResiduos;
    if (residuosPeligrosos) {
      razones.push(
        "Incluye manejo de residuos/sustancias peligrosas (+15 pts).",
      );
    }

    // Reglas críticas de corte directo a Categoría III
    if (input.cercania_areas_protegidas === "dentro_area") {
      reglasCriticas.push(
        "Corte directo a Categoría III: el proyecto se ubica dentro de un Área Protegida del SINAP.",
      );
    }
    if (
      input.afectacion_hidrica === "alta" &&
      input.afectacion_forestal === "alta"
    ) {
      reglasCriticas.push(
        "Corte directo a Categoría III: afectación hídrica ALTA combinada con afectación forestal ALTA.",
      );
    }

    let categoria = "Categoría I";
    let nivel = 1;
    let resumenCorto =
      "Bajo impacto. Requiere Declaración Jurada EsIA Categoría I y Buenas Prácticas Ambientales.";
    let resumenNormativo =
      "CATEGORÍA I (Ley 41 de 1998): El proyecto no genera impactos ambientales negativos significativos. Requiere Declaración Jurada de Estudio de Impacto Ambiental Categoría I y cumplimiento de Buenas Prácticas Ambientales.";

    if (puntaje >= 65 || reglasCriticas.length > 0) {
      categoria = "Categoría III";
      nivel = 3;
      resumenCorto =
        "Impacto significativo. Exige EsIA Categoría III exhaustivo, Foro Público obligatorio y PMA detallado.";
      resumenNormativo =
        "CATEGORÍA III (Ley 41 de 1998): El proyecto genera impactos ambientales negativos significativos cuantitativos o cualitativos. Requiere Estudio de Impacto Ambiental (EsIA) exhaustivo, Foro Público obligatorio y Plan de Manejo Ambiental detallado.";
    } else if (puntaje >= 30) {
      categoria = "Categoría II";
      nivel = 2;
      resumenCorto =
        "Impacto moderado y localizado. Requiere EsIA Categoría II y consulta comunitaria.";
      resumenNormativo =
        "CATEGORÍA II (Ley 41 de 1998): El proyecto ocasiona impactos ambientales negativos de carácter moderado y localizados, los cuales pueden ser mitigados con medidas de fácil aplicación. Requiere EsIA Categoría II y consulta comunitaria.";
    }

    const justificacion_tecnica = `${resumenNormativo} Factores ponderados (Puntaje: ${puntaje} pts): ${razones.join(" ")}`;

    const desglose = [
      {
        clave: "extension_hectareas",
        etiqueta: "Extensión Territorial",
        valorTexto: `${hectareas} ha`,
        puntos: ptsHectareas,
        maxPuntos: 25,
      },
      {
        clave: "afectacion_hidrica",
        etiqueta: "Cuerpos Hídricos",
        valorTexto: hidricaInfo.label,
        puntos: hidricaInfo.pts,
        maxPuntos: 25,
      },
      {
        clave: "afectacion_forestal",
        etiqueta: "Cobertura Forestal",
        valorTexto: forestalInfo.label,
        puntos: forestalInfo.pts,
        maxPuntos: 20,
      },
      {
        clave: "cercania_areas_protegidas",
        etiqueta: "Proximidad SINAP",
        valorTexto: areasInfo.label,
        puntos: areasInfo.pts,
        maxPuntos: 35,
      },
      {
        clave: "nivel_emisiones",
        etiqueta: "Emisiones y Efluentes",
        valorTexto: emisionesInfo.label,
        puntos: emisionesInfo.pts,
        maxPuntos: 15,
      },
      {
        clave: "riesgo_social",
        etiqueta: "Riesgo Socioambiental",
        valorTexto: socialInfo.label,
        puntos: socialInfo.pts,
        maxPuntos: 15,
      },
      {
        clave: "manejo_residuos_peligrosos",
        etiqueta: "Residuos Peligrosos",
        valorTexto: residuosPeligrosos ? "Sí incluye" : "No aplica",
        puntos: ptsResiduos,
        maxPuntos: 15,
      },
    ];

    return {
      puntaje_total: puntaje,
      categoria_resultante: categoria,
      categoria_nivel: nivel,
      resumen_corto: resumenCorto,
      resumen_normativo: resumenNormativo,
      justificacion_tecnica,
      razones,
      reglas_criticas: reglasCriticas,
      residuosPeligrosos: residuosPeligrosos ? 1 : 0,
      desglose,
    };
  }

  /**
   * Actualiza el panel visual Live Impact Meter (tacómetro SVG + alertas + desglose de factores).
   */
  function renderMeter(refs, dictamen) {
    if (!refs || !dictamen) return;

    const {
      cardEl,
      arcEl,
      scoreEl,
      categoryBadgeEl,
      summaryEl,
      criticalAlertEl,
      factorsListEl,
    } = refs;

    // 1. Estado semántico de la tarjeta (color del tacómetro y barras)
    if (cardEl) {
      cardEl.classList.remove("is-cat-1", "is-cat-2", "is-cat-3");
      cardEl.classList.add(`is-cat-${dictamen.categoria_nivel}`);
    }

    // 2. Arco semicircular SVG (escala visual 0..100 pts; corte crítico llena al menos 72% para señal visual inequívoca)
    if (arcEl) {
      const puntajeVisual =
        dictamen.reglas_criticas.length > 0
          ? Math.max(dictamen.puntaje_total, 72)
          : dictamen.puntaje_total;
      const pctArco = Math.max(3, Math.min(100, puntajeVisual));
      const offset = GAUGE_ARC_LENGTH * (1 - pctArco / 100);

      arcEl.style.strokeDasharray = `${GAUGE_ARC_LENGTH.toFixed(2)}`;
      arcEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
    }

    // 3. Contador de puntaje y badge de categoría
    if (scoreEl) {
      scoreEl.textContent = String(dictamen.puntaje_total);
    }

    if (categoryBadgeEl) {
      categoryBadgeEl.textContent = dictamen.categoria_resultante;
      categoryBadgeEl.className =
        global.MiAmbienteUI && global.MiAmbienteUI.getCategoriaBadgeClass
          ? global.MiAmbienteUI.getCategoriaBadgeClass(
              dictamen.categoria_resultante,
            )
          : `badge cat-${dictamen.categoria_nivel === 3 ? "III" : dictamen.categoria_nivel === 2 ? "II" : "I"}`;
    }

    if (summaryEl) {
      summaryEl.textContent = dictamen.resumen_corto;
    }

    // 4. Alerta de corte directo (SINAP o impacto ecosistémico combinado)
    if (criticalAlertEl) {
      if (dictamen.reglas_criticas.length > 0) {
        criticalAlertEl.textContent = dictamen.reglas_criticas.join(" ");
        criticalAlertEl.style.display = "block";
      } else {
        criticalAlertEl.textContent = "";
        criticalAlertEl.style.display = "none";
      }
    }

    // 5. Desglose reactivo de los 7 vectores de impacto
    if (factorsListEl) {
      factorsListEl.innerHTML = dictamen.desglose
        .map((item) => {
          const pct = Math.min(
            100,
            Math.round((item.puntos / item.maxPuntos) * 100),
          );
          return `
            <div class="impact-factor-row">
              <div class="impact-factor-head">
                <span>${escapeText(item.etiqueta)} <small class="table-subtext">(${escapeText(item.valorTexto)})</small></span>
                <span class="impact-factor-pts">+${item.puntos} pts</span>
              </div>
              <div class="factor-bar-wrap" aria-hidden="true">
                <div class="factor-bar-fill" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  global.MiAmbienteImpactMeter = {
    GAUGE_RADIUS,
    GAUGE_ARC_LENGTH,
    calcularDictamenLocal,
    renderMeter,
  };
})(window);

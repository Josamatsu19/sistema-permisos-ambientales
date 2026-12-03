/**
 * Sprint 10 Track 1 - Georreferenciacion interactiva local para MiAmbiente.
 * API publica: window.MiAmbienteGeoMap.mount(containerOrId, options).
 */
(function (global) {
  "use strict";

  const DEFAULT_CENTER = { lat: 8.538, lng: -80.7821 };
  const LEAFLET_VERSION = "1.9.4";
  const LEAFLET_CSS_ID = "miambiente-leaflet-css";
  const LEAFLET_SCRIPT_ID = "miambiente-leaflet-script";
  const EARTH_RADIUS_KM = 6371.0088;
  const BASIN_NEARBY_KM = 5;
  let leafletPromise = null;
  let instanceSequence = 0;

  function escapeHtml(value) {
    if (
      global.MiAmbienteUI &&
      typeof global.MiAmbienteUI.escapeHtml === "function"
    ) {
      return global.MiAmbienteUI.escapeHtml(value);
    }
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function ensureLeaflet() {
    if (global.L && typeof global.L.map === "function") {
      return Promise.resolve(global.L);
    }
    if (leafletPromise) return leafletPromise;

    leafletPromise = new Promise(function (resolve, reject) {
      let script = document.getElementById(LEAFLET_SCRIPT_ID);
      let settled = false;
      const timeoutId = global.setTimeout(function () {
        finish(new Error("Tiempo de espera agotado al cargar Leaflet."));
      }, 15000);

      function finish(error) {
        if (settled) return;
        settled = true;
        global.clearTimeout(timeoutId);
        if (error) {
          leafletPromise = null;
          reject(error);
          return;
        }
        resolve(global.L);
      }

      if (!document.getElementById(LEAFLET_CSS_ID)) {
        const link = document.createElement("link");
        link.id = LEAFLET_CSS_ID;
        link.rel = "stylesheet";
        link.href =
          "https://unpkg.com/leaflet@" +
          LEAFLET_VERSION +
          "/dist/leaflet.css";
        link.onerror = function () {
          finish(new Error("No se pudo cargar el estilo de Leaflet."));
        };
        document.head.appendChild(link);
      }

      if (!script) {
        script = document.createElement("script");
        script.id = LEAFLET_SCRIPT_ID;
        script.src =
          "https://unpkg.com/leaflet@" +
          LEAFLET_VERSION +
          "/dist/leaflet.js";
        script.async = true;
        script.onerror = function () {
          finish(new Error("No se pudo cargar Leaflet desde el CDN."));
        };
        script.onload = function () {
          if (global.L && typeof global.L.map === "function") {
            finish(null);
          } else {
            finish(new Error("La carga de Leaflet no produjo una API valida."));
          }
        };
        document.head.appendChild(script);
        return;
      }

      if (global.L && typeof global.L.map === "function") {
        finish(null);
      } else {
        script.addEventListener(
          "load",
          function () {
            if (global.L && typeof global.L.map === "function") finish(null);
            else finish(new Error("La API de Leaflet no esta disponible."));
          },
          { once: true },
        );
        script.addEventListener(
          "error",
          function () {
            finish(new Error("No se pudo cargar Leaflet desde el CDN."));
          },
          { once: true },
        );
      }
    });

    return leafletPromise;
  }

  function validCoords(lat, lng) {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  }

  function distanceHaversineKm(a, b) {
    const toRadians = Math.PI / 180;
    const lat1 = a.lat * toRadians;
    const lat2 = b.lat * toRadians;
    const deltaLat = (b.lat - a.lat) * toRadians;
    const deltaLng = (b.lng - a.lng) * toRadians;
    const sinLat = Math.sin(deltaLat / 2);
    const sinLng = Math.sin(deltaLng / 2);
    const h =
      sinLat * sinLat +
      Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, h)));
  }

  function pointOnSegment(point, start, end) {
    const epsilon = 1e-10;
    const cross =
      (point.lng - start.lng) * (end.lat - start.lat) -
      (point.lat - start.lat) * (end.lng - start.lng);
    if (Math.abs(cross) > epsilon) return false;
    return (
      point.lng >= Math.min(start.lng, end.lng) - epsilon &&
      point.lng <= Math.max(start.lng, end.lng) + epsilon &&
      point.lat >= Math.min(start.lat, end.lat) - epsilon &&
      point.lat <= Math.max(start.lat, end.lat) + epsilon
    );
  }

  function pointInRing(point, ring) {
    if (!Array.isArray(ring) || ring.length < 3) return false;
    let inside = false;

    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const current = { lng: ring[i][0], lat: ring[i][1] };
      const previous = { lng: ring[j][0], lat: ring[j][1] };
      if (pointOnSegment(point, previous, current)) return true;

      const crosses =
        current.lat > point.lat !== previous.lat > point.lat &&
        point.lng <
          ((previous.lng - current.lng) * (point.lat - current.lat)) /
            (previous.lat - current.lat) +
            current.lng;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function pointInPolygon(point, polygon) {
    if (!Array.isArray(polygon) || polygon.length === 0) return false;
    if (!pointInRing(point, polygon[0])) return false;
    for (let i = 1; i < polygon.length; i += 1) {
      if (pointInRing(point, polygon[i])) return false;
    }
    return true;
  }

  function pointInGeometry(point, geometry) {
    if (!geometry || !geometry.coordinates) return false;
    if (geometry.type === "Polygon") {
      return pointInPolygon(point, geometry.coordinates);
    }
    if (geometry.type === "MultiPolygon") {
      return geometry.coordinates.some(function (polygon) {
        return pointInPolygon(point, polygon);
      });
    }
    return false;
  }

  function nearestOnSegmentKm(point, start, end) {
    const radians = Math.PI / 180;
    const referenceLatitude = point.lat * radians;
    const startX =
      (((start[0] - point.lng + 540) % 360) - 180) *
      radians *
      EARTH_RADIUS_KM *
      Math.cos(referenceLatitude);
    const startY = (start[1] - point.lat) * radians * EARTH_RADIUS_KM;
    const endX =
      (((end[0] - point.lng + 540) % 360) - 180) *
      radians *
      EARTH_RADIUS_KM *
      Math.cos(referenceLatitude);
    const endY = (end[1] - point.lat) * radians * EARTH_RADIUS_KM;
    const segmentX = endX - startX;
    const segmentY = endY - startY;
    const lengthSquared = segmentX * segmentX + segmentY * segmentY;
    const projection =
      lengthSquared === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              -(startX * segmentX + startY * segmentY) / lengthSquared,
            ),
          );
    const closest = {
      lng: point.lng + (startX + projection * segmentX) / (EARTH_RADIUS_KM * Math.cos(referenceLatitude) * radians),
      lat: point.lat + (startY + projection * segmentY) / (EARTH_RADIUS_KM * radians),
    };
    return distanceHaversineKm(point, closest);
  }

  function distanceToRingKm(point, ring) {
    if (!Array.isArray(ring) || ring.length < 2) return Infinity;
    let minimum = Infinity;
    for (let i = 0; i < ring.length - 1; i += 1) {
      minimum = Math.min(
        minimum,
        nearestOnSegmentKm(point, ring[i], ring[i + 1]),
      );
    }
    if (ring.length > 2) {
      minimum = Math.min(
        minimum,
        nearestOnSegmentKm(point, ring[ring.length - 1], ring[0]),
      );
    }
    return minimum;
  }

  function distanceToGeometryKm(point, geometry) {
    if (!geometry || !geometry.coordinates) return Infinity;
    const polygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.type === "MultiPolygon"
          ? geometry.coordinates
          : [];
    let minimum = Infinity;

    polygons.forEach(function (polygon) {
      if (pointInPolygon(point, polygon)) {
        minimum = 0;
        return;
      }
      polygon.forEach(function (ring) {
        minimum = Math.min(minimum, distanceToRingKm(point, ring));
      });
    });
    return minimum;
  }

  function roundedDistance(distance) {
    return Number.isFinite(distance) ? Number(distance.toFixed(2)) : null;
  }

  function classifySinap(distance, inside) {
    if (inside) return "dentro_area";
    if (distance < 1) return "menor_1km";
    if (distance <= 5) return "entre_1_5km";
    return "mayor_5km";
  }

  function normalizeFeature(feature) {
    if (
      !feature ||
      feature.type !== "Feature" ||
      !feature.properties ||
      !feature.geometry ||
      !["Polygon", "MultiPolygon"].includes(feature.geometry.type)
    ) {
      return false;
    }
    return (
      feature.properties.tipo === "area_protegida" ||
      feature.properties.tipo === "cuenca_hidrografica"
    );
  }

  function analyzeLocation(point, features) {
    const sinap = [];
    const basins = [];

    features.forEach(function (feature) {
      if (!normalizeFeature(feature)) return;
      const item = {
        feature: feature,
        distance: distanceToGeometryKm(point, feature.geometry),
        inside: pointInGeometry(point, feature.geometry),
      };
      if (feature.properties.tipo === "area_protegida") sinap.push(item);
      else basins.push(item);
    });

    sinap.sort(function (a, b) {
      return a.distance - b.distance;
    });
    basins.sort(function (a, b) {
      return a.distance - b.distance;
    });

    const closestSinap = sinap[0] || null;
    const closestBasin = basins[0] || null;
    const insideSinap = sinap.some(function (item) {
      return item.inside;
    });
    const insideBasin = basins.some(function (item) {
      return item.inside;
    });
    const closestReference =
      [closestSinap, closestBasin]
        .filter(Boolean)
        .sort(function (a, b) {
          return a.distance - b.distance;
        })[0] || null;
    const referenceProperties = closestReference
      ? closestReference.feature.properties
      : null;
    const sinapDistance = closestSinap ? closestSinap.distance : Infinity;
    const basinDistance = closestBasin ? closestBasin.distance : Infinity;

    return {
      lat: Number(point.lat.toFixed(6)),
      lng: Number(point.lng.toFixed(6)),
      ubicacionSugerida: referenceProperties
        ? "Referencia aproximada: " +
          String(referenceProperties.provincia || "Panama") +
          " — " +
          String(referenceProperties.nombre || "zona ambiental")
        : "Panama (referencia geografica no disponible)",
      areaProtegidaMasCercana: closestSinap
        ? {
            nombre: String(closestSinap.feature.properties.nombre || ""),
            provincia: String(closestSinap.feature.properties.provincia || ""),
            distanciaKm: roundedDistance(sinapDistance),
          }
        : null,
      distanciaSinapKm: Number.isFinite(sinapDistance)
        ? roundedDistance(sinapDistance)
        : null,
      cercania_areas_protegidas: closestSinap
        ? classifySinap(sinapDistance, insideSinap)
        : null,
      cuencaDetectada: closestBasin
        ? {
            nombre: String(closestBasin.feature.properties.nombre || ""),
            provincia: String(closestBasin.feature.properties.provincia || ""),
            distanciaKm: roundedDistance(basinDistance),
            dentro: insideBasin,
            proxima: insideBasin || basinDistance <= BASIN_NEARBY_KM,
          }
        : null,
      dentroSinap: insideSinap,
      calculoDisponible: Boolean(closestSinap),
      precisionGeografica: "aproximada",
    };
  }

  function mount(containerOrId, options) {
    const settings = Object.assign(
      {
        initialCoords: null,
        readOnly: false,
        geojsonUrl: "data/panama-ambiental.geojson",
        onLocationChange: null,
      },
      options || {},
    );
    const container =
      typeof containerOrId === "string"
        ? document.getElementById(containerOrId)
        : containerOrId;

    if (!container || typeof container.appendChild !== "function") {
      throw new TypeError("El contenedor del mapa no existe o no es valido.");
    }

    const instanceId = "miambiente-geo-map-" + ++instanceSequence;
    const root = document.createElement("section");
    root.className = "miambiente-geo-map";
    root.dataset.geoMapInstance = instanceId;
    root.innerHTML =
      '<div class="miambiente-geo-map__layout">' +
      '  <div class="miambiente-geo-map__canvas-wrap">' +
      '    <p class="miambiente-geo-map__map-notice" data-role="map-notice" role="status" aria-live="polite"></p>' +
      '    <div class="miambiente-geo-map__canvas" data-role="map" role="region" aria-label="Mapa interactivo de referencias ambientales de Panama"></div>' +
      '    <div class="miambiente-geo-map__legend" aria-label="Leyenda del mapa">' +
      '      <span class="miambiente-geo-map__legend-item"><span class="miambiente-geo-map__legend-shape" aria-hidden="true"></span> Areas protegidas SINAP</span>' +
      '      <span class="miambiente-geo-map__legend-item"><span class="miambiente-geo-map__legend-shape miambiente-geo-map__legend-shape--basin" aria-hidden="true"></span> Cuencas hidrograficas</span>' +
      "    </div>" +
      "  </div>" +
      '  <aside class="miambiente-geo-map__panel" aria-label="Seleccion y proximidad ambiental">' +
      '    <h3 class="miambiente-geo-map__heading">Ubicacion del proyecto</h3>' +
      '    <div class="miambiente-geo-map__field-grid">' +
      '      <div class="miambiente-geo-map__field"><label for="' +
      instanceId +
      '-lat">Latitud</label><input id="' +
      instanceId +
      '-lat" data-role="lat" type="number" inputmode="decimal" min="-90" max="90" step="any" placeholder="8.538000" autocomplete="off"></div>' +
      '      <div class="miambiente-geo-map__field"><label for="' +
      instanceId +
      '-lng">Longitud</label><input id="' +
      instanceId +
      '-lng" data-role="lng" type="number" inputmode="decimal" min="-180" max="180" step="any" placeholder="-80.782100" autocomplete="off"></div>' +
      "    </div>" +
      '    <div class="miambiente-geo-map__actions">' +
      '      <button class="miambiente-geo-map__button miambiente-geo-map__button--primary" data-role="apply-coords" type="button">Aplicar coordenadas</button>' +
      '      <button class="miambiente-geo-map__button" data-role="locate" type="button">Usar mi ubicacion</button>' +
      "    </div>" +
      '    <fieldset class="miambiente-geo-map__layers">' +
      "      <legend>Capas del mapa</legend>" +
      '      <label class="miambiente-geo-map__layer-option"><input data-role="toggle-sinap" type="checkbox" checked><span class="miambiente-geo-map__swatch miambiente-geo-map__swatch--sinap" aria-hidden="true"></span> Areas protegidas SINAP</label>' +
      '      <label class="miambiente-geo-map__layer-option"><input data-role="toggle-basins" type="checkbox" checked><span class="miambiente-geo-map__swatch miambiente-geo-map__swatch--basin" aria-hidden="true"></span> Cuencas hidrograficas</label>' +
      "    </fieldset>" +
      '    <dl class="miambiente-geo-map__telemetry" aria-label="Resultado de proximidad ambiental">' +
      '      <div class="miambiente-geo-map__metric"><dt>Ubicacion sugerida</dt><dd data-role="location-result">Selecciona un punto</dd></div>' +
      '      <div class="miambiente-geo-map__metric"><dt>Area protegida mas cercana</dt><dd data-role="sinap-result">Sin calcular</dd></div>' +
      '      <div class="miambiente-geo-map__metric"><dt>Distancia SINAP / clasificacion</dt><dd data-role="distance-result">Sin calcular</dd></div>' +
      '      <div class="miambiente-geo-map__metric"><dt>Cuenca prioritaria</dt><dd data-role="basin-result">Sin calcular</dd></div>' +
      "    </dl>" +
      '    <p class="miambiente-geo-map__status" data-role="status" role="status" aria-live="polite">Cargando referencias geograficas locales...</p>' +
      '    <p class="miambiente-geo-map__fine-print">Capas generalizadas de demostracion; verifica los limites oficiales antes de tomar decisiones normativas.</p>' +
      "  </aside>" +
      "</div>";

    container.appendChild(root);

    const refs = {
      map: root.querySelector('[data-role="map"]'),
      mapNotice: root.querySelector('[data-role="map-notice"]'),
      latitude: root.querySelector('[data-role="lat"]'),
      longitude: root.querySelector('[data-role="lng"]'),
      apply: root.querySelector('[data-role="apply-coords"]'),
      locate: root.querySelector('[data-role="locate"]'),
      sinapToggle: root.querySelector('[data-role="toggle-sinap"]'),
      basinToggle: root.querySelector('[data-role="toggle-basins"]'),
      status: root.querySelector('[data-role="status"]'),
      locationResult: root.querySelector('[data-role="location-result"]'),
      sinapResult: root.querySelector('[data-role="sinap-result"]'),
      distanceResult: root.querySelector('[data-role="distance-result"]'),
      basinResult: root.querySelector('[data-role="basin-result"]'),
    };

    const interactionControls = [
      refs.latitude,
      refs.longitude,
      refs.apply,
      refs.locate,
    ];
    if (settings.readOnly) {
      interactionControls.forEach(function (control) {
        control.disabled = true;
      });
      refs.sinapToggle.disabled = false;
      refs.basinToggle.disabled = false;
    }

    let map = null;
    let marker = null;
    let sinapLayer = null;
    let basinLayer = null;
    let geoFeatures = [];
    let geoDataLoaded = false;
    let geoJsonPromise = null;
    let coords = null;
    let destroyed = false;
    let tileErrorShown = false;
    const cleanup = [];
    let lastResult = null;

    function listen(target, eventName, handler) {
      target.addEventListener(eventName, handler);
      cleanup.push(function () {
        target.removeEventListener(eventName, handler);
      });
    }

    function setStatus(message, kind) {
      refs.status.textContent = message;
      refs.status.dataset.kind = kind || "info";
    }

    function setMapNotice(message, kind) {
      refs.mapNotice.textContent = message;
      refs.mapNotice.dataset.kind = kind || "info";
      refs.mapNotice.classList.toggle("is-visible", Boolean(message));
    }

    function updateFields(point) {
      refs.latitude.value = point ? String(point.lat) : "";
      refs.longitude.value = point ? String(point.lng) : "";
    }

    function formatDistance(distance) {
      return Number.isFinite(distance)
        ? distance < 1
          ? Math.round(distance * 1000) + " m"
          : distance.toFixed(2) + " km"
        : "No disponible";
    }

    function renderAnalysis(result) {
      lastResult = result;
      refs.locationResult.textContent = result.ubicacionSugerida;

      if (result.areaProtegidaMasCercana) {
        refs.sinapResult.textContent =
          result.areaProtegidaMasCercana.nombre +
          " (" +
          result.areaProtegidaMasCercana.provincia +
          ")";
        refs.distanceResult.textContent =
          formatDistance(result.distanciaSinapKm) +
          " · " +
          result.cercania_areas_protegidas;
      } else {
        refs.sinapResult.textContent = "No hay capas SINAP disponibles";
        refs.distanceResult.textContent = "Calculo no disponible";
      }

      if (result.cuencaDetectada) {
        const basin = result.cuencaDetectada;
        refs.basinResult.textContent =
          basin.nombre +
          " · " +
          (basin.dentro
            ? "dentro de la cuenca"
            : basin.proxima
              ? "proxima (" + formatDistance(basin.distanciaKm) + ")"
              : formatDistance(basin.distanciaKm));
      } else {
        refs.basinResult.textContent = "No hay capas de cuencas disponibles";
      }

      setStatus(
        result.calculoDisponible
          ? "Proximidad calculada localmente con geometria aproximada."
          : "La geometria SINAP no esta disponible; no se asigna una categoria.",
        result.calculoDisponible ? "success" : "error",
      );

      if (typeof settings.onLocationChange === "function") {
        try {
          settings.onLocationChange(result);
        } catch (error) {
          console.error("Error en onLocationChange de MiAmbienteGeoMap:", error);
        }
      }
    }

    function renderUnavailableResult(point) {
      const result = {
        lat: Number(point.lat.toFixed(6)),
        lng: Number(point.lng.toFixed(6)),
        ubicacionSugerida: "Referencia geografica aproximada no disponible",
        areaProtegidaMasCercana: null,
        distanciaSinapKm: null,
        cercania_areas_protegidas: null,
        cuencaDetectada: null,
        dentroSinap: false,
        calculoDisponible: false,
        precisionGeografica: "no_disponible",
      };
      lastResult = result;
      refs.locationResult.textContent = result.ubicacionSugerida;
      refs.sinapResult.textContent = "No disponible";
      refs.distanceResult.textContent = "Sin capas locales";
      refs.basinResult.textContent = "Sin capas locales";
      if (typeof settings.onLocationChange === "function") {
        try {
          settings.onLocationChange(result);
        } catch (error) {
          console.error("Error en onLocationChange de MiAmbienteGeoMap:", error);
        }
      }
    }

    function updateMarker(point, pan) {
      coords = { lat: point.lat, lng: point.lng };
      updateFields(coords);

      if (map && global.L) {
        if (!marker) {
          marker = global.L.marker([coords.lat, coords.lng], {
            draggable: !settings.readOnly,
            keyboard: true,
            title: "Ubicacion seleccionada",
            alt: "Marcador de ubicacion del proyecto",
            icon: global.L.divIcon({
              className: "miambiente-geo-marker-icon",
              html: '<span class="miambiente-geo-map__leaflet-marker" aria-hidden="true"></span>',
              iconSize: [20, 20],
              iconAnchor: [10, 18],
            }),
          }).addTo(map);
          if (!settings.readOnly) {
            marker.on("dragend", function () {
              const position = marker.getLatLng();
              updateMarker({ lat: position.lat, lng: position.lng }, false);
            });
          }
        } else {
          marker.setLatLng([coords.lat, coords.lng]);
        }

        if (pan) map.panTo([coords.lat, coords.lng]);
      }

      if (geoDataLoaded) {
        renderAnalysis(analyzeLocation(coords, geoFeatures));
      } else {
        setStatus(
          "Coordenadas guardadas localmente; esperando las capas geograficas.",
          "info",
        );
        renderUnavailableResult(coords);
      }
    }

    function pointFromInputs() {
      const lat = Number(refs.latitude.value);
      const lng = Number(refs.longitude.value);
      if (
        refs.latitude.value.trim() === "" ||
        refs.longitude.value.trim() === "" ||
        !validCoords(lat, lng)
      ) {
        setStatus(
          "Ingresa latitud entre -90 y 90 y longitud entre -180 y 180.",
          "error",
        );
        return null;
      }
      return { lat: lat, lng: lng };
    }

    function applyInputs() {
      const point = pointFromInputs();
      if (!point) return;
      updateMarker(point, true);
    }

    function setLayerVisibility(layer, visible) {
      if (!map || !layer) return;
      if (visible && !map.hasLayer(layer)) layer.addTo(map);
      if (!visible && map.hasLayer(layer)) map.removeLayer(layer);
    }

    function featureStyle(feature) {
      const isProtected =
        feature &&
        feature.properties &&
        feature.properties.tipo === "area_protegida";
      const isDark =
        document.documentElement.getAttribute("data-theme") === "dark";
      const protectedColor = isDark ? "#ff887d" : "#c1493e";
      const basinColor = isDark ? "#70c4ff" : "#237bba";
      const color = isProtected ? protectedColor : basinColor;
      return {
        color: color,
        weight: 2,
        opacity: 0.9,
        fillColor: color,
        fillOpacity: isProtected ? 0.22 : 0.18,
      };
    }

    function featurePopup(feature) {
      const properties = feature.properties || {};
      const featureType =
        properties.tipo === "area_protegida"
          ? "Area protegida SINAP"
          : "Cuenca hidrografica";
      return (
        "<strong>" +
        escapeHtml(properties.nombre || "Referencia ambiental") +
        "</strong><br>" +
        escapeHtml(featureType) +
        "<br>" +
        escapeHtml(properties.provincia || "Provincia no indicada") +
        "<br><span>" +
        escapeHtml(properties.categoria_sensibilidad || "Sensibilidad no indicada") +
        "</span><br><small>" +
        escapeHtml(properties.descripcion || "") +
        "</small><br><small>Geometria aproximada de demostracion.</small>"
      );
    }

    function createGeoLayers() {
      if (!map || !global.L || sinapLayer || basinLayer) return;
      const sinapFeatures = geoFeatures.filter(function (feature) {
        return feature.properties.tipo === "area_protegida";
      });
      const basinFeatures = geoFeatures.filter(function (feature) {
        return feature.properties.tipo === "cuenca_hidrografica";
      });
      const layerOptions = {
        style: featureStyle,
        onEachFeature: function (feature, layer) {
          layer.bindPopup(featurePopup(feature));
        },
      };
      sinapLayer = global.L.geoJSON(sinapFeatures, layerOptions);
      basinLayer = global.L.geoJSON(basinFeatures, layerOptions);
      setLayerVisibility(sinapLayer, refs.sinapToggle.checked);
      setLayerVisibility(basinLayer, refs.basinToggle.checked);
    }

    function loadGeoJson() {
      if (geoJsonPromise) return geoJsonPromise;
      geoJsonPromise = global
        .fetch(settings.geojsonUrl, { credentials: "same-origin" })
        .then(function (response) {
          if (!response.ok) {
            throw new Error(
              "No se pudo cargar el GeoJSON local (HTTP " +
                response.status +
                ").",
            );
          }
          return response.json();
        })
        .then(function (data) {
          if (
            !data ||
            data.type !== "FeatureCollection" ||
            !Array.isArray(data.features)
          ) {
            throw new Error("El archivo local no tiene un FeatureCollection valido.");
          }
          geoFeatures = data.features.filter(normalizeFeature);
          if (geoFeatures.length === 0) {
            throw new Error("El GeoJSON no contiene areas o cuencas validas.");
          }
          geoDataLoaded = true;
          createGeoLayers();

          if (coords) renderAnalysis(analyzeLocation(coords, geoFeatures));
          else {
            setStatus(
              "Capas locales listas. Selecciona un punto para calcular proximidad.",
              "success",
            );
          }
        })
        .catch(function (error) {
          if (destroyed) return;
          setStatus(
            "Error al cargar las referencias locales: " + error.message,
            "error",
          );
          setMapNotice(
            "Las capas ambientales locales no estan disponibles. Puedes seguir seleccionando coordenadas, pero no se calculara proximidad.",
            "error",
          );
          if (coords) renderUnavailableResult(coords);
        });
      return geoJsonPromise;
    }

    function initializeMap(L) {
      if (destroyed) return;
      map = L.map(refs.map, {
        center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng],
        zoom: 7,
        minZoom: 5,
        maxZoom: 18,
        scrollWheelZoom: false,
        zoomControl: true,
      });

      const tiles = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
        },
      );
      tiles.on("tileerror", function () {
        if (tileErrorShown || destroyed) return;
        tileErrorShown = true;
        setMapNotice(
          "No fue posible cargar el mapa base. Las capas ambientales y la seleccion local siguen disponibles.",
          "error",
        );
      });
      tiles.addTo(map);
      createGeoLayers();
      map.on("click", function (event) {
        if (!settings.readOnly) {
          updateMarker(
            { lat: event.latlng.lat, lng: event.latlng.lng },
            false,
          );
        }
      });

      if (coords) {
        marker = L.marker([coords.lat, coords.lng], {
          draggable: !settings.readOnly,
          keyboard: true,
          title: "Ubicacion seleccionada",
          alt: "Marcador de ubicacion del proyecto",
          icon: L.divIcon({
            className: "miambiente-geo-marker-icon",
            html: '<span class="miambiente-geo-map__leaflet-marker" aria-hidden="true"></span>',
            iconSize: [20, 20],
            iconAnchor: [10, 18],
          }),
        }).addTo(map);
        if (!settings.readOnly) {
          marker.on("dragend", function () {
            const position = marker.getLatLng();
            updateMarker({ lat: position.lat, lng: position.lng }, false);
          });
        }
        map.setView([coords.lat, coords.lng], 10);
      }

      loadGeoJson();
    }

    listen(refs.apply, "click", applyInputs);
    listen(refs.latitude, "keydown", function (event) {
      if (event.key === "Enter") applyInputs();
    });
    listen(refs.longitude, "keydown", function (event) {
      if (event.key === "Enter") applyInputs();
    });
    listen(refs.sinapToggle, "change", function () {
      setLayerVisibility(sinapLayer, refs.sinapToggle.checked);
    });
    listen(refs.basinToggle, "change", function () {
      setLayerVisibility(basinLayer, refs.basinToggle.checked);
    });
    listen(refs.locate, "click", function () {
      if (!global.navigator.geolocation) {
        setStatus("Este navegador no ofrece geolocalizacion.", "error");
        return;
      }
      refs.locate.disabled = true;
      setStatus("Solicitando permiso de ubicacion al navegador...", "info");
      global.navigator.geolocation.getCurrentPosition(
        function (position) {
          refs.locate.disabled = Boolean(settings.readOnly);
          updateMarker(
            {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            },
            true,
          );
        },
        function (error) {
          refs.locate.disabled = Boolean(settings.readOnly);
          const messages = {
            1: "Permiso de ubicacion denegado. Puedes ingresar las coordenadas manualmente.",
            2: "La ubicacion no esta disponible. Intenta de nuevo o ingresa las coordenadas.",
            3: "La solicitud de ubicacion excedio el tiempo de espera.",
          };
          setStatus(
            messages[error.code] ||
              "No fue posible obtener la ubicacion del dispositivo.",
            "error",
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
      );
    });

    const themeObserver = new MutationObserver(function () {
      const theme = document.documentElement.getAttribute("data-theme");
      root.dataset.theme = theme === "dark" ? "dark" : "light";
      if (sinapLayer) sinapLayer.setStyle(featureStyle);
      if (basinLayer) basinLayer.setStyle(featureStyle);
      if (map) {
        global.requestAnimationFrame(function () {
          if (!destroyed && map) map.invalidateSize({ pan: false });
        });
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    if (
      settings.initialCoords &&
      validCoords(
        Number(settings.initialCoords.lat),
        Number(settings.initialCoords.lng),
      )
    ) {
      coords = {
        lat: Number(settings.initialCoords.lat),
        lng: Number(settings.initialCoords.lng),
      };
      updateFields(coords);
    }

    loadGeoJson();
    if (coords) renderUnavailableResult(coords);

    ensureLeaflet()
      .then(initializeMap)
      .catch(function (error) {
        if (destroyed) return;
        setMapNotice(
          "El mapa interactivo no esta disponible (posible falta de internet). La entrada manual de coordenadas sigue habilitada.",
          "error",
        );
        setStatus(error.message, "error");
        if (coords && geoDataLoaded) {
          renderAnalysis(analyzeLocation(coords, geoFeatures));
        }
      });

    const api = {
      setCoords: function (lat, lng) {
        const point = { lat: Number(lat), lng: Number(lng) };
        if (!validCoords(point.lat, point.lng)) {
          throw new TypeError("Las coordenadas deben estar dentro de los rangos WGS 84.");
        }
        updateMarker(point, true);
      },
      invalidateSize: function () {
        if (!map || destroyed) return;
        global.requestAnimationFrame(function () {
          if (!destroyed && map) map.invalidateSize({ pan: false });
        });
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        themeObserver.disconnect();
        cleanup.forEach(function (removeListener) {
          removeListener();
        });
        if (map) {
          map.off();
          map.remove();
          map = null;
        }
        if (root.parentNode) root.parentNode.removeChild(root);
      },
      getResult: function () {
        return lastResult;
      },
    };

    return api;
  }

  global.MiAmbienteGeoMap = {
    mount: mount,
    distanceHaversineKm: distanceHaversineKm,
    classifySinap: classifySinap,
  };
})(window);

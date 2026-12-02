/**
 * Sprint 8 - Inicialización síncrona de tema (Cero FOUC)
 * Se ejecuta en <head> antes del primer pintado del documento.
 */
(function () {
  var STORAGE_KEY = "miambiente_theme";
  var theme = "light";

  try {
    var saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "dark" || saved === "light") {
      theme = saved;
    } else if (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      theme = "dark";
    }
  } catch (err) {
    theme = "light";
  }

  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.colorScheme = theme;
})();

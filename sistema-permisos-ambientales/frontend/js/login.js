document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;

  // Verifica validez real del JWT (evita bucle infinito si el token expiró)
  if (UI.redirectIfAuthenticated("dashboard.html")) {
    return;
  }

  const formLogin = document.getElementById("formLogin");
  const alerta = document.getElementById("alertaLogin");
  const btnSubmit = document.getElementById("btnLoginSubmit");
  const inputEmail = document.getElementById("email");
  const inputPassword = document.getElementById("password");

  // Mostrar aviso amigable si el usuario fue redirigido por expiración de sesión (401)
  const params = new URLSearchParams(window.location.search);
  if (params.get("expired") === "1") {
    UI.showAlert(
      alerta,
      "Su sesión ha expirado o dejó de ser válida. Por favor, inicie sesión nuevamente.",
      "warning",
      6000,
    );
    if (window.history && typeof window.history.replaceState === "function") {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  formLogin.addEventListener("submit", async (e) => {
    e.preventDefault();
    alerta.style.display = "none";

    const email = inputEmail.value.trim();
    const password = inputPassword.value;

    if (!email || !password) {
      UI.showAlert(
        alerta,
        "Por favor ingrese su correo electrónico y contraseña.",
        "error",
      );
      if (!email) {
        inputEmail.focus();
      } else {
        inputPassword.focus();
      }
      return;
    }

    UI.setButtonLoading(btnSubmit, true, "Verificando credenciales...");

    try {
      const { ok, data } = await UI.apiFetch("/auth/login", {
        method: "POST",
        auth: false,
        skipAuthRedirect: true,
        body: JSON.stringify({ email, password }),
      });

      if (!ok || !data || !data.token) {
        UI.showAlert(
          alerta,
          (data && data.mensaje) ||
            "Credenciales inválidas. Intente nuevamente.",
          "error",
        );
        UI.setButtonLoading(btnSubmit, false);
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      UI.showToast(
        "Acceso concedido. Cargando panel ambiental...",
        "success",
        2000,
      );

      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 350);
    } catch (error) {
      UI.showAlert(
        alerta,
        "Error de conexión con el servidor. Verifique que la API esté activa.",
        "error",
      );
      UI.setButtonLoading(btnSubmit, false);
    }
  });
});

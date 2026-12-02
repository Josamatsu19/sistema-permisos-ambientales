document.addEventListener("DOMContentLoaded", () => {
  const UI = window.MiAmbienteUI;

  // Si ya existe una sesión JWT válida, redirigir directamente al panel
  if (UI.redirectIfAuthenticated("dashboard.html")) {
    return;
  }

  const formRegistro = document.getElementById("formRegistro");
  const alerta = document.getElementById("alertaRegistro");
  const btnSubmit = document.getElementById("btnRegistroSubmit");
  const inputNombre = document.getElementById("nombre");
  const inputEmail = document.getElementById("email");
  const inputPassword = document.getElementById("password");
  const selectRol = document.getElementById("rol");

  formRegistro.addEventListener("submit", async (e) => {
    e.preventDefault();
    alerta.style.display = "none";

    const nombre = inputNombre.value.trim();
    const email = inputEmail.value.trim();
    const password = inputPassword.value;
    const rol = selectRol.value;

    if (!nombre || !email || !password) {
      UI.showAlert(
        alerta,
        "Complete todos los campos obligatorios (nombre, correo y contraseña).",
        "error",
      );
      return;
    }

    if (password.length < 6) {
      UI.showAlert(
        alerta,
        "La contraseña debe tener al menos 6 caracteres.",
        "error",
      );
      inputPassword.focus();
      return;
    }

    UI.setButtonLoading(btnSubmit, true, "Registrando cuenta...");

    try {
      const { ok, data } = await UI.apiFetch("/auth/registro", {
        method: "POST",
        auth: false,
        skipAuthRedirect: true,
        body: JSON.stringify({ nombre, email, password, rol }),
      });

      if (!ok || !data || !data.token) {
        UI.showAlert(
          alerta,
          (data && data.mensaje) || "No se pudo completar el registro.",
          "error",
        );
        UI.setButtonLoading(btnSubmit, false);
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      UI.showAlert(
        alerta,
        "Registro exitoso. Redirigiendo al panel ambiental...",
        "success",
        2500,
      );

      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 750);
    } catch (error) {
      UI.showAlert(
        alerta,
        "Error de conexión al intentar registrar el usuario.",
        "error",
      );
      UI.setButtonLoading(btnSubmit, false);
    }
  });
});

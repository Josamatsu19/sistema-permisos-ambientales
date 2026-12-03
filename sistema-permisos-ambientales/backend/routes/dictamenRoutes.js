const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const dictamenController = require("../controllers/dictamenController");
const { verificarToken } = require("../middleware/authMiddleware");

// Rate limiting dedicado para el verificador público (anti-scraping / anti-fuerza bruta)
const verificarLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    autentico: false,
    vigente: false,
    estado_verificacion: "RATE_LIMIT",
    mensaje:
      "Demasiadas consultas de verificación desde esta dirección IP. Intente nuevamente en 15 minutos.",
  },
});

// Verificación pública mediante QR o consulta manual por ID + Folio (sin JWT)
router.get(
  "/:id/verificar",
  verificarLimiter,
  dictamenController.verificarDictamenPublico,
);

// Generación y descarga de Dictamen Ambiental Editorial en PDF (protegido con JWT y RBAC/anti-IDOR)
router.get("/:id/pdf", verificarToken, dictamenController.generarDictamenPdf);

module.exports = router;

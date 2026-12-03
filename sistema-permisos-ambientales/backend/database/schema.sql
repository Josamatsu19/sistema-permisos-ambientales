CREATE DATABASE IF NOT EXISTS sistema_permisos_ambientales
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sistema_permisos_ambientales;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password VARCHAR(255) NOT NULL,
  rol ENUM('solicitante', 'evaluador', 'admin') NOT NULL DEFAULT 'solicitante',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS solicitudes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NOT NULL,
  nombre_proyecto VARCHAR(255) NOT NULL,
  descripcion TEXT NOT NULL,
  ubicacion VARCHAR(255) NOT NULL,
  sector VARCHAR(100) NOT NULL,
  tipo_permiso VARCHAR(150) NOT NULL DEFAULT 'Estudio de Impacto Ambiental (EsIA)',
  estado VARCHAR(50) NOT NULL DEFAULT 'Enviada',
  evaluador_asignado_id INT UNSIGNED NULL,
  categoria_ambiental VARCHAR(30) NULL,
  puntaje_impacto INT NULL,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_solicitudes_usuario (usuario_id),
  KEY idx_solicitudes_evaluador (evaluador_asignado_id),
  KEY idx_solicitudes_estado (estado),
  CONSTRAINT fk_solicitudes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_solicitudes_evaluador FOREIGN KEY (evaluador_asignado_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS documentos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  solicitud_id INT UNSIGNED NOT NULL,
  nombre_original VARCHAR(255) NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  ruta_archivo VARCHAR(255) NOT NULL,
  tipo_mime VARCHAR(100) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  tipo_documento VARCHAR(150) NULL,
  subido_por INT UNSIGNED NULL,
  fecha_subida TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_documentos_solicitud (solicitud_id),
  KEY idx_documentos_usuario (subido_por),
  CONSTRAINT fk_documentos_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
  CONSTRAINT fk_documentos_usuario FOREIGN KEY (subido_por) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS observaciones_solicitud (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  solicitud_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NULL,
  tipo VARCHAR(100) NOT NULL DEFAULT 'Observación Técnica',
  comentario TEXT NOT NULL,
  resuelta TINYINT(1) NOT NULL DEFAULT 0,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_resolucion TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY idx_observaciones_solicitud (solicitud_id),
  KEY idx_observaciones_usuario (usuario_id),
  CONSTRAINT fk_observaciones_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
  CONSTRAINT fk_observaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS checklist_requisitos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  solicitud_id INT UNSIGNED NOT NULL,
  codigo_requisito VARCHAR(30) NOT NULL,
  nombre_requisito VARCHAR(255) NOT NULL,
  descripcion_requisito TEXT NULL,
  obligatorio TINYINT(1) NOT NULL DEFAULT 1,
  cumplido TINYINT(1) NOT NULL DEFAULT 0,
  observacion_verificacion TEXT NULL,
  verificado_por INT UNSIGNED NULL,
  fecha_verificacion TIMESTAMP NULL,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_checklist_solicitud (solicitud_id),
  KEY idx_checklist_verificador (verificado_por),
  UNIQUE KEY uq_checklist_solicitud_codigo (solicitud_id, codigo_requisito),
  CONSTRAINT fk_checklist_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
  CONSTRAINT fk_checklist_verificador FOREIGN KEY (verificado_por) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS clasificaciones_ambientales (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  solicitud_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NULL,
  extension_hectareas DECIMAL(12,4) NOT NULL DEFAULT 0,
  afectacion_hidrica VARCHAR(50) NOT NULL,
  afectacion_forestal VARCHAR(50) NOT NULL,
  nivel_emisiones VARCHAR(50) NOT NULL,
  cercania_areas_protegidas VARCHAR(50) NOT NULL,
  riesgo_social VARCHAR(50) NOT NULL,
  manejo_residuos_peligrosos TINYINT(1) NOT NULL DEFAULT 0,
  puntaje_total INT NOT NULL,
  categoria_resultante VARCHAR(30) NOT NULL,
  justificacion_tecnica TEXT NULL,
  fecha_evaluacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clasificacion_solicitud (solicitud_id),
  KEY idx_clasificacion_usuario (usuario_id),
  CONSTRAINT fk_clasificacion_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
  CONSTRAINT fk_clasificacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS historial_solicitudes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  solicitud_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NULL,
  accion VARCHAR(150) NOT NULL,
  estado_anterior VARCHAR(50) NULL,
  estado_nuevo VARCHAR(50) NULL,
  detalle TEXT NULL,
  ip_origen VARCHAR(45) NULL,
  fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_historial_solicitud (solicitud_id),
  KEY idx_historial_usuario (usuario_id),
  KEY idx_historial_fecha (fecha_registro),
  CONSTRAINT fk_historial_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
  CONSTRAINT fk_historial_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

ALTER TABLE socios ADD COLUMN numero INTEGER;          -- número en el registro de socios
ALTER TABLE socios ADD COLUMN estado TEXT NOT NULL DEFAULT 'vigente'
  CHECK (estado IN ('vigente', 'por_confirmar', 'baja'));
ALTER TABLE socios ADD COLUMN contacto TEXT;           -- persona de contacto (jurídicas)
ALTER TABLE socios ADD COLUMN asignado_a TEXT;         -- correo de quien le hace seguimiento
ALTER TABLE socios ADD COLUMN cuota_acordada INTEGER CHECK (cuota_acordada >= 0);
ALTER TABLE socios ADD COLUMN cuota_desde TEXT;        -- AAAA-MM

CREATE UNIQUE INDEX socios_numero ON socios (numero);

-- Historial de contactos: solo se agregan filas.
CREATE TABLE seguimientos (
  id        INTEGER PRIMARY KEY,
  socio_id  INTEGER NOT NULL REFERENCES socios (id),
  fecha     TEXT NOT NULL DEFAULT (datetime('now')),
  canal     TEXT NOT NULL CHECK (canal IN ('telefono', 'whatsapp', 'correo', 'en_persona', 'otro')),
  resultado TEXT NOT NULL CHECK (resultado IN
    ('sin_respuesta', 'en_conversacion', 'confirmado', 'quiere_retirarse', 'datos_erroneos')),
  nota      TEXT,
  autor     TEXT NOT NULL
);

CREATE INDEX seguimientos_socio ON seguimientos (socio_id, id);

-- Quién puede usar la app, además de pasar por Access. Correos en minúsculas.
CREATE TABLE usuarios (
  email  TEXT PRIMARY KEY,
  nombre TEXT
);

-- Cada asociación define sus propias categorías de socio.
CREATE TABLE tipos_socio (
  id         INTEGER PRIMARY KEY,
  nombre     TEXT NOT NULL UNIQUE,
  paga_cuota INTEGER NOT NULL DEFAULT 1 CHECK (paga_cuota IN (0, 1)),
  voz        INTEGER NOT NULL DEFAULT 1 CHECK (voz IN (0, 1)),
  voto       INTEGER NOT NULL DEFAULT 1 CHECK (voto IN (0, 1))
);

INSERT INTO tipos_socio (nombre) VALUES ('Socio');

CREATE TABLE socios (
  id              INTEGER PRIMARY KEY,
  tipo_id         INTEGER NOT NULL REFERENCES tipos_socio (id),
  persona         TEXT NOT NULL DEFAULT 'natural' CHECK (persona IN ('natural', 'juridica')),
  nombres         TEXT NOT NULL,              -- o razón social
  apellidos       TEXT,
  identificador   TEXT UNIQUE,                -- RUT, DNI, NIF, etc.
  email           TEXT,
  telefono        TEXT,
  direccion       TEXT,
  fecha_ingreso   TEXT,                       -- AAAA-MM-DD
  fecha_baja      TEXT,                       -- AAAA-MM-DD; NULL = vigente
  motivo_baja     TEXT,
  notas           TEXT,
  creado_en       TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en  TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT NOT NULL
);

-- Datos inventados para probar. No usar en producción.
INSERT INTO tipos_socio (nombre, paga_cuota, voz, voto) VALUES ('Honorario', 0, 1, 1);

INSERT INTO socios (tipo_id, nombres, apellidos, email, fecha_ingreso, actualizado_por)
VALUES
  (1, 'Ana', 'Ejemplo', 'ana@example.org', '2024-03-15', 'ejemplo'),
  (2, 'Bruno', 'Ficticio', 'bruno@example.org', '2025-07-01', 'ejemplo');

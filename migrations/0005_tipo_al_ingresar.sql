-- Si el tipo se puede elegir al crear un socio. Los demás se asignan después.
ALTER TABLE tipos_socio ADD COLUMN al_ingresar INTEGER NOT NULL DEFAULT 1 CHECK (al_ingresar IN (0, 1));

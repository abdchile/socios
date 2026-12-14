-- Qué personas admite cada tipo de socio. NULL: cualquiera.
ALTER TABLE tipos_socio ADD COLUMN persona TEXT CHECK (persona IN ('natural', 'juridica'));

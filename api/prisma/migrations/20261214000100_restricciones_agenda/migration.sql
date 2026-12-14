BEGIN;

-- Reglas adicionales de PostgreSQL que no genera prisma db push.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE citas ADD CHECK (fecha_fin > fecha_inicio),
 ADD CHECK (cita_anterior_id IS DISTINCT FROM id),
 ADD CONSTRAINT agenda_sin_cruces EXCLUDE USING gist
 (odontologo_id WITH =, tstzrange(fecha_inicio,fecha_fin,'[)') WITH &&)
 WHERE (estado IN ('PENDIENTE','CONFIRMADA','EN_ESPERA','EN_ATENCION'));
ALTER TABLE bloqueos_agenda ADD CHECK (fecha_fin > fecha_inicio);
ALTER TABLE horarios_clinica ADD CHECK (dia_semana BETWEEN 1 AND 7 AND hora_inicio < hora_fin);
ALTER TABLE horarios_odontologos ADD CHECK (dia_semana BETWEEN 1 AND 7 AND hora_inicio < hora_fin);
ALTER TABLE excepciones_horario ADD CHECK ((cerrado AND hora_inicio IS NULL AND hora_fin IS NULL) OR (NOT cerrado AND hora_inicio IS NOT NULL AND hora_fin IS NOT NULL AND hora_inicio < hora_fin));
ALTER TABLE servicios ADD CHECK (duracion_minutos > 0 AND ((tipo_precio='PREVIA_VALORACION' AND precio IS NULL) OR (tipo_precio<>'PREVIA_VALORACION' AND precio IS NOT NULL AND precio>=0)));
ALTER TABLE pacientes ADD CHECK (NOT acepta_recordatorios OR consentimiento_en IS NOT NULL);
ALTER TABLE configuracion_clinica ADD CHECK (anticipacion_minima_minutos>=0 AND dias_maximos_reserva>0 AND minutos_entre_citas>=0);
CREATE UNIQUE INDEX clinica_unica ON configuracion_clinica ((true));
CREATE UNIQUE INDEX asistente_unico ON configuracion_ia ((true));

COMMIT;

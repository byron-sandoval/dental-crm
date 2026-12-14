-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TipoPrecio" AS ENUM ('FIJO', 'DESDE', 'PREVIA_VALORACION');

-- CreateEnum
CREATE TYPE "Origen" AS ENUM ('WHATSAPP', 'PRESENCIAL', 'TELEFONO');

-- CreateEnum
CREATE TYPE "EstadoCita" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'EN_ESPERA', 'EN_ATENCION', 'COMPLETADA', 'CANCELADA', 'AUSENTE', 'REPROGRAMADA');

-- CreateEnum
CREATE TYPE "Actor" AS ENUM ('PACIENTE', 'USUARIO', 'IA', 'SISTEMA');

-- CreateEnum
CREATE TYPE "EstadoChat" AS ENUM ('ABIERTA', 'PENDIENTE_HUMANO', 'CERRADA');

-- CreateEnum
CREATE TYPE "ModoChat" AS ENUM ('IA', 'HUMANO', 'PAUSADO');

-- CreateEnum
CREATE TYPE "Remitente" AS ENUM ('CONTACTO', 'IA', 'USUARIO', 'SISTEMA');

-- CreateEnum
CREATE TYPE "TipoMensaje" AS ENUM ('TEXTO', 'AUDIO', 'IMAGEN', 'DOCUMENTO', 'BOTON', 'PLANTILLA');

-- CreateEnum
CREATE TYPE "EstadoMensaje" AS ENUM ('RECIBIDO', 'PENDIENTE', 'ENVIADO', 'ENTREGADO', 'LEIDO', 'FALLIDO');

-- CreateEnum
CREATE TYPE "TipoRecordatorio" AS ENUM ('PREVIO_24H', 'PREVIO_12H', 'PREVIO_3H', 'PREVIO_1H');

-- CreateEnum
CREATE TYPE "EstadoRecordatorio" AS ENUM ('PENDIENTE', 'PROCESANDO', 'ENVIADO', 'FALLIDO', 'CANCELADO');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "auth0_id" TEXT NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "telefono" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracion_clinica" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "logo_url" TEXT,
    "telefono" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "correo" TEXT,
    "direccion" TEXT NOT NULL,
    "google_maps_url" TEXT,
    "zona_horaria" TEXT NOT NULL DEFAULT 'America/Managua',
    "moneda" VARCHAR(3) NOT NULL DEFAULT 'NIO',
    "metodos_pago" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "anticipacion_minima_minutos" INTEGER NOT NULL DEFAULT 60,
    "dias_maximos_reserva" INTEGER NOT NULL DEFAULT 60,
    "minutos_entre_citas" INTEGER NOT NULL DEFAULT 0,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuracion_clinica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horarios_clinica" (
    "id" UUID NOT NULL,
    "dia_semana" SMALLINT NOT NULL,
    "hora_inicio" TIME(0) NOT NULL,
    "hora_fin" TIME(0) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "horarios_clinica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "excepciones_horario" (
    "id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "cerrado" BOOLEAN NOT NULL DEFAULT true,
    "hora_inicio" TIME(0),
    "hora_fin" TIME(0),

    CONSTRAINT "excepciones_horario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odontologos" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "especialidad" TEXT NOT NULL,
    "codigo_profesional" TEXT,
    "descripcion" TEXT,
    "color_agenda" TEXT NOT NULL DEFAULT '#2563EB',
    "acepta_citas" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "odontologos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horarios_odontologos" (
    "id" UUID NOT NULL,
    "odontologo_id" UUID NOT NULL,
    "dia_semana" SMALLINT NOT NULL,
    "hora_inicio" TIME(0) NOT NULL,
    "hora_fin" TIME(0) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "horarios_odontologos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bloqueos_agenda" (
    "id" UUID NOT NULL,
    "odontologo_id" UUID NOT NULL,
    "fecha_inicio" TIMESTAMPTZ(3) NOT NULL,
    "fecha_fin" TIMESTAMPTZ(3) NOT NULL,
    "motivo" TEXT NOT NULL,
    "creado_por" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bloqueos_agenda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "servicios" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "precio" DECIMAL(12,2),
    "tipo_precio" "TipoPrecio" NOT NULL,
    "duracion_minutos" INTEGER NOT NULL,
    "requisitos" TEXT,
    "permite_reserva_ia" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "servicios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odontologo_servicios" (
    "odontologo_id" UUID NOT NULL,
    "servicio_id" UUID NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "odontologo_servicios_pkey" PRIMARY KEY ("odontologo_id","servicio_id")
);

-- CreateTable
CREATE TABLE "pacientes" (
    "id" UUID NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "correo" TEXT,
    "fecha_nacimiento" DATE,
    "observaciones" TEXT,
    "origen" "Origen" NOT NULL,
    "acepta_recordatorios" BOOLEAN NOT NULL DEFAULT false,
    "consentimiento_en" TIMESTAMPTZ(3),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pacientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citas" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "paciente_id" UUID NOT NULL,
    "odontologo_id" UUID NOT NULL,
    "servicio_id" UUID NOT NULL,
    "fecha_inicio" TIMESTAMPTZ(3) NOT NULL,
    "fecha_fin" TIMESTAMPTZ(3) NOT NULL,
    "estado" "EstadoCita" NOT NULL DEFAULT 'PENDIENTE',
    "origen" "Origen" NOT NULL,
    "observaciones" TEXT,
    "requiere_revision_medica" BOOLEAN NOT NULL DEFAULT false,
    "motivo_cancelacion" TEXT,
    "confirmada_en" TIMESTAMPTZ(3),
    "llegada_en" TIMESTAMPTZ(3),
    "atencion_inicio" TIMESTAMPTZ(3),
    "completada_en" TIMESTAMPTZ(3),
    "cancelada_en" TIMESTAMPTZ(3),
    "cita_anterior_id" UUID,
    "creado_por" UUID,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "citas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historial_citas" (
    "id" UUID NOT NULL,
    "cita_id" UUID NOT NULL,
    "estado_anterior" "EstadoCita",
    "estado_nuevo" "EstadoCita" NOT NULL,
    "realizado_por" "Actor" NOT NULL,
    "usuario_id" UUID,
    "motivo" TEXT,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_citas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversaciones" (
    "id" UUID NOT NULL,
    "paciente_id" UUID,
    "telefono" TEXT NOT NULL,
    "nombre_contacto" TEXT,
    "usuario_asignado_id" UUID,
    "estado" "EstadoChat" NOT NULL DEFAULT 'ABIERTA',
    "modo" "ModoChat" NOT NULL DEFAULT 'IA',
    "ultimo_mensaje_en" TIMESTAMPTZ(3),
    "ultimo_mensaje_cliente_en" TIMESTAMPTZ(3),
    "solicitud_humano_en" TIMESTAMPTZ(3),
    "cerrada_en" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensajes" (
    "id" UUID NOT NULL,
    "conversacion_id" UUID NOT NULL,
    "whatsapp_message_id" TEXT,
    "remitente" "Remitente" NOT NULL,
    "usuario_id" UUID,
    "tipo" "TipoMensaje" NOT NULL,
    "contenido" TEXT NOT NULL,
    "estado" "EstadoMensaje" NOT NULL,
    "fecha_mensaje" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensajes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracion_ia" (
    "id" UUID NOT NULL,
    "nombre_asistente" TEXT NOT NULL,
    "mensaje_bienvenida" TEXT NOT NULL,
    "mensaje_fuera_horario" TEXT NOT NULL,
    "mensaje_sin_respuesta" TEXT NOT NULL,
    "mensaje_transferencia" TEXT NOT NULL,
    "permite_reservar" BOOLEAN NOT NULL DEFAULT true,
    "permite_cancelar" BOOLEAN NOT NULL DEFAULT true,
    "permite_reprogramar" BOOLEAN NOT NULL DEFAULT true,
    "disponible_24h" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuracion_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "base_conocimiento" (
    "id" UUID NOT NULL,
    "categoria" TEXT NOT NULL,
    "pregunta" TEXT NOT NULL,
    "respuesta" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "base_conocimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recordatorios" (
    "id" UUID NOT NULL,
    "cita_id" UUID NOT NULL,
    "bullmq_job_id" TEXT,
    "tipo" "TipoRecordatorio" NOT NULL,
    "programado_para" TIMESTAMPTZ(3) NOT NULL,
    "enviado_en" TIMESTAMPTZ(3),
    "estado" "EstadoRecordatorio" NOT NULL DEFAULT 'PENDIENTE',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "ultimo_error" TEXT,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recordatorios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_auth0_id_key" ON "usuarios"("auth0_id");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "horarios_clinica_dia_semana_hora_inicio_key" ON "horarios_clinica"("dia_semana", "hora_inicio");

-- CreateIndex
CREATE UNIQUE INDEX "excepciones_horario_fecha_key" ON "excepciones_horario"("fecha");

-- CreateIndex
CREATE UNIQUE INDEX "odontologos_usuario_id_key" ON "odontologos"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "odontologos_codigo_profesional_key" ON "odontologos"("codigo_profesional");

-- CreateIndex
CREATE UNIQUE INDEX "horarios_odontologos_odontologo_id_dia_semana_hora_inicio_key" ON "horarios_odontologos"("odontologo_id", "dia_semana", "hora_inicio");

-- CreateIndex
CREATE INDEX "bloqueos_agenda_odontologo_id_fecha_inicio_idx" ON "bloqueos_agenda"("odontologo_id", "fecha_inicio");

-- CreateIndex
CREATE UNIQUE INDEX "servicios_nombre_key" ON "servicios"("nombre");

-- CreateIndex
CREATE INDEX "pacientes_telefono_idx" ON "pacientes"("telefono");

-- CreateIndex
CREATE UNIQUE INDEX "citas_codigo_key" ON "citas"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "citas_cita_anterior_id_key" ON "citas"("cita_anterior_id");

-- CreateIndex
CREATE INDEX "citas_fecha_inicio_estado_idx" ON "citas"("fecha_inicio", "estado");

-- CreateIndex
CREATE INDEX "citas_odontologo_id_fecha_inicio_idx" ON "citas"("odontologo_id", "fecha_inicio");

-- CreateIndex
CREATE INDEX "citas_paciente_id_fecha_inicio_idx" ON "citas"("paciente_id", "fecha_inicio");

-- CreateIndex
CREATE INDEX "historial_citas_cita_id_creado_en_idx" ON "historial_citas"("cita_id", "creado_en");

-- CreateIndex
CREATE INDEX "conversaciones_telefono_creado_en_idx" ON "conversaciones"("telefono", "creado_en");

-- CreateIndex
CREATE INDEX "conversaciones_estado_ultimo_mensaje_en_idx" ON "conversaciones"("estado", "ultimo_mensaje_en");

-- CreateIndex
CREATE UNIQUE INDEX "mensajes_whatsapp_message_id_key" ON "mensajes"("whatsapp_message_id");

-- CreateIndex
CREATE INDEX "mensajes_conversacion_id_fecha_mensaje_idx" ON "mensajes"("conversacion_id", "fecha_mensaje");

-- CreateIndex
CREATE UNIQUE INDEX "base_conocimiento_pregunta_key" ON "base_conocimiento"("pregunta");

-- CreateIndex
CREATE UNIQUE INDEX "recordatorios_bullmq_job_id_key" ON "recordatorios"("bullmq_job_id");

-- CreateIndex
CREATE INDEX "recordatorios_estado_programado_para_idx" ON "recordatorios"("estado", "programado_para");

-- CreateIndex
CREATE UNIQUE INDEX "recordatorios_cita_id_tipo_key" ON "recordatorios"("cita_id", "tipo");

-- AddForeignKey
ALTER TABLE "odontologos" ADD CONSTRAINT "odontologos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios_odontologos" ADD CONSTRAINT "horarios_odontologos_odontologo_id_fkey" FOREIGN KEY ("odontologo_id") REFERENCES "odontologos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos_agenda" ADD CONSTRAINT "bloqueos_agenda_odontologo_id_fkey" FOREIGN KEY ("odontologo_id") REFERENCES "odontologos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos_agenda" ADD CONSTRAINT "bloqueos_agenda_creado_por_fkey" FOREIGN KEY ("creado_por") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontologo_servicios" ADD CONSTRAINT "odontologo_servicios_odontologo_id_fkey" FOREIGN KEY ("odontologo_id") REFERENCES "odontologos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odontologo_servicios" ADD CONSTRAINT "odontologo_servicios_servicio_id_fkey" FOREIGN KEY ("servicio_id") REFERENCES "servicios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citas" ADD CONSTRAINT "citas_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citas" ADD CONSTRAINT "citas_odontologo_id_servicio_id_fkey" FOREIGN KEY ("odontologo_id", "servicio_id") REFERENCES "odontologo_servicios"("odontologo_id", "servicio_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "citas" ADD CONSTRAINT "citas_cita_anterior_id_fkey" FOREIGN KEY ("cita_anterior_id") REFERENCES "citas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "citas" ADD CONSTRAINT "citas_creado_por_fkey" FOREIGN KEY ("creado_por") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_citas" ADD CONSTRAINT "historial_citas_cita_id_fkey" FOREIGN KEY ("cita_id") REFERENCES "citas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_citas" ADD CONSTRAINT "historial_citas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversaciones" ADD CONSTRAINT "conversaciones_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversaciones" ADD CONSTRAINT "conversaciones_usuario_asignado_id_fkey" FOREIGN KEY ("usuario_asignado_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensajes" ADD CONSTRAINT "mensajes_conversacion_id_fkey" FOREIGN KEY ("conversacion_id") REFERENCES "conversaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensajes" ADD CONSTRAINT "mensajes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recordatorios" ADD CONSTRAINT "recordatorios_cita_id_fkey" FOREIGN KEY ("cita_id") REFERENCES "citas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

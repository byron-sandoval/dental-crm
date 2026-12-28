import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  Prisma,
  type EstadoCita,
  type Origen,
} from '../../generated/prisma/client';

export interface AppointmentCount {
  fecha: string;
  estado: EstadoCita;
  origen: Origen;
  servicio_id: string;
  cantidad: number;
}

@Injectable()
export class DashboardRepository {
  constructor(private readonly db: PrismaService) {}

  clinic() {
    return this.db.configuracionClinica.findFirst({
      select: { zona_horaria: true, moneda: true },
    });
  }

  dentist(id: string) {
    return this.db.odontologo.findUnique({
      where: { id },
      select: { id: true },
    });
  }

  counts(zone: string, from: string, through: string, dentistId?: string) {
    const dentist = dentistId
      ? Prisma.sql`AND odontologo_id = ${dentistId}::uuid`
      : Prisma.empty;
    // Límites de medianoche local para conservar el índice y los días de 23 o 25 horas.
    return this.db.$queryRaw<AppointmentCount[]>`
      SELECT to_char(fecha_inicio AT TIME ZONE ${zone}, 'YYYY-MM-DD') AS fecha,
             estado::text, origen::text, servicio_id, count(*)::int AS cantidad
      FROM citas
      WHERE fecha_inicio >= (${from}::date::timestamp AT TIME ZONE ${zone})
        AND fecha_inicio < ((${through}::date + 1)::timestamp AT TIME ZONE ${zone})
        ${dentist}
      GROUP BY 1, 2, 3, 4
    `;
  }

  services(ids: string[]) {
    return this.db.servicio.findMany({
      where: { id: { in: ids } },
      select: { id: true, nombre: true, tipo_precio: true, precio: true },
    });
  }

  activePatients() {
    return this.db.paciente.count({ where: { activo: true } });
  }

  async pendingVisits(zone: string, date: string, owner: string | null) {
    const scope =
      owner === null
        ? Prisma.empty
        : Prisma.sql`AND odontologo_id IN (SELECT id FROM odontologos WHERE activo AND usuario_id = ${owner}::uuid)`;
    const tomorrow = Prisma.sql`((${date}::date + 1)::timestamp AT TIME ZONE ${zone})`;
    const [row] = await this.db.$queryRaw<
      { pending: number; upcoming: number }[]
    >`
      SELECT count(*) FILTER (WHERE fecha_inicio < ${tomorrow})::int AS pending,
             count(*) FILTER (WHERE fecha_inicio >= ${tomorrow})::int AS upcoming
      FROM citas
      WHERE estado = 'PENDIENTE'
        AND fecha_inicio >= (${date}::date::timestamp AT TIME ZONE ${zone})
        ${scope}
    `;
    return row;
  }

  pendingChats() {
    return this.db.conversacion.count({
      where: { estado: 'PENDIENTE_HUMANO' },
    });
  }

  activeUsers() {
    return this.db.usuario.count({ where: { activo: true } });
  }
}

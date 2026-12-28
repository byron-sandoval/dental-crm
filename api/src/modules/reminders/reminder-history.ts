import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.service';
import { active } from '../appointments/appointments.repository';
import type { ListRemindersDto } from './dto/list-reminders.dto';

@Injectable()
export class ReminderHistory {
  constructor(private readonly db: PrismaService) {}

  async list(
    { search, estado, desde, hasta, page }: ListRemindersDto,
    user: AuthenticatedUser,
  ) {
    const gte = desde ? new Date(desde) : undefined;
    const lt = hasta ? new Date(hasta) : undefined;
    if (gte && lt && gte >= lt)
      throw new BadRequestException('Intervalo inválido');
    const allPatients = user.permissions.includes('read:all-patients');
    const allVisits = user.permissions.includes('read:all-appointments');
    const words = search?.trim().split(/\s+/).filter(Boolean) ?? [];
    const where: Prisma.RecordatorioWhereInput = {
      ...(gte || lt ? { programado_para: { gte, lt } } : {}),
      cita: {
        ...(!allPatients || !allVisits
          ? {
              prestacion: { odontologo: { usuario_id: user.id, activo: true } },
            }
          : {}),
        ...(!allPatients ? { estado: { in: active } } : {}),
        paciente: {
          ...(!allPatients ? { activo: true } : {}),
          AND: words.map((word) => {
            const match = {
              contains: word.replace(/[\\%_]/g, '\\$&'),
              mode: 'insensitive' as const,
            };
            return {
              OR: [
                { nombres: match },
                { apellidos: match },
                { telefono: match },
              ],
            };
          }),
        },
      },
    };
    const limit = 15;
    const [groups, data] = await this.db.$transaction([
      this.db.recordatorio.groupBy({
        by: ['estado'],
        where,
        _count: { _all: true },
      }),
      this.db.recordatorio.findMany({
        where: { ...where, estado },
        orderBy: [{ programado_para: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          estado: true,
          tipo: true,
          programado_para: true,
          enviado_en: true,
          intentos: true,
          ultimo_error: true,
          cita: {
            select: {
              fecha_inicio: true,
              estado: true,
              paciente: {
                select: {
                  nombres: true,
                  apellidos: true,
                  telefono: true,
                  acepta_recordatorios: true,
                  consentimiento_en: true,
                  activo: true,
                },
              },
            },
          },
        },
      }),
    ]);
    const counts = Object.fromEntries(
      groups.map((g) => [g.estado, g._count._all]),
    );
    return {
      counts,
      limit,
      total: groups.reduce(
        (sum, g) => sum + (!estado || estado === g.estado ? g._count._all : 0),
        0,
      ),
      data: data.map(({ cita, ...row }) => {
        const p = cita.paciente;
        return {
          ...row,
          paciente: [p.nombres, p.apellidos].join(' ').trim(),
          telefono: p.telefono,
          acepta: p.acepta_recordatorios && !!p.consentimiento_en,
          activo: p.activo,
          fecha_cita: cita.fecha_inicio,
          estado_cita: cita.estado,
        };
      }),
    };
  }
}

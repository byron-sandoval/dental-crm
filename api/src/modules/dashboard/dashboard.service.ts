import type { AuthenticatedUser } from '../auth/auth.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoCita } from '../../generated/prisma/enums';
import { localClock } from '../appointments/availability.service';
import { DashboardRepository } from './dashboard.repository';
import type {
  DashboardQueryDto,
  DashboardResponseDto,
  PeriodSummaryDto,
} from './dto/dashboard.dto';

function period(desde: string, hasta: string): PeriodSummaryDto {
  const por_estado = Object.fromEntries(
    Object.values(EstadoCita).map((state) => [state, 0]),
  ) as Record<EstadoCita, number>;
  return { desde, hasta, total: 0, por_estado };
}

@Injectable()
export class DashboardService {
  constructor(private readonly repo: DashboardRepository) {}

  async notifications({ id, permissions }: AuthenticatedUser) {
    const [visits, chats] = await Promise.all([
      permissions.includes('read:appointments')
        ? this.pendingVisits(
            permissions.includes('read:all-appointments') ? null : id,
          )
        : { pending: 0, upcoming: 0 },
      permissions.includes('read:conversations') ? this.repo.pendingChats() : 0,
    ]);
    return { ...visits, chats };
  }

  private async pendingVisits(owner: string | null) {
    const clinic = await this.repo.clinic();
    if (!clinic) throw new ConflictException('Configurá la clínica primero');
    const zone = clinic.zona_horaria;
    const date = localClock(zone)(new Date()).date.toISOString().slice(0, 10);
    return this.repo.pendingVisits(zone, date, owner);
  }

  async summary(
    query: DashboardQueryDto,
    permissions: string[],
  ): Promise<DashboardResponseDto> {
    const clinic = await this.repo.clinic();
    if (!clinic)
      throw new ConflictException(
        'Configurá la clínica antes de consultar el dashboard',
      );
    if (query.odontologo_id && !(await this.repo.dentist(query.odontologo_id)))
      throw new NotFoundException('Odontólogo no encontrado');

    const last = query.fecha
      ? new Date(query.fecha)
      : localClock(clinic.zona_horaria)(new Date()).date;
    const days = Number(query.dias ?? 1);
    const date = (offset: number) =>
      new Date(+last + offset * 86400000).toISOString().slice(0, 10);
    const periodo = period(date(1 - days), date(0));
    const anterior = period(date(1 - 2 * days), date(-days));
    if (anterior.desde.startsWith('0000'))
      throw new BadRequestException('Período fuera de rango');
    const flow = Array.from({ length: days }, (_, i) => ({
      fecha: date(i + 1 - days),
      total: 0,
      completadas: 0,
    }));
    const byDay = new Map(flow.map((day) => [day.fecha, day]));
    const origins: DashboardResponseDto['por_origen'] = {
      WHATSAPP: 0,
      PRESENCIAL: 0,
      TELEFONO: 0,
    };
    const services = new Map<string, number>();
    const canSeeServices = permissions.includes('read:services');
    const rows = await this.repo.counts(
      clinic.zona_horaria,
      anterior.desde,
      periodo.hasta,
      query.odontologo_id,
    );
    for (const { fecha, estado, origen, servicio_id, cantidad } of rows) {
      const day = byDay.get(fecha);
      const target = day ? periodo : anterior;
      target.total += cantidad;
      target.por_estado[estado] += cantidad;
      if (!day) continue;
      day.total += cantidad;
      if (estado === 'COMPLETADA') day.completadas += cantidad;
      origins[origen] += cantidad;
      if (canSeeServices && estado !== 'CANCELADA' && estado !== 'REPROGRAMADA')
        services.set(servicio_id, (services.get(servicio_id) ?? 0) + cantidad);
    }
    const { COMPLETADA, AUSENTE } = periodo.por_estado;
    const resolved = COMPLETADA + AUSENTE;
    const result: DashboardResponseDto = {
      ...clinic,
      periodo,
      anterior,
      flujo_diario: flow,
      por_origen: origins,
      asistencia_porcentaje: resolved
        ? Math.round((COMPLETADA * 1000) / resolved) / 10
        : null,
    };
    if (canSeeServices)
      result.servicios_mas_solicitados = await this.popular(services);
    if (
      permissions.includes('read:patients') &&
      permissions.includes('read:all-patients')
    )
      result.pacientes_activos = await this.repo.activePatients();
    if (permissions.includes('read:conversations'))
      result.conversaciones_pendientes = await this.repo.pendingChats();
    if (permissions.includes('read:users'))
      result.usuarios_activos = await this.repo.activeUsers();
    return result;
  }

  private async popular(counts: Map<string, number>) {
    const top = [...counts]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, 5);
    if (!top.length) return [];
    const catalog = await this.repo.services(top.map(([id]) => id));
    return top.flatMap(([servicio_id, citas]) => {
      const match = catalog.find((s) => s.id === servicio_id);
      if (!match) return [];
      return [
        {
          servicio_id,
          citas,
          nombre: match.nombre,
          tipo_precio: match.tipo_precio,
          precio: match.precio?.toNumber() ?? null,
        },
      ];
    });
  }
}

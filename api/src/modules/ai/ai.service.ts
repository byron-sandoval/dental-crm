import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { ServicesService } from '../services/services.service';
import { AiRepository } from './ai.repository';
import { GeminiService } from './gemini.service';
import {
  AppointmentSlotsService,
  type Selection,
} from '../appointments/appointment-slots.service';
import {
  normalize,
  describe,
  publicTerms,
  requestDate,
  offeredSlots,
  priorOffer,
} from './dialogue';
import type {
  AiConfigDto,
  KnowledgeDto,
  UpdateAiConfigDto,
  UpdateKnowledgeDto,
  PreviewResponseDto,
} from './dto/ai.dto';

export type AssistantReply = PreviewResponseDto & { selection?: Selection };
@Injectable()
export class AiService {
  constructor(
    private readonly repo: AiRepository,
    private readonly gemini: GeminiService,
    private readonly services: ServicesService,
    private readonly slots: AppointmentSlotsService,
  ) {}
  async config() {
    const settings = await this.repo.config();
    if (!settings)
      throw new NotFoundException('El asistente todavía no está configurado.');
    return settings;
  }
  replaceConfig(data: AiConfigDto) {
    return this.repo.replaceConfig(data);
  }
  async updateConfig(data: UpdateAiConfigDto) {
    this.requireChanges(data);
    const settings = await this.repo.updateConfig(data);
    if (!settings)
      throw new NotFoundException('El asistente todavía no está configurado.');
    return settings;
  }
  knowledge() {
    return this.repo.knowledge();
  }
  createKnowledge(data: KnowledgeDto) {
    return this.save(this.repo.createKnowledge(data));
  }
  updateKnowledge(id: string, data: UpdateKnowledgeDto) {
    this.requireChanges(data);
    return this.save(this.repo.updateKnowledge(id, data));
  }
  private requireChanges(data: object) {
    if (!Object.values(data).some((value) => value !== undefined))
      throw new BadRequestException('Indicá al menos un campo.');
  }
  private async save<T>(operation: Promise<T>) {
    try {
      return await operation;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException('La pregunta ya existe.');
        if (error.code === 'P2025')
          throw new NotFoundException('Pregunta no encontrada.');
      }
      throw error;
    }
  }

  async preview(message: string, previous = ''): Promise<PreviewResponseDto> {
    const { respuesta, transferir_recepcion } = await this.answer(
      message,
      previous,
      await this.config(),
    );
    return { respuesta, transferir_recepcion };
  }

  async answer(
    message: string,
    previous: string,
    settings: AiConfigDto,
    chat?: { paciente_id: string | null },
  ): Promise<AssistantReply> {
    const say = (respuesta: string, transferir_recepcion = false) => ({
      respuesta,
      transferir_recepcion,
    });
    const transfer = () => say(settings.mensaje_transferencia, true);
    const unknown = () => say(settings.mensaje_sin_respuesta);
    const text = normalize(message);
    if (
      previous === settings.mensaje_sin_respuesta &&
      /^(si|si por favor|dale|claro)$/.test(text)
    )
      return transfer();
    if (
      /\b(recepcion|recepcionista|humano|humana|persona|agente|urgencia|emergencia|sangrado|duele|dolor|medicamento|diagnostico|receta|cancelar|reprogramar|cambiar cita)\b/.test(
        text,
      )
    )
      return transfer();
    if (chat && !settings.disponible_24h && !(await this.slots.openNow()))
      return say(settings.mensaje_fuera_horario);
    const [catalog, clinic, knowledge] = await Promise.all([
      this.services.list({ activo: true, page: 1, limit: 100 }),
      this.repo.currency(),
      this.repo.knowledge(),
    ]);
    const active = knowledge.filter((row) => row.activo);
    const questions = active.map((row) => row.pregunta);
    const names = catalog.data.map((item) => item.nombre);
    const context = catalog.data.find(
      (item) =>
        (previous.includes(describe(item, clinic?.moneda)) &&
          previous.includes('¿Para qué día')) ||
        priorOffer(previous, item.nombre),
    );
    const confirmation = message
      .trim()
      .match(/^reservar\s+([01]\d|2[0-3]):([0-5]\d)$/i);
    if (confirmation) {
      const offer = context && priorOffer(previous, context.nombre);
      const time = confirmation[1] + ':' + confirmation[2];
      if (!context || !offer || !offer.times.includes(time))
        return say(
          'Primero elegí un servicio y consultá los horarios disponibles para ese día.',
        );
      if (!settings.permite_reservar || !context.permite_reserva_ia)
        return transfer();
      if (!chat)
        return say(
          'Simulación de reserva para ' +
            offer.date +
            ' a las ' +
            time +
            '. No se creó ninguna cita.',
        );
      if (!chat.paciente_id) return transfer();
      return {
        ...say(
          'Tu cita de ' +
            context.nombre +
            ' para el ' +
            offer.date +
            ' a las ' +
            time +
            ' quedó pendiente de confirmación.',
        ),
        selection: { servicio_id: context.id, date: offer.date, time },
      };
    }

    const date = clinic?.zona_horaria && requestDate(text, clinic.zona_horaria);
    const followup =
      context &&
      (date || /^(si|si por favor|dale|claro|por favor)$/.test(text));
    const terms = chat
      ? publicTerms(message, [...questions, ...names])
      : message;
    if (!terms && !followup) return unknown();
    const action =
      followup &&
      text
        .split(' ')
        .every((word) =>
          /^(si|para|el|por|favor|dia|lunes|martes|miercoles|jueves|viernes|sabado|domingo|hoy|manana|pasado|dale|claro|\d{4}-\d{2}-\d{2})$/.test(
            word,
          ),
        )
        ? {
            indice: catalog.data.indexOf(context),
            apertura: '¡Claro!',
            disponibilidad: true,
          }
        : await this.gemini.selectAction(
            terms,
            questions,
            names,
            context?.nombre,
          );
    if (action === 'recepcion') return transfer();
    if (action === 'bienvenida') return say(settings.mensaje_bienvenida);
    if (typeof action === 'number')
      return say(active[action]?.respuesta ?? settings.mensaje_sin_respuesta);
    if (!action || typeof action !== 'object') return unknown();

    const item =
      action.indice !== undefined ? catalog.data[action.indice] : context;
    if (!item) {
      if (!catalog.data.length) return unknown();
      const lines = [action.apertura + ' Estos son nuestros servicios:'];
      for (const row of catalog.data) {
        const line = '• ' + describe(row, clinic?.moneda);
        if (lines.join('\n').length + line.length > 3700) break;
        lines.push(line);
      }
      if (catalog.total > lines.length - 1)
        lines.push('Consultá en recepción por otros servicios.');
      lines.push('¿Qué servicio te interesa?');
      return say(lines.join('\n'));
    }
    const bookable = settings.permite_reservar && item.permite_reserva_ia;
    if ((date || action.disponibilidad) && !bookable) return transfer();
    if (date && bookable) {
      const times = Array.from(
        (
          await this.slots.options(
            item.id,
            date,
            chat?.paciente_id ?? undefined,
          )
        ).keys(),
      ).sort();
      if (!times.length)
        return say(
          'No encontré horarios disponibles el ' +
            date +
            '. ' +
            describe(item, clinic?.moneda) +
            ' ¿Para qué día querés que vuelva a consultar?',
        );
      return say(offeredSlots(item.nombre, date, times));
    }
    return say(
      action.apertura +
        ' ' +
        describe(item, clinic?.moneda) +
        (bookable ? ' ¿Para qué día querés consultar los horarios?' : ''),
    );
  }
}

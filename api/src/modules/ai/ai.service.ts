import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { ServicesService } from '../services/services.service';
import { localClock } from '../appointments/availability.service';
import { AiRepository } from './ai.repository';
import { GeminiService } from './gemini.service';
import {
  AppointmentSlotsService,
  type Selection,
} from '../appointments/appointment-slots.service';
import {
  normalize,
  interpretQuery,
  isGreeting,
  bookingIndex,
  describe,
  publicTerms,
  dateQuery,
  weekdayReply,
  missingOffer,
  reservationTime,
} from './dialogue';
import {
  isPatientNamePrompt,
  patientNamePrompt,
  chooseTime,
  confirmation,
  dayLabel,
  previousDates,
  pickDate,
  suggestions,
  datePrompt,
  receptionQuestion,
  previousBooking,
  range,
  type BookingMenu,
} from './booking-dialogue';
import type {
  AiConfigDto,
  KnowledgeDto,
  UpdateAiConfigDto,
  UpdateKnowledgeDto,
  PreviewResponseDto,
} from './dto/ai.dto';

// Compatibilidad con el saludo original guardado antes de usar variables.
function welcomeTemplate(text: string) {
  if (text.includes('{{nombre_asistente}}')) return text;
  return text.replace(/\b(soy[ \t]+)Dalia\b/i, '$1{{nombre_asistente}}');
}

export type AssistantReply = PreviewResponseDto & {
  selection?: Selection;
  menu?: BookingMenu;
};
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
    return {
      ...settings,
      mensaje_bienvenida: welcomeTemplate(settings.mensaje_bienvenida),
    };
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
    const query = interpretQuery(
      normalize(message.replace(/(\d)\/(?=\d)/g, '$1-')),
    );
    const welcome = () =>
      say(
        welcomeTemplate(settings.mensaje_bienvenida).replaceAll(
          '{{nombre_asistente}}',
          () => settings.nombre_asistente,
        ),
      );
    if (
      (previous === settings.mensaje_sin_respuesta ||
        previous.endsWith(receptionQuestion)) &&
      /^(si|si por favor|dale|claro)$/.test(text)
    )
      return transfer();
    if (
      /\b(recepcion|recepcionista|humano|humana|persona|agente|urgencia|emergencia|sangrado|duele|dolor|medicamento|diagnostico|receta|cancelar|reprogramar|cambiar cita)\b/.test(
        query,
      ) ||
      /\b(cambiar (?:mi |la )?cita|no (?:voy a poder|podre|puedo) (?:ir|llegar|asistir))\b/.test(
        query,
      )
    )
      return transfer();
    // El nombre queda en el chat para que recepción revise la ficha.
    if (chat && isPatientNamePrompt(previous)) {
      if (
        /^(ya no quiero reservar|mejor no|no reservar|no gracias)$/.test(text)
      )
        return say('De acuerdo. No se registró ninguna cita.');
      if (/^(si|si reservar|reservar|ok|dale)$/.test(text))
        return say(patientNamePrompt);
      return transfer();
    }
    if (chat && !settings.disponible_24h && !(await this.slots.openNow()))
      return say(settings.mensaje_fuera_horario);
    if (isGreeting(query)) return welcome();
    const [catalog, clinic, knowledge] = await Promise.all([
      this.services.list({ activo: true, page: 1, limit: 100 }),
      this.repo.currency(),
      this.repo.knowledge(),
    ]);
    const active = knowledge.filter((row) => row.activo);
    const questions = active.map((row) => row.pregunta);
    const names = catalog.data.map((item) => item.nombre);
    const year = clinic?.zona_horaria
      ? localClock(clinic.zona_horaria)(new Date()).date.getUTCFullYear()
      : undefined;
    const patient = chat?.paciente_id ?? undefined;
    const context = catalog.data.find(
      (item) =>
        (previous.includes(describe(item, clinic?.moneda)) &&
          previous.includes('¿Para qué día')) ||
        previous.endsWith(datePrompt(item.nombre)) ||
        previous.endsWith('¿Qué fecha preferís para ' + item.nombre + '?') ||
        previousDates(previous, item.nombre, year) ||
        previousBooking(previous, item.nombre, item.duracion_minutos, year),
    );
    const booking =
      context &&
      previousBooking(previous, context.nombre, context.duracion_minutos, year);
    const yes =
      /^(si|confirmo|si confirmo|si por favor|de acuerdo|dale|claro|confirmar|si reservar)$/.test(
        text,
      );
    const no =
      /^(no|no gracias|otro horario|otra hora|volver|cambiar hora)$/.test(text);
    const more = booking?.more && /^(mas|mas horarios|siguientes)$/.test(text);
    const anotherDay =
      /^(?:tenes |tienen |hay |quiero |para )?(?:otro dia|otra fecha)$/.test(
        text,
      );
    const weekday = context && weekdayReply(query);
    const dates = context && previousDates(previous, context.nombre, year);
    const option =
      (booking || dates) && /^(?:el |la |opcion )?[1-5]$/.test(text);
    const calendar =
      clinic?.zona_horaria && !option
        ? dateQuery(
            weekday ?? query,
            clinic.zona_horaria,
            !!context && !booking && !dates,
          )
        : undefined;
    let date = calendar?.date;
    if (calendar?.problem) {
      return say(
        calendar.problem +
          (context
            ? ' ¿Qué fecha preferís para ' + context.nombre + '?'
            : ' ¿Me indicás el día y el mes?'),
      );
    }
    if (context && dates) {
      const selected =
        date && /\d/.test(query) ? undefined : pickDate(text, dates, year);
      if (selected || anotherDay) {
        if (!settings.permite_reservar || !context.permite_reserva_ia)
          return transfer();
        const target = selected ?? dates[dates.length - 1];
        return suggestions(
          context,
          target,
          await this.slots.search(
            context.id,
            target,
            patient,
            undefined,
            !selected,
          ),
          { year, otherDay: !selected },
        );
      }
      if (
        /^(opcion )?\d+$/.test(text) ||
        dates.filter((d) =>
          normalize(dayLabel(d)).startsWith(text.replace(/^el /, '') + ' '),
        ).length > 1
      )
        return say(previous);
    }
    if (booking && context) {
      if (!settings.permite_reservar || !context.permite_reserva_ia)
        return transfer();
      if (
        /^(?:dale |pues |mejor |dejame(?:la)? |en |por |la )*(?:manana|mananita|tarde)$/.test(
          query,
        ) &&
        /\b(?:mananita|tarde|la manana)$/.test(query)
      ) {
        const morning = !query.endsWith('tarde');
        const available = await this.slots.search(
          context.id,
          booking.date,
          patient,
        );
        if (available.kind === 'schedule' && available.times.length) {
          const times = available.times.filter((t) =>
            morning ? t < '12:00' : t >= '12:00',
          );
          if (!times.length)
            return say(
              'No hay cupos en ese turno. ' + datePrompt(context.nombre),
            );
          return suggestions(
            context,
            booking.date,
            { ...available, times },
            { year },
          );
        }
        return suggestions(context, booking.date, available, { year });
      }
      if (booking.confirm && yes) {
        const time = booking.times[0];
        if (!chat)
          return say(
            'Simulación de reserva para el ' +
              dayLabel(booking.date) +
              ' de ' +
              range(time, context.duracion_minutos) +
              '. No se creó ninguna cita.',
          );
        if (!chat.paciente_id) return say(patientNamePrompt);
        return {
          ...say(
            '¡Listo! Registramos tu solicitud de ' +
              context.nombre +
              ' para el ' +
              dayLabel(booking.date) +
              ', ' +
              range(time, context.duracion_minutos) +
              '. Queda pendiente de confirmación por la clínica.',
          ),
          selection: { servicio_id: context.id, date: booking.date, time },
        };
      }
      if (anotherDay || (!booking.confirm && no)) {
        const available = await this.slots.search(
          context.id,
          booking.date,
          patient,
          undefined,
          true,
        );
        return suggestions(context, booking.date, available, {
          year,
          otherDay: true,
        });
      }
      if (more || (no && booking.confirm)) date = booking.date;
      else if (!date) {
        const chosen = chooseTime(message, booking.times);
        if (
          chosen ||
          yes ||
          reservationTime(message) ||
          /^(?:a las? |la de |las? |opcion |numero )?(?:\d|primera|segunda|tercera|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/.test(
            text,
          ) ||
          (booking.confirm && /^(ok|bueno|listo|perfecto)$/.test(text))
        ) {
          const available = await this.slots.search(
            context.id,
            booking.date,
            patient,
          );
          const time =
            chosen ?? (booking.confirm ? booking.times[0] : undefined);
          if (
            time &&
            available.kind === 'schedule' &&
            available.times.includes(time)
          )
            return confirmation(
              context.nombre,
              booking.date,
              time,
              context.duracion_minutos,
            );
          return suggestions(context, booking.date, available, {
            year,
            preferred: time ?? reservationTime(message),
          });
        }
      }
    } else if (
      reservationTime(message) ||
      /^(confirmo|si confirmo|si reservar|confirmar)$/.test(text)
    )
      return say(missingOffer);
    const followup =
      context &&
      (date || /^(si|si por favor|dale|claro|por favor)$/.test(text));
    if (
      context &&
      /^(?:y )?(?:cuanto (?:dura|cuesta|vale|sale|cobran)|que precio tiene|precio|duracion)(?: eso| ese servicio)?$/.test(
        query,
      )
    ) {
      return say(
        describe(context, clinic?.moneda) + ' ' + datePrompt(context.nombre),
      );
    }
    const terms = publicTerms(query, [...questions, ...names]);
    if (!terms && !followup)
      return context && previous.includes('¿Para qué día')
        ? say(datePrompt(context.nombre))
        : unknown();
    const requestedIndex =
      context && (more || (booking?.confirm && no))
        ? catalog.data.indexOf(context)
        : bookingIndex(query, names);
    const continuedIndex =
      followup &&
      (calendar?.rest ?? weekday ?? query)
        .split(' ')
        .filter(Boolean)
        .every((word) =>
          /^(si|para|el|por|favor|dia|lunes|martes|miercoles|jueves|viernes|sabado|domingo|hoy|manana|pasado|dale|claro|gracias|mejor|ps|pues|otro|este|proximo|tenes|tienen|hay|cupo|cupos|disponibilidad|horarios|libre|disponible|quiero|fecha|la|en|a|las|\d{1,2}:\d{2})$/.test(
            word,
          ),
        )
        ? catalog.data.indexOf(context)
        : undefined;
    const exact = catalog.data.filter(
      (item) => normalize(item.nombre) === text,
    );
    const index =
      requestedIndex ??
      continuedIndex ??
      (exact.length === 1 ? catalog.data.indexOf(exact[0]) : undefined);
    const action =
      index !== undefined
        ? {
            indice: index,
            apertura: '¡Claro!',
            disponibilidad:
              requestedIndex !== undefined || continuedIndex !== undefined,
          }
        : await this.gemini.selectAction(
            terms,
            questions,
            names,
            context?.nombre,
          );
    if (action === 'recepcion') return transfer();
    if (action === 'bienvenida') return welcome();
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
      const available = await this.slots.search(item.id, date, patient);
      return suggestions(item, date, available, {
        year,
        after: more && booking ? booking.times.at(-1) : undefined,
      });
    }
    if (context === item && action.disponibilidad)
      return say(datePrompt(item.nombre));
    return say(
      action.apertura +
        ' ' +
        describe(item, clinic?.moneda) +
        (bookable ? ' ¿Para qué día querés consultar los horarios?' : ''),
    );
  }
}

import type { SearchResult } from '../appointments/appointment-slots.service';
import { normalize } from './dialogue';

export const patientNamePrompt =
  '¿Me compartís tu nombre y apellido para continuar con la reserva? 😊';

export function isPatientNamePrompt(text?: string) {
  return (
    text === patientNamePrompt ||
    text ===
      'Para que recepción pueda registrar tu solicitud, ¿me compartís tu nombre y apellido? 😊\n\nEl horario aún no está reservado.'
  );
}

export type BookingMenu =
  | { type: 'list'; titles: string[]; more: boolean; dates?: boolean }
  | { type: 'confirm' };
const months =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
    ' ',
  );
const days = 'domingo lunes martes miércoles jueves viernes sábado'.split(' ');
const two = (n: number) => String(n).padStart(2, '0');

export function dayLabel(date: string, year?: number) {
  const d = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(+d) || d.toISOString().slice(0, 10) !== date)
    return 'esa fecha';
  return (
    days[d.getUTCDay()] +
    ' ' +
    d.getUTCDate() +
    ' de ' +
    months[d.getUTCMonth()] +
    (year === d.getUTCFullYear() ? '' : ' de ' + d.getUTCFullYear())
  );
}
function timeLabel(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return (
    (hour % 12 || 12) +
    ':' +
    two(minutes % 60) +
    (hour < 12 ? ' a. m.' : ' p. m.')
  );
}
export function range(time: string, duration: number) {
  const [h, m] = time.split(':').map(Number);
  const start = h * 60 + m;
  return timeLabel(start) + ' – ' + timeLabel(start + duration);
}

export function offeredSlots(
  name: string,
  date: string,
  times: string[],
  duration: number,
  more = false,
  year?: number,
) {
  const titles = times.map((t) => range(t, duration));
  return {
    respuesta: [
      'Para ' +
        name +
        ' el ' +
        dayLabel(date, year) +
        ' tengo estos horarios (hora de la clínica):',
      '',
      ...titles.map((title, i) => i + 1 + '. ' + title),
      '',
      '¿Cuál te queda mejor? Podés elegir el número o escribir la hora.',
      ...(more ? ['Escribí «más horarios» para ver los siguientes.'] : []),
    ].join('\n'),
    transferir_recepcion: false,
    menu: { type: 'list', titles, more } as const,
  };
}

export function confirmation(
  name: string,
  date: string,
  time: string,
  duration: number,
) {
  return {
    respuesta: [
      '¿Confirmás esta solicitud de cita?',
      '🦷 ' + name,
      '📅 ' + dayLabel(date),
      '🕐 ' + range(time, duration) + ' (hora de la clínica)',
      '⏱ ' + duration + ' minutos',
      '',
      'Respondé «Sí» para reservar o «No» para volver a elegir.',
    ].join('\n'),
    transferir_recepcion: false,
    menu: { type: 'confirm' } as const,
  };
}

// Reconstruir únicamente ofertas y resúmenes emitidos por el servidor.
function parseDay(source: string, year?: number) {
  const parts = source.match(/(\d{1,2}) de ([a-z]+)(?: de (\d{4}))?/);
  if (!parts || (!parts[3] && !year)) return;
  return (
    (parts[3] ?? year) +
    '-' +
    two(months.indexOf(parts[2]) + 1) +
    '-' +
    two(+parts[1])
  );
}

export const receptionQuestion = '¿Querés que te comunique con recepción?';
const unavailable = 'Ese horario ya no está disponible. ';
export function datePrompt(name: string) {
  return '¿Para qué día querés consultar ' + name + '?';
}
export function suggestions(
  item: { nombre: string; duracion_minutos: number },
  date: string,
  availability: SearchResult,
  preferences: {
    year?: number;
    after?: string;
    preferred?: string;
    otherDay?: boolean;
  } = {},
) {
  const { year, after, preferred, otherDay } = preferences;
  const say = (respuesta: string) => ({
    respuesta,
    transferir_recepcion: false,
  });
  if (availability.kind === 'unassigned')
    return say(
      'Por ahora no hay un odontólogo habilitado para reservar ' +
        item.nombre +
        ' por este medio. ' +
        receptionQuestion,
    );
  if (availability.kind !== 'schedule')
    return say(
      'Esa fecha está fuera del plazo de reserva. ' + datePrompt(item.nombre),
    );
  const { times, dates, until } = availability;
  if (!times.length) {
    if (!dates.length)
      return say(
        'No encontré cupos para ' +
          item.nombre +
          ' ' +
          (until === date
            ? 'el ' + dayLabel(date, year)
            : 'hasta el ' + dayLabel(until, year)) +
          '. ' +
          receptionQuestion,
      );
    const titles = dates.map((d) => dayLabel(d, year));
    const intro = otherDay
      ? 'Otras fechas para ' + item.nombre + ':'
      : 'No hay cupo el ' +
        dayLabel(date, year) +
        '. Próximas fechas para ' +
        item.nombre +
        ':';
    return {
      ...say(
        [
          intro,
          ...titles.map((d, i) => i + 1 + '. ' + d),
          '¿Qué día te conviene?',
        ].join('\n'),
      ),
      menu: { type: 'list', titles, more: false, dates: true } as const,
    };
  }
  let page = after ? times.filter((t) => t > after) : times;
  if (!page.length) page = times;
  const taken = preferred && !times.includes(preferred);
  if (taken) {
    const minutes = (t: string) =>
      Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    const distance = (t: string) => Math.abs(minutes(t) - minutes(preferred));
    page = [...page]
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, 3)
      .sort();
  }
  const pageSize = 5;
  const more = page.length > pageSize;
  const reply = offeredSlots(
    item.nombre,
    date,
    page.slice(0, pageSize),
    item.duracion_minutos,
    more,
    year,
  );
  if (taken) reply.respuesta = unavailable + reply.respuesta;
  return reply;
}

export function previousDates(previous: string, name: string, year?: number) {
  if (
    !previous.endsWith('¿Qué día te conviene?') ||
    !previous.split('\n')[0].endsWith(' para ' + name + ':')
  )
    return;
  const dates: string[] = [];
  for (const line of previous.split('\n').slice(1, -1)) {
    const date = parseDay(line, year);
    if (!date || line !== dates.length + 1 + '. ' + dayLabel(date, year))
      return;
    dates.push(date);
  }
  return dates.length ? dates : undefined;
}

export function pickDate(text: string, dates: string[], year?: number) {
  const choice = text
    .replace(/^(?:la |el |para el )/, '')
    .replace(/^opcion /, '')
    .replace(/ (?:opcion|por favor)$/, '');
  if (['1', 'primera', 'primero'].includes(choice)) return dates[0];
  if (['2', 'segunda', 'segundo'].includes(choice)) return dates[1];
  const matches = dates.filter((date) => {
    const label = normalize(dayLabel(date, year));
    return [
      label,
      label.split(' ')[0],
      label.split(' ')[1],
      label.split(' de ')[0],
      label.slice(label.indexOf(' ') + 1),
    ].includes(choice);
  });
  return matches.length === 1 ? matches[0] : undefined;
}

export function previousBooking(
  previous: string,
  name: string,
  duration: number,
  year?: number,
) {
  if (previous.startsWith(unavailable))
    previous = previous.slice(unavailable.length);
  const date = parseDay(previous, year);
  if (!date) return;
  const times = Array.from(
    previous.matchAll(
      /(?:^|\n)(?:\d+\. |🕐 )(\d{1,2}):(\d{2}) ([ap])\. m\. – /g,
    ),
    (m) => two((+m[1] % 12) + (m[3] === 'p' ? 12 : 0)) + ':' + m[2],
  );
  if (!times.length) return;
  if (previous === confirmation(name, date, times[0], duration).respuesta)
    return { date, times, confirm: true, more: false };
  const more = previous.endsWith('para ver los siguientes.');
  if (
    previous ===
      offeredSlots(name, date, times, duration, more, year).respuesta ||
    previous === offeredSlots(name, date, times, duration, more).respuesta
  )
    return { date, times, confirm: false, more };
}

const ordinals =
  'primera segunda tercera cuarta quinta sexta septima octava novena decima'.split(
    ' ',
  );
const numbers =
  'cero una dos tres cuatro cinco seis siete ocho nueve diez once doce'.split(
    ' ',
  );
export function chooseTime(input: string, times: string[]) {
  const text = normalize(input)
    .replace(/ por favor$/, '')
    .replace(/^(?:quiero |prefiero |me quedo con )/, '');
  const option = text.match(
    /^(?:la |el )?(?:opcion |numero )?(\d{1,2}|[a-z]+)(?: opcion)?$/,
  );
  if (option) {
    const index = /^\d+$/.test(option[1])
      ? Number(option[1]) - 1
      : ordinals.indexOf(option[1]);
    if (index >= 0) return times[index];
  }
  const clock = text.match(
    /^(?:reserva(?:r)? )?(?:(?:la de |a )?(?:la |las )?)?(\d{1,2}|[a-z]+)(?::(\d{2})| (?:y )?(media|cuarto))?(?: ?(a ?m|p ?m|de la tarde|de la manana|de la noche))?$/,
  );
  if (!clock) return;
  const h = /^\d+$/.test(clock[1])
    ? Number(clock[1])
    : numbers.indexOf(clock[1]);
  const m =
    clock[2] ??
    (clock[3] === 'media' ? '30' : clock[3] === 'cuarto' ? '15' : '00');
  if (h < 0 || h > 23) return;
  if (clock[4]) {
    if (h < 1 || h > 12) return;
    const hour = (h % 12) + (/^(a|de la manana)/.test(clock[4]) ? 0 : 12);
    return times.find((t) => t === two(hour) + ':' + m);
  }
  const matches = times.filter(
    (t) =>
      t === two(h) + ':' + m ||
      (h >= 1 &&
        h <= 12 &&
        +t.slice(0, 2) % 12 === h % 12 &&
        t.endsWith(':' + m)),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

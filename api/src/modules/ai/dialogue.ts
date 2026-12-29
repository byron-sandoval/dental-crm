import type { ServiceResponseDto } from '../services/dto/service-response.dto';
import { localClock } from '../appointments/availability.service';

export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9:-]+/g, ' ')
    .trim();
}

// Solo para interpretar consultas. Las confirmaciones y horas usan el texto original.
const variants = new Map(
  Object.entries({
    kiero: 'quiero',
    qiero: 'quiero',
    saver: 'saber',
    sita: 'cita',
    bale: 'vale',
    kuanto: 'cuanto',
    limpiesa: 'limpieza',
    ortodonaci: 'ortodoncia',
    targeta: 'tarjeta',
    mnn: 'manana',
    oy: 'hoy',
    dnd: 'donde',
    pal: 'para el',
    pa: 'para',
    sakarme: 'sacarme',
    sakar: 'sacar',
    dilata: 'dura',
    tarda: 'dura',
    espacio: 'cupo',
    vierne: 'viernes',
    virnes: 'viernes',
    viren: 'viernes',
    campito: 'cupo',
    campo: 'cupo',
    cupito: 'cupo',
    apartar: 'reservar',
    agendarme: 'agendar',
  }),
);

export function interpretQuery(text: string) {
  return text.replace(/[a-z]+/g, (word) => {
    if (/^h*o+l+(?:a+|i+s*)$/.test(word)) return 'hola';
    const compact = word.replace(/([a-z])\1{2,}/g, '$1');
    return variants.get(compact) ?? compact;
  });
}

export function isGreeting(query: string) {
  return (
    query === 'hola' ||
    /^(?:hola )?(?:buenas(?: tardes| noches)?|buenos dias|buen dia)$/.test(
      query,
    )
  );
}

// Corregir solo a términos conocidos, sin reenviar palabras desconocidas.
function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return (
      a.slice(i + Number(a.length > b.length)) ===
      b.slice(i + Number(b.length > a.length))
    );
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

// En WhatsApp solo compartimos términos de un vocabulario administrativo y público.
// Los nombres de contacto, identificadores, historial y texto original quedan en Nest.
export function publicTerms(text: string, publicData: string[]) {
  const allowed = new Set(
    normalize(
      [
        'hola buenas buenos dias tardes noches saludo gracias adios quiero quisiera necesito me pueden ayudar informacion servicios ofrecen tienen hacen catalogo precio precios costo cuesta cuesta cuanto vale cobran dura duracion minutos disponibilidad disponibles libre libres cita turno reservar agendar sacar dia fecha hora horario horarios hoy manana lunes martes miercoles jueves viernes sabado domingo si no hay lugar dejar carro auto estacionar parqueo estacionamiento pago pagos tarjeta efectivo direccion ubicacion donde queda llegar atienden abren cierran telefono contacto',
        'saber cupo cupos tenes para el por pasado puedo una un de con sale limpieza sacar sacarme muela extraccion brackets frenillos ortodoncia ponerme aceptan estan ubicados cambiar cancelar reprogramar podre ir',
        ...publicData,
        'consulta estaciono eso mejor anterior otro otra prefiero tiempo demora vale proximo proxima tarde temprano mananita disponibilidad muelas sacar sacan sacarme blanqueamiento radiografia endodoncia',
      ].join(' '),
    ).split(' '),
  );
  const candidates = [...allowed].filter(
    (w) => /^[a-z]{6,30}$/.test(w) && !weekdays.includes(w),
  );
  return normalize(text)
    .split(' ')
    .map((word) => {
      if (allowed.has(word) || !/^[a-z]{5,30}$/.test(word)) return word;
      const matches = candidates.filter((term) => oneEdit(word, term));
      return matches.length === 1 ? matches[0] : '';
    })
    .filter((w) => /^[a-z]+$/.test(w) && allowed.has(w))
    .slice(0, 40)
    .join(' ');
}

// Solo resolvemos localmente solicitudes inequívocas con un único servicio.
export function bookingIndex(text: string, names: string[]) {
  if (!/\b(cita|turno|reservar|agendar|horarios?|disponibilidad)\b/.test(text))
    return;
  const query = ' ' + text + ' ';
  const matches = names
    .map((name, index) => ({ index, term: ' ' + normalize(name) + ' ' }))
    .filter(({ term }) => term.trim() && query.includes(term));
  if (matches.length !== 1) return;
  const rest = query.replace(matches[0].term, ' ').trim();
  if (
    rest
      .split(' ')
      .every((word) =>
        /^(hola|buenos|buenas|dias|tardes|noches|quiero|quisiera|necesito|puedo|me|gustaria|reservar|agendar|sacar|una|un|cita|turno|de|para|el|la|que|horarios?|tenes|tienen|hay|disponibilidad|disponibles?|dia|lunes|martes|miercoles|jueves|viernes|sabado|domingo|hoy|manana|pasado|por|favor|gracias|\d{4}-\d{2}-\d{2})$/.test(
          word,
        ),
      )
  )
    return matches[0].index;
}

const weekdays = [
  'domingo',
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
];

// Solo durante una consulta de horarios. Nunca corregir horas o confirmaciones.
export function weekdayReply(query: string) {
  const match = query.match(
    /^(?:(?:no te digo|no digo|mejor|perdon|quise decir) )?(?:(?:para|digo|el|dia) )*([a-z]+)(?: por favor)?$/,
  );
  if (!match) return;
  const word = match[1];
  return weekdays.includes(word) ? word : undefined;
}

const months =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
    ' ',
  );
const namedDay = new RegExp(
  '\\b(\\d{1,2}) (?:de )?(' + months.join('|') + ')(?: (?:de )?(\\d{4}))?\\b',
);

// El calendario se resuelve en la zona de la clínica. Los números de opciones
// y las horas del menú nunca se interpretan como días sueltos.
export function dateQuery(
  text: string,
  zone: string,
  waitingForDay = false,
): { date?: string; problem?: string; rest: string } {
  const now = localClock(zone)(new Date()).date;
  const rest = text.replace(/\b(?:por|en|de) la manana\b/g, '').trim();
  const days = weekdays.filter((d) => rest.split(' ').includes(d));
  const day = weekdays.indexOf(days[0]);
  const relative = rest.match(/\b(hoy|pasado manana|manana)\b/g) ?? [];
  const invalid = { problem: 'Esa fecha no es válida.', rest: text };
  const unclear = {
    problem: 'Necesito una sola fecha para consultar horarios.',
    rest: text,
  };
  if (days.length > 1 || relative.length > 1) return unclear;
  const iso = rest.match(/\b(\d{4})-(\d\d)-(\d\d)\b/);
  const numeric = rest.match(/\b(\d{1,2})-(\d{1,2})(?:-(\d{4}))?\b/);
  const named = rest.match(namedDay);
  const single =
    rest.match(
      /\b(?:el|dia|domingo|lunes|martes|miercoles|jueves|viernes|sabado) (\d{1,2})\b(?![:-]| (?:am|pm|a m|p m|minutos|horas))/,
    ) ?? (waitingForDay ? rest.match(/^(?:para )?(\d{1,2})$/) : null);
  const match = iso ?? numeric ?? named ?? single;
  if (match) {
    const number = Number(iso ? iso[3] : match[1]);
    const month = iso
      ? Number(iso[2]) - 1
      : numeric
        ? Number(numeric[2]) - 1
        : named
          ? months.indexOf(named[2])
          : now.getUTCMonth();
    const year = iso?.[1] ?? numeric?.[3] ?? named?.[3];
    const passed =
      month < now.getUTCMonth() ||
      (month === now.getUTCMonth() && number < now.getUTCDate());
    const nextMonth = !year && passed && match === single;
    const nextYear = !year && passed && match !== single;
    const target = new Date(
      Date.UTC(
        year ? Number(year) : now.getUTCFullYear() + Number(nextYear),
        month + Number(nextMonth),
        number,
      ),
    );
    if (
      month < 0 ||
      month > 11 ||
      (year && target.getUTCFullYear() !== Number(year)) ||
      target.getUTCDate() !== number ||
      number < 1 ||
      number > 31
    )
      return invalid;
    const remaining = rest.replace(match[0], ' ').replace(/\s+/g, ' ').trim();
    if (
      /\b\d{1,2}\b(?!:)/.test(remaining.replace(/\d{1,2}:\d{2}/g, '')) ||
      relative.length
    )
      return unclear;
    if (day >= 0 && target.getUTCDay() !== day)
      return {
        problem: 'El día de la semana y la fecha no coinciden.',
        rest: text,
      };
    return { date: target.toISOString().slice(0, 10), rest: remaining };
  }
  let offset: number;
  if (relative.length)
    offset = relative[0] === 'hoy' ? 0 : relative[0] === 'manana' ? 1 : 2;
  else if (day >= 0) offset = (day - now.getUTCDay() + 7) % 7 || 7;
  else return { rest: text };
  now.setUTCDate(now.getUTCDate() + offset);
  if (day >= 0 && now.getUTCDay() !== day) return unclear;
  return { date: now.toISOString().slice(0, 10), rest };
}

export function requestDate(text: string, zone: string) {
  return dateQuery(text, zone).date;
}

export function describe(item: ServiceResponseDto, currency?: string) {
  if (item.tipo_precio === 'DESDE' && item.precio != null && currency) {
    const amount = item.precio.toLocaleString('en-US');
    const minimum =
      currency === 'NIO' ? 'C$' + amount : amount + ' ' + currency;
    return `🦷 ${item.nombre}: desde ${minimum}. Duración: ${item.duracion_minutos} minutos. El costo final dependerá de la valoración del odontólogo.`;
  }
  let price = 'el precio se define tras una valoración';
  if (item.tipo_precio !== 'PREVIA_VALORACION') {
    price =
      item.precio != null && currency
        ? 'el precio es de ' +
          (currency === 'NIO'
            ? 'C$' + item.precio
            : item.precio + ' ' + currency)
        : 'podés consultar el precio en recepción';
  }
  return (
    item.nombre +
    ': dura ' +
    item.duracion_minutos +
    ' minutos y ' +
    price +
    '.'
  );
}

export const missingOffer =
  'Primero elegí un servicio y consultá los horarios disponibles para ese día.';
export function reservationTime(text: string) {
  return text.trim().match(/^reservar?\s+((?:[01]\d|2[0-3]):[0-5]\d)$/i)?.[1];
}

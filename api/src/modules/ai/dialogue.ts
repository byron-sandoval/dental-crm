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
    targeta: 'tarjeta',
    mnn: 'manana',
    oy: 'hoy',
    dnd: 'donde',
    pal: 'para el',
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

// En WhatsApp solo compartimos términos de un vocabulario administrativo y público.
// Los nombres de contacto, identificadores, historial y texto original quedan en Nest.
export function publicTerms(text: string, publicData: string[]) {
  const allowed = new Set(
    normalize(
      [
        'hola buenas buenos dias tardes noches saludo gracias adios quiero quisiera necesito me pueden ayudar informacion servicios ofrecen tienen hacen catalogo precio precios costo cuesta cuesta cuanto vale cobran dura duracion minutos disponibilidad disponibles libre libres cita turno reservar agendar sacar dia fecha hora horario horarios hoy manana lunes martes miercoles jueves viernes sabado domingo si no hay lugar dejar carro auto estacionar parqueo estacionamiento pago pagos tarjeta efectivo direccion ubicacion donde queda llegar atienden abren cierran telefono contacto',
        'saber cupo cupos tenes para el por pasado puedo una un de con sale limpieza sacar sacarme muela extraccion brackets frenillos ortodoncia ponerme aceptan estan ubicados cambiar cancelar reprogramar podre ir',
        ...publicData,
      ].join(' '),
    ).split(' '),
  );
  return normalize(text)
    .split(' ')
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

export function requestDate(text: string, zone: string) {
  const now = localClock(zone)(new Date()).date;
  const explicit = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (explicit) return explicit;
  const day = weekdays.findIndex((d) => text.split(' ').includes(d));
  let offset: number;
  if (/\bhoy\b/.test(text)) offset = 0;
  else if (/\bmanana\b/.test(text.replace(/\b(?:por|en|de) la manana\b/g, '')))
    offset = text.includes('pasado manana') ? 2 : 1;
  else if (day >= 0) offset = (day - now.getUTCDay() + 7) % 7 || 7;
  else return;
  now.setUTCDate(now.getUTCDate() + offset);
  return now.toISOString().slice(0, 10);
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

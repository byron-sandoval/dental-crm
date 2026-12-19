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

// En WhatsApp solo compartimos términos de un vocabulario administrativo y público.
// Los nombres de contacto, identificadores, historial y texto original quedan en Nest.
export function publicTerms(text: string, publicData: string[]) {
  const allowed = new Set(
    normalize(
      [
        'hola buenas buenos dias tardes noches saludo gracias adios quiero quisiera necesito me pueden ayudar informacion servicios ofrecen tienen hacen catalogo precio precios costo cuesta cuesta cuanto vale cobran dura duracion minutos disponibilidad disponibles libre libres cita turno reservar agendar sacar dia fecha hora horario horarios hoy manana lunes martes miercoles jueves viernes sabado domingo si no hay lugar dejar carro auto estacionar parqueo estacionamiento pago pagos tarjeta efectivo direccion ubicacion donde queda llegar atienden abren cierran telefono contacto',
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

export function requestDate(text: string, zone: string) {
  const now = localClock(zone)(new Date()).date;
  const explicit = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (explicit) return explicit;
  const day = [
    'domingo',
    'lunes',
    'martes',
    'miercoles',
    'jueves',
    'viernes',
    'sabado',
  ].findIndex((d) => text.split(' ').includes(d));
  let offset: number;
  if (day >= 0) offset = (day - now.getUTCDay() + 7) % 7 || 7;
  else if (/\bhoy\b/.test(text)) offset = 0;
  else if (/\bmanana\b/.test(text) && !/(por|en|de) la manana/.test(text))
    offset = text.includes('pasado manana') ? 2 : 1;
  else return;
  now.setUTCDate(now.getUTCDate() + offset);
  return now.toISOString().slice(0, 10);
}

export function describe(item: ServiceResponseDto, currency?: string) {
  let price = 'el precio se define tras una valoración';
  if (item.tipo_precio !== 'PREVIA_VALORACION') {
    price =
      item.precio != null && currency
        ? (item.tipo_precio === 'DESDE'
            ? 'el precio parte de '
            : 'el precio es de ') +
          item.precio +
          ' ' +
          currency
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

export function offeredSlots(name: string, date: string, times: string[]) {
  return (
    'Para ' +
    name +
    ' el ' +
    date +
    ' tengo estos horarios disponibles (hora de la clínica): ' +
    times.join(', ') +
    '.\nPara solicitar la cita, escribí RESERVAR seguido de la hora en formato HH:MM.'
  );
}

export function priorOffer(previous: string, name: string) {
  const date = previous.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const times = previous.match(/\b\d{2}:\d{2}\b/g);
  if (date && times && previous === offeredSlots(name, date, times))
    return { date, times };
}

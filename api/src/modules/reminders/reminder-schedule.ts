import { localClock } from '../appointments/availability.service';

const hour = 3600000;

// Convertir la hora de pared con el desfase del día del aviso, no el del servidor.
export function reminderSchedule(zone: string) {
  const local = localClock(zone);
  function at(day: number, h: number) {
    const wall = day + h * hour;
    const offset = (instant: number) => {
      const { date, time } = local(new Date(instant));
      return +date + time - instant;
    };
    return new Date(wall - offset(wall - offset(wall)));
  }
  return (start: Date, confirmedAt: Date | null) => {
    const { date } = local(start);
    const previousDay = +date - 24 * hour;
    const morning = at(previousDay, 9);
    // El horario depende de la confirmación, no de cuándo se ejecuta la cola.
    if (!confirmedAt || confirmedAt <= morning) return morning;
    const evening = at(previousDay, 18);
    return confirmedAt <= evening ? evening : null;
  };
}

export function reminderDetails(start: Date, timeZone: string) {
  const date = new Intl.DateTimeFormat('es-NI', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(start);
  const time = new Intl.DateTimeFormat('es-NI', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(start);
  return { date, time };
}

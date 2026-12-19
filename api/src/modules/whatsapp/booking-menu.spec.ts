import {
  chooseTime,
  confirmation,
  offeredSlots,
  previousBooking,
  suggestions,
} from '../ai/booking-dialogue';
import { bookingPayload, bookingReply } from './booking-menu';

describe('Selección de turnos por WhatsApp', () => {
  const id = '200de67d-99a8-442b-97b9-0c2f38036d45';
  const date = '2026-12-21';
  const times = ['13:00', '14:00', '15:00', '16:00'];
  const offer = offeredSlots('Ortodoncia', date, times, 60);
  it('presenta la jornada con día y horas locales y recupera las opciones', () => {
    expect(offer.respuesta).toContain('lunes 21 de diciembre de 2026');
    expect(offer.respuesta).toContain('1. 1:00 p. m. – 2:00 p. m.');
    expect(offer.respuesta).toContain('4. 4:00 p. m. – 5:00 p. m.');
    expect(previousBooking(offer.respuesta, 'Ortodoncia', 60)?.times).toEqual(
      times,
    );
    expect(previousBooking(offer.respuesta, 'Ortodoncia', 30)).toBeUndefined();
  });
  it('muestra cinco rangos y continúa desde el siguiente horario libre', () => {
    const item = { nombre: 'Limpieza dental', duracion_minutos: 50 };
    const available = {
      kind: 'schedule' as const,
      times: ['08:00', '09:00', '10:00', '11:10', '13:00', '14:00'],
      dates: [],
      until: date,
    };
    const first = suggestions(item, date, available);
    if (!('menu' in first)) throw new Error('Falta el menú de horarios');
    const page = previousBooking(first.respuesta, item.nombre, 50);
    expect(page?.times).toEqual(available.times.slice(0, 5));
    expect(page?.more).toBe(true);
    expect(bookingPayload(id, first.respuesta, first.menu)).toMatchObject({
      interactive: {
        action: {
          sections: [
            {
              rows: expect.arrayContaining([
                expect.objectContaining({
                  description: '11:10 a. m. – 12:00 p. m.',
                }),
                expect.objectContaining({ title: 'Más horarios' }),
              ]),
            },
          ],
        },
      },
    });
    const next = suggestions(item, date, available, {
      after: page?.times.at(-1),
    });
    expect(next.respuesta).toContain('1. 2:00 p. m. – 2:50 p. m.');
    expect(previousBooking(next.respuesta, item.nombre, 50)).toMatchObject({
      times: ['14:00'],
      more: false,
    });
  });
  it.each([
    ['a la una', '13:00'],
    ['La segunda opción', '14:00'],
    ['2', '14:00'],
    ['la de las 3', '15:00'],
    ['4:00 p. m.', '16:00'],
    ['13:00', '13:00'],
  ])('interpreta %s', (input, time) => {
    expect(chooseTime(input, times)).toBe(time);
  });
  it('no asume una hora ambigua ni ofrece una hora intermedia', () => {
    expect(chooseTime('a la una', ['01:00', '13:00'])).toBeUndefined();
    expect(chooseTime('1:15 pm', times)).toBeUndefined();
    expect(chooseTime('la de la 1:30', ['13:30'])).toBe('13:30');
  });
  it('vincula la lista y los botones con su mensaje original', () => {
    const list = bookingPayload(id, offer.respuesta, offer.menu);
    expect(list).toMatchObject({
      type: 'interactive',
      interactive: {
        type: 'list',
        action: {
          sections: [
            {
              rows: times.map((_, i) =>
                expect.objectContaining({ id: 'dalia:' + id + ':' + (i + 1) }),
              ),
            },
          ],
        },
      },
    });
    expect(
      bookingReply({
        type: 'list_reply',
        list_reply: { id: 'dalia:' + id + ':2' },
      }),
    ).toEqual({ body: 'Opción 2', source: id });
    const summary = confirmation('Ortodoncia', date, '14:00', 60);
    expect(bookingPayload(id, summary.respuesta, summary.menu)).toMatchObject({
      interactive: { type: 'button' },
    });
    expect(
      bookingReply({
        type: 'button_reply',
        button_reply: { id: 'dalia:' + id + ':yes' },
      }),
    ).toEqual({ body: 'Sí, reservar', source: id });
    expect(
      bookingReply({
        type: 'list_reply',
        list_reply: { id: 'dalia:' + id + ':yes' },
      }),
    ).toBeUndefined();
  });
});

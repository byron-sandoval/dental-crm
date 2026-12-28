import { normalize, requestDate } from './dialogue';

describe('Fechas de reserva en Managua', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-28T03:00:00Z') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it.each([
    ['Para hoy domingo', '2026-12-27'],
    ['hoy', '2026-12-27'],
    ['mañana lunes', '2026-12-28'],
    ['mañana por la mañana', '2026-12-28'],
    ['pasado mañana martes', '2026-12-29'],
    ['próximo domingo', '2027-01-03'],
    ['domingo por la mañana', '2027-01-03'],
    ['por la mañana', undefined],
  ])('interpreta %s', (text, expected) => {
    expect(requestDate(normalize(text), 'America/Managua')).toBe(expected);
  });
});

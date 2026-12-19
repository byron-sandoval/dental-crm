import type { BookingMenu } from '../ai/booking-dialogue';

export function bookingPayload(id: string, text: string, menu?: BookingMenu) {
  if (!menu || text.length > 1024)
    return { type: 'text', text: { body: text } };
  const key = (choice: string) => 'dalia:' + id + ':' + choice;
  const body = { text };
  if (menu.type === 'confirm') {
    const buttons = [
      { id: key('yes'), title: 'Sí, reservar' },
      { id: key('no'), title: 'Cambiar hora' },
    ].map((reply) => ({ type: 'reply', reply }));
    return {
      type: 'interactive',
      interactive: { type: 'button', body, action: { buttons } },
    };
  }
  const rows = menu.titles.map((title, i) => ({
    id: key(String(i + 1)),
    title: 'Opción ' + (i + 1),
    description: title,
  }));
  if (menu.more)
    rows.push({
      id: key('more'),
      title: 'Más horarios',
      description: 'Ver los siguientes horarios',
    });
  return {
    type: 'interactive',
    interactive: {
      type: 'list',
      body,
      action: {
        button: menu.dates ? 'Elegir día' : 'Elegir horario',
        sections: [
          {
            title: menu.dates ? 'Fechas disponibles' : 'Horarios disponibles',
            rows,
          },
        ],
      },
    },
  };
}

export function bookingReply(interactive: unknown) {
  if (
    !interactive ||
    typeof interactive !== 'object' ||
    !('type' in interactive)
  )
    return;
  const reply =
    interactive.type === 'list_reply' && 'list_reply' in interactive
      ? interactive.list_reply
      : interactive.type === 'button_reply' && 'button_reply' in interactive
        ? interactive.button_reply
        : null;
  if (
    !reply ||
    typeof reply !== 'object' ||
    !('id' in reply) ||
    typeof reply.id !== 'string'
  )
    return;
  const match = reply.id.match(
    /^dalia:([a-f0-9-]{36}):(yes|no|more|[1-9]|10)$/,
  );
  if (!match) return;
  const choice = match[2];
  if (
    (interactive.type === 'button_reply') !==
    (choice === 'yes' || choice === 'no')
  )
    return;
  return {
    source: match[1],
    body:
      choice === 'yes'
        ? 'Sí, reservar'
        : choice === 'no'
          ? 'Cambiar hora'
          : choice === 'more'
            ? 'Más horarios'
            : 'Opción ' + choice,
  };
}

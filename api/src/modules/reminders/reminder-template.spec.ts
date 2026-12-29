import { ConfigService } from '@nestjs/config';
import { ReminderTemplate } from './reminder-template';

describe('Plantilla de recordatorio', () => {
  const buttons = ['Aceptar', 'Cambiar', 'Cancelar'];
  const sample = {
    name: 'test',
    language: 'es',
    status: 'APPROVED',
    components: [
      { type: 'BODY', text: 'Fecha {{1}}\nHora {{2}}' },
      {
        type: 'BUTTONS',
        buttons: buttons.map((text) => ({ type: 'QUICK_REPLY', text })),
      },
    ],
  };
  const redis = { get: jest.fn(), set: jest.fn() };
  function setup(data: unknown[]) {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ data }));
    const template = new ReminderTemplate(
      new ConfigService({
        WHATSAPP_REMINDER_TEMPLATE: 'test',
        WHATSAPP_REMINDER_LANGUAGE: 'es',
        WHATSAPP_API_VERSION: 'v23.0',
        WHATSAPP_BUSINESS_ACCOUNT_ID: '123',
        WHATSAPP_ACCESS_TOKEN: 'test',
      }),
    );
    template.useCache(async () => redis);
    return { template, fetchMock };
  }
  beforeEach(() => jest.resetAllMocks());
  afterEach(() => jest.restoreAllMocks());
  it('comparte la consulta y conserva solo la plantilla original durante un día', async () => {
    const { template, fetchMock } = setup([
      { ...sample, language: 'en', components: [] },
      sample,
    ]);
    const [first, second] = await Promise.all([
      template.render('lunes', '8'),
      template.render('martes', '9'),
    ]);
    expect(first).toBe(
      JSON.stringify({ text: 'Fecha lunes\nHora 8', buttons }),
    );
    expect(second).toContain('martes');
    expect(redis.set).toHaveBeenCalledWith(
      'dental:template:v1:123:es:test',
      JSON.stringify({ text: 'Fecha {{1}}\nHora {{2}}', buttons }),
      { EX: 86400 },
    );
    redis.get.mockResolvedValue(redis.set.mock.calls[0][1]);
    expect(await template.render('jueves', '10')).toContain('jueves');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('consulta Meta aunque Redis falle', async () => {
    const { template } = setup([sample]);
    redis.get.mockRejectedValue(new Error());
    redis.set.mockRejectedValue(new Error());
    expect(await template.render('lunes', '8')).toContain('Aceptar');
  });
  it('descarta otros idiomas y plantillas pendientes', async () => {
    const { template } = setup([
      { ...sample, language: 'en' },
      { ...sample, status: 'PENDING' },
    ]);
    expect(await template.render('lunes', '8')).toBeUndefined();
    expect(redis.set).not.toHaveBeenCalled();
  });
});

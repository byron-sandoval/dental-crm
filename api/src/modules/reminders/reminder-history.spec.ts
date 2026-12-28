import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import { ReminderHistory } from './reminder-history';

describe('ReminderHistory', () => {
  const user = {
    id: 'user',
    auth0Id: 'auth',
    permissions: ['read:appointments', 'read:patients', 'read:dashboard'],
  };
  const findMany = jest.fn().mockResolvedValue([]);
  const db = {
    recordatorio: {
      findMany,
      groupBy: jest.fn().mockResolvedValue([
        { estado: 'PENDIENTE', _count: { _all: 2 } },
        { estado: 'ENVIADO', _count: { _all: 5 } },
      ]),
    },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  };
  const history = new ReminderHistory(db as unknown as PrismaService);
  it('limits patient access to active patients and appointments of the dentist', async () => {
    const result = await history.list({ page: 1 }, user);
    expect(result.total).toBe(7);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          cita: {
            prestacion: { odontologo: { usuario_id: user.id, activo: true } },
            estado: { in: expect.any(Array) },
            paciente: { activo: true, AND: [] },
          },
        },
      }),
    );
  });
  it('filters the page while keeping counts across statuses', async () => {
    const desde = '2026-12-24T06:00:00Z',
      hasta = '2026-12-25T06:00:00Z';
    const result = await history.list(
      { page: 1, estado: 'PENDIENTE', desde, hasta },
      {
        ...user,
        permissions: [
          ...user.permissions,
          'read:all-patients',
          'read:all-appointments',
        ],
      },
    );
    expect(result).toMatchObject({
      total: 2,
      counts: { PENDIENTE: 2, ENVIADO: 5 },
    });
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          estado: 'PENDIENTE',
          programado_para: { gte: new Date(desde), lt: new Date(hasta) },
          cita: { paciente: { AND: [] } },
        },
      }),
    );
  });
  it('rejects reversed dates', async () => {
    await expect(
      history.list(
        {
          page: 1,
          desde: '2026-12-25T06:00:00Z',
          hasta: '2026-12-24T06:00:00Z',
        },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

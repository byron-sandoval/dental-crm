import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureHttp } from '../../config/http';
import { configureSwagger } from '../../config/swagger';
import { PrismaService } from '../../database/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { AuthService } from '../auth/auth.service';
import { DashboardModule } from './dashboard.module';
import { DashboardRepository } from './dashboard.repository';
import { DashboardService } from './dashboard.service';
import type { DashboardResponseDto } from './dto/dashboard.dto';

describe('Dashboard', () => {
  const repo = {
    clinic: jest.fn(),
    dentist: jest.fn(),
    counts: jest.fn(),
    services: jest.fn(),
    activePatients: jest.fn(),
    pendingChats: jest.fn(),
    pendingVisits: jest.fn(),
    activeUsers: jest.fn(),
  };
  const authenticate = jest.fn();
  const clinic = { zona_horaria: 'America/Managua', moneda: 'NIO' };
  let app: INestApplication;
  let service: DashboardService;
  const path = '/api/v1/dashboard';
  const get = () =>
    request(app.getHttpServer()).get(path).set('Authorization', 'Bearer test');
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AuthModule, DashboardModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AuthService)
      .useValue({ authenticate })
      .overrideProvider(DashboardRepository)
      .useValue(repo)
      .compile();
    app = module.createNestApplication();
    configureHttp(app);
    await app.init();
    service = module.get(DashboardService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    authenticate.mockResolvedValue({ permissions: ['read:dashboard'] });
    repo.clinic.mockResolvedValue(clinic);
    repo.counts.mockResolvedValue([]);
  });
  it('separa hoy y próximas citas sin depender de filtros del panel', async () => {
    authenticate.mockResolvedValue({
      permissions: [
        'read:dashboard',
        'read:appointments',
        'read:all-appointments',
      ],
    });
    repo.pendingVisits.mockResolvedValue({ pending: 2, upcoming: 4 });
    await request(app.getHttpServer())
      .get(path + '/notifications')
      .set('Authorization', 'Bearer test')
      .expect(200, { pending: 2, upcoming: 4, chats: 0 });
    expect(repo.pendingVisits).toHaveBeenCalledWith(
      clinic.zona_horaria,
      expect.any(String),
      null,
    );
    expect(repo.pendingChats).not.toHaveBeenCalled();
    expect(repo.counts).not.toHaveBeenCalled();
  });
  it('limita los avisos del odontólogo a sus citas según la fecha local', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-28T03:00:00Z'));
    try {
      repo.pendingVisits.mockResolvedValue({ pending: 0, upcoming: 1 });
      await service.notifications({
        id: 'staff',
        auth0Id: 'staff',
        permissions: ['read:dashboard', 'read:appointments'],
      });
      expect(repo.pendingVisits).toHaveBeenCalledWith(
        clinic.zona_horaria,
        '2026-12-27',
        'staff',
      );
    } finally {
      jest.useRealTimers();
    }
  });
  it('solo cuenta chats sin permiso de citas', async () => {
    repo.pendingChats.mockResolvedValue(3);
    expect(
      await service.notifications({
        id: 'staff',
        auth0Id: 'staff',
        permissions: ['read:dashboard', 'read:conversations'],
      }),
    ).toEqual({ pending: 0, upcoming: 0, chats: 3 });
    expect(repo.pendingVisits).not.toHaveBeenCalled();
  });
  it('documenta la ruta con Swagger', () => {
    expect(
      configureSwagger(app, 'development')?.paths[path]?.get?.responses['200'],
    ).toBeDefined();
  });
  it('exige autenticación y read:dashboard incluso para quien lee citas', async () => {
    await request(app.getHttpServer()).get(path).expect(401);
    authenticate.mockResolvedValue({ permissions: ['read:appointments'] });
    await get().expect(403);
    expect(repo.clinic).not.toHaveBeenCalled();
  });
  it.each([
    'dias=2',
    'fecha=2026-02-30',
    'fecha=2026-12-21T05:00:00Z',
    'odontologo_id=abc',
    'admin=true',
  ])('rechaza %s', async (query) => {
    await get().query(query).expect(400);
    expect(repo.counts).not.toHaveBeenCalled();
  });
  it('distingue una clínica sin configurar y un odontólogo inexistente', async () => {
    repo.clinic.mockResolvedValueOnce(null);
    await get().expect(409);
    await get()
      .query({ odontologo_id: 'df7f53de-d052-4862-ae01-4c0b2e0f4836' })
      .expect(404);
  });
  it('usa la fecha local y no inventa un porcentaje sin citas resueltas', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-01-01T05:59:59Z'));
    try {
      const result = await service.summary({}, ['read:dashboard']);
      expect(result.flujo_diario).toEqual([
        { fecha: '2026-12-31', total: 0, completadas: 0 },
      ]);
      expect(result.anterior.desde).toBe('2026-12-30');
      expect(result.asistencia_porcentaje).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
  it('separa el período anterior, rellena días vacíos y restringe las métricas adicionales', async () => {
    const odontologo_id = 'df7f53de-d052-4862-ae01-4c0b2e0f4836';
    repo.dentist.mockResolvedValue({ id: odontologo_id });
    const row = {
      fecha: '2027-01-01',
      estado: 'COMPLETADA',
      cantidad: 2,
      origen: 'WHATSAPP',
      servicio_id: 's',
    };
    repo.counts.mockResolvedValue([
      row,
      { ...row, fecha: '2026-12-25' },
      { ...row, estado: 'AUSENTE', cantidad: 1 },
    ]);
    const response = await get()
      .query({ fecha: '2027-01-01', dias: 7, odontologo_id })
      .expect(200);
    const body = response.body as DashboardResponseDto;
    expect(repo.counts).toHaveBeenCalledWith(
      clinic.zona_horaria,
      '2026-12-19',
      '2027-01-01',
      odontologo_id,
    );
    expect(body.periodo.total).toBe(3);
    expect(body.periodo.por_estado.PENDIENTE).toBe(0);
    expect(body.anterior.total).toBe(2);
    expect(body.por_origen.WHATSAPP).toBe(3);
    expect(body.flujo_diario).toHaveLength(7);
    expect(body.flujo_diario[0].total).toBe(0);
    expect(body.flujo_diario[6].completadas).toBe(2);
    expect(body.asistencia_porcentaje).toBe(66.7);
    for (const fn of [
      repo.services,
      repo.activePatients,
      repo.activeUsers,
      repo.pendingChats,
    ])
      expect(fn).not.toHaveBeenCalled();
  });
  it('muestra las métricas autorizadas para recepción sin exponer usuarios', async () => {
    authenticate.mockResolvedValue({
      permissions: [
        'read:dashboard',
        'read:patients',
        'read:all-patients',
        'read:services',
        'read:conversations',
      ],
    });
    const row = {
      fecha: '2026-12-28',
      estado: 'PENDIENTE',
      cantidad: 2,
      origen: 'TELEFONO',
      servicio_id: 's',
    };
    repo.counts.mockResolvedValue([
      row,
      { ...row, estado: 'CANCELADA' },
      { ...row, estado: 'REPROGRAMADA' },
    ]);
    repo.services.mockResolvedValue([
      {
        id: 's',
        nombre: 'Ortodoncia',
        precio: null,
        tipo_precio: 'PREVIA_VALORACION',
      },
    ]);
    repo.activePatients.mockResolvedValue(5);
    repo.pendingChats.mockResolvedValue(3);
    const { body } = await get()
      .query({ fecha: row.fecha, dias: 30 })
      .expect(200);
    expect(body).toMatchObject({
      pacientes_activos: 5,
      conversaciones_pendientes: 3,
      servicios_mas_solicitados: [{ citas: 2, precio: null }],
    });
    expect(body).not.toHaveProperty('usuarios_activos');
  });
  it('solo cuenta usuarios con read:users y no revela el total de pacientes con acceso parcial', async () => {
    repo.activeUsers.mockResolvedValue(4);
    const result = await service.summary({}, [
      'read:dashboard',
      'read:users',
      'read:patients',
    ]);
    expect(result.usuarios_activos).toBe(4);
    expect(repo.activePatients).not.toHaveBeenCalled();
  });
});

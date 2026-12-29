import {
  Injectable,
  Logger,
  Module,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import type { Environment } from '../../config/environment';
import { PrismaModule } from '../../database/prisma.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { RemindersService } from './reminders.service';
import { RemindersController } from './reminders.controller';
import { ReminderHistory } from './reminder-history';
import { ReminderTemplate } from './reminder-template';

type Task = { id: string } | Record<string, never>;
const name = 'dental-reminders';

@Injectable()
export class RemindersQueue implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(RemindersQueue.name);
  private queue?: Queue<Task>;
  private worker?: Worker<Task>;

  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly service: RemindersService,
    private readonly template: ReminderTemplate,
  ) {}

  onApplicationBootstrap() {
    if (!this.config.get('WHATSAPP_REMINDER_TEMPLATE', { infer: true })) return;
    const connection = {
      host: this.config.get('REDIS_HOST', { infer: true }),
      port: this.config.get('REDIS_PORT', { infer: true }),
      password: this.config.get('REDIS_PASSWORD', { infer: true }),
      maxRetriesPerRequest: null,
    };
    const queue = (this.queue = new Queue<Task>(name, { connection }));
    this.template.useCache(() => queue.client);
    const error = () =>
      this.log.error('Error de conexión con la cola de recordatorios.');
    queue.on('error', error);
    this.worker = new Worker<Task>(
      name,
      async (job) => {
        if (job.name === 'send' && job.data.id)
          return this.service.send(job.data.id);
        if (job.name !== 'plan') return;
        const pending = await this.service.plan();
        if (pending.length)
          await queue.addBulk(
            pending.map((r) => ({
              name: 'send',
              data: { id: r.id },
              opts: {
                jobId: r.bullmq_job_id ?? r.id,
                delay: Math.max(0, +r.programado_para - Date.now()),
                removeOnComplete: true,
                removeOnFail: true,
              },
            })),
          );
      },
      { connection, concurrency: 4 },
    );
    this.worker.on('error', error);
    this.worker.on('failed', (job) =>
      this.log.error('Falló la tarea de recordatorios ' + job?.name),
    );
    void queue
      .upsertJobScheduler(
        'check-appointments',
        { every: 60000 },
        {
          name: 'plan',
          data: {},
          opts: { removeOnComplete: true, removeOnFail: 20 },
        },
      )
      .catch(error);
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }
}

@Module({
  imports: [PrismaModule, WhatsAppModule],
  controllers: [RemindersController],
  providers: [
    RemindersService,
    RemindersQueue,
    ReminderHistory,
    ReminderTemplate,
  ],
})
export class RemindersModule {}

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { Environment } from './config/environment';
import { AppModule } from './app.module';
import { configureHttp } from './config/http';
import { configureSwagger } from './config/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureHttp(app);
  app.enableShutdownHooks();
  const config = app.get(ConfigService<Environment, true>);
  configureSwagger(app, config.get('NODE_ENV', { infer: true }));
  await app.listen(config.get('PORT', { infer: true }));
}
void bootstrap();

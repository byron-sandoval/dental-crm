import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { Environment } from './config/environment';
import { AppModule } from './app.module';
import { configureHttp } from './config/http';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureHttp(app);
  const config = app.get(ConfigService<Environment, true>);
  await app.listen(config.get('PORT', { infer: true }));
}
void bootstrap();

import { ValidationPipe, type INestApplication } from '@nestjs/common';

export function configureHttp(
  app: Pick<INestApplication, 'setGlobalPrefix' | 'useGlobalPipes'>,
) {
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      validationError: { target: false, value: false },
    }),
  );
}

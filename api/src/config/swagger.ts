import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function configureSwagger(app: INestApplication, environment: string) {
  if (environment !== 'development') return;

  const config = new DocumentBuilder()
    .setTitle('Dental CRM API')
    .setVersion('1.0')
    .setDescription(
      'En Authorize pegá el access token de usuario de Auth0 sin el prefijo Bearer. ' +
        'Las operaciones POST y PATCH modifican datos reales.',
    )
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    raw: ['json'],
    swaggerOptions: { persistAuthorization: false, validatorUrl: null },
  });
  return document;
}

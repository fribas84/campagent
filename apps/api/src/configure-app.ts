import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ValidationError } from 'class-validator';
import { AllExceptionsFilter } from './common/http-exception.filter';

function flattenErrors(errors: ValidationError[]): string[] {
  const messages: string[] = [];
  for (const error of errors) {
    if (error.constraints) messages.push(...Object.values(error.constraints));
    if (error.children?.length) messages.push(...flattenErrors(error.children));
  }
  return messages;
}

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const configured = (config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  // En dev la página puede abrirse como localhost o 127.0.0.1, y la API como
  // 127.0.0.1. Si el origen no coincide, el browser muestra un fetch fallido
  // que parece "API caída".
  const devOrigins =
    process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000'];
  const origin = [...new Set([...configured, ...devOrigins])];
  app.enableCors({ origin, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      exceptionFactory: (errors) =>
        new BadRequestException(flattenErrors(errors).join('. ') || 'Datos inválidos'),
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
}

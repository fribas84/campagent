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
  app.enableCors({
    origin: (config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000').split(','),
    credentials: true,
  });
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

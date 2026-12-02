import './load-env';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { explainStartupError } from './load-env';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const config = app.get(ConfigService);
  const port = Number(config.get<string>('API_PORT') ?? 3001);
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error(`API_PORT inválido: ${config.get<string>('API_PORT')}`);
  }
  // `::` con dual-stack acepta localhost (::1 en macOS) y 127.0.0.1.
  // Si el sistema no tiene IPv6, caemos a IPv4.
  try {
    await app.listen(port, '::');
  } catch (err) {
    const text = err instanceof Error ? `${err.message} ${'code' in err ? String(err.code) : ''}` : String(err);
    if (!/EAFNOSUPPORT|EADDRNOTAVAIL|EPROTONOSUPPORT/.test(text)) throw err;
    console.error('[campagent api] IPv6 no está disponible. Escucho solo en IPv4 (127.0.0.1).');
    await app.listen(port, '0.0.0.0');
  }
  console.log(`[campagent api] escuchando en http://127.0.0.1:${port}`);
  console.log(`[campagent api] salud: http://127.0.0.1:${port}/health`);
}

void bootstrap().catch((err: unknown) => {
  console.error(explainStartupError(err));
  process.exit(1);
});

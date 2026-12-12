import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from './app/app.module';
import { config } from './app/config';

// Variabili locali: apps/api/.env (oppure .env nella cartella corrente).
for (const file of ['apps/api/.env', '.env']) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // le foto dei prodotti viaggiano nel JSON (data URL): oltre il limite predefinito di 100kb
  app.useBodyParser('json', { limit: '4mb' });
  app.setGlobalPrefix('api');
  // dietro un proxy (hosting): protocollo e host pubblici dagli header X-Forwarded-*
  app.set('trust proxy', true);
  // la web app compilata (nx build web -c webapp) servita dallo stesso server
  const webDir = config().webDir || 'dist/apps/webapp/browser';
  if (existsSync(webDir)) {
    app.useStaticAssets(resolve(webDir));
    Logger.log(`Web app da ${resolve(webDir)}`);
  }
  app.enableShutdownHooks();
  const origins = config().corsOrigins;
  if (origins.length) app.enableCors({ origin: origins });
  const port = process.env.PORT || 3000;
  await app.listen(port);
  // Set when Nx waits for this server to be ready
  if (process.env.NX_READY_SIGNAL_SOCKET) {
    try {
      // Function keeps TypeScript and bundlers from rewriting or bundling the import
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed
    }
  }
  Logger.log(`🚀 API su http://localhost:${port}/api`);
}

bootstrap();

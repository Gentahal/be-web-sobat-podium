import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApp } from './app.setup.js';
import { setupApiDocs } from './docs/docs.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  configureApp(app);

  // Dokumentasi REST API (Swagger UI) di /api/swagger, aktif di semua environment
  setupApiDocs(app);

  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();

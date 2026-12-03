import {
  StandardSchemaValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { validationExceptionFactory } from './common/validation.js';

/** Konfigurasi global aplikasi, dipakai oleh main.ts dan test e2e. */
export function configureApp(app: INestApplication) {
  app.enableCors({
    origin: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
      : true,
    credentials: true,
  });

  app.setGlobalPrefix('api', {
    exclude: ['/'],
  });

  // FR-1: error validasi per field untuk Inline Error Message di frontend
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: validationExceptionFactory,
    }),
  );
}

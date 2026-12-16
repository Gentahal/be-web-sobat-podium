import type { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { buildOpenApiDocument } from './openapi.js';

/** Alamat Swagger UI dan dokumen JSON-nya (path ditulis lengkap, termasuk `api/`) */
export const SWAGGER_PATH = 'api/swagger';
export const SWAGGER_JSON_PATH = 'api/swagger-json';

/**
 * Dokumentasi REST API interaktif. Aktif di semua environment (termasuk
 * production) agar frontend bisa membaca kontrak API kapan saja.
 *
 * Dokumen dibangun dari definisi manual + skema Zod (lihat `openapi.ts`),
 * bukan dari scanning decorator, karena validasi memakai Standard Schema.
 */
export function setupApiDocs(app: INestApplication) {
  SwaggerModule.setup(SWAGGER_PATH, app, buildOpenApiDocument(), {
    jsonDocumentUrl: SWAGGER_JSON_PATH,
    customSiteTitle: 'SobatPodium API Docs',
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'none',
      tagsSorter: 'none',
      operationsSorter: 'none',
      displayRequestDuration: true,
    },
  });
}

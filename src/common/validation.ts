import { BadRequestException } from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';

export interface FieldError {
  field: string;
  message: string;
}

function pathToField(path: StandardSchemaV1.Issue['path']): string {
  if (!path || path.length === 0) {
    return '_';
  }
  return path
    .map((segment) =>
      typeof segment === 'object' && segment !== null
        ? String(segment.key)
        : String(segment),
    )
    .join('.');
}

/**
 * FR-1: Format error validasi yang seragam agar frontend bisa menampilkan
 * Inline Error Message tepat di bawah kolom input yang salah.
 *
 * {
 *   "statusCode": 400,
 *   "error": "Bad Request",
 *   "message": "Validasi gagal",
 *   "errors": [{ "field": "email", "message": "Format email tidak valid" }]
 * }
 */
export function validationExceptionFactory(
  issues: readonly StandardSchemaV1.Issue[],
) {
  const errors: FieldError[] = issues.map((issue) => ({
    field: pathToField(issue.path),
    message: issue.message,
  }));
  return new BadRequestException({
    statusCode: 400,
    error: 'Bad Request',
    message: 'Validasi gagal',
    errors,
  });
}

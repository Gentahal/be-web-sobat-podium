import { z } from 'zod';

/**
 * URL yang hanya boleh ber-protokol http/https. Mencegah `javascript:` dan
 * `data:` URL tersimpan lalu dirender frontend sebagai link (XSS).
 */
export function httpUrl(message: string) {
  return z.url({
    protocol: /^https?$/,
    error: `${message} (harus diawali http:// atau https://)`,
  });
}

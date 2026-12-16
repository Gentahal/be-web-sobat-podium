import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from './openapi.js';

const doc = buildOpenApiDocument();
const operations = Object.entries(doc.paths).flatMap(([path, item]) =>
  Object.entries(item as Record<string, Record<string, unknown>>)
    .filter(([method]) =>
      ['get', 'post', 'put', 'patch', 'delete'].includes(method),
    )
    .map(([method, op]) => ({ path, method, op })),
);

/** Semua `$ref` harus menunjuk ke komponen yang benar-benar ada. */
function collectRefs(node: unknown, out: Set<string>) {
  if (Array.isArray(node)) node.forEach((n) => collectRefs(n, out));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') out.add(value);
      else collectRefs(value, out);
    }
  }
}

describe('OpenAPI document', () => {
  it('mendokumentasikan seluruh modul', () => {
    const tags = new Set(operations.flatMap((o) => o.op.tags as string[]));
    expect([...tags].sort((a, b) => a.localeCompare(b))).toEqual(
      [
        'Autentikasi',
        'Dashboard',
        'Health',
        'Lomba',
        'Matchmaking',
        'Profil',
        'Rapor Kolaborasi',
        'Undangan & Inbox',
      ].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('setiap $ref menunjuk ke komponen yang ada', () => {
    const refs = new Set<string>();
    collectRefs(doc, refs);
    const schemas = doc.components?.schemas ?? {};
    for (const r of refs) {
      expect(schemas).toHaveProperty(r.replace('#/components/schemas/', ''));
    }
  });

  it('setiap operasi punya ringkasan, security, dan respons sukses', () => {
    for (const { path, method, op } of operations) {
      expect(op.summary, `${method} ${path}`).toBeTruthy();
      expect(op.security, `${method} ${path}`).toBeDefined();
      const statuses = Object.keys(op.responses as object);
      expect(
        statuses.some((s) => s.startsWith('2')),
        `${method} ${path}`,
      ).toBe(true);
    }
  });

  it('body request diturunkan dari skema Zod yang dipakai validasi', () => {
    const signup = (doc.paths['/auth/signup'] as any).post.requestBody.content[
      'application/json'
    ].schema;
    expect(signup.required).toEqual(
      expect.arrayContaining(['name', 'email', 'password', 'faculty']),
    );
    expect(signup.properties.password.minLength).toBe(8);
  });

  it('path param konsisten dengan template path', () => {
    for (const { path, op } of operations) {
      const declared = ((op.parameters as any[]) ?? [])
        .filter((p) => p.in === 'path')
        .map((p) => p.name)
        .sort((a, b) => a.localeCompare(b));
      const inPath = [...path.matchAll(/\{(\w+)\}/g)]
        .map((m) => m[1])
        .sort((a, b) => a.localeCompare(b));
      expect(declared, path).toEqual(inPath);
    }
  });
});

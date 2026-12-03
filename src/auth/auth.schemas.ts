import { z } from 'zod';

export const signupSchema = z.object({
  name: z
    .string({ error: 'Nama lengkap wajib diisi' })
    .trim()
    .min(2, 'Nama minimal 2 karakter'),
  email: z.email({ error: 'Format email tidak valid' }),
  password: z
    .string({ error: 'Password wajib diisi' })
    .min(8, 'Password minimal 8 karakter')
    .max(128, 'Password maksimal 128 karakter'),
  faculty: z
    .string({ error: 'Fakultas wajib diisi' })
    .trim()
    .min(2, 'Fakultas wajib diisi'),
  major: z.string().trim().optional(),
  nim: z.string().trim().optional(),
  roleTitle: z.string().trim().optional(),
  skills: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export type SignupDto = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.email({ error: 'Format email tidak valid' }),
  password: z
    .string({ error: 'Password wajib diisi' })
    .min(1, 'Password wajib diisi'),
});

export type LoginDto = z.infer<typeof loginSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ error: 'refreshToken wajib diisi' })
    .min(1, 'refreshToken wajib diisi'),
});

export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;

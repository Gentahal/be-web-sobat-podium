import { z } from 'zod';

export const signupSchema = z.object({
  name: z
    .string({ error: 'Nama lengkap wajib diisi' })
    .min(2, 'Nama minimal 2 karakter'),
  email: z.email({ error: 'Format email tidak valid' }),
  password: z
    .string({ error: 'Password wajib diisi' })
    .min(6, 'Password minimal 6 karakter'),
  faculty: z
    .string({ error: 'Fakultas wajib diisi' })
    .min(2, 'Fakultas wajib diisi'),
  major: z.string().optional(),
  nim: z.string().optional(),
  roleTitle: z.string().optional(),
  skills: z.array(z.string()).optional().default([]),
});

export type SignupDto = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.email({ error: 'Format email tidak valid' }),
  password: z
    .string({ error: 'Password wajib diisi' })
    .min(1, 'Password wajib diisi'),
});

export type LoginDto = z.infer<typeof loginSchema>;


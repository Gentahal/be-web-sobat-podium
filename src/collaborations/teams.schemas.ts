import { z } from 'zod';

const stringList = z
  .array(z.string().trim().min(1))
  .max(20)
  .transform((items) => [...new Set(items)]);

export const teamStatusSchema = z.enum(['recruiting', 'full', 'locked']);

export const createTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Nama tim minimal 3 karakter')
    .max(60, 'Nama tim maksimal 60 karakter'),
  competitionId: z.coerce
    .number()
    .int()
    .positive('competitionId tidak valid'),
  description: z
    .string()
    .trim()
    .max(500, 'Deskripsi maksimal 500 karakter')
    .optional(),
  openRoles: stringList.optional().default([]),
  requiredSkills: stringList.optional().default([]),
});

export type CreateTeamDto = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Nama tim minimal 3 karakter')
      .max(60, 'Nama tim maksimal 60 karakter'),
    description: z
      .string()
      .trim()
      .max(500, 'Deskripsi maksimal 500 karakter')
      .nullable(),
    openRoles: stringList,
    requiredSkills: stringList,
    status: teamStatusSchema,
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Minimal satu field harus diisi untuk diperbarui',
  });

export type UpdateTeamDto = z.infer<typeof updateTeamSchema>;

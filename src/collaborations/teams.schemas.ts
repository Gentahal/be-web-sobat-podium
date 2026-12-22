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

export const listTeamsQuerySchema = z.object({
  competitionId: z.coerce.number().int().positive().optional(),
  status: teamStatusSchema.optional().default('recruiting'),
});

export type ListTeamsQuery = z.infer<typeof listTeamsQuerySchema>;

export const createJoinRequestSchema = z.object({
  role: z
    .string()
    .trim()
    .min(2, 'Peran yang dilamar minimal 2 karakter')
    .max(80, 'Peran maksimal 80 karakter'),
  message: z
    .string()
    .trim()
    .min(10, 'Pesan perkenalan minimal 10 karakter')
    .max(600, 'Pesan perkenalan maksimal 600 karakter'),
});

export type CreateJoinRequestDto = z.infer<typeof createJoinRequestSchema>;

export const respondJoinRequestSchema = z.object({
  status: z.enum(['accepted', 'rejected'], {
    error: 'Status respon harus "accepted" atau "rejected"',
  }),
});

export type RespondJoinRequestDto = z.infer<typeof respondJoinRequestSchema>;

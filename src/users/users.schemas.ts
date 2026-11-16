import { z } from 'zod';

export const portfolioLinksSchema = z.object({
  github: z.string().optional(),
  behance: z.string().optional(),
  linkedin: z.string().optional(),
  website: z.string().optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().min(2, 'Nama minimal 2 karakter').optional(),
  faculty: z.string().min(2, 'Fakultas minimal 2 karakter').optional(),
  major: z.string().optional(),
  nim: z.string().optional(),
  roleTitle: z.string().optional(),
  bio: z.string().optional(),
  avatarUrl: z.string().url('Format URL foto profil tidak valid').optional(),
  skills: z.array(z.string()).optional(),
  portfolioLinks: portfolioLinksSchema.optional(),
  openToCollaborate: z.boolean().optional(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export const updateSkillsSchema = z.object({
  skills: z
    .array(z.string().min(1))
    .min(1, 'Minimal pilih 1 Skill Tag pada profil'),
});

export type UpdateSkillsDto = z.infer<typeof updateSkillsSchema>;

export const updatePortfolioSchema = z.object({
  portfolioLinks: portfolioLinksSchema,
});

export type UpdatePortfolioDto = z.infer<typeof updatePortfolioSchema>;

export const toggleAvailabilitySchema = z.object({
  openToCollaborate: z.boolean({
    error: 'Status openToCollaborate harus berupa boolean (true/false)',
  }),
});

export type ToggleAvailabilityDto = z.infer<typeof toggleAvailabilitySchema>;

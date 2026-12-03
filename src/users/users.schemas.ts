import { z } from 'zod';
import { httpUrl } from '../common/http-url.js';
import { paginationQuerySchema } from '../common/pagination.js';

/**
 * NFR Visual Validation: tautan portofolio harus URL valid dari platform aslinya
 * agar frontend bisa menampilkan logo resmi (GitHub, Behance, LinkedIn).
 */
function platformUrl(hosts: string[], label: string) {
  return httpUrl(`Format URL ${label} tidak valid`).refine(
    (value) => {
      const host = new URL(value).hostname.replace(/^www\./, '');
      return hosts.some((h) => host === h || host.endsWith(`.${h}`));
    },
    { message: `URL harus berasal dari ${hosts.join(' / ')}` },
  );
}

export const portfolioLinksSchema = z.object({
  github: platformUrl(['github.com'], 'GitHub').optional(),
  behance: platformUrl(['behance.net'], 'Behance').optional(),
  linkedin: platformUrl(['linkedin.com'], 'LinkedIn').optional(),
  website: httpUrl('Format URL website tidak valid').optional(),
});

const skillsSchema = z
  .array(z.string().trim().min(1, 'Skill tidak boleh kosong').max(40))
  .min(1, 'Minimal pilih 1 Skill Tag pada profil')
  .max(20, 'Maksimal 20 Skill Tag');

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').optional(),
  faculty: z.string().trim().min(2, 'Fakultas minimal 2 karakter').optional(),
  major: z.string().trim().optional(),
  nim: z.string().trim().optional(),
  roleTitle: z.string().trim().optional(),
  bio: z.string().trim().max(500, 'Bio maksimal 500 karakter').optional(),
  avatarUrl: httpUrl('Format URL foto profil tidak valid').optional(),
  skills: skillsSchema.optional(),
  portfolioLinks: portfolioLinksSchema.optional(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export const updateSkillsSchema = z.object({ skills: skillsSchema });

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

export const matchmakingQuerySchema = z.object({
  skill: z.string().trim().optional(),
  faculty: z.string().trim().optional(),
  role: z.string().trim().optional(),
  search: z.string().trim().optional(),
  openOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  ...paginationQuerySchema,
});

export type MatchmakingQuery = z.infer<typeof matchmakingQuerySchema>;

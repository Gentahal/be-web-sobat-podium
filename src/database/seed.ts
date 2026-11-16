import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { hashPassword } from '../common/password.util.js';
import * as schema from './schema.js';

const { Pool } = pg;

async function seed() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(
      '❌ DATABASE_URL belum diset di file .env. Silakan isi DATABASE_URL Neon PostgreSQL terlebih dahulu.',
    );
    process.exit(1);
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  console.log('🌱 Memulai proses seeding database SobatPodium...');

  // Bersihkan data lama dengan urutan foreign key yang aman
  await db.delete(schema.peerReviews);
  await db.delete(schema.invitations);
  await db.delete(schema.savedCompetitions);
  await db.delete(schema.competitions);
  await db.delete(schema.users);

  const defaultPass = hashPassword('password123');

  // 1. Seed Users (Sesuai Persona PRD: Dimas DKV, Sarah BEM, dkk.)
  const insertedUsers = await db
    .insert(schema.users)
    .values([
      {
        name: 'Dimas Pratama',
        email: 'dimas@student.ac.id',
        passwordHash: defaultPass,
        nim: '160122001',
        faculty: 'Fakultas Industri Kreatif (FIK)',
        major: 'Desain Komunikasi Visual',
        roleTitle: 'Hipster / UI/UX Designer',
        bio: 'Mahasiswa DKV yang fokus pada Product Design, Design System, dan Prototyping interaktif. Sedang mencari tim Hackathon & GEMASTIK!',
        avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas',
        skills: ['UI/UX Design', 'Figma', 'Design System', 'Prototyping'],
        portfolioLinks: {
          behance: 'https://behance.net/dimaspratama',
          linkedin: 'https://linkedin.com/in/dimaspratama',
          github: 'https://github.com/dimasui',
        },
        openToCollaborate: true,
        reputationScore: '4.85',
        completedCompetitionsCount: 4,
      },
      {
        name: 'Sarah Putri Wijaya',
        email: 'sarah@student.ac.id',
        passwordHash: defaultPass,
        nim: '140122045',
        faculty: 'Fakultas Ekonomi & Bisnis (FEB)',
        major: 'Manajemen Bisnis Telekomunikasi & Informatika',
        roleTitle: 'Hustler / Business & Pitch Strategist',
        bio: 'Staf Akademik BEM & Business Case enthusiast. Berpengalaman menyusun pitch deck, financial projection, dan go-to-market strategy.',
        avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sarah',
        skills: [
          'Business Case',
          'Pitching',
          'Market Research',
          'Financial Modeling',
        ],
        portfolioLinks: {
          linkedin: 'https://linkedin.com/in/sarahputri',
          website: 'https://sarahwijaya.me',
        },
        openToCollaborate: true,
        reputationScore: '4.90',
        completedCompetitionsCount: 6,
      },
      {
        name: 'Raka Aditya',
        email: 'raka@student.ac.id',
        passwordHash: defaultPass,
        nim: '130122112',
        faculty: 'Fakultas Informatika (FIF)',
        major: 'Informatika',
        roleTitle: 'Hacker / Fullstack Engineer',
        bio: 'Suka ngulik arsitektur backend NestJS, PostgreSQL, dan React/Next.js. Siap bangun MVP cepat untuk lomba Software Development.',
        avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Raka',
        skills: ['TypeScript', 'NestJS', 'React', 'PostgreSQL', 'Docker'],
        portfolioLinks: {
          github: 'https://github.com/rakaaditya',
          linkedin: 'https://linkedin.com/in/rakaaditya',
        },
        openToCollaborate: true,
        reputationScore: '4.75',
        completedCompetitionsCount: 5,
      },
      {
        name: 'Nadia Kusuma',
        email: 'nadia@student.ac.id',
        passwordHash: defaultPass,
        nim: '130122089',
        faculty: 'Fakultas Informatika (FIF)',
        major: 'Sains Data',
        roleTitle: 'Hacker / AI & Data Scientist',
        bio: 'Fokus di Machine Learning, NLP, dan Computer Vision. Mencari partner Hipster dan Hustler untuk kompetisi inovasi AI.',
        avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Nadia',
        skills: ['Python', 'Machine Learning', 'Data Science', 'PyTorch'],
        portfolioLinks: {
          github: 'https://github.com/nadiakusuma',
          linkedin: 'https://linkedin.com/in/nadiakusuma',
        },
        openToCollaborate: true,
        reputationScore: '5.00',
        completedCompetitionsCount: 3,
      },
      {
        name: 'Bima Santoso',
        email: 'bima@student.ac.id',
        passwordHash: defaultPass,
        nim: '120122033',
        faculty: 'Fakultas Rekayasa Industri (FRI)',
        major: 'Sistem Informasi',
        roleTitle: 'Hustler / Product Manager',
        bio: 'Product Manager wannabe dengan background Sistem Informasi. Terbiasa menulis PRD, user research, dan validasi bisnis.',
        avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Bima',
        skills: [
          'Product Management',
          'System Analysis',
          'Agile Scrum',
          'Pitching',
        ],
        portfolioLinks: {
          linkedin: 'https://linkedin.com/in/bimasantoso',
        },
        openToCollaborate: false,
        reputationScore: '4.50',
        completedCompetitionsCount: 2,
      },
    ])
    .returning();

  const [dimas, sarah, raka, nadia] = insertedUsers;

  // 2. Seed Competitions (Lomba dengan variasi deadline < 3 hari dan > 3 hari untuk FR-3 Urgency)
  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  const insertedCompetitions = await db
    .insert(schema.competitions)
    .values([
      {
        title: 'GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)',
        organizer: 'Balai Pengembangan Talenta Indonesia (BPTI) Kemendikbudristek',
        category: 'UI/UX',
        level: 'Nasional',
        description:
          'Kompetisi nasional bergengsi bidang TIK untuk merancang solusi desain pengalaman pengguna (UX) yang inklusif, berdampak sosial, dan tervalidasi dengan riset pengguna.',
        requirements: [
          'Mahasiswa aktif D3/D4/S1 maksimal semester 8',
          'Tim terdiri dari 3 mahasiswa dari perguruan tinggi yang sama',
          'Menyertakan proposal dan prototipe interaktif Figma',
        ],
        requiredSkills: [
          'UI/UX Design',
          'Figma',
          'User Research',
          'Pitching',
        ],
        prizePool: 'Rp 30.000.000 + Medali Emas Puspresnas',
        registrationUrl: 'https://gemastik.kemdikbud.go.id',
        posterUrl: 'https://images.unsplash.com/photo-1559028012-481c04fa702d?w=800',
        deadline: new Date(now + 2 * oneDayMs), // < 3 hari (Urgent / Merah!)
        teamSizeMin: 3,
        teamSizeMax: 3,
      },
      {
        title: 'GarudaHacks 6.0 International Hackathon',
        organizer: 'Garuda HQ Foundation',
        category: 'Software Development',
        level: 'Internasional',
        description:
          'Hackathon 36 jam terbesar di Indonesia untuk membangun aplikasi web/mobile inovatif yang menyelesaikan permasalahan nyata di bidang edukasi, finansial, dan keberlanjutan.',
        requirements: [
          'Mahasiswa aktif dari seluruh fakultas/jurusan',
          'Tim terdiri dari 2-4 orang (kombinasi Hacker, Hipster, Hustler)',
          'Wajib mengumpulkan source code GitHub & video demo 3 menit',
        ],
        requiredSkills: [
          'React',
          'NestJS',
          'TypeScript',
          'UI/UX Design',
          'Pitching',
        ],
        prizePool: 'Rp 75.000.000 + Cloud Credits',
        registrationUrl: 'https://garudahacks.com',
        posterUrl: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=800',
        deadline: new Date(now + 1.5 * oneDayMs), // < 3 hari (Urgent / Merah!)
        teamSizeMin: 2,
        teamSizeMax: 4,
      },
      {
        title: 'Indonesia National Business Case Competition (INBCC)',
        organizer: 'BEM FEB Universitas Indonesia',
        category: 'Business Case',
        level: 'Nasional',
        description:
          'Kompetisi pemecahan kasus bisnis tingkat nasional di mana peserta menganalisis strategi ekspansi perusahaan teknologi dan mempresentasikannya di hadapan dewan juri eksekutif.',
        requirements: [
          'Mahasiswa S1 aktif dari seluruh jurusan (lintas fakultas diperbolehkan)',
          'Tim terdiri dari 3 orang',
          'Mengumpulkan Executive Summary & Pitch Deck',
        ],
        requiredSkills: [
          'Business Case',
          'Financial Modeling',
          'Market Research',
          'Pitching',
        ],
        prizePool: 'Rp 20.000.000 + Sertifikat Nasional',
        registrationUrl: 'https://inbcc-ui.id',
        posterUrl: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=800',
        deadline: new Date(now + 7 * oneDayMs), // 7 hari lagi
        teamSizeMin: 3,
        teamSizeMax: 3,
      },
      {
        title: 'Compfest AI Innovation Challenge',
        organizer: 'Fasilkom UI',
        category: 'Data Science',
        level: 'Nasional',
        description:
          'Kompetisi pengembangan produk berbasis Artificial Intelligence & Machine Learning yang menggabungkan akurasi pemodelan data dengan kelayakan produk di pasar.',
        requirements: [
          'Mahasiswa aktif D3/D4/S1',
          'Tim terdiri dari 2-3 orang',
          'Menyertakan notebook eksperimen dan prototipe web/API',
        ],
        requiredSkills: [
          'Python',
          'Machine Learning',
          'Data Science',
          'UI/UX Design',
        ],
        prizePool: 'Rp 25.000.000',
        registrationUrl: 'https://compfest.id',
        posterUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800',
        deadline: new Date(now + 14 * oneDayMs), // 14 hari lagi
        teamSizeMin: 2,
        teamSizeMax: 3,
      },
    ])
    .returning();

  const [gemastik, garudaHacks, inbcc] = insertedCompetitions;

  // 3. Seed Saved Competitions untuk Dimas
  await db.insert(schema.savedCompetitions).values([
    { userId: dimas.id, competitionId: gemastik.id },
    { userId: dimas.id, competitionId: garudaHacks.id },
  ]);

  // 4. Seed Invitations (Undangan Formal untuk /inbox US-06)
  await db.insert(schema.invitations).values([
    {
      senderId: raka.id,
      receiverId: dimas.id,
      competitionId: garudaHacks.id,
      role: 'Hipster / Lead UI/UX Designer',
      message:
        'Halo Dimas! Saya lihat portofolio Behance kamu keren banget. Kebetulan saya (Backend/Fullstack) dan Sarah (Business/Hustler) butuh 1 UI/UX Designer untuk tim GarudaHacks 6.0. Tertarik kolaborasi bareng?',
      status: 'pending',
    },
    {
      senderId: dimas.id,
      receiverId: sarah.id,
      competitionId: gemastik.id,
      role: 'Hustler / UX Researcher & Pitching',
      message:
        'Halo Sarah, saya Dimas dari DKV. Untuk GEMASTIK XVII divisi UX Design, saya butuh rekan yang kuat di riset pasar dan presentasi pitch deck. Yuk gabung tim!',
      status: 'accepted',
      respondedAt: new Date(now - oneDayMs),
    },
    {
      senderId: nadia.id,
      receiverId: dimas.id,
      competitionId: inbcc.id,
      role: 'Visual & Slide Designer',
      message:
        'Halo Dimas, apakah tertarik ikut lomba Business Case INBCC sebagai desainer pitch deck kami?',
      status: 'pending',
    },
  ]);

  // 5. Seed Peer Reviews / Rapor Kolaborasi (US-07)
  await db.insert(schema.peerReviews).values([
    {
      reviewerId: raka.id,
      revieweeId: dimas.id,
      competitionId: gemastik.id,
      roleInTeam: 'UI/UX Designer',
      rating: 5,
      comment:
        'Dimas sangat komunikatif, tidak pernah telat saat sprint desain, dan hasil prototipe Figma-nya sangat rapi serta mudah diimplementasikan ke kode frontend!',
    },
    {
      reviewerId: sarah.id,
      revieweeId: dimas.id,
      competitionId: gemastik.id,
      roleInTeam: 'Product Designer',
      rating: 5,
      comment:
        'Rekan tim impian! Sangat responsif saat revisi pitch deck H-1 penutupan lomba. Anti free-rider 100%.',
    },
    {
      reviewerId: dimas.id,
      revieweeId: raka.id,
      competitionId: garudaHacks.id,
      roleInTeam: 'Fullstack Engineer',
      rating: 5,
      comment:
        'Eksekusi coding sangat cepat dan bersih. Semua fitur utama beres sebelum deadline.',
    },
    {
      reviewerId: dimas.id,
      revieweeId: sarah.id,
      competitionId: gemastik.id,
      roleInTeam: 'Business & Pitch Lead',
      rating: 5,
      comment:
        'Presentasi Sarah di depan juri sangat meyakinkan dan riset datanya tajam.',
    },
  ]);

  console.log('✅ Seeding database SobatPodium selesai!');
  await pool.end();
}

seed().catch((err) => {
  console.error('❌ Gagal menjalankan seeder:', err);
  process.exit(1);
});


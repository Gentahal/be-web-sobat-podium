import { PasswordHasher } from '@nestjs/authentication';
import { avg, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

/**
 * Seeder data demo SobatPodium, konsisten dengan aturan bisnis API:
 * - 4 lomba aktif (2 mendesak < 3 hari, 2 normal) + 2 lomba yang sudah selesai
 * - Tim terbentuk dari undangan berstatus accepted (ketua = pengirim undangan)
 * - Rapor Kolaborasi hanya untuk rekan setim pada lomba yang sudah selesai
 * - Skor reputasi dihitung dari rata-rata Rapor Kolaborasi
 */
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
  const passwordHasher = new PasswordHasher();

  console.log('🌱 Memulai proses seeding database SobatPodium...');

  // Bersihkan data lama dengan urutan foreign key yang aman
  await db.delete(schema.authRefreshTokens);
  await db.delete(schema.authRevokedTokenFamilies);
  await db.delete(schema.peerReviews);
  await db.delete(schema.invitations);
  await db.delete(schema.teamJoinRequests);
  await db.delete(schema.teams);
  await db.delete(schema.savedCompetitions);
  await db.delete(schema.competitions);
  await db.delete(schema.users);

  const defaultPass = await passwordHasher.hash('password123');

  // 1. Users (Persona PRD: Dimas DKV = Primary User, Sarah BEM = Secondary User/organizer)
  const [dimas, sarah, raka, nadia, bima] = await db
    .insert(schema.users)
    .values([
      {
        name: 'Dimas Pratama',
        email: 'dimas@student.ac.id',
        passwordHash: defaultPass,
        role: 'student',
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
      },
      {
        name: 'Sarah Putri Wijaya',
        email: 'sarah@student.ac.id',
        passwordHash: defaultPass,
        role: 'organizer',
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
        // Sudah menerima undangan tim GEMASTIK (FR-4) → otomatis nonaktif
        openToCollaborate: false,
      },
      {
        name: 'Raka Aditya',
        email: 'raka@student.ac.id',
        passwordHash: defaultPass,
        role: 'student',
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
      },
      {
        name: 'Nadia Kusuma',
        email: 'nadia@student.ac.id',
        passwordHash: defaultPass,
        role: 'student',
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
      },
      {
        name: 'Bima Santoso',
        email: 'bima@student.ac.id',
        passwordHash: defaultPass,
        role: 'student',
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
      },
    ])
    .returning();

  // 2. Lomba (dipublikasikan oleh Sarah sebagai Pengurus BEM)
  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  const [gemastik, garudaHacks, inbcc, , jabarHack, bitcomp] = await db
    .insert(schema.competitions)
    .values([
      {
        title: 'GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)',
        organizer:
          'Balai Pengembangan Talenta Indonesia (BPTI) Kemendikbudristek',
        category: 'UI/UX',
        level: 'Nasional',
        description:
          'Kompetisi nasional bergengsi bidang TIK untuk merancang solusi desain pengalaman pengguna (UX) yang inklusif, berdampak sosial, dan tervalidasi dengan riset pengguna.',
        requirements: [
          'Mahasiswa aktif D3/D4/S1 maksimal semester 8',
          'Tim terdiri dari 3 mahasiswa dari perguruan tinggi yang sama',
          'Menyertakan proposal dan prototipe interaktif Figma',
        ],
        requiredSkills: ['UI/UX Design', 'Figma', 'User Research', 'Pitching'],
        prizePool: 'Rp 30.000.000 + Medali Emas Puspresnas',
        registrationUrl: 'https://gemastik.kemdikbud.go.id',
        posterUrl:
          'https://images.unsplash.com/photo-1559028012-481c04fa702d?w=800',
        deadline: new Date(now + 2 * oneDayMs), // < 3 hari (mendesak / merah)
        teamSizeMin: 3,
        teamSizeMax: 3,
        createdById: sarah.id,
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
        posterUrl:
          'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=800',
        deadline: new Date(now + 1.5 * oneDayMs), // < 3 hari (mendesak / merah)
        teamSizeMin: 2,
        teamSizeMax: 4,
        createdById: sarah.id,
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
        posterUrl:
          'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=800',
        deadline: new Date(now + 7 * oneDayMs),
        teamSizeMin: 3,
        teamSizeMax: 3,
        createdById: sarah.id,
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
        posterUrl:
          'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800',
        deadline: new Date(now + 14 * oneDayMs),
        teamSizeMin: 2,
        teamSizeMax: 3,
        createdById: sarah.id,
      },
      // Lomba yang sudah selesai (riwayat kolaborasi & Rapor Kolaborasi)
      {
        title: 'Hackathon Jabar Digital 2026',
        organizer: 'Diskominfo Provinsi Jawa Barat',
        category: 'Software Development',
        level: 'Nasional',
        description:
          'Hackathon solusi smart city untuk layanan publik Jawa Barat dengan pendekatan data-driven.',
        requirements: ['Tim 2-4 orang', 'Mahasiswa aktif'],
        requiredSkills: ['React', 'Python', 'UI/UX Design'],
        prizePool: 'Rp 40.000.000',
        registrationUrl: 'https://jabardigital.id',
        deadline: new Date(now - 30 * oneDayMs),
        teamSizeMin: 2,
        teamSizeMax: 4,
        createdById: sarah.id,
      },
      {
        title: 'Business IT Case Competition (BITCOMP)',
        organizer: 'HMSI Universitas Telkom',
        category: 'Business Case',
        level: 'Nasional',
        description:
          'Kompetisi studi kasus bisnis & IT tentang transformasi digital UMKM.',
        requirements: ['Tim 3 orang', 'Mahasiswa S1 aktif'],
        requiredSkills: ['Business Case', 'Product Management', 'Pitching'],
        prizePool: 'Rp 15.000.000',
        registrationUrl: 'https://bitcomp.id',
        deadline: new Date(now - 60 * oneDayMs),
        teamSizeMin: 3,
        teamSizeMax: 3,
        createdById: sarah.id,
      },
    ])
    .returning();

  // 3. Lomba tersimpan milik Dimas (Dashboard)
  await db.insert(schema.savedCompetitions).values([
    { userId: dimas.id, competitionId: gemastik.id },
    { userId: dimas.id, competitionId: garudaHacks.id },
  ]);

  // 4. Undangan formal (Inbox) — accepted = membentuk tim
  await db.insert(schema.invitations).values([
    // Pending untuk Dimas
    {
      senderId: raka.id,
      receiverId: dimas.id,
      competitionId: garudaHacks.id,
      role: 'Hipster / Lead UI/UX Designer',
      message:
        'Halo Dimas! Saya lihat portofolio Behance kamu keren banget. Kami butuh 1 UI/UX Designer untuk tim GarudaHacks 6.0. Tertarik kolaborasi bareng?',
      status: 'pending',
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
    // Tim aktif GEMASTIK: ketua Dimas, anggota Sarah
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
    // Tim selesai Hackathon Jabar: ketua Raka, anggota Dimas & Nadia
    {
      senderId: raka.id,
      receiverId: dimas.id,
      competitionId: jabarHack.id,
      role: 'Hipster / UI/UX Designer',
      message: 'Dimas, gabung tim Hackathon Jabar sebagai UI/UX Designer yuk!',
      status: 'accepted',
      respondedAt: new Date(now - 40 * oneDayMs),
    },
    {
      senderId: raka.id,
      receiverId: nadia.id,
      competitionId: jabarHack.id,
      role: 'Hacker / Data Scientist',
      message: 'Nadia, kami butuh Data Scientist untuk dashboard smart city.',
      status: 'accepted',
      respondedAt: new Date(now - 40 * oneDayMs),
    },
    // Tim selesai BITCOMP: ketua Sarah, anggota Dimas & Bima
    {
      senderId: sarah.id,
      receiverId: dimas.id,
      competitionId: bitcomp.id,
      role: 'Hipster / Pitch Deck Designer',
      message: 'Dimas, bantu desain pitch deck BITCOMP ya!',
      status: 'accepted',
      respondedAt: new Date(now - 70 * oneDayMs),
    },
    {
      senderId: sarah.id,
      receiverId: bima.id,
      competitionId: bitcomp.id,
      role: 'Hustler / Product Manager',
      message: 'Bima, kami butuh PM untuk merumuskan solusi BITCOMP.',
      status: 'accepted',
      respondedAt: new Date(now - 70 * oneDayMs),
    },
  ]);

  // 5. Rapor Kolaborasi (hanya rekan setim, lomba yang sudah selesai).
  //    Dimas → Bima sengaja belum diisi agar muncul di "pendingReviews" Dashboard.
  await db.insert(schema.peerReviews).values([
    {
      reviewerId: raka.id,
      revieweeId: dimas.id,
      competitionId: jabarHack.id,
      roleInTeam: 'UI/UX Designer',
      rating: 5,
      comment:
        'Dimas sangat komunikatif, tidak pernah telat saat sprint desain, dan hasil prototipe Figma-nya sangat rapi serta mudah diimplementasikan ke kode frontend!',
    },
    {
      reviewerId: nadia.id,
      revieweeId: dimas.id,
      competitionId: jabarHack.id,
      roleInTeam: 'UI/UX Designer',
      rating: 5,
      comment:
        'Visualisasi data dashboard jadi jauh lebih mudah dipahami berkat desain Dimas.',
    },
    {
      reviewerId: sarah.id,
      revieweeId: dimas.id,
      competitionId: bitcomp.id,
      roleInTeam: 'Pitch Deck Designer',
      rating: 5,
      comment:
        'Rekan tim impian! Sangat responsif saat revisi pitch deck H-1 penutupan lomba. Anti free-rider 100%.',
    },
    {
      reviewerId: dimas.id,
      revieweeId: raka.id,
      competitionId: jabarHack.id,
      roleInTeam: 'Fullstack Engineer',
      rating: 5,
      comment:
        'Eksekusi coding sangat cepat dan bersih. Semua fitur utama beres sebelum deadline.',
    },
    {
      reviewerId: dimas.id,
      revieweeId: nadia.id,
      competitionId: jabarHack.id,
      roleInTeam: 'Data Scientist',
      rating: 4,
      comment:
        'Model prediksinya akurat, hanya perlu sedikit lebih cepat dalam dokumentasi.',
    },
    {
      reviewerId: dimas.id,
      revieweeId: sarah.id,
      competitionId: bitcomp.id,
      roleInTeam: 'Business & Pitch Lead',
      rating: 5,
      comment:
        'Presentasi Sarah di depan juri sangat meyakinkan dan riset datanya tajam.',
    },
    {
      reviewerId: bima.id,
      revieweeId: sarah.id,
      competitionId: bitcomp.id,
      roleInTeam: 'Ketua Tim',
      rating: 5,
      comment: 'Kepemimpinan Sarah membuat tim fokus dan terarah.',
    },
    {
      reviewerId: sarah.id,
      revieweeId: bima.id,
      competitionId: bitcomp.id,
      roleInTeam: 'Product Manager',
      rating: 4,
      comment:
        'PRD yang ditulis Bima rapi, tinggal tingkatkan manajemen waktu.',
    },
  ]);

  // 6. Ruang rekrutmen tim demo & contoh lamaran masuk (Join Request dua arah)
  const [uxTeam] = await db
    .insert(schema.teams)
    .values([
      {
        name: 'Tim UX Nusantara',
        description:
          'Fokus membangun solusi UX inklusif untuk GEMASTIK XVII dengan sprint mingguan fleksibel.',
        competitionId: gemastik.id,
        leaderId: dimas.id,
        openRoles: ['Hacker / Frontend Developer', 'Hustler / Business & Pitch'],
        requiredSkills: ['UI/UX Design', 'Figma', 'User Research', 'Pitching'],
        status: 'recruiting',
      },
    ])
    .returning();

  await db.insert(schema.teamJoinRequests).values([
    {
      teamId: uxTeam.id,
      applicantId: nadia.id,
      role: 'Hacker / AI & Data Scientist',
      message:
        'Halo Dimas! Saya tertarik membantu analisis riset pengguna dan prototipe berbasis AI untuk Tim UX Nusantara di GEMASTIK XVII.',
      status: 'pending',
    },
  ]);

  // 7. Hitung skor reputasi dari rata-rata Rapor Kolaborasi
  for (const user of [dimas, sarah, raka, nadia, bima]) {
    const [{ average }] = await db
      .select({ average: avg(schema.peerReviews.rating) })
      .from(schema.peerReviews)
      .where(eq(schema.peerReviews.revieweeId, user.id));
    await db
      .update(schema.users)
      .set({ reputationScore: Number(average ?? 0).toFixed(2) })
      .where(eq(schema.users.id, user.id));
  }

  console.log('✅ Seeding database SobatPodium selesai!');
  await pool.end();
}

seed().catch((err) => {
  console.error('❌ Gagal menjalankan seeder:', err);
  process.exit(1);
});

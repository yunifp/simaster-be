import { PrismaClient, LevelWilayah, StatusWilayah } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Memulai proses seeding data wilayah (Working Directory)...');

  // Load File JSON
  const dataPath = path.join(__dirname, 'data', 'wilayahJateng.json');
  const wilayahDataRaw = fs.readFileSync(dataPath, 'utf-8');
  const wilayahData = JSON.parse(wilayahDataRaw);

  // Eksekusi Seeding Berurutan Level-by-Level (Agar cepat dan FK aman)
  const levels = ["PROV", "KAB", "KEC", "KEL"];
  let totalSeeded = 0;

  for (const lvl of levels) {
    const dataPerLevel = wilayahData
      .filter((d: any) => d.level === lvl)
      .map((item: any) => ({
        id_wilayah: item.id_wilayah,
        kode_pro: item.kode_pro,
        kode_kab: item.kode_kab,
        kode_kec: item.kode_kec,
        kode_kel: item.kode_kel,
        kode_full: item.kode_full,
        nama_wilayah: item.nama_wilayah,
        level: item.level as LevelWilayah,
        parent_id: item.parent_id,
        is_active: true,
        status: StatusWilayah.PUBLISHED,
        version_id: null // <--- Wajib null masuk ke Working Directory
      }));

    if (dataPerLevel.length > 0) {
      await prisma.mstWilayah.createMany({ data: dataPerLevel });
      totalSeeded += dataPerLevel.length;
    }
  }

  console.log(`✅ Berhasil melakukan seeding ${totalSeeded} data wilayah ke Working Directory!`);
  console.log(`💡 Tips: Buka aplikasi, lalu klik "Rilis Versi Baru" untuk memublikasikan data ini ke API Eksternal.`);
}

main()
  .catch((e) => {
    console.error('❌ Terjadi kesalahan saat seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
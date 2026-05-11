import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Memulai proses pengosongan tabel wilayah...');

  try {
    // 1. Matikan pengecekan Foreign Key sementara agar tidak error saat dihapus
    await prisma.$executeRawUnsafe(`SET FOREIGN_KEY_CHECKS = 0;`);

    // 2. Truncate tabel (Hapus data + Reset Auto Increment ID ke 1)
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE mst_wilayah_log;`);
    console.log('✅ Tabel mst_wilayah_log berhasil dikosongkan.');

    await prisma.$executeRawUnsafe(`TRUNCATE TABLE mst_wilayah;`);
    console.log('✅ Tabel mst_wilayah berhasil dikosongkan.');

    await prisma.$executeRawUnsafe(`TRUNCATE TABLE mst_wilayah_version;`);
    console.log('✅ Tabel mst_wilayah_version berhasil dikosongkan.');

  } catch (error) {
    console.error('❌ Terjadi kesalahan saat mengosongkan tabel:', error);
  } finally {
    // 3. Wajib nyalakan kembali pengecekan Foreign Key
    await prisma.$executeRawUnsafe(`SET FOREIGN_KEY_CHECKS = 1;`);
    await prisma.$disconnect();
    console.log('✨ Proses selesai! Tabel wilayah sudah 100% bersih.');
  }
}

main();
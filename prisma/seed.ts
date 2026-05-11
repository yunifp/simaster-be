import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("--- Memulai Seeding ---");

  // 0. PEMBERSIHAN DATA (Urutan sangat penting karena Foreign Key)
  // Kita hapus dari tabel anak (junction) terlebih dahulu
  await prisma.roleMenuAccess.deleteMany({});
  await prisma.userRole.deleteMany({});
  await prisma.menu.deleteMany({});
  await prisma.permission.deleteMany({});
  await prisma.role.deleteMany({}); // Hapus role juga agar bersih
  await prisma.user.deleteMany({});
  
  console.log("🧹 Database telah dibersihkan.");

  // 1. BUAT MASTER PERMISSIONS
  const permissionsList = ["READ", "CREATE", "UPDATE", "DELETE", "VISIBILITY"];
  const permissionIds: Record<string, string> = {};

  for (const p of permissionsList) {
    const perm = await prisma.permission.create({
      data: { name: p },
    });
    permissionIds[p] = perm.id;
  }
  console.log("✅ Master Permissions berhasil dibuat.");

  // 2. BUAT MENU SETTINGS
  const menuSettings = await prisma.menu.create({
    data: {
      title: "Pengaturan",
      path: "",
      icon: "Settings",
      order: 10,
    },
  });

  const subMenus = [
    { title: "Kelola Pengguna", path: "/users", order: 1 },
    { title: "Kelola Role", path: "/roles", order: 2 },
    { title: "Kelola Permission", path: "/permissions", order: 3 },
    { title: "Kelola Menu", path: "/menus", order: 4 },
  ];

  const createdSubMenus = [];
  for (const sub of subMenus) {
    const m = await prisma.menu.create({
      data: {
        ...sub,
        parentId: menuSettings.id,
      },
    });
    createdSubMenus.push(m);
  }
  console.log("✅ Struktur Menu berhasil dibuat.");

  // 3. BUAT ROLE SUPERADMIN (Tanpa field scope)
  const superadminRole = await prisma.role.create({
    data: {
      name: "SUPERADMIN",
      description: "Akses penuh sistem KPU",
    },
  });

  // 4. MAPPING AKSES SUPERADMIN
  const allMenus = [menuSettings, ...createdSubMenus];
  for (const menu of allMenus) {
    for (const pName of permissionsList) {
      await prisma.roleMenuAccess.create({
        data: {
          roleId: superadminRole.id,
          menuId: menu.id,
          permissionId: permissionIds[pName],
        },
      });
    }
  }
  console.log("✅ Hak akses SUPERADMIN berhasil dikonfigurasi.");

  // 5. BUAT USER SUPERADMIN
  const hashedPassword = await bcrypt.hash("admin123", 10);
  const adminUser = await prisma.user.create({
    data: {
      name: "Administrator KPU",
      email: "admin@kpu.go.id",
      password: hashedPassword,
    },
  });

  // 6. HUBUNGKAN USER KE ROLE
  await prisma.userRole.create({
    data: {
      userId: adminUser.id,
      roleId: superadminRole.id,
    },
  });

  console.log("✅ Akun SI-MASTER KPU Siap!");
  console.log("📧 Email: admin@kpu.go.id");
  console.log("🔑 Password: admin123");
}

main()
  .catch((e) => {
    console.error("❌ Error Seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
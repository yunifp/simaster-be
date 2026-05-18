import { Request, Response } from "express";
import { PrismaClient, StatusWilayah, LevelWilayah } from "@prisma/client";
import crypto from "crypto";

const prisma = new PrismaClient();

const formatKode = (val: string | null | undefined, length: number) => {
  if (!val) return "0".repeat(length);
  return val.padStart(length, "0");
};

export const createWilayah = async (req: Request, res: Response) => {
  try {
    const data = req.body;
    const userName = (req as any).user?.name || "System";

    let kPro = formatKode(data.kode_pro, 2);
    let kKab = formatKode(data.kode_kab, 2);
    let kKec = formatKode(data.kode_kec, 2);
    let kKel = formatKode(data.kode_kel, 4);

    if (data.parent_id) {
      const parent = await prisma.mstWilayah.findUnique({ where: { id_wilayah: data.parent_id } });
      if (parent) {
        kPro = parent.kode_pro || kPro;
        if (data.level === "KAB" || data.level === "KEC" || data.level === "KEL") kKab = parent.kode_kab || kKab;
        if (data.level === "KEC" || data.level === "KEL") kKec = parent.kode_kec || kKec;
      }
    }

    const kode_full = `${kPro}.${kKab}.${kKec}.${kKel}`;

    const wilayah = await prisma.$transaction(async (tx) => {
      // ---> PERBAIKAN 1: CEK DUPLIKASI KODE DI DRAFT SEBELUM CREATE <---
      const existing = await tx.mstWilayah.findFirst({
        where: { kode_full, version_id: null }
      });
      if (existing) {
        throw new Error(`Wilayah dengan kode ${kode_full} sudah ada di draf. Kode tidak boleh duplikat.`);
      }

      const newWilayah = await tx.mstWilayah.create({
        data: {
          kode_pro: kPro, kode_kab: kKab, kode_kec: kKec, kode_kel: kKel, kode_full: kode_full,
          nama_wilayah: data.nama_wilayah, level: data.level, parent_id: data.parent_id || null,
          is_active: data.is_active !== undefined ? data.is_active : true,
          status: "DRAFT", 
          version_id: null, // Masuk ke Working Directory
        },
      });

      await tx.mstWilayahLog.create({
        data: { id_wilayah: newWilayah.id_wilayah, aksi: "INSERT", user_update: userName, data_baru: newWilayah as any },
      });
      return newWilayah;
    });

    res.status(201).json({ success: true, data: wilayah });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const getWilayah = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;
    const { level, parent_id, search, is_active, status } = req.query;
    
    // HANYA MENGAMBIL DATA WORKING DIRECTORY (version_id: null)
    const filter: any = { version_id: null };

    if (is_active !== undefined) filter.is_active = String(is_active) === "true";
    if (status) filter.status = String(status) as StatusWilayah;
    if (level) filter.level = String(level);
    if (search) filter.nama_wilayah = { contains: String(search) };
    if (parent_id !== undefined) filter.parent_id = parent_id === "null" ? null : String(parent_id);

    const [data, totalItems] = await prisma.$transaction([
      prisma.mstWilayah.findMany({
        where: filter, skip, take: limit, orderBy: { kode_full: "asc" }, include: { version: true },
      }),
      prisma.mstWilayah.count({ where: filter }),
    ]);

    res.json({ success: true, data, meta: { totalItems, currentPage: page, itemsPerPage: limit, totalPages: Math.ceil(totalItems / limit) } });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const getWilayahById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const wilayah = await prisma.mstWilayah.findUnique({
      where: { id_wilayah: String(id) },
      include: { children: { where: { is_active: true } }, parent: true, version: true },
    });
    if (!wilayah) return res.status(404).json({ success: false, message: "Data tidak ditemukan" });
    res.json({ success: true, data: wilayah });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// =====================================================================
// API KPU EXTERNAL (M2M) - DENGAN URL VERSIONING
// =====================================================================

export const getWilayahAllByVersion = async (req: Request, res: Response) => {
  try {
    const { nomor_versi } = req.params;
    
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 100; 
    const skip = (page - 1) * limit;

    const { level, kode_pro, kode_kab, kode_kec, search } = req.query;

    const filter: any = {
      version: { nomor_versi: String(nomor_versi) },
      status: "PUBLISHED",
      is_active: true
    };

    if (level) filter.level = String(level).toUpperCase();
    if (kode_pro) filter.kode_pro = String(kode_pro);
    if (kode_kab) filter.kode_kab = String(kode_kab);
    if (kode_kec) filter.kode_kec = String(kode_kec);
    if (search) filter.nama_wilayah = { contains: String(search) };

    const [data, total] = await prisma.$transaction([
      prisma.mstWilayah.findMany({
        where: filter,
        skip,
        take: limit,
        orderBy: { kode_full: 'asc' },
        select: {
          kode_full: true, kode_pro: true, kode_kab: true,
          kode_kec: true, kode_kel: true, nama_wilayah: true,
          level: true, status: true, is_active: true
        }
      }),
      prisma.mstWilayah.count({ where: filter })
    ]);

    res.json({
      status: "success", version: nomor_versi,
      meta: {
        total_data: total, current_page: page, items_per_page: limit, total_pages: Math.ceil(total / limit)
      }, data
    });
  } catch (error: any) {
    res.status(500).json({ status: "error", message: error.message });
  }
};

export const getWilayahPreviewSwagger = async (req: Request, res: Response) => {
  try {
    const { nomor_versi, kode_full } = req.params;

    const wilayah = await prisma.mstWilayah.findFirst({
      where: { 
        kode_full: String(kode_full),
        version: { nomor_versi: String(nomor_versi) },
      },
      include: { version: true },
    });

    if (!wilayah) {
      return res.status(404).json({ status: "error", message: `Data wilayah tidak ditemukan pada versi ${nomor_versi}` });
    }

    res.json({
      status: "success", version: wilayah.version?.nomor_versi,
      data: {
        kode_full: wilayah.kode_full, nama: wilayah.nama_wilayah, level: wilayah.level,
        status: wilayah.status, is_active: wilayah.is_active 
      },
    });
  } catch (error: any) {
    res.status(500).json({ status: "error", message: error.message });
  }
};

// =====================================================================
// API KEY MANAGEMENT (KHUSUS ADMIN DASHBOARD)
// =====================================================================

export const generateApiKey = async (req: Request, res: Response) => {
  try {
    const { client_name } = req.body;
    if (!client_name) return res.status(400).json({ success: false, message: "Nama klien wajib diisi." });

    const rawKey = `kpu_live_${crypto.randomBytes(16).toString("hex")}`;
    const secretHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const newKey = await prisma.mstApiKey.create({
      data: { client_name, api_key: rawKey, secret_hash: secretHash, }
    });

    res.status(201).json({ success: true, message: "API Key berhasil dibuat.", data: newKey });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const getApiKeys = async (req: Request, res: Response) => {
  try {
    const keys = await prisma.mstApiKey.findMany({ orderBy: { created_at: 'desc' } });
    res.json({ success: true, data: keys });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const revokeApiKey = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.mstApiKey.update({
      where: { id_key: String(id) },
      data: { is_active: false }
    });
    res.json({ success: true, message: "API Key berhasil dicabut/dinonaktifkan." });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};  

// =====================================================================
// CRUD INTERNAL ADMIN & UPDATE/DELETE
// =====================================================================

export const updateWilayah = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const userName = (req as any).user?.name || "System";

    const oldWilayah = await prisma.mstWilayah.findUnique({ where: { id_wilayah: String(id) } });
    if (!oldWilayah) return res.status(404).json({ success: false, message: "Data tidak ditemukan" });

    let kPro = formatKode(data.kode_pro !== undefined ? data.kode_pro : oldWilayah.kode_pro, 2);
    let kKab = formatKode(data.kode_kab !== undefined ? data.kode_kab : oldWilayah.kode_kab, 2);
    let kKec = formatKode(data.kode_kec !== undefined ? data.kode_kec : oldWilayah.kode_kec, 2);
    let kKel = formatKode(data.kode_kel !== undefined ? data.kode_kel : oldWilayah.kode_kel, 4);

    const targetParentId = data.parent_id !== undefined ? data.parent_id : oldWilayah.parent_id;

    if (targetParentId) {
      const parent = await prisma.mstWilayah.findUnique({ where: { id_wilayah: targetParentId } });
      if (parent) {
        kPro = parent.kode_pro || kPro;
        if (oldWilayah.level === "KAB" || oldWilayah.level === "KEC" || oldWilayah.level === "KEL") kKab = parent.kode_kab || kKab;
        if (oldWilayah.level === "KEC" || oldWilayah.level === "KEL") kKec = parent.kode_kec || kKec;
      }
    }

    const kode_full = `${kPro}.${kKab}.${kKec}.${kKel}`;

    const wilayah = await prisma.$transaction(async (tx) => {
      // ---> PERBAIKAN 2: CEK DUPLIKASI KODE DI DRAFT JIKA ADA PERUBAHAN KODE SAAT UPDATE <---
      if (oldWilayah.kode_full !== kode_full) {
        const existing = await tx.mstWilayah.findFirst({
          where: { kode_full, version_id: null }
        });
        if (existing) {
          throw new Error(`Wilayah dengan kode ${kode_full} sudah ada di draf. Update dibatalkan.`);
        }
      }

      const updated = await tx.mstWilayah.update({
        where: { id_wilayah: String(id) },
        data: {
          kode_pro: kPro, kode_kab: kKab, kode_kec: kKec, kode_kel: kKel, kode_full: kode_full,
          nama_wilayah: data.nama_wilayah !== undefined ? data.nama_wilayah : undefined,
          level: data.level !== undefined ? data.level : undefined,
          parent_id: targetParentId,
          is_active: data.is_active !== undefined ? data.is_active : undefined,
          status: "DRAFT", 
        },
      });

      await tx.mstWilayahLog.create({
        data: { id_wilayah: updated.id_wilayah, aksi: "UPDATE", user_update: userName, data_lama: oldWilayah as any, data_baru: updated as any },
      });
      return updated;
    });

    res.json({ success: true, data: wilayah });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const deleteWilayah = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userName = (req as any).user?.name || "System";
    const oldWilayah = await prisma.mstWilayah.findUnique({ where: { id_wilayah: String(id) } });
    
    if (!oldWilayah) return res.status(404).json({ success: false });

    await prisma.$transaction(async (tx) => {
      const wilayah = await tx.mstWilayah.update({
        where: { id_wilayah: String(id) },
        data: { is_active: false, status: "ARCHIVED" }, 
      });
      await tx.mstWilayahLog.create({
        data: { id_wilayah: wilayah.id_wilayah, aksi: "DELETE", user_update: userName, data_lama: oldWilayah as any, data_baru: wilayah as any },
      });
    });

    res.json({ success: true, message: "Wilayah dinonaktifkan dan diarsipkan." });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const getWilayahLogs = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const logs = await prisma.mstWilayahLog.findMany({
      where: { OR: [{ id_wilayah: String(id) }, { wilayah: { parent_id: String(id) } }] },
      include: { wilayah: { select: { nama_wilayah: true, kode_full: true } } },
      orderBy: { created_at: "desc" },
    });
    const formattedLogs = logs.map(log => ({ ...log, id_log: log.id_log.toString() }));
    res.json({ success: true, data: formattedLogs });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const getWilayahTree = async (req: Request, res: Response) => {
  try {
    const filter = { version_id: null, is_active: true }; 
    const wilayahTree = await prisma.mstWilayah.findMany({
      where: { parent_id: null, ...filter },
      include: {
        children: {
          where: filter,
          include: { children: { where: filter } },
        },
      },
      orderBy: { kode_full: "asc" },
    });
    res.json({ success: true, data: wilayahTree });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export const getWilayahVersions = async (req: Request, res: Response) => {
  try {
    const versions = await prisma.mstWilayahVersion.findMany({ orderBy: { tgl_berlaku: "desc" } });
    res.json({ success: true, data: versions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

// =====================================================================
// BATCH RELEASE MDM (SOLUSI 2: TRUE SNAPSHOTTING PURE)
// =====================================================================
export const createWilayahVersion = async (req: Request, res: Response) => {
  try {
    const { nomor_versi, keterangan, tgl_berlaku } = req.body;

    if (nomor_versi.length > 20) {
      return res.status(400).json({ success: false, message: "Nomor versi maksimal 20 karakter." });
    }

    const version = await prisma.$transaction(async (tx) => {
      await tx.mstWilayahVersion.updateMany({
        where: { is_current: true },
        data: { is_current: false },
      });

      const newVersion = await tx.mstWilayahVersion.create({
        data: {
          nomor_versi, keterangan,
          tgl_berlaku: tgl_berlaku ? new Date(tgl_berlaku) : new Date(),
          is_current: true,
        },
      });

      await tx.mstWilayah.updateMany({
        where: { version_id: null, status: "DRAFT" },
        data: { status: "PUBLISHED" }
      });

      const workingData = await tx.mstWilayah.findMany({
        where: { version_id: null }
      });

      const idMapping = new Map<string, string>();
      const newDataToInsert: any[] = [];

      for (const oldData of workingData) {
        const newId = crypto.randomUUID();
        idMapping.set(oldData.id_wilayah, newId);
        
        newDataToInsert.push({
          id_wilayah: newId,
          kode_pro: oldData.kode_pro, kode_kab: oldData.kode_kab, kode_kec: oldData.kode_kec, kode_kel: oldData.kode_kel,
          kode_full: oldData.kode_full, nama_wilayah: oldData.nama_wilayah, level: oldData.level,
          parent_id: oldData.parent_id, is_active: oldData.is_active, status: oldData.status,
          version_id: newVersion.id_version,
        });
      }

      const finalDataToInsert = newDataToInsert.map(data => ({
        ...data,
        parent_id: data.parent_id ? (idMapping.get(data.parent_id) || data.parent_id) : null
      }));

      // ---> PERBAIKAN 3: GUARD UNTUK MENCEGAH DUPLIKASI SAAT RILIS VERSI <---
      const kodeFullSet = new Set<string>();
      for (const d of finalDataToInsert) {
        if (kodeFullSet.has(d.kode_full)) {
          throw new Error(`Gagal merilis versi! Terdapat duplikasi data pada kode wilayah: ${d.kode_full} di draf. Silakan hapus salah satunya di sistem terlebih dahulu.`);
        }
        kodeFullSet.add(d.kode_full);
      }

      const levels = ["PROV", "KAB", "KEC", "KEL"];
      for (const lvl of levels) {
        const dataPerLevel = finalDataToInsert.filter((d) => d.level === lvl);
        if (dataPerLevel.length > 0) {
          await tx.mstWilayah.createMany({ data: dataPerLevel });
        }
      }

      return newVersion;
    });

    res.status(201).json({ success: true, message: "Versi rujukan baru berhasil dirilis dengan Snapshotting.", data: version });
  } catch (error: any) {
    console.error("❌ ERROR RILIS VERSI:", error);
    res.status(400).json({ success: false, error: error.message });
  }
};


// =====================================================================
// API KPU EXTERNAL (M2M) - STORE DATA DARI APLIKASI LUAR (SINGLE & BULK)
// =====================================================================

export const storeExternalWilayah = async (req: Request, res: Response) => {
  try {
    const payload = req.body;

    if (!payload) {
      return res.status(400).json({
        status: "error",
        message: "Body request tidak boleh kosong."
      });
    }

    // =================================================================
    // SKENARIO 1: BULK POST (JIKA INPUT BERUPA ARRAY MASSAL)
    // =================================================================
    if (Array.isArray(payload)) {
      if (payload.length === 0) {
        return res.status(400).json({
          status: "error",
          message: "Array data wilayah tidak boleh kosong."
        });
      }

      const dataToInsert: any[] = [];

      // Validasi dan standarisasi padding setiap item di dalam array
      for (const [index, item] of payload.entries()) {
        if (!item.nama_wilayah || !item.level || !item.sumber) {
          return res.status(400).json({
            status: "error",
            message: `Validasi gagal pada indeks ke-${index}: Field nama_wilayah, level, dan sumber wajib diisi.`
          });
        }

        const kPro = formatKode(item.kode_pro, 2);
        const kKab = formatKode(item.kode_kab, 2);
        const kKec = formatKode(item.kode_kec, 2);
        const kKel = formatKode(item.kode_kel, 4);

        const kode_full = `${kPro}.${kKab}.${kKec}.${kKel}`;

        dataToInsert.push({
          kode_pro: kPro,
          kode_kab: kKab,
          kode_kec: kKec,
          kode_kel: kKel,
          kode_full,
          nama_wilayah: String(item.nama_wilayah).toUpperCase(),
          level: String(item.level).toUpperCase() as LevelWilayah, // <--- PERBAIKAN TYPESCRIPT
          parent_id: item.parent_id || null,
          sumber: item.sumber
        });
      }

      // Eksekusi Bulk Insert menggunakan createMany agar sangat cepat & efisien
      const inserted = await prisma.mstWilayahStore.createMany({
        data: dataToInsert
      });

      return res.status(201).json({
        status: "success",
        message: `Berhasil menyimpan ${inserted.count} data wilayah secara massal (bulk) dengan standar.`,
        meta: {
          total_inserted: inserted.count
        }
      });
    }

    // =================================================================
    // SKENARIO 2: SINGLE POST (JIKA INPUT BERUPA SATU OBJECT BIASA)
    // =================================================================
    const {
      kode_pro,
      kode_kab,
      kode_kec,
      kode_kel,
      nama_wilayah,
      level,
      parent_id,
      sumber
    } = payload;

    if (!nama_wilayah || !level || !sumber) {
      return res.status(400).json({
        status: "error",
        message: "Field nama_wilayah, level, dan sumber wajib diisi."
      });
    }

    const kPro = formatKode(kode_pro, 2);
    const kKab = formatKode(kode_kab, 2);
    const kKec = formatKode(kode_kec, 2);
    const kKel = formatKode(kode_kel, 4);

    const kode_full = `${kPro}.${kKab}.${kKec}.${kKel}`;

    const newWilayahStore = await prisma.mstWilayahStore.create({
      data: {
        kode_pro: kPro,
        kode_kab: kKab,
        kode_kec: kKec,
        kode_kel: kKel,
        kode_full,
        nama_wilayah: String(nama_wilayah).toUpperCase(),
        level: String(level).toUpperCase() as LevelWilayah, // <--- PERBAIKAN TYPESCRIPT
        parent_id: parent_id || null,
        sumber
      }
    });

    return res.status(201).json({
      status: "success",
      message: `Data wilayah dari sumber '${sumber}' berhasil disimpan dengan standar.`,
      data: newWilayahStore
    });

  } catch (error: any) {
    return res.status(500).json({
      status: "error",
      message: error.message
    });
  }
};
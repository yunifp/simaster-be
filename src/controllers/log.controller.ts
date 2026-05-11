import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const getApiLogs = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20; // Default 20 baris per halaman
    const skip = (page - 1) * limit;
    
    const { search, tipe_aktor, metode } = req.query;

    const filter: any = {};
    
    // Pencarian dinamis (Bisa cari nama aktor atau nama endpoint)
    if (search) {
      filter.OR = [
        { aktor: { contains: String(search) } },
        { endpoint: { contains: String(search) } }
      ];
    }
    if (tipe_aktor) filter.tipe_aktor = String(tipe_aktor);
    if (metode) filter.metode = String(metode);

    const [data, totalItems] = await prisma.$transaction([
      prisma.mstApiLog.findMany({
        where: filter,
        skip,
        take: limit,
        orderBy: { waktu_akses: "desc" }, // Selalu tampilkan yang terbaru di atas
      }),
      prisma.mstApiLog.count({ where: filter }),
    ]);

    res.json({
      success: true,
      data,
      meta: {
        totalItems,
        currentPage: page,
        itemsPerPage: limit,
        totalPages: Math.ceil(totalItems / limit)
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};
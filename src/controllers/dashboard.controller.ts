import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const getDashboardSummary = async (req: Request, res: Response) => {
  try {
    // Jalankan semua query secara paralel untuk performa maksimal
    const [
      totalWilayah,
      activeVersionRecord,
      totalApiKeys,
      totalLogs,
      recentLogs
    ] = await prisma.$transaction([
      prisma.mstWilayah.count({ where: { version_id: null } }), // Ambil total data di Working Directory
      prisma.mstWilayahVersion.findFirst({ where: { is_current: true } }), // Ambil versi rilis saat ini
      prisma.mstApiKey.count(), // Total klien API
      prisma.mstApiLog.count(), // Total semua rekaman log
      prisma.mstApiLog.findMany({
        take: 5,
        orderBy: { waktu_akses: "desc" } // Ambil 5 log terbaru untuk Live Stream
      })
    ]);

    res.json({
      success: true,
      data: {
        totalWilayah,
        activeVersion: activeVersionRecord?.nomor_versi || "-",
        totalApiKeys,
        totalLogs,
        recentLogs
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};
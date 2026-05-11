import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const verifyApiKey = async (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.header("X-API-KEY");

  // Jika header X-API-KEY kosong
  if (!apiKey) {
    return res.status(401).json({ 
        status: "error", 
        message: "Akses ditolak. Header X-API-KEY diperlukan." 
    });
  }

  try {
    const keyData = await prisma.mstApiKey.findUnique({
      where: { api_key: apiKey },
    });

    // Jika API Key tidak ditemukan di database atau statusnya sudah dicabut (is_active: false)
    if (!keyData || !keyData.is_active) {
      return res.status(401).json({ 
          status: "error", 
          message: "API Key tidak valid atau telah dinonaktifkan." 
      });
    }

    // (Opsional) Update waktu terakhir digunakan agar admin tahu kunci ini masih aktif
    prisma.mstApiKey.update({
      where: { id_key: keyData.id_key },
      data: { last_used_at: new Date() }
    }).catch(() => {});

    (req as any).client_name = keyData.client_name;
    
    next();
  } catch (error) {
    return res.status(500).json({ status: "error", message: "Kesalahan server saat memvalidasi API Key." });
  }
};
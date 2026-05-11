import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const apiLogger = (req: Request, res: Response, next: NextFunction) => {
  // Kita dengarkan event "finish" agar kita tahu status_code final dari response
  res.on("finish", async () => {
    try {
      // Ekstrak identitas
      const aktor = (req as any).user?.name || (req as any).client_name || "Unknown / Guest";
      const tipe_aktor = (req as any).client_name ? "CLIENT_API" : ((req as any).user ? "USER_ADMIN" : "GUEST");

      // ==========================================
      // FILTER "ANTI-SPAM" Cerdas
      // ==========================================
      // 1. Cek apakah ini endpoint M2M Klien (URL mengandung '/preview/')
      const isClientEndpoint = req.originalUrl.includes("/preview/");
      
      // 2. Cek apakah ini aktivitas kritikal Admin (Buat/Cabut API Key)
      const isApiKeyManagement = req.originalUrl.includes("/api-keys") && ["POST", "DELETE"].includes(req.method);

      // Jika BUKAN keduanya (misal: Admin cuma get menu, get wilayah biasa), JANGAN DICATAT!
      if (!isClientEndpoint && !isApiKeyManagement) {
        return; 
      }

      await prisma.mstApiLog.create({
        data: {
          aktor,
          tipe_aktor,
          metode: req.method,
          endpoint: req.originalUrl,
          status_code: res.statusCode,
          ip_address: req.ip || req.socket.remoteAddress || "Unknown",
          user_agent: req.get("user-agent") || "Unknown"
        }
      });
    } catch (error) {
      console.error("❌ Gagal mencatat log API:", error);
    }
  });

  next();
};
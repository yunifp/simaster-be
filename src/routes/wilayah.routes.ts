import { Router } from "express";
import rateLimit from "express-rate-limit"; 
import { verifyToken, requirePermission } from "../middlewares/auth.middleware";
import { verifyApiKey } from "../middlewares/api.middleware"; 
import {
  createWilayah,
  getWilayah,
  getWilayahTree,
  getWilayahById,
  updateWilayah,
  deleteWilayah,
  getWilayahLogs,
  getWilayahVersions,
  createWilayahVersion,
  getWilayahPreviewSwagger,
  getWilayahAllByVersion, // Fungsi Get All Baru
  generateApiKey,         // Fungsi Generate Key Baru
  getApiKeys,             // Fungsi Ambil List Key Baru
  revokeApiKey            // Fungsi Cabut Key Baru
} from "../controllers/wilayah.controller";

const router = Router();
const pathMenu = "/wilayah";

// ==========================================
// KONFIGURASI RATE LIMITER (KEAMANAN API)
// ==========================================
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 menit
  max: 100, // Maksimal 100 request
  message: {
    status: "error",
    message: "Terlalu banyak permintaan dari IP ini. Silakan coba lagi setelah 1 menit."
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ==========================================
// API KPU EXTERNAL (M2M AUTENTIKASI VIA X-API-KEY)
// ==========================================

// 1. Get All Endpoint (Paginated) - Pasang apiLimiter & verifyApiKey
router.get("/preview/:nomor_versi/all", apiLimiter, verifyApiKey, getWilayahAllByVersion);

// 2. Get Detail Endpoint - Pasang apiLimiter & verifyApiKey
router.get("/preview/:nomor_versi/:kode_full", apiLimiter, verifyApiKey, getWilayahPreviewSwagger);


// ==========================================
// API KEY MANAGEMENT (KHUSUS ADMIN DASHBOARD VIA JWT)
// ==========================================
router.get("/api-keys", verifyToken, requirePermission(pathMenu, "READ"), getApiKeys);
router.post("/api-keys", verifyToken, requirePermission(pathMenu, "CREATE"), generateApiKey);
router.delete("/api-keys/:id", verifyToken, requirePermission(pathMenu, "DELETE"), revokeApiKey);


// ==========================================
// ENDPOINT INTERNAL DASHBOARD MASTER WILAYAH
// ==========================================

// All Access & Tree
router.get("/all", verifyToken, getWilayah);
router.get("/tree", verifyToken, getWilayahTree);

// Versioning Routes
router.get("/versions", verifyToken, requirePermission(pathMenu, "READ"), getWilayahVersions);
router.post("/versions", verifyToken, requirePermission(pathMenu, "CREATE"), createWilayahVersion);

// Base CRUD
router.get("/", verifyToken, requirePermission(pathMenu, "READ"), getWilayah);
router.post("/", verifyToken, requirePermission(pathMenu, "CREATE"), createWilayah);

// CRUD By ID (Harus di bawah agar tidak konflik dengan /all atau /tree)
router.get("/:id", verifyToken, requirePermission(pathMenu, "READ"), getWilayahById);
router.put("/:id", verifyToken, requirePermission(pathMenu, "UPDATE"), updateWilayah);
router.delete("/:id", verifyToken, requirePermission(pathMenu, "DELETE"), deleteWilayah);

// Audit Trail Route
router.get("/:id/logs", verifyToken, requirePermission(pathMenu, "READ"), getWilayahLogs);

export default router;
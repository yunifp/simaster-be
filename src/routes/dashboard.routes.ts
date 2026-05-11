import { Router } from "express";
import { verifyToken } from "../middlewares/auth.middleware";
import { getDashboardSummary } from "../controllers/dashboard.controller";

const router = Router();

// Endpoint: GET /api/dashboard/summary
router.get("/summary", verifyToken, getDashboardSummary);

export default router;
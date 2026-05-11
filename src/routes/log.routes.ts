import { Router } from "express";
import { verifyToken } from "../middlewares/auth.middleware";
import { getApiLogs } from "../controllers/log.controller";

const router = Router();

router.get("/", verifyToken, getApiLogs);

export default router;
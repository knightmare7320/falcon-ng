import { Router } from "express";
const router = Router();
router.param("l5MarketId", integerParam);

import { getPerf, get } from "../controllers/orgClusters.ts";
import { integerParam } from "../middleware/params.ts";

router.get("/perf/:l5MarketId", getPerf);
router.get("{/:l5MarketId}", get); // Express 5: {/:x} is an optional segment

export default router;
import { Router } from "express";
const router = Router();
router.param("l4MarketId", integerParam);

import { getPerf, get } from "../controllers/l5Markets.ts";
import { integerParam } from "../middleware/params.ts";

router.get("/perf/:l4MarketId", getPerf);
router.get("{/:l4MarketId}", get); // Express 5: {/:x} is an optional segment

export default router;
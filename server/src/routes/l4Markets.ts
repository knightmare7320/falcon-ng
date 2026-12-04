import { Router } from "express";
const router = Router();
router.param("regionId", integerParam);

import { getPerf, get } from "../controllers/l4Markets.ts";
import { integerParam } from "../middleware/params.ts";

router.get("/perf/:regionId", getPerf);
router.get("/:regionId?", get);

export default router;
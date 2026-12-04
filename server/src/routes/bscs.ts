import { Router } from "express";
const router = Router();
router.param("mscId", integerParam);

import { getPerf, get } from "../controllers/bscs.ts";
import { integerParam } from "../middleware/params.ts";

router.get("/perf/:mscId?", getPerf);
router.get("/:mscId?", get);

export default router;
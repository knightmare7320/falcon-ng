import { Router } from "express";
const router = Router();
router.param("siteId", integerParam);

import { getSiteTypes, getRepairPriorities, getStructureTypes, getTimezones, getCarriers, getSectors, getBts, getNearest, get, updateSite } from "../controllers/site.ts";
import { requireAuth } from "../middleware/auth.ts";
import { integerParam } from "../middleware/params.ts";

router.get("/siteTypes"            , getSiteTypes);
router.get("/repairPriorities"     , getRepairPriorities);
router.get("/structureTypes"       , getStructureTypes);
router.get("/timezones"            , getTimezones);

router.get("/:cascadeCode/carriers", getCarriers);
router.get("/:cascadeCode/sectors" , getSectors);
router.get("/:cascadeCode/bts"     , getBts);
router.get("/:cascadeCode/nearest" , getNearest);
router.get("/:cascadeCode"         , get);

router.put("/:siteId"              , requireAuth, updateSite);

export default router;
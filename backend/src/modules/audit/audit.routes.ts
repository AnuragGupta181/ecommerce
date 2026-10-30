import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { ok } from "../../shared/http/http.js";
import { paginationQuery } from "../../shared/utils/pagination.js";
import { superAdminOnly } from "../../shared/middleware/auth.js";
import { listAudit } from "./audit.service.js";
import { optionalDayRange } from "../../shared/utils/day-range.js";

const auditQuery = paginationQuery.extend({
  vendorId: z.string().optional(),
  actorId: z.string().optional(),
  entity: z.string().max(40).optional(),
  ...optionalDayRange,
});

/** Super admin: /admin/audit — who did what. */
export const adminAuditRouter = Router();
adminAuditRouter.use(superAdminOnly);

adminAuditRouter.get("/", async (req: Request, res: Response) => {
  const { items, meta } = await listAudit(auditQuery.parse(req.query));
  res.json(ok(items, meta));
});

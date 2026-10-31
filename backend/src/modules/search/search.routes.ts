import { Router, type Request, type Response } from "express";
import { idParam, ok, requireUser, requireVendorId } from "../../shared/http/http.js";
import { adminOnly, optionalAuth, vendorOnly } from "../../shared/middleware/auth.js";
import { requestPoint } from "../geo/geo.js";
import { tradingForWrites } from "../vendors/vendor-guard.js";
import { searchStatus } from "./search-admin.service.js";
import { reindexAll } from "./search-index.service.js";
import { searchLanding } from "./search-landing.service.js";
import { tagEditSchema, tagRegenerateSchema } from "./search-tags.schema.js";
import { getSearchTags, regenerateSearchTags, updateSearchTags, type TagScope } from "./search-tags.service.js";
import { landingQuery } from "./search.schema.js";

const actorOf = (req: Request) => {
  const auth = requireUser(req);
  return { id: auth.userId, role: auth.role, vendorId: auth.vendorId };
};

/** Public: /search/landing */
export const searchRouter = Router();
searchRouter.use(optionalAuth);

searchRouter.get("/landing", async (req: Request, res: Response) => {
  const { viewed } = landingQuery.parse(req.query);
  res.json(ok(await searchLanding(viewed, req.auth?.userId, requestPoint(req))));
});

/** /admin/products/:id/search-tags and /vendor/products/:id/search-tags share these handlers. */
function tagRoutes(router: Router, scopeOf: (req: Request) => TagScope) {
  router.get("/:id/search-tags", async (req: Request, res: Response) => {
    const { id } = idParam.parse(req.params);
    res.json(ok(await getSearchTags(id, scopeOf(req))));
  });
  router.put("/:id/search-tags", async (req: Request, res: Response) => {
    const { id } = idParam.parse(req.params);
    res.json(ok(await updateSearchTags(id, tagEditSchema.parse(req.body), scopeOf(req), actorOf(req))));
  });
  router.post("/:id/search-tags/regenerate", async (req: Request, res: Response) => {
    const { id } = idParam.parse(req.params);
    const { buckets } = tagRegenerateSchema.parse(req.body ?? {});
    res.json(ok(await regenerateSearchTags(id, buckets, scopeOf(req), actorOf(req))));
  });
  return router;
}

export const adminProductSearchTagsRouter = Router();
adminProductSearchTagsRouter.use(adminOnly);
tagRoutes(adminProductSearchTagsRouter, () => ({ kind: "admin" }));

export const vendorProductSearchTagsRouter = Router();
vendorProductSearchTagsRouter.use(vendorOnly);
vendorProductSearchTagsRouter.use(tradingForWrites);
tagRoutes(vendorProductSearchTagsRouter, (req) => ({ kind: "vendor", vendorId: requireVendorId(req) }));

/** Admin: /admin/search */
export const adminSearchRouter = Router();
adminSearchRouter.use(adminOnly);

adminSearchRouter.get("/status", async (_req: Request, res: Response) => {
  res.json(ok(await searchStatus()));
});

adminSearchRouter.post("/reindex", async (_req: Request, res: Response) => {
  res.json(ok(await reindexAll()));
});

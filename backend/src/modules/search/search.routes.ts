import { Router, type Request, type Response } from "express";
import { ok } from "../../shared/http/http.js";
import { optionalAuth } from "../../shared/middleware/auth.js";
import { requestPoint } from "../geo/geo.js";
import { searchLanding } from "./search-landing.service.js";
import { landingQuery } from "./search.schema.js";

export const searchRouter = Router();
searchRouter.use(optionalAuth);

searchRouter.get("/landing", async (req: Request, res: Response) => {
  const { viewed } = landingQuery.parse(req.query);
  res.json(ok(await searchLanding(viewed, req.auth?.userId, requestPoint(req))));
});

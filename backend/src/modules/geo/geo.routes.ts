import { Router } from "express";
import { placeAt, placeOfPincode } from "../../integrations/geocode/geocode.js";
import { ok } from "../../shared/http/http.js";
import { pincodeParam, placeQuery } from "./geo.schema.js";

export const geoRouter = Router();

/** The town and pincode at a GPS point, or null: browsers cannot name a point themselves. */
geoRouter.get("/place", async (req, res) => {
  const { lat, lng } = placeQuery.parse(req.query);
  res.json(ok(await placeAt(lat, lng)));
});

/** Where a pincode is, or null, so a shopper outside the served areas can be shown the nearest one. */
geoRouter.get("/pincodes/:pincode", async (req, res) => {
  const { pincode } = pincodeParam.parse(req.params);
  res.json(ok(await placeOfPincode(pincode)));
});

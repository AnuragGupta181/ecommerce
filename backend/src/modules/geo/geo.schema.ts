import { z } from "zod";

export const placeQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const pincodeParam = z.object({ pincode: z.string().regex(/^[1-9]\d{5}$/, "Enter a 6-digit pincode") });

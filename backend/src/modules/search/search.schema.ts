import { z } from "zod";

/** Recently viewed ids live on the device and arrive comma separated, newest first. */
export const landingQuery = z.object({
  viewed: z
    .string()
    .optional()
    .transform((value) =>
      [...new Set((value ?? "").split(",").map((id) => id.trim()).filter(Boolean))].slice(0, 10),
    )
    .pipe(z.array(z.string().max(40))),
});

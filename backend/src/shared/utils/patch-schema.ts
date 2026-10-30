import { z } from "zod";

type Patch<T extends z.ZodRawShape> = { [K in keyof T]: z.ZodOptional<T[K] extends z.ZodDefault<infer Inner> ? Inner : T[K]> };

/**
 * `.partial()` for PATCH bodies, minus field defaults. In Zod 4 a partial schema still fills
 * defaults, so a PATCH that left out `isActive` reset it to true and one without `images`
 * replaced them with []. Here a missing field stays missing and the stored value is kept.
 */
export function patchOf<T extends z.ZodRawShape>(schema: z.ZodObject<T>): z.ZodObject<Patch<T>> {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape) as [string, z.ZodType][]) {
    shape[key] = (field instanceof z.ZodDefault ? (field.unwrap() as z.ZodType) : field).optional();
  }
  return z.object(shape) as unknown as z.ZodObject<Patch<T>>;
}

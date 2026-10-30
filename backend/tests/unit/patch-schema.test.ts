import { describe, expect, it } from "vitest";
import { z } from "zod";
import { patchOf } from "../../src/shared/utils/patch-schema.js";

describe("patchOf", () => {
  const input = z.object({ name: z.string().min(2), isActive: z.boolean().default(true), tags: z.array(z.string()).default([]) });

  it("leaves out what the body leaves out, unlike .partial() in Zod 4", () => {
    expect(input.partial().parse({})).toEqual({ isActive: true, tags: [] });
    expect(patchOf(input).parse({})).toEqual({});
  });

  it("still validates the fields that are sent", () => {
    expect(patchOf(input).parse({ isActive: false, tags: ["a"] })).toEqual({ isActive: false, tags: ["a"] });
    expect(patchOf(input).safeParse({ name: "x" }).success).toBe(false);
  });
});

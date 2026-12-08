import { describe, expect, it } from "vitest";
import { suggestPrompt, suggestionSchema, validCategory } from "../../src/modules/listings/product-suggest.js";

const categories = [
  { id: "c1", label: "Grocery > Dairy & Bakery" },
  { id: "c2", label: "Grocery > Oil & Masala" },
];

describe("suggestionSchema", () => {
  it("cleans a normal answer", () => {
    const result = suggestionSchema.parse({
      description: "  Fresh   toned milk\nin a pouch. ",
      highlights: ["Pasteurised", 7, "", "x".repeat(300)],
      tags: ["Milk", "milk", "Toned Milk", "1 L", 5],
      categoryId: "c1",
      perishable: true,
    });
    expect(result).toEqual({ description: "Fresh toned milk in a pouch.", highlights: ["Pasteurised"], tags: ["milk", "toned milk"], categoryId: "c1", perishable: true });
  });

  it("turns a malformed answer into empty fields instead of failing", () => {
    const result = suggestionSchema.parse({ description: 5, highlights: "none", tags: null, categoryId: 12, perishable: "yes" });
    expect(result).toEqual({ description: "", highlights: [], tags: [], categoryId: null, perishable: false });
  });

  it("caps lengths and counts", () => {
    const result = suggestionSchema.parse({
      description: "a".repeat(900),
      highlights: Array.from({ length: 9 }, (_, i) => `fact ${i}`),
      tags: Array.from({ length: 20 }, (_, i) => `tag ${i}`),
    });
    expect(result.description).toHaveLength(400);
    expect(result.highlights).toHaveLength(4);
    expect(result.tags).toHaveLength(12);
  });
});

describe("validCategory", () => {
  it("drops an id that is not in the list", () => {
    const made = suggestionSchema.parse({ categoryId: "made-up" });
    expect(validCategory(made, categories).categoryId).toBeNull();
    expect(validCategory(suggestionSchema.parse({ categoryId: "c2" }), categories).categoryId).toBe("c2");
  });
});

describe("suggestPrompt", () => {
  it("carries the name and every category id", () => {
    const [system, user] = suggestPrompt("Amul Butter", categories);
    expect(system?.role).toBe("system");
    expect(user?.content).toContain("Product name: Amul Butter");
    expect(user?.content).toContain("c1: Grocery > Dairy & Bakery");
    expect(user?.content).toContain("c2: Grocery > Oil & Masala");
  });

  it("adds the brand and category the editor already chose", () => {
    const [, user] = suggestPrompt("Butter", categories, { brand: "Amul", category: "Grocery > Dairy & Bakery" });
    expect(user?.content).toContain("Brand: Amul");
    expect(user?.content).toContain("Category already chosen: Grocery > Dairy & Bakery");
  });
});

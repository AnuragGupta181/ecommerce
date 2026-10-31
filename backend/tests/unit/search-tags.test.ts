import { describe, expect, it } from "vitest";
import { tagPrompt } from "../../src/modules/search/search-tags.prompt.js";
import { romanVariants } from "../../src/modules/search/roman-variants.js";
import { cleanTags, generatedTagsSchema, MAX_TAGS_PER_BUCKET } from "../../src/modules/search/search-tags.schema.js";

describe("cleanTags", () => {
  it("lowercases, trims, collapses spaces, dedupes and caps", () => {
    expect(cleanTags(["  Wheat   Flour ", "wheat flour", "ATTA", ""])).toEqual(["wheat flour", "atta"]);
    expect(cleanTags(Array.from({ length: 30 }, (_, i) => `tag ${i}`))).toHaveLength(MAX_TAGS_PER_BUCKET);
    expect(cleanTags(["x".repeat(41)])).toEqual([]);
  });
});

describe("generatedTagsSchema", () => {
  it("maps model keys to profile buckets and filters the wrong script", () => {
    const tags = generatedTagsSchema.parse({
      en: ["Wheat Flour", "आटा"],
      hi: ["आटा", "aata"],
      hinglish: ["aata", "गेहूं", "wheat flour"],
      local: ["pisan", "पिसान"],
      synonyms: ["chakki atta"],
      misspellings: ["aatta"],
    });
    expect(tags).toEqual({
      tagsEn: ["wheat flour"],
      tagsHi: ["आटा"],
      tagsHinglish: ["aata"],
      tagsLocal: ["pisan", "पिसान"],
      synonyms: ["chakki atta"],
      misspellings: ["aatta"],
    });
  });

  it("treats missing or malformed lists as empty", () => {
    const tags = generatedTagsSchema.parse({ en: ["sugar"], hi: ["चीनी"], hinglish: "chini", local: [1, "chini"] });
    expect(tags.tagsHinglish).toEqual([]);
    expect(tags.tagsLocal).toEqual(["chini"]);
    expect(tags.synonyms).toEqual([]);
  });

  it("rejects an answer without English or Hindi tags so the next provider tries", () => {
    expect(generatedTagsSchema.safeParse({ en: ["sugar"], hi: ["sugar"] }).success).toBe(false);
    expect(generatedTagsSchema.safeParse({}).success).toBe(false);
  });
});

describe("tagPrompt", () => {
  it("sends only the fields that are set", () => {
    const [system, user] = tagPrompt({ name: "Aashirvaad Atta", brand: "Aashirvaad", categories: ["Staples", "Flour"], description: "", highlights: [], variants: ["5 kg"], tags: [] });
    expect(system?.content).toMatch(/"hinglish"/);
    expect(user?.content).toBe("Product: Aashirvaad Atta\nBrand: Aashirvaad\nCategory: Staples > Flour\nVariants: 5 kg");
  });
});

describe("tag clean-up of real model habits", () => {
  it("drops pack sizes and repeats of other buckets", () => {
    const tags = generatedTagsSchema.parse({
      en: ["mustard oil", "mustard oil 1l", "mustard oil 500 ml"],
      hi: ["सरसों का तेल", "सरसों का तेल 1 लीटर"],
      hinglish: ["sarson ka tel"],
      synonyms: ["mustard oil", "kachi ghani oil"],
      misspellings: ["sarson ka tel", "kachi ghani oil", "musterd oil"],
    });
    expect(tags.tagsEn).toEqual(["mustard oil"]);
    expect(tags.tagsHi).toEqual(["सरसों का तेल"]);
    expect(tags.synonyms).toEqual(["kachi ghani oil"]);
    expect(tags.misspellings).toEqual(["musterd oil"]);
  });
});

describe("romanVariants", () => {
  it("adds the short-vowel spelling of Hinglish tags and skips Devanagari", () => {
    expect(romanVariants(["doodh", "safed cheeni", "gehu ka aata", "dal", "दूध", "kawaab"])).toEqual(["dudh", "safed chini", "gehu ka ata", "kavab"]);
  });
});

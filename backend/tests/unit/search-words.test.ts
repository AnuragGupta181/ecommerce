import { describe, expect, it } from "vitest";
import { searchWords } from "../../src/modules/search/search-words.js";

describe("searchWords", () => {
  it("lowercases and splits on spaces and punctuation", () => {
    expect(searchWords("  Amul  Butter-500g (Salted) ")).toEqual(["amul", "butter", "500g", "salted"]);
  });

  it("drops apostrophes and the Hindi nukta, however it was typed", () => {
    expect(searchWords("Haldiram's")).toEqual(["haldirams"]);
    expect(searchWords("सब्ज़ी")).toEqual(searchWords("सब्जी"));
    expect(searchWords("\u095B")).toEqual(["\u091C"]);
  });

  it("keeps Hindi vowel signs inside one word", () => {
    expect(searchWords("चावल का आटा")).toEqual(["चावल", "का", "आटा"]);
  });

  it("is empty for punctuation only, and caps long sentences", () => {
    expect(searchWords("-- % _")).toEqual([]);
    expect(searchWords("a b c d e f g h i j")).toHaveLength(8);
  });
});

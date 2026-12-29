import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { ja } from "../src/i18n/ja";
import { explanationWords } from "../src/ui/Explanation.svelte";

describe("standing explanations", () => {
  it("puts exactly the approved eight keys behind a mark in both languages", () => {
    const expected = [
      "copy.note",
      "desk.ownWords",
      "launch.permissionNote",
      "permission.canAsk",
      "permission.canBeBehind",
      "permission.modeNotTold",
      "reports.unchecked",
      "roomActions.countsNote",
    ];
    for (const locale of [en, ja]) {
      const notes = explanationWords(locale);
      expect(Object.keys(notes).sort()).toEqual(expected);
      expect(Object.values(notes).every((note) => note.trim().length > 0)).toBe(true);
    }
  });
});

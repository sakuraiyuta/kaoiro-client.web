import { mount, tick, unmount } from "svelte";
import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { ja } from "../src/i18n/ja";
import Explanation, { explanationWords } from "../src/ui/Explanation.svelte";

describe("standing explanations", () => {
  it("pairs each mark with only its own preceding subject, even in one parent", async () => {
    const parent = document.createElement("section");
    const status = document.createElement("h2");
    const counts = document.createElement("p");
    parent.append(status);
    const first = mount(Explanation, {
      target: parent,
      props: { keys: ["desk.ownWords"], subject: "status" },
    });
    parent.append(counts);
    const second = mount(Explanation, {
      target: parent,
      props: { keys: ["roomActions.countsNote"], subject: "counts" },
    });
    const edge = (node: HTMLElement) => node.style.getPropertyValue("--explanation-edge");
    try {
      await tick();
      const [statusMark, countsMark] = [...parent.querySelectorAll("button")];
      expect(edge(statusMark!)).toBeTruthy();
      expect(edge(countsMark!)).toBeTruthy();
      expect(edge(statusMark!)).not.toBe(edge(countsMark!));
      expect(edge(status)).toBe(edge(statusMark!));
      expect(edge(counts)).toBe(edge(countsMark!));
    } finally {
      await unmount(first);
      await unmount(second);
    }
    expect(edge(status)).toBe("");
    expect(edge(counts)).toBe("");
  });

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

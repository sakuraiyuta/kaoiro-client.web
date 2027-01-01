import { cleanup, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PersonaImages } from "../src/personas.svelte";
import type { Envelope } from "../src/protocol/types";
import Face from "../src/ui/Face.svelte";

let images: PersonaImages;
vi.mock("../src/ui/context", () => ({
  useApp: () => ({ workspace: { images }, link: { lobby: null } }),
}));

/** The images that are being read, by their path. */
const reads = new Map<string, (response: Response | null) => void>();
const STATES = ["idle", "thinking", "tool_running"];
/** Only "mio" has the two pictures that not every persona has to have here. */
const MORE: Record<string, string[]> = { mio: ["waiting_permission", "fatigued"], rin: [] };
const manifest = () =>
  Response.json({
    personas: Object.fromEntries(
      ["mio", "rin"].map((set) => [
        set,
        {
          states: Object.fromEntries(
            [...STATES, ...MORE[set]!].map((state) => [state, { url: `/${set}/${state}` }]),
          ),
        },
      ]),
    ),
  });
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await tick();
};
/** The answer to a read. A failed image is read once more past the cache. */
async function answer(path: string, found = true): Promise<void> {
  for (let tries = found ? 1 : 2; tries > 0; tries -= 1) {
    const resolve = reads.get(path)!;
    reads.delete(path);
    resolve(found ? new Response(path, { headers: { "content-type": "image/png" } }) : null);
    await settle();
  }
}

const persona = (set: string, id = set) => ({ id, name: id.toUpperCase(), spriteSet: set });
const filling = {
  session_capabilities: { supports_context_usage: true },
  context: { used_percentage: 60 },
};
async function open(state: string, tired = false, set = "mio") {
  const { container, rerender } = render(Face, {
    persona: persona(set),
    state,
    height: 88,
    agent: tired ? ({ state, ext: filling } as unknown as Envelope) : undefined,
  });
  await tick();
  return {
    /** The path of the image that is drawn, or the initial. */
    drawn: () =>
      container.querySelector("img")?.getAttribute("src") ?? container.textContent!.trim(),
    show: async (state: string, set = "mio", id = set) => {
      await rerender({ persona: persona(set, id), state });
      await tick();
    },
  };
}

beforeEach(async () => {
  reads.clear();
  let made = 0;
  URL.createObjectURL = () => `blob:${++made}`;

  images = new PersonaImages((path) => {
    if (path === "/api/personas") return Promise.resolve(manifest());
    return new Promise((resolve) => reads.set(path.split("?")[0]!, resolve));
  });
  await images.refresh();
});
afterEach(cleanup);

it("keeps the image that it shows while the one of a new state is read", async () => {
  const face = await open("thinking");
  expect(face.drawn()).toBe("M");
  await answer("/mio/thinking");
  expect(face.drawn()).toBe("blob:1");
  await face.show("tool_running");
  expect(reads.has("/mio/tool_running")).toBe(true);
  expect(face.drawn()).toBe("blob:1");
  await answer("/mio/tool_running");
  expect(face.drawn()).toBe("blob:2");
});

it("does not go through the idle image in between", async () => {
  const face = await open("idle");
  await answer("/mio/idle");
  await face.show("thinking");
  await answer("/mio/thinking");
  await face.show("tool_running");
  expect(face.drawn()).toBe("blob:2");
});

it("takes idle and then the initial when the image cannot be read", async () => {
  const face = await open("thinking");
  await answer("/mio/thinking");
  await face.show("tool_running");
  await answer("/mio/tool_running", false);
  // The one of idle is being read now.
  expect(face.drawn()).toBe("blob:1");
  await answer("/mio/idle", false);
  expect(face.drawn()).toBe("M");
});

it("shows idle after a failed image", async () => {
  const face = await open("thinking");
  await answer("/mio/thinking");
  await face.show("tool_running");
  await answer("/mio/tool_running", false);
  await answer("/mio/idle");
  expect(face.drawn()).toBe("blob:2");
});

it("keeps nothing of another persona", async () => {
  const face = await open("thinking");
  await answer("/mio/thinking");
  await face.show("thinking", "rin");
  expect(reads.has("/rin/thinking")).toBe(true);
  expect(face.drawn()).toBe("R");
  // And the first persona starts anew, also while its next image is read.
  await face.show("tool_running");
  expect(face.drawn()).toBe("M");
});

it("keeps nothing of another persona with the same images", async () => {
  const face = await open("thinking");
  await answer("/mio/thinking");
  await face.show("tool_running", "mio", "other");
  expect(reads.has("/mio/tool_running")).toBe(true);
  expect(face.drawn()).toBe("O");
});

it("keeps the image while the same persona gets other images, unless it was released", async () => {
  const face = await open("thinking");
  await answer("/mio/thinking");
  await face.show("thinking", "rin", "mio");
  expect(reads.has("/rin/thinking")).toBe(true);
  expect(face.drawn()).toBe("blob:1");
  images.release();
  await tick();
  expect(face.drawn()).toBe("M");
});

it("keeps no image that was released or could not be drawn", async () => {
  const face = await open("thinking");
  await answer("/mio/thinking");
  await face.show("tool_running");
  expect(face.drawn()).toBe("blob:1");
  images.broken("blob:1");
  await tick();
  expect(face.drawn()).toBe("M");
  await answer("/mio/tool_running");
  expect(face.drawn()).toBe("blob:2");
  images.release();
  await tick();
  expect(face.drawn()).toBe("M");
  // A login after that has other images, and the same face can still be there.
  expect(images.url("mio", "idle", "blob:2")).toBeNull();
});

it("draws the tired picture, and that of idle if the persona has none", async () => {
  const tired = await open("waiting_input", true);
  await answer("/mio/fatigued");
  expect(tired.drawn()).toBe("blob:1");
  cleanup();
  const without = await open("waiting_input", true, "rin");
  expect(reads.has("/rin/idle")).toBe(true);
  await answer("/rin/idle");
  expect(without.drawn()).toBe("blob:2");
});

it("takes idle when the tired picture cannot be read", async () => {
  const face = await open("idle", true);
  await answer("/mio/fatigued", false);
  await answer("/mio/idle");
  expect(face.drawn()).toBe("blob:1");
});

it("asks for the permission picture while an agent waits for an answer", async () => {
  const face = await open("waiting_question");
  expect(reads.has("/mio/waiting_permission")).toBe(true);
  await answer("/mio/waiting_permission", false);
  // No picture for it: the one of idle.
  await answer("/mio/idle");
  expect(face.drawn()).toBe("blob:1");
});

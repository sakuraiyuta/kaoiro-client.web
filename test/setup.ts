/** jsdom has no layout, so nothing ever changes its size there. */
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

/** The media queries that match, by a part of their text. Tests get their own copy of this file. */
const shared = globalThis as typeof globalThis & { matchingMedia?: Set<string> };
export const matching = (shared.matchingMedia ??= new Set<string>());

globalThis.matchMedia = (media) =>
  Object.defineProperties(new EventTarget(), {
    media: { value: media },
    matches: { get: () => [...matching].some((query) => media.includes(query)) },
  }) as MediaQueryList;

/** The blob URLs of the test environment cannot read the blobs of jsdom. */
URL.createObjectURL = () => "blob:test";
URL.revokeObjectURL = () => {};

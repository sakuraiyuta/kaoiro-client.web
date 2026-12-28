/** jsdom has no layout, so nothing ever changes its size there. */
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

/** The media queries that match, by a part of their text. Tests get their own copy of this file. */
const shared = globalThis as typeof globalThis & {
  matchingMedia?: Set<string>;
  mediaLists?: Set<EventTarget>;
};
export const matching = (shared.matchingMedia ??= new Set<string>());
const lists = (shared.mediaLists ??= new Set<EventTarget>());

globalThis.matchMedia = (media) => {
  const list = Object.defineProperties(new EventTarget(), {
    media: { value: media },
    matches: { get: () => [...matching].some((query) => media.includes(query)) },
  });
  lists.add(list);
  return list as MediaQueryList;
};

/** Another width or pointer while a page is open, as a browser tells it. */
export function changeMedia(...queries: string[]): void {
  matching.clear();
  for (const query of queries) matching.add(query);
  for (const list of lists) list.dispatchEvent(new Event("change"));
}

/** The blob URLs of the test environment cannot read the blobs of jsdom. */
URL.createObjectURL = () => "blob:test";
URL.revokeObjectURL = () => {};

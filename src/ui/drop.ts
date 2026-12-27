export const carriesFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes("Files") === true;

/** A file that is dropped beside an input would replace this page, with all it holds. */
export function keepPage(event: DragEvent): void {
  if (carriesFiles(event)) event.preventDefault();
}

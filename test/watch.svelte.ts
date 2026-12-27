/** Runs `action` again whenever what it reads changes, as a component would. */
export const watch = (action: () => void): (() => void) =>
  $effect.root(() => {
    $effect(action);
  });

/** The same object, but components see changes of its fields. */
export function watched<T extends object>(value: T): T {
  const state = $state(value);
  return state;
}

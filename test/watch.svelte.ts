/** Runs `action` again whenever what it reads changes, as a component would. */
export const watch = (action: () => void): (() => void) =>
  $effect.root(() => {
    $effect(action);
  });

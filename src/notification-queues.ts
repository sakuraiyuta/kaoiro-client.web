function queue() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(act: () => Promise<T>) => {
    const job = last.then(act, act);
    last = job;
    return job;
  };
}

// Record work can await a notice. A notice must never wait for record work.
export const records = queue();
export const notices = queue();

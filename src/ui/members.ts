import { isWorking, type Team } from "./desks";

export interface Members {
  /** Those worth a word, with the state that their seat shows. */
  named: readonly { name: string; state: string }[];
  /** How many more are known to belong to the desk. */
  others: number;
  all: number;
}

const NAMED = 3;

/** Counts everybody known to belong to a desk once, those who need the person first. */
export function membersOf(team: Team): Members {
  const rank = (state: string) => {
    if (state === "waiting_permission" || state === "waiting_question") return 0;
    if (state === "error") return 1;
    return isWorking({ state }) ? 2 : null;
  };
  const named = [0, 1, 2]
    .flatMap((at) => team.seats.filter(({ state }) => rank(state) === at))
    .slice(0, NAMED)
    .map(({ displayName: name, state }) => ({ name, state }));
  const all = team.seats.length + team.absent.length;
  return { named, others: all - named.length, all };
}

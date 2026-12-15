/**
 * Pure checks for the simulator list-sync scenario.
 * A saved company list should make a quiet refresh ask what changed.
 * Pull to refresh still downloads the whole open list.
 */

export interface SavedListFacts {
  snapshot: boolean;
  stampMatches: boolean;
  taskCount: number;
}

export interface TrafficWindow {
  labels: string[];
}

export interface ScenarioVerdict {
  pass: boolean;
  title: string;
  detail: string;
}

export function judgeSavedList(facts: SavedListFacts): ScenarioVerdict {
  if (!facts.snapshot) {
    return {
      pass: false,
      title: "No saved company list",
      detail: "This sign-in has not kept a company list yet, so a refresh downloads the whole list. Open the app, let one full check finish, leave it, then run this again.",
    };
  }
  if (!facts.stampMatches) {
    return {
      pass: false,
      title: "Saved list is for someone else",
      detail: "The list on this phone is not stamped for the person who is signed in. The next check should throw it away and download their list.",
    };
  }
  if (facts.taskCount < 1) {
    return {
      pass: false,
      title: "Saved list is empty",
      detail: "The snapshot flag is set and no open tasks are on the phone. A quiet check cannot prove the saved list yet.",
    };
  }
  return {
    pass: true,
    title: "Saved list is ready",
    detail: `${facts.taskCount} open tasks are on the phone for this person.`,
  };
}

export function judgeQuietRefresh(window: TrafficWindow): ScenarioVerdict {
  const full = window.labels.filter((label) => label === "FULL task list").length;
  const changed = window.labels.filter((label) => label === "WHAT CHANGED tasks").length;
  if (full > 0) {
    return {
      pass: false,
      title: "Quiet check downloaded the whole list",
      detail: "A refresh with a saved list asked for the full task list. That is the traffic this change is meant to stop.",
    };
  }
  if (changed < 1) {
    return {
      pass: false,
      title: "Quiet check did not ask what changed",
      detail: "No small task check was recorded. The log has no WHAT CHANGED tasks line for this step.",
    };
  }
  return {
    pass: true,
    title: "Quiet check asked what changed",
    detail: "The small task check ran, and the full task list was not downloaded.",
  };
}

export function judgeForcedRefresh(window: TrafficWindow): ScenarioVerdict {
  const full = window.labels.filter((label) => label === "FULL task list").length;
  if (full < 1) {
    return {
      pass: false,
      title: "Pull to refresh skipped the whole list",
      detail: "A forced refresh did not download the full task list.",
    };
  }
  return {
    pass: true,
    title: "Pull to refresh downloaded the whole list",
    detail: "The forced refresh still replaced the list from the server.",
  };
}

export function labelsAfter(
  rows: Array<{ event?: string; label?: string; note?: string }>,
  marker: string,
): string[] {
  let begin = -1;
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (rows[index].event === "scenario" && rows[index].note === marker) {
      begin = index;
      break;
    }
  }
  return rows.slice(begin + 1).flatMap((row) => (row.event === "request" && row.label ? [row.label] : []));
}

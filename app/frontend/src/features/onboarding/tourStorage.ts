const STORAGE_KEY = "yuchen-onboarding-seen";

export function hasSeenProductTour(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markProductTourSeen() {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // private mode / blocked storage — treat as one-shot for this page lifetime
  }
}

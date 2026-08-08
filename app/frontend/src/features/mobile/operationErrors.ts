export type OperationErrorState = { rescan: string | null; refresh: string | null };

export type OperationErrorAction =
  | { type: "reset" }
  | { type: "rescan-started" | "rescan-succeeded" }
  | { type: "refresh-started" | "refresh-succeeded" }
  | { type: "rescan-failed" | "refresh-failed"; message: string };

export const INITIAL_OPERATION_ERRORS: OperationErrorState = { rescan: null, refresh: null };

export function operationErrorReducer(
  state: OperationErrorState = INITIAL_OPERATION_ERRORS,
  action: OperationErrorAction,
): OperationErrorState {
  switch (action.type) {
    case "reset":
      return INITIAL_OPERATION_ERRORS;
    case "rescan-started":
    case "rescan-succeeded":
      return { ...state, rescan: null };
    case "refresh-started":
    case "refresh-succeeded":
      return { ...state, refresh: null };
    case "rescan-failed":
      return { ...state, rescan: action.message };
    case "refresh-failed":
      return { ...state, refresh: action.message };
  }
}

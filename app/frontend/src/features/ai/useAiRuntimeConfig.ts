import { useEffect, useState } from "react";

import { getAiRuntimeConfigSummary, subscribeAiRuntimeConfig } from "../../api";
import type { AiRuntimeConfigSummary } from "../../api";

/**
 * Reads the page-scoped BYOK configuration. Only the redacted summary crosses
 * into React state, so the key cannot end up in a component tree snapshot,
 * a devtools export or an error boundary payload.
 */
export function useAiRuntimeConfig(): AiRuntimeConfigSummary | null {
  const [summary, setSummary] = useState<AiRuntimeConfigSummary | null>(() => getAiRuntimeConfigSummary());
  useEffect(() => subscribeAiRuntimeConfig(setSummary), []);
  return summary;
}

/**
 * "I know there is no model configured, keep using local rules." Lives in page
 * memory next to the key itself, so a refresh asks again exactly once.
 */
let localRulesAccepted = false;

export function acceptLocalRules() {
  localRulesAccepted = true;
}

export function hasAcceptedLocalRules(): boolean {
  return localRulesAccepted;
}

export function resetLocalRulesAcceptance() {
  localRulesAccepted = false;
}

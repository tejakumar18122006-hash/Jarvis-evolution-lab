import { createGroqModelClient } from "./groq-model-client.mjs";
import { createAiProposalAdapter } from "./ai-proposal-adapter.mjs";
import { createAiDiagnosisAdapter } from "./ai-diagnosis-adapter.mjs";

/**
 * Compose the shared Groq client with the guarded proposal and diagnosis
 * adapters. Call this only on the trusted host; pass the returned adapters
 * into createDisposableRepairRunner on that same host.
 *
 * The secret provider is never passed to a workspace provider. The returned
 * model client is shared so both AI stages use one host-owned credential path.
 */
export function createGroqRepairAdapters({
  secretProvider,
  fetchImpl,
  model,
  maxCompletionTokens = 4096
} = {}) {
  const modelClient = createGroqModelClient({
    secretProvider,
    fetchImpl,
    model,
    maxCompletionTokens
  });

  return Object.freeze({
    modelClient,
    propose: createAiProposalAdapter({ modelClient }),
    diagnose: createAiDiagnosisAdapter({ modelClient })
  });
}

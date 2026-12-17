import type { JsonObject, JsonPrimitive } from './json-values.js';

export interface ContextGenerator<
  Params extends Record<string, JsonPrimitive> = Record<string, JsonPrimitive>,
> {
  generate(params: Params): JsonObject | Promise<JsonObject>;

  /**
   * Optional hook to clean the context up before it is stored as the notification's
   * `contextUsed`, once the notification has been handed to its adapter.
   *
   * Use it to drop or mask data that must not be persisted, such as PII, PHI, one-time codes,
   * password reset tokens or other secrets. It receives the exact context the notification was
   * rendered with and the notification's `contextParameters`, and returns what gets stored. It
   * never changes what is sent: the adapter always gets the full context from `generate`.
   *
   * Return a new object rather than mutating `context`. Make it idempotent: a notification sent
   * with a context that was already cleaned (for example, resent with its stored context) has
   * that context cleaned again.
   *
   * When this method is defined:
   * - `resendNotification` persists no context on the new notification. It hands the context it
   *   generated (or the stored one, with `useStoredContextIfAvailable`) to the send directly, so
   *   only the cleaned version is ever stored.
   * - the stored context is the cleaned one, so `resendNotification(id, true)` sends that cleaned
   *   context. Resend without `useStoredContextIfAvailable` to render with fresh, complete data.
   * - if this method throws, the error is logged and no context is stored for that notification.
   *   The raw context is never stored as a fallback.
   */
  cleanUpContext?(context: JsonObject, params: Params): JsonObject | Promise<JsonObject>;
}

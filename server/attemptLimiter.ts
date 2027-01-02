const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

/** Counts wrong passwords per account. Kept in memory, so a restart clears it. */
export class AttemptLimiter {
  private failures = new Map<string, { count: number; until: number }>();

  isBlocked(key: string): boolean {
    const entry = this.failures.get(key);
    if (!entry) return false;
    if (entry.until <= Date.now()) {
      this.failures.delete(key);
      return false;
    }
    return entry.count >= MAX_FAILURES;
  }

  recordFailure(key: string): void {
    const count = this.isBlocked(key) ? MAX_FAILURES : (this.failures.get(key)?.count ?? 0) + 1;
    this.failures.set(key, { count, until: Date.now() + WINDOW_MS });
  }

  clear(key: string): void {
    this.failures.delete(key);
  }
}

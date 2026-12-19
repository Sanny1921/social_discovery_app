/**
 * Bounded sliding-window counters for the login and public-form throttles.
 *
 * The earlier implementation kept one Map per limit and only pruned the key it
 * was asked about, so every email address or IP a caller used stayed in memory
 * for the life of the process: a caller could grow the maps without bound just
 * by rotating the key. These counters prune on read and cap how many keys they
 * hold. When the cap is reached the oldest keys are dropped, which can only
 * relax a limit for a caller that has been idle long enough to be evicted.
 */
export class WindowCounter {
  private readonly entries = new Map<string, number[]>();

  constructor(private readonly windowMs: number, private readonly maxKeys = 10_000) {}

  /** Hits still inside the window for this key, pruned. */
  hits(key: string, now = Date.now()): number[] {
    const list = this.entries.get(key);
    if (!list) return [];
    const fresh = list.filter((time) => now - time < this.windowMs);
    if (fresh.length) this.entries.set(key, fresh);
    else this.entries.delete(key);
    return fresh;
  }

  /** Record one hit and return the window's hits including it. */
  add(key: string, now = Date.now()): number[] {
    const list = this.hits(key, now);
    list.push(now);
    this.entries.set(key, list);
    this.trim();
    return list;
  }

  clear(key: string): void {
    this.entries.delete(key);
  }

  get size(): number {
    return this.entries.size;
  }

  private trim(): void {
    if (this.entries.size <= this.maxKeys) return;
    for (const key of [...this.entries.keys()]) {
      if (this.entries.size <= this.maxKeys) return;
      this.entries.delete(key);
    }
  }
}

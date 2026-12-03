/** Resolve a promise to a fallback instead of throwing; reports whether it failed (for graceful error banners). */
export async function settle<T>(p: Promise<T>, fallback: T): Promise<{ value: T; failed: boolean }> {
  try { return { value: await p, failed: false }; } catch { return { value: fallback, failed: true }; }
}

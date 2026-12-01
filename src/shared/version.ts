/**
 * Compares two semantic version strings (e.g. "v1.0.3" vs "1.0.2").
 * Returns 1 if remote > current, -1 if remote < current, 0 if equal.
 */
export function compareVersions(remote: string, current: string): number {
  const clean = (v: string) => v.replace(/^v/i, '').trim();
  const rParts = clean(remote).split('.').map((n) => parseInt(n, 10) || 0);
  const cParts = clean(current).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(rParts.length, cParts.length);
  for (let i = 0; i < len; i++) {
    const r = rParts[i] || 0;
    const c = cParts[i] || 0;
    if (r > c) return 1;
    if (r < c) return -1;
  }
  return 0;
}

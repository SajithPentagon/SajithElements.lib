// Local copy: the original counted copies on a remote server. Counting is switched off here,
// so these keep the same exports and do nothing over the network.
export async function recordCopy(id) { return false; }
export async function loadCopies() { return null; }
export async function copyMinimum() { return 1; }

// 7 -> "7", 1234 -> "1.2K", 12500 -> "12.5K", 1_500_000 -> "1.5M"
export function short(n) {
  if (n < 1000) return String(n);
  const [d, s] = n < 1e6 ? [1e3, "K"] : [1e6, "M"];
  const v = n / d;
  return (v < 100 ? Math.floor(v * 10) / 10 : Math.floor(v)).toString().replace(/\.0$/, "") + s;
}

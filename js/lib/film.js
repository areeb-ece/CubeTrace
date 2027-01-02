// The strip's measurements: how wide a frame is, what fits in it, and where everything
// goes along it. Pure. When space runs out, brackets go first, then the drawings; the
// letters never do.

/**
 * n moves in chunks [{ start, end }], in an app box of width × height pixels.
 * → { w (a frame), x[0..n] (each frame's left), W, H, lab (chunk names), mv (letters),
 *     pic (drawings), tie (brackets), tiny (letters only) }
 */
export function filmLayout(n, chunks, width, height) {
  const phone = width < 700, low = phone && height < 700, tiny = height < (phone ? 600 : 621), mid = !phone && height < 800;
  const w = phone ? (low ? 84 : 96) : Math.max(112, Math.min(132, (width - 100) / (n + 1.3)));
  const gap = 14, pad = phone ? 10 : 18;
  const f = { w, tiny, lab: tiny ? 0 : phone ? 28 : 30, mv: tiny ? 40 : phone ? 34 : 38, pic: tiny ? 0 : phone ? (low ? 66 : 92) : mid ? 78 : 100, tie: tiny || low ? 0 : phone || mid ? 20 : 26, x: [pad] };
  for (let i = 1; i <= n; i++) f.x[i] = f.x[i - 1] + w + (chunks.some((c) => c.start === i - 1) ? gap : 0);
  f.W = f.x[n] + w + pad;
  f.H = f.lab + f.mv + f.pic + f.tie + 10;
  return f;
}

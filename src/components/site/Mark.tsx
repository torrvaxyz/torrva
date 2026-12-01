/*
 * Torrva mark: public/brand/mark.webp, the owner's lime mark (built by referensi/tools/apply-owner-assets.mjs
 * from TORRVA.png, padded to a square), shown in its own colour on the dark surfaces. Bump the ?v= below when the file changes. Plain <img>, not next/image, so
 * small sizes never render blank.
 */
const MARK_SRC = "/brand/mark.webp?v=fdead336";

export function MarkGlyph({ size = 24 }: { size?: number }) {
  return <img src={MARK_SRC} alt="" width={size} height={size} style={{ width: size, height: size }} data-testid="brand-mark" aria-hidden="true" />;
}

export function Wordmark({ size = 19 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size }}>
      <MarkGlyph size={Math.round(size * 1.25)} />
      <span>Torrva</span>
    </span>
  );
}

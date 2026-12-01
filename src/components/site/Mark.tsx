/*
 * Torrva mark: public/brand/mark.webp (placeholder ticket-stub mark from referensi/tools/make-assets.mjs until the owner's files
 * arrive; apply-owner-assets.mjs then replaces it). Bump the ?v= below when the file changes. Plain <img>, not next/image, so
 * small sizes never render blank.
 */
const MARK_SRC = "/brand/mark.webp?v=5a7d8b7c";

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

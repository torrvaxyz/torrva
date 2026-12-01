/* Circuit frame (the reference's thin box with dots at the corners and mid-edges, lime glints running along the top). */
export function Frame({ children, className = "", mid = true, glint = true, testid }: { children: React.ReactNode; className?: string; mid?: boolean; glint?: boolean; testid?: string }) {
  return (
    <div className={`frame ${className}`} data-frame data-testid={testid}>
      <span className="fd tl" aria-hidden="true" />
      <span className="fd tr" aria-hidden="true" />
      <span className="fd bl" aria-hidden="true" />
      <span className="fd br" aria-hidden="true" />
      {mid ? <span className="fd tm" aria-hidden="true" /> : null}
      {mid ? <span className="fd bm" aria-hidden="true" /> : null}
      {glint ? (
        <span className="gl-track" aria-hidden="true">
          <span className="glint" />
          <span className="glint b" style={{ ["--gd" as string]: "2.2s" }} />
        </span>
      ) : null}
      {children}
    </div>
  );
}

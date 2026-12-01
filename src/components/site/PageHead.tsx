/* Inner-page head: the reference's top arc, a tag pill with a glow, a centred title and lead. */
export function PageHead({ tag, title, lead, children }: { tag: string; title: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden pb-10 pt-16 sm:pt-20">
      <div className="arc-top m-arc" aria-hidden="true" />
      <div className="tiles" aria-hidden="true" />
      <div className="wrap relative text-center">
        <span className="tag m-tag">{tag}</span>
        <h1 className="h2 mx-auto mt-6 max-w-3xl m-fade" style={{ ["--d" as string]: "0.3s" }}>
          {title}
        </h1>
        {lead ? (
          <p className="lead mx-auto mt-4 max-w-2xl m-fade" style={{ ["--d" as string]: "0.45s" }}>
            {lead}
          </p>
        ) : null}
        {children}
      </div>
    </section>
  );
}

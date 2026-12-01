import { CHAIN } from "@/config/brand";
import { PageHead } from "@/components/site/PageHead";
import { LogBoard } from "@/components/log/LogBoard";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/log",
  title: "Ticket log · Torrva",
  description: `Quote tickets stamped on ${CHAIN.name} by TorrvaTicketLog: the quote the contract computed itself, the Chainlink round, and the swap each author attached later.`,
});

export default function LogPage() {
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Ticket log", path: "/log" }])} />
      <PageHead
        tag="TorrvaTicketLog"
        title={
          <>
            Quoted vs <span className="grad">received.</span>
          </>
        }
        lead="A stamp asks the contract to quote the pool itself in the same transaction, so nobody can type a flattering quote. Later the author can attach the swap they made and the amount received; this page checks that amount against the swap's receipt."
      />
      <section className="wrap">
        <LogBoard />
      </section>
    </>
  );
}

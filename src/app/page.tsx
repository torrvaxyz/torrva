import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { TokenLogo } from "@/components/site/TokenLogo";
import { MARKETS } from "@/config/markets.generated";
import { Frame } from "@/components/site/Frame";
import { HeroTicket } from "@/components/home/HeroTicket";
import { LatestLog } from "@/components/home/LatestLog";
import { LiveStats } from "@/components/home/LiveStats";
import { Pipeline } from "@/components/home/Pipeline";
import { BoltIcon, ClockIcon, ReceiptIcon, ShieldIcon } from "@/components/site/Icons";
import { JsonLd } from "@/components/JsonLd";
import { FAQ } from "@/lib/faq";
import { appLd, faqLd } from "@/lib/seo";

const HEAD = ["Compare", "stock-token", "swap", "quotes", "with", "the", "market", "price"];

function Cog() {
  return (
    <svg className="cog" width="34" height="34" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.5l1.6 2.1 2.6-.7.5 2.6 2.5 1-.9 2.5 1.7 2 -1.7 2 .9 2.5-2.5 1-.5 2.6-2.6-.7L12 21.5l-1.6-2.1-2.6.7-.5-2.6-2.5-1 .9-2.5L4 12l1.7-2-.9-2.5 2.5-1 .5-2.6 2.6.7z" />
    </svg>
  );
}

const FEATURES = [
  { icon: ReceiptIcon, title: "Your exact size", text: "The pool is quoted for the amount you type and for $100, $1k and $10k at the same block." },
  { icon: ClockIcon, title: "A reference with a time", text: "The Chainlink round, its age, and whether it is a live round or the last close." },
  { icon: BoltIcon, title: "Network fee in USD", text: "Measured swap gas plus the router and L1 part, times gas price, times ETH / USD." },
  { icon: ShieldIcon, title: "Checked twice", text: "The lens computes the prices on chain; your browser recomputes them and says if one unit differs." },
];

export default function Home() {
  return (
    <>
      <JsonLd data={[appLd, faqLd(FAQ)]} />
      {/* ---------- hero ---------- */}
      <section className="relative overflow-hidden pt-14 sm:pt-20" data-testid="hero">
        <div className="tiles" aria-hidden="true" />
        <div className="tile-lit hidden md:grid" style={{ left: "8%", top: 200, ["--tw" as string]: "8s" }} aria-hidden="true">
          <Cog />
        </div>
        <div className="tile-lit hidden md:grid" style={{ right: "9%", top: 70, ["--tw" as string]: "6s", ["--td" as string]: "1.5s" }} aria-hidden="true">
          <Cog />
        </div>
        <div className="tile-lit hidden lg:grid" style={{ right: "4%", top: 260, ["--td" as string]: "3s" }} aria-hidden="true" />
        <div className="tile-lit hidden lg:grid" style={{ left: "3%", top: 60, ["--td" as string]: "2s" }} aria-hidden="true" />
        <div className="arc m-arc" aria-hidden="true" />
        <svg className="pointer-events-none absolute left-0 top-[118px] hidden h-10 w-[38%] md:block" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
          <path className="m-line" style={{ ["--len" as string]: "460" }} d="M0 39 H330 V6 H400" fill="none" stroke="rgba(203,255,0,.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="wrap relative text-center">
          <span className="tag m-tag">Quote tickets · {CHAIN.name}</span>
          <h1 className="h1 mx-auto mt-7 max-w-[980px]">
            {HEAD.map((w, i) => (
              <span key={w + i} className="m-word" style={{ ["--i" as string]: String(i) }}>
                {w}&nbsp;
              </span>
            ))}
            <span className="m-word grad" style={{ ["--i" as string]: String(HEAD.length) }}>
              for your trade size.
            </span>
          </h1>
          <p className="lead mx-auto mt-6 max-w-2xl m-fade" style={{ ["--d" as string]: "0.9s" }}>
            {BRAND.tagline} Type an amount and get one ticket: tokens received, network fee, the price you really pay per token, and the gap to the market
            reference, with the time of that reference.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3 m-fade" style={{ ["--d" as string]: "1.05s" }}>
            <Link href="/ticket" className="btn btn-lime" data-testid="hero-cta">
              Print a ticket
            </Link>
            <Link href="/ticket?sim=1" className="btn btn-pale">
              See the order example
            </Link>
          </div>
        </div>
        <div className="wrap relative mt-16 sm:mt-20">
          <div className="m-tilt mx-auto max-w-[980px] rounded-[26px] border border-[rgba(203,255,0,.18)] bg-[#121516]/90 p-3 shadow-[0_-12px_60px_-20px_rgba(203,255,0,.35)] sm:p-6">
            <HeroTicket />
          </div>
        </div>
      </section>

      {/* ---------- the gap ---------- */}
      <section className="wrap mt-28">
        <Frame className="px-6 pb-0 pt-14 sm:px-12">
          <div className="text-center" data-reveal>
            <span className="tag">The gap</span>
            <h2 className="h2 mx-auto mt-6 max-w-3xl">The price on the screen is not the price you pay.</h2>
            <p className="lead mx-auto mt-4 max-w-2xl">
              A price board compares one number with the market. A swap pays the pool fee, moves the price as it fills and adds a network fee. A 2% discount on screen
              can be gone at $1,000.
            </p>
          </div>
          <div className="cols-4 -mx-6 mt-12 border-t border-[var(--line)] sm:-mx-12" data-rows>
            {FEATURES.map((f) => (
              <div key={f.title} className="p-6 sm:p-7" data-ping>
                <span className="icon-ring">
                  <f.icon size={16} />
                </span>
                <h3 className="h3 mt-5">{f.title}</h3>
                <p className="muted m-0 mt-2 text-[14px]">{f.text}</p>
              </div>
            ))}
          </div>
        </Frame>
      </section>

      {/* ---------- how a ticket is made ---------- */}
      <section className="wrap mt-28">
        <div className="text-center" data-reveal>
          <span className="tag">One block, one eth_call</span>
          <h2 className="h2 mx-auto mt-6 max-w-3xl">How a ticket is made</h2>
          <p className="lead mx-auto mt-4 max-w-2xl">Everything on a ticket is read at the same block, so the reference, the pool and the fee belong together.</p>
        </div>
        <Frame className="mt-12 grid items-center gap-8 px-6 py-10 sm:px-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="relative" data-reveal>
            <ol className="m-0 grid gap-4 p-0 text-[15px] text-[#c7cdcc]">
              <li className="list-none">
                <span className="lime num">01</span> Read the Chainlink round for the stock: price, round id, time.
              </li>
              <li className="list-none">
                <span className="lime num">02</span> Quote every Uniswap v3 stock/USDG pool for your size and the ladder.
              </li>
              <li className="list-none">
                <span className="lime num">03</span> Price the network fee from the measured gas, the L1 part and ETH / USD.
              </li>
              <li className="list-none">
                <span className="lime num">04</span> TorrvaQuoteLens returns it all in one eth_call; your browser checks the math.
              </li>
            </ol>
            <p className="faint m-0 mt-5 text-[13px]">
              {MARKETS.length} stock tokens qualify today. <Link className="link" href="/method">Read the method</Link>
            </p>
            <ul className="m-0 mt-3 flex flex-wrap gap-1.5 p-0" aria-label="Stock tokens with a quote ticket" data-testid="home-token-logos">
              {MARKETS.map((m) => (
                <li key={m.id} className="list-none">
                  <Link href={`/ticket?t=${m.id}&usd=1000`} title={`${m.id} · ${m.label}`} aria-label={`${m.id} ticket`} className="block rounded-full transition-transform hover:-translate-y-0.5">
                    <TokenLogo symbol={m.id} size={28} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <Pipeline />
        </Frame>
      </section>

      {/* ---------- live stats ---------- */}
      <section className="wrap mt-24">
        <LiveStats />
      </section>

      {/* ---------- CTA ---------- */}
      <section className="wrap mt-24">
        <div className="relative overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--panel)] px-6 pb-14 pt-16 text-center sm:px-12" data-reveal>
          <span className="absolute left-[30%] top-0 h-14 w-px bg-gradient-to-b from-[var(--lime)] to-transparent" aria-hidden="true" />
          <span className="absolute right-[30%] top-0 h-14 w-px bg-gradient-to-b from-[var(--lime)] to-transparent" aria-hidden="true" />
          <div className="tile-lit hidden md:grid" style={{ left: "10%", bottom: 40 }} aria-hidden="true">
            <Cog />
          </div>
          <div className="tile-lit hidden md:grid" style={{ right: "10%", bottom: 40, ["--td" as string]: "2s" }} aria-hidden="true" />
          <h2 className="h2 relative mx-auto max-w-2xl">Know the price per token before you swap, not after.</h2>
          <p className="lead relative mx-auto mt-4 max-w-xl">One ticket for one token and one amount. No wallet, no sign-up, no token needed.</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/ticket" className="btn btn-lime">
              Print a ticket
            </Link>
            <Link href="/markets" className="btn btn-pale">
              Open the markets board
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- ticket log + FAQ ---------- */}
      <section className="wrap mt-24">
        <Frame className="grid lg:grid-cols-2" mid={false}>
          <div className="border-b border-[var(--line)] p-8 sm:p-12 lg:border-b-0 lg:border-r" data-reveal>
            <h2 className="h2 text-[34px]">Quoted vs received, on record.</h2>
            <p className="lead mt-4">
              Stamp a ticket on TorrvaTicketLog: the contract quotes the pool itself, so the quote cannot be typed in. After your swap, attach its transaction and the
              amount you received.
            </p>
          </div>
          <div className="p-8 sm:p-12" data-reveal style={{ ["--delay" as string]: "0.1s" }}>
            <span className="text-[17px] text-[#c7cdcc]">Latest stamped tickets</span>
            <div className="mt-4">
              <LatestLog />
            </div>
          </div>
        </Frame>
        <div className="mx-auto mt-24 max-w-3xl">
          <h2 className="h2 text-center" data-reveal>
            Before you trust a ticket
          </h2>
          <div className="mt-8">
            {FAQ.map((f) => (
              <details key={f.q} className="faq">
                <summary>
                  {f.q}
                  <span className="pl" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="a m-0">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

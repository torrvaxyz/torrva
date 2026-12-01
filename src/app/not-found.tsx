import Link from "next/link";
import { Frame } from "@/components/site/Frame";

export default function NotFound() {
  return (
    <section className="wrap py-24">
      <Frame className="rounded-none px-6 py-20 text-center">
        <span className="tag">404</span>
        <h1 className="h2 mt-6">No ticket at this address.</h1>
        <p className="lead mx-auto mt-4 max-w-md">The page you asked for does not exist. A quote ticket does.</p>
        <Link href="/ticket" className="btn btn-mint mt-8">
          Print a ticket
        </Link>
      </Frame>
    </section>
  );
}

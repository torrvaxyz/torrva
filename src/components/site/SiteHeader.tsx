"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV } from "@/config/nav";
import { Wordmark } from "@/components/site/Mark";
import { CloseIcon, MenuIcon } from "@/components/site/Icons";
import { NavWallet } from "@/components/wallet/WalletButton";

/* Floating capsule navigation (reference: centred pill nav with the lime "launch" pill). */
export function SiteHeader() {
  const path = usePathname();
  // The menu closes on navigation: it remembers the path it was opened on.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const setOpen = (f: (v: boolean) => boolean) => setOpenAt(f(open) ? path : null);
  return (
    <header className="nav-shell m-nav" data-testid="site-header">
      <nav className="nav" aria-label="Main">
        <Link href="/" aria-label="Torrva home" className="shrink-0">
          <Wordmark size={18} />
        </Link>
        <div className="links">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </div>
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <NavWallet label="Connect" />
          <Link href="/ticket" className="btn btn-lime btn-sm hidden sm:inline-flex" data-testid="nav-open-ticket">
            Print a ticket
          </Link>
        </div>
        <button type="button" className="menu-btn" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
        </button>
      </nav>
      {open ? (
        <div className="mobile-menu" data-testid="mobile-menu">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}>
              {n.label}
            </Link>
          ))}
          <Link href="/ticket" className="btn btn-lime btn-sm mt-2">
            Print a ticket
          </Link>
        </div>
      ) : null}
    </header>
  );
}

/* Main navigation. /deploy is an owner tool on localhost only and is never listed. */
export const NAV = [
  { href: "/ticket", label: "Ticket" },
  { href: "/markets", label: "Markets" },
  { href: "/log", label: "Ticket log" },
  { href: "/method", label: "Method" },
  { href: "/token", label: "Token" },
] as const;

/** Every public page, for the sitemap. */
export const PAGES = ["/", "/ticket", "/markets", "/log", "/method", "/token", "/api-docs"] as const;

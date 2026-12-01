"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * Scroll motion for the whole site (referensi/recon-ui/MOTION.txt). Loops (arc glow, tiles, glints, runners) are CSS keyframes
 * in globals.css; this adds what needs the viewport:
 *   [data-reveal] blur-rises once in view; [data-rows] children rise in sequence; [data-frame] corner dots pop and hairlines
 *   fade in; [data-blocks] isometric blocks drop one by one; [data-print] ticket rows type in and the stamp lands; [data-ping]
 *   icon rings ping once.
 * Everything is visible by default: hidden start states apply only under html.motion, which MOTION_BOOT sets before paint (and
 * removes if this never runs). With prefers-reduced-motion nothing moves. A hidden tab, or 1.5 s without an observer answer,
 * shows everything.
 */

const SEL = "[data-reveal],[data-rows],[data-frame],[data-blocks],[data-print],[data-ping]";

function index(el: HTMLElement) {
  if (el.hasAttribute("data-rows")) [...el.children].forEach((c, i) => (c as HTMLElement).style.setProperty("--i", String(i)));
  el.querySelectorAll<HTMLElement>(".blk").forEach((c, i) => c.style.setProperty("--i", String(i)));
  const rows = el.querySelectorAll<HTMLElement>(".pr");
  rows.forEach((c, i) => c.style.setProperty("--i", String(i)));
  if (el.hasAttribute("data-print")) el.style.setProperty("--n", String(rows.length));
}

export function Motion() {
  const path = usePathname();

  useEffect(() => {
    (window as unknown as { __tvMotion?: boolean }).__tvMotion = true;
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.remove("motion");
      return;
    }
    root.classList.add("motion");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          e.target.classList.add("in");
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
    );
    const seen = new WeakSet<Element>();
    const observe = (scope: ParentNode, added = false) => {
      const list = [...scope.querySelectorAll<HTMLElement>(SEL)];
      if (scope instanceof HTMLElement && scope.matches(SEL)) list.unshift(scope);
      for (const el of list) {
        if (seen.has(el)) continue;
        seen.add(el);
        index(el);
        // A ticket printed later (a new quote, the hero switching tickets) prints at once, even outside the view.
        if (added && el.hasAttribute("data-print")) el.classList.add("in");
        else io.observe(el);
      }
    };
    observe(document);
    const mo = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach((n) => n instanceof HTMLElement && observe(n, true));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    const showAll = () => document.querySelectorAll<HTMLElement>(SEL).forEach((el) => el.classList.add("in"));
    const onHide = () => document.visibilityState === "hidden" && showAll();
    document.addEventListener("visibilitychange", onHide);
    onHide();
    // Safety net: anything in the first screen that the observer has not answered for within 1.5 s is shown.
    const t = window.setTimeout(() => {
      document.querySelectorAll<HTMLElement>(SEL).forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in");
      });
    }, 1500);
    return () => {
      io.disconnect();
      mo.disconnect();
      window.clearTimeout(t);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [path]);

  return null;
}

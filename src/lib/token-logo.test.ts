import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { MARKETS } from "../config/markets.generated";
import { TOKEN_LOGOS, TOKEN_LOGOS_MISSING } from "../config/token-logos.generated";
import { tokenLogoSrc } from "./token-logo";

const pub = path.join(process.cwd(), "public");

test("every stock token on the site and both quote tokens have a committed logo tile", () => {
  for (const sym of [...MARKETS.map((m) => m.id), "USDG", "ETH"]) {
    const e = TOKEN_LOGOS[sym];
    assert.ok(e, `${sym} has no logo`);
    assert.equal(e.file, `/tokens/${sym.toLowerCase()}.webp`);
    const buf = readFileSync(path.join(pub, e.file));
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${sym} is not a webp file`);
  }
  assert.deepEqual(TOKEN_LOGOS_MISSING, []);
});

test("logo URLs are local, versioned, and fall back to the neutral glyph", () => {
  assert.match(tokenLogoSrc("NVDA") ?? "", /^\/tokens\/nvda\.webp\?v=[0-9a-f]{8}$/);
  assert.equal(tokenLogoSrc("nvda"), tokenLogoSrc("NVDA"));
  assert.equal(tokenLogoSrc("WETH"), tokenLogoSrc("ETH"));
  assert.equal(tokenLogoSrc("NOPE"), null);
  assert.equal(tokenLogoSrc(""), null);
  assert.equal(tokenLogoSrc(null), null);
  for (const e of Object.values(TOKEN_LOGOS)) assert.ok(existsSync(path.join(pub, e.file)));
});

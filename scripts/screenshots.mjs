// Phone-width screenshots of every screen, for layout QA.
// Usage: start the app (e.g. `DEV_SKIP_AUTH=1 npm run dev`), then
//   BASE_URL=http://localhost:3000 npm run screenshots
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const OUT_DIR = process.env.OUT_DIR ?? "screenshots";
const PAGES = [
  "/login", "/", "/team", "/league", "/league/u3", "/rules", "/admin",
  "/admin/players", "/admin/players/import", "/admin/rules", "/admin/gameweeks", "/results", "/admin/users",
  "/demo", "/demo/team", "/demo/league", "/demo/league/priya", "/demo/rules",
];
// The public demo is embedded in iframes, so it must also work at 280px wide.
const NARROW_PAGES = ["/demo", "/demo/team", "/demo/league", "/demo/league/you?gw=2", "/demo/rules"];

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const context = await browser.newContext({
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const narrow = await browser.newContext({ viewport: { width: 280, height: 600 }, deviceScaleFactor: 2 });

let problems = 0;
const shots = [
  ...PAGES.map((path) => ({ path, page: context, suffix: "" })),
  ...NARROW_PAGES.map((path) => ({ path, page: narrow, suffix: "-280" })),
];
for (const { path, page: ctx, suffix } of shots) {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(BASE_URL + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) {
    problems++;
    console.warn(`⚠ ${path}: ${overflow}px horizontal overflow`);
  }
  const name = path === "/" ? "home" : path.slice(1).replace(/[/?=]/g, "-");
  const file = `${OUT_DIR}/${name}${suffix}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log(`✓ ${path} → ${file}`);
}

await browser.close();
process.exit(problems ? 1 : 0);

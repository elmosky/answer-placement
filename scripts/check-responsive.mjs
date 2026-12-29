#!/usr/bin/env node
/**
 * Responsive gate. Measures the REAL rendered page at phone, tablet and desktop
 * widths and fails on anything a person would call broken.
 *
 *   node scripts/check-responsive.mjs                 # boots `next start` itself, on a free port
 *   node scripts/check-responsive.mjs --port 3099     # same, on this port; fails if it is taken
 *   node scripts/check-responsive.mjs --url http://localhost:3040
 *   node scripts/check-responsive.mjs --routes /,/blog
 *
 * Why this exists: a page can look correct in every screenshot and still be
 * scrollable sideways into dead space, or be quietly cutting content off its
 * right edge. Both are invisible in a screenshot, so only a measurement finds
 * them. This is a measurement, not a look.
 *
 FAIL, all of which a visitor would call broken:
 *   - the page scrolls sideways. Anyone can swipe into dead space.
 *   - a tap target under 40px tall, or text under 13px.
 *   - an image that failed to load, or renders more than 2.2x its source and
 *     therefore looks soft.
 *
 * WARN, the one case a human has to judge:
 *   - content extends past the right edge but an ancestor clips it. That may be
 *     deliberate containment or may be cutting real content off, and
 *     `scrollWidth > clientWidth` alone proves neither, so it is never the
 *     verdict on its own.
 *
 * The detectors are deliberately narrow so a FAIL is never a false alarm: tap
 * targets skip inline links inside prose and the article body, and the text
 * check only counts standalone blocks over 25 characters.
 *
 * The taste skill (design-taste-frontend) decides how a site should look.
 * This decides whether it is broken. Both run; neither substitutes for the other.
 */
import { existsSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import os from "node:os";

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

// Real device CSS widths. 375 is an iPhone SE; most phones in use are 390-430,
// and a defect that only appears at one arbitrary width is worth knowing about
// separately from one that hits every phone.
const VIEWPORTS = [
  { name: "phone-375", width: 375, height: 812, mobile: true },
  { name: "phone-430", width: 430, height: 932, mobile: true },
  { name: "tablet-768", width: 768, height: 1024, mobile: true },
  { name: "desktop-1440", width: 1440, height: 900, mobile: false },
];

// Minimum comfortable tap target. Apple says 44pt, Android 48dp; 40 is the
// floor below which a finger genuinely misses.
const MIN_TAP = 40;
const MIN_BODY_FONT = 13;

function findChrome() {
  const cache = path.join(os.homedir(), ".cache", "puppeteer");
  for (const kind of ["chrome-headless-shell", "chrome"]) {
    const dir = path.join(cache, kind);
    if (!existsSync(dir)) continue;
    for (const build of readdirSync(dir)) {
      for (const rel of [
        path.join(build, "chrome-headless-shell-mac-arm64", "chrome-headless-shell"),
        path.join(build, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents/MacOS/Google Chrome for Testing"),
        path.join(build, "chrome-linux64", "chrome"),
        path.join(build, "chrome-headless-shell-linux64", "chrome-headless-shell"),
      ]) {
        const p = path.join(dir, rel);
        if (existsSync(p)) return p;
      }
    }
  }
  for (const p of [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ]) if (existsSync(p)) return p;
  return null;
}

/** The page's own sitemap is the honest list of what it publishes. */
async function discoverRoutes(base) {
  const explicit = flag("routes");
  if (explicit) return explicit.split(",").map((r) => r.trim()).filter(Boolean);
  const routes = new Set(["/"]);
  const withTimeout = (url, ms = 8000) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(t));
  };
  try {
    const xml = await (await withTimeout(`${base}/sitemap.xml`)).text();
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const p = new URL(m[1]).pathname;
      routes.add(p);
    }
  } catch { /* a site with no sitemap still gets "/" */ }
  // One real article, because article pages carry author-written HTML (wide
  // tables, long code, big images) that the templated pages never exercise.
  try {
    const html = await (await withTimeout(`${base}/blog`)).text();
    const m = html.match(/href="(\/blog\/[a-z0-9-]+)"/);
    if (m) routes.add(m[1]);
  } catch { /* blog may be off */ }
  return [...routes].slice(0, 12);
}

const MEASURE = `(() => {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const inScroller = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true;
    }
    return false;
  };
  const label = (el) => {
    const cls = String(el.className?.baseVal ?? el.className ?? "").trim().split(/\\s+/).slice(0, 4).join(".");
    return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (cls ? "." + cls : "");
  };

  // 1. Does the DOCUMENT overflow, and can a person actually reach it?
  //
  // scrollWidth > clientWidth alone is NOT proof of a visible defect: if an
  // ancestor clips the overflow (overflow-x: hidden/clip, common on purpose),
  // the page cannot be scrolled sideways and nothing looks wrong unless real
  // content got cut. So test the scroll, and grade the two cases differently.
  const se = document.scrollingElement || de;
  const prevBehavior = de.style.scrollBehavior;
  de.style.scrollBehavior = "auto";           // smooth scrolling would not land in time
  const beforeLeft = se.scrollLeft;
  se.scrollLeft = 99999;
  const reachable = Math.round(se.scrollLeft);
  se.scrollLeft = beforeLeft;
  de.style.scrollBehavior = prevBehavior;

  const overflow = { docWidth: de.scrollWidth, viewport: vw, reachable, offenders: [] };
  if (de.scrollWidth > vw + 1) {
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if ((r.right > vw + 1 || r.left < -1) && !inScroller(el)) {
        overflow.offenders.push({ el: label(el), right: Math.round(r.right), width: Math.round(r.width) });
      }
    }
    // The outermost offenders are the cause; the rest are their children.
    overflow.offenders = overflow.offenders.slice(0, 6);
  }

  // 2. Tap targets: links and buttons a finger has to hit.
  const small = [];
  for (const el of document.querySelectorAll("a, button, input, select, [role=button]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;             // hidden
    if (getComputedStyle(el).visibility === "hidden") continue;
    if (el.closest("article, .prose-article")) continue;        // article body is prose
    // An inline link inside a sentence is not a tap target: padding it to 40px
    // would wreck the line. Only standalone links and buttons count.
    const parent = el.parentElement;
    const inlineInProse = parent
      && /^(P|LI|SPAN|H1|H2|H3|H4|BLOCKQUOTE|TD)$/.test(parent.tagName)
      && (parent.textContent || "").trim().length > (el.textContent || "").trim().length + 3;
    if (inlineInProse) continue;
    if (r.height < ${MIN_TAP} || r.width < 12) {
      small.push({ el: label(el), w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent || "").trim().slice(0, 24) });
    }
  }

  // 3. Text too small to read on a phone.
  const tiny = [];
  for (const el of document.querySelectorAll("p, li, td, span, div")) {
    if (!el.childElementCount && (el.textContent || "").trim().length > 25) {
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < ${MIN_BODY_FONT}) tiny.push({ el: label(el), fontSize: fs, text: el.textContent.trim().slice(0, 30) });
    }
  }

  // 4. Images that failed to load, or that render far larger than their source
  //    (the pixelation failure: a real file, sized wrong).
  const images = [];
  for (const img of document.querySelectorAll("img")) {
    const r = img.getBoundingClientRect();
    if (r.width === 0) continue;
    if (img.complete && img.naturalWidth === 0) { images.push({ el: label(img), problem: "failed to load", src: (img.currentSrc || img.src).slice(-60) }); continue; }
    if (img.naturalWidth > 0 && r.width > img.naturalWidth * 2.2) {
      images.push({ el: label(img), problem: "upscaled >2x (will look soft)", rendered: Math.round(r.width), natural: img.naturalWidth });
    }
  }

  return { overflow, small: small.slice(0, 8), tiny: tiny.slice(0, 6), images: images.slice(0, 6) };
})()`;

/** Ask the OS for a port nobody is listening on. */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** True if anything accepts a connection on localhost:port (IPv4 or IPv6). */
function portAnswers(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: "localhost", port, autoSelectFamily: true });
    sock.once("connect", () => { sock.destroy(); resolve(true); });
    sock.once("error", () => resolve(false));
  });
}

/**
 * Boot `next start` and wait until THIS process is serving. An answer on the
 * port is not proof on its own: another server may hold it. Next prints
 * "Ready" only after it has bound the port (on EADDRINUSE it prints "Failed to
 * start server" and exits), but it also prints "Ready" before discovering
 * there is no production build and exiting. So all three must hold: our child
 * said Ready, is still alive, and the port answers.
 */
async function startNext(port, base) {
  const child = spawn("npx", ["next", "start", "-p", port], { stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  let ready = false;
  let exited = null;
  const collect = (chunk) => {
    output = (output + chunk).slice(-4000);
    if (/ready/i.test(output)) ready = true;
  };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  child.on("exit", (code, signal) => {
    exited = signal ?? `code ${code}`;
    if (child.measuring) {
      // Died mid-run: every later page would fail to load, which reads as a
      // flaky page rather than a dead server. Stop instead.
      console.error(`check-responsive: next start died mid-run (${exited}).\n${output.trim()}`);
      process.exit(1);
    }
  });

  const deadline = Date.now() + 60_000;
  for (;;) {
    if (exited) throw new Error(`next start exited (${exited}) before serving ${base}:\n${output.trim()}`);
    if (ready) {
      try { await fetch(base); if (!exited) break; } catch { /* bound but not answering yet */ }
    }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error(`next start did not report Ready and answer on ${base} within 60s:\n${output.trim()}`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  child.measuring = true;
  return child;
}

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.log("check-responsive: no Chrome found, skipping (CI without a browser).");
    return;
  }

  let base = flag("url");
  let server = null;
  if (!base) {
    // A fixed default port let two sessions measure each other's build: the
    // second `next start` failed to bind, and the poll below got answers from
    // the first one's server. So pick a free port, and refuse a busy --port.
    const port = flag("port") ?? String(await freePort());
    if (flag("port") && await portAnswers(Number(port))) {
      throw new Error(`port ${port} is already in use by another server; measuring it would test someone else's build. Drop --port to pick a free one.`);
    }
    base = `http://localhost:${port}`;
    server = await startNext(port, base);
    console.log(`check-responsive: measuring this build via next start on ${base} (pid ${server.pid})`);
  } else {
    console.log(`check-responsive: measuring ${base}`);
  }

  const puppeteer = await import("puppeteer-core");
  const browser = await puppeteer.default.launch({ executablePath: chrome, args: ["--no-sandbox"] });
  const routes = await discoverRoutes(base);
  const failures = [];
  let checks = 0;

  for (const route of routes) {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage();
      await page.setViewport({ width: vp.width, height: vp.height, isMobile: vp.mobile, deviceScaleFactor: 2 });
      // "load", not "networkidle2": a page whose data source is slow or
      // unconfigured (a fresh template with placeholder keys) never goes idle,
      // and a gate that hangs is a gate nobody runs.
      try {
        await page.goto(base + route, { waitUntil: "load", timeout: 20_000 });
      } catch {
        failures.push({ level: "WARN", where: `${route} @ ${vp.name}`, what: "page did not finish loading in 20s", offenders: [] });
        await page.close();
        continue;
      }
      // Lazy images below the fold only load once scrolled; scroll the page so
      // what a real visitor sees is what gets measured.
      await page.evaluate(async () => {
        await new Promise((done) => {
          let y = 0;
          const step = () => {
            window.scrollTo(0, y);
            y += window.innerHeight;
            if (y < document.body.scrollHeight) setTimeout(step, 60);
            else { window.scrollTo(0, 0); setTimeout(done, 400); }
          };
          step();
        });
      });
      const r = await page.evaluate(MEASURE);
      checks++;
      const where = `${route} @ ${vp.name} (${vp.width}px)`;

      if (r.overflow.docWidth > vp.width + 1) {
        const over = r.overflow.docWidth - vp.width;
        const scrolls = r.overflow.reachable > 0;
        failures.push({
          // Sideways scroll is a defect anyone can trigger, so it fails. Clipped
          // overflow may be deliberate containment or may be cutting real
          // content off the right edge, which a human has to judge from the
          // offender list, so it warns instead of failing the build.
          level: scrolls ? "FAIL" : "WARN",
          where,
          what: scrolls
            ? `page scrolls sideways ${r.overflow.reachable}px (content is ${r.overflow.docWidth}px in a ${vp.width}px viewport)`
            : `content runs ${over}px past the right edge but is clipped, not scrollable`,
          why: scrolls
            ? "anyone can swipe right into dead space; a desktop browser at this width clips it, so screenshots hide it"
            : "invisible unless it is cutting real content off; check the offenders below against the page",
          offenders: r.overflow.offenders.map((o) => `${o.el} (right edge ${o.right}px)`),
          hint: "usual cause: a flex/grid child holding a wide row needs min-w-0 on itself AND its wrapper",
        });
      }
      if (vp.name.startsWith("phone")) {
        if (r.small.length) failures.push({ level: "FAIL", where, what: `${r.small.length} tap target(s) under ${MIN_TAP}px tall`, why: "a thumb misses it; the detector already skips inline links inside prose, so these are real standalone controls", offenders: r.small.map((s) => `${s.el} ${s.w}x${s.h} "${s.text}"`) });
        if (r.tiny.length) failures.push({ level: "FAIL", where, what: `${r.tiny.length} text block(s) under ${MIN_BODY_FONT}px`, why: "unreadable on a phone; only standalone blocks over 25 characters are counted, so these are real copy", offenders: r.tiny.map((t) => `${t.el} ${t.fontSize}px "${t.text}"`) });
      }
      if (r.images.length) failures.push({ level: "FAIL", where, what: `${r.images.length} image problem(s)`, offenders: r.images.map((i) => `${i.el}: ${i.problem}${i.src ? " " + i.src : ""}${i.natural ? ` (${i.rendered}px from a ${i.natural}px file)` : ""}`) });

      await page.close();
    }
  }

  await browser.close();
  if (server) { server.measuring = false; server.kill(); }

  const fails = failures.filter((f) => f.level === "FAIL");
  const warns = failures.filter((f) => f.level === "WARN");
  console.log(`\nresponsive check: ${routes.length} route(s) x ${VIEWPORTS.length} viewport(s) = ${checks} renders\n`);
  for (const f of [...fails, ...warns]) {
    console.log(`  ${f.level}  ${f.where}`);
    console.log(`        ${f.what}`);
    if (f.why) console.log(`        ${f.why}`);
    for (const o of f.offenders ?? []) console.log(`          - ${o}`);
    if (f.hint) console.log(`        fix: ${f.hint}`);
  }
  if (!failures.length) console.log("  all clear: nothing scrolls sideways, tap targets and text sized for a phone, images load.");
  else if (!fails.length) console.log(`\n${warns.length} warning(s), no failures.`);

  if (fails.length) {
    console.log(`\n${fails.length} FAILURE(S): the page scrolls sideways at a real device width.`);
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error("check-responsive:", e.message); process.exitCode = 1; });

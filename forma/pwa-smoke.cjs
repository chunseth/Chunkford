// Exercise a real scoped installation from a temporary loopback origin.
const { chromium } = require("playwright-core");
const { createServer } = require("node:http");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const types = {
  html: "text/html",
  js: "text/javascript",
  webmanifest: "application/manifest+json",
  png: "image/png",
};
const assets = new Set([
  "Forma.html",
  "index.html",
  "sw.js",
  "manifest.webmanifest",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
]);
const server = createServer((req, res) => {
  const file =
    new URL(req.url, "http://localhost").pathname.replace(/^\/forma\//, "") ||
    "index.html";
  if (!assets.has(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "Content-Type": types[file.split(".").pop()] });
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/forma/";
  let browser;
  try {
    const binary = (await import("@sparticuz/chromium")).default;
    browser = await chromium.launch({
      executablePath: process.env.CHROME || (await binary.executablePath()),
      args: process.env.CHROME ? [] : binary.args,
    });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    const p = await context.newPage();
    p.setDefaultTimeout(8000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 400));
    });
    await p.goto(base);
    await p.waitForFunction(
      () =>
        navigator.serviceWorker.controller &&
        document.querySelector("#offline").textContent.includes("Ready"),
    );
    const manifest = await p.evaluate(() =>
      fetch(document.querySelector("link[rel=manifest]").href).then((r) =>
        r.json(),
      ),
    );
    assert.equal(manifest.display, "standalone");
    assert.equal(new URL(manifest.start_url, base).href, base);
    assert.equal(
      await p.evaluate(() => navigator.serviceWorker.controller.scriptURL),
      base + "sw.js",
    );
    for (const [icon, size] of [
      ["apple-touch-icon.png", 180],
      ["icon-192.png", 192],
      ["icon-512.png", 512],
    ]) {
      assert.equal(
        await p.evaluate(async (file) => {
          const img = new Image();
          img.src = file;
          await img.decode();
          return img.naturalWidth;
        }, icon),
        size,
      );
    }
    // Stop the actual server too. A service worker can otherwise bypass an emulated offline flag.
    await context.setOffline(true);
    server.close();
    server.closeAllConnections();
    for (const path of ["index.html", "Forma.html", "?homescreen=1"]) {
      const response = await p.goto(base + path);
      assert.equal(response.fromServiceWorker(), true);
      await p.waitForSelector("#tags button");
      assert.equal(await p.locator("#tags button").count(), 7);
    }
    console.log(
      "Installed, verified icons and relaunched offline on all three routes",
    );
    const tap = (sel) => p.locator(sel).first().tap();
    const snap = async (n) => {
      await p.waitForTimeout(120);
      await p.screenshot({ path: "/tmp/forma-" + n + ".png" });
    };
    await snap("phone");
    const checkLayout = async (label) => {
      const issues = await p.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        const list = Array.from(
          document.querySelectorAll(
            "header,main,aside,#info,#top,#rail,#drawer[open]",
          ),
        )
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.id || el.tagName, el.scrollWidth, el.clientWidth]);
        if (scrollWidth > clientWidth) list.push("document");
        return list;
      });
      assert.deepEqual(issues, [], label + JSON.stringify(issues));
    };
    const { systems, organs } = await import("./content.js");
    await tap("#systems");
    await snap("systems");
    await tap("#dismiss");
    for (const [key, values] of Object.entries(systems)) {
      await tap("#systems");
      await tap('#choices [data-system="' + key + '"]');
      await checkLayout(key);
      assert.equal(await p.inputValue("#organ"), values[0]);
      for (const name of values) {
        await p.selectOption("#organ", name);
        assert.equal(await p.innerText(".picker h1"), name);
        await checkLayout(name);
        await tap("#solo");
        await tap("#solo");
      }
    }
    console.log(
      Object.keys(organs).length,
      "selectable structures, all systems",
    );
    await tap("#systems");
    await tap("[data-system=Overview]:visible");
    await tap("#grip");
    assert.equal(await p.getAttribute("#grip", "aria-expanded"), "true");
    await tap("#grip");
    assert.equal(await p.getAttribute("#grip", "aria-expanded"), "false");
    await tap("#find");
    for (let i = 0; i < 7; i++) {
      const prompt = (await p.innerText("#hunt-title")).toLowerCase();
      const target = systems.Overview.find(
        (k) => prompt === "find the " + k.toLowerCase(),
      );
      assert.ok(target);
      if (i === 0) {
        await snap("hunt");
        await tap('#tags button:not([data-part="' + target + '"])');
        assert.match(await p.innerText("#clue"), /Try another/);
      }
      await tap('#tags [data-part="' + target + '"]');
      assert.match(await p.innerText("#hunt-title"), /found/);
      await tap("#another");
    }
    assert.equal(await p.locator("#hunt-title").count(), 0);
    await tap("#challenge");
    await tap(".answer[data-correct=false]");
    await tap(".answer[data-correct=true]");
    assert.match(await p.innerText("#score"), /1 \/ 13/);
    for (let i = 1; i < 13; i++) {
      await tap("#continue");
      await tap(".answer[data-correct=true]");
    }
    assert.match(await p.innerText("#score"), /13 \/ 13/);
    await p.reload();
    await tap("#challenge");
    assert.match(await p.innerText("#score"), /13 \/ 13/);
    await tap("#deep");
    assert.match(await p.innerText("#score"), /0 \/ 13/);
    await tap("#challenge");
    await p.selectOption("#organ", "Lungs");
    await tap("#equal");
    assert.match(await p.innerText("#result"), /6 L\/min/);
    await tap("nav button:nth-child(2)");
    await p.fill("#glucose", "2");
    await p.fill("#oxygen", "7");
    await tap("#react");
    assert.match(await p.innerText("#reading"), /Unused: 1 glucose, 1 oxygen/);
    await snap("reaction");
    await tap("nav button:nth-child(3)");
    await tap("[data-layout=series]");
    assert.match(await p.innerText("#reading"), /0.25 A/);
    await tap("[data-layout=parallel]");
    assert.match(await p.innerText("#reading"), /1.00 A/);
    await tap("#switch");
    assert.match(await p.innerText("#reading"), /0.50 A/);
    await snap("parallel");
    await tap("nav button");
    await p.selectOption("#organ", "Heart");
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [430, 932],
      [844, 390],
      [768, 1024],
      [1200, 800],
    ]) {
      await p.setViewportSize({ width, height });
      await snap(width);
      await checkLayout(width);
      const covered = await p.evaluate(() =>
        [...document.querySelectorAll("#tags button")]
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return !b.contains(
              document.elementFromPoint(
                r.left + r.width / 2,
                r.top + r.height / 2,
              ),
            );
          })
          .map((b) => b.textContent),
      );
      assert.deepEqual(covered, [], width + "px obscured tags: " + covered);
    }
    assert.deepEqual(errors, []);
    console.log(
      "Passed touch, challenges, progress, chemistry, circuits and viewport checks",
    );
  } finally {
    server.close();
    await browser?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

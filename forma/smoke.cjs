const { chromium } = require("playwright-core"),
  assert = require("node:assert");
(async () => {
  const chromiumBin = (await import("@sparticuz/chromium")).default;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || (await chromiumBin.executablePath()),
    args: process.env.CHROME ? [] : chromiumBin.args,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e);
    });
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    // Observe the real Three.js graph without adding test hooks to the page.
    await p.addInitScript(() => {
      window.__THREE_DEVTOOLS__ = new EventTarget();
      window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail }) => {
        if (detail.isScene) {
          window.scenes ??= [];
          window.scenes.push(detail);
          if (!window.labScene) window.labScene = detail;
        }
      });
    });
    await p.context().setOffline(true);
    await p.goto("file://" + process.cwd() + "/Forma.html");
    await p.waitForSelector("#tags button", { timeout: 5000 });
    // Capture real frame intervals after upload and shader compilation.
    const measure = async (name) => {
      await p.waitForTimeout(350);
      const ms = await p.evaluate(async () => {
        const start = performance.now();
        for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame);
        return performance.now() - start;
      });
      console.log(name, (30000 / ms).toFixed(1), "fps");
    };
    const anatomyStats = await p.evaluate(() => {
      const node = window.labScene.getObjectByName("Heart").parent;
      return node.children
        .filter((o) => o.name !== "Blood flow")
        .map((o) => {
          let triangles = 0;
          o.traverse((m) => {
            if (m.isMesh) triangles += m.geometry.index.count / 3;
          });
          return [o.name, triangles];
        });
    });
    console.log(anatomyStats);
    assert.ok(anatomyStats.find(([n]) => n === "Heart")[1] > 100000);
    await measure("Anatomy");
    await p.click("#inside");
    await measure("Bloodstream");
    await p.click("#play");
    await p.screenshot({ path: "/tmp/bloodstream.png" });
    const stream = () =>
      p.evaluate(() =>
        Array.from(
          window.scenes
            .find((s) => s.getObjectByName("Red blood cells"))
            .getObjectByName("Red blood cells")
            .instanceMatrix.array.slice(0, 16),
        ),
      );
    const held = await stream();
    await p.waitForTimeout(150);
    assert.deepEqual(await stream(), held);
    await p.focus("canvas");
    await p.keyboard.press("ArrowRight");
    await p.click("#plus");
    await p.click("#home");
    await p.click("#play");
    await p.waitForTimeout(220);
    await p.click("#play");
    assert.notDeepEqual(await stream(), held);
    await p.fill("#rate", "95");
    await p.click("#inside");
    assert.equal(await p.inputValue("#rate"), "95");
    await p.fill("#rate", "72");

    await p.screenshot({ path: "/tmp/desk.png" });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: "/tmp/mob.png" });
    await p.click("#inside");
    await p.screenshot({ path: "/tmp/bloodstream-mobile.png" });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.click("#inside");
    await p.fill("#rate", "144");
    assert.match(await p.innerText("#reading"), /10.08/);
    await p.click('#tags button:text("Lungs")');
    await p.click("#solo");
    await p.selectOption("#organ", "Brain");
    await p.click("nav button:nth-child(2)");
    await p.screenshot({ path: "/tmp/chem.png" });
    await p.fill("#oxygen", "5");
    await p.click("#react");
    assert.match(await p.innerText("#reading"), /Insufficient/);
    await p.fill("#oxygen", "6");
    await p.click("#react");
    assert.match(await p.innerText("#reading"), /6 water/);
    await p.click("nav button:nth-child(3)");
    await p.screenshot({ path: "/tmp/circ.png" });
    await p.click("#switch");
    assert.match(await p.innerText("#reading"), /0.00 A/);
    const { waypoints } = await import("./circulation.js");
    const marker = () =>
      p.evaluate(() =>
        window.labScene.getObjectByName("Blood cell").position.toArray(),
      );
    const overlayId = await p.evaluate(
      () => window.labScene.getObjectByName("Blood flow").uuid,
    );
    async function checkOverlay(active) {
      const scene = await p.evaluate(() => {
        const overlays = window.labScene.getObjectsByProperty(
          "name",
          "Blood flow",
        );
        return {
          ids: overlays.map((o) => o.uuid),
          visible: overlays[0].visible,
          vessels:
            window.labScene.getObjectByName("Decorative vessels").visible,
          cells: window.labScene.getObjectsByProperty("name", "Blood cell")
            .length,
        };
      });
      assert.deepEqual(scene, {
        ids: [overlayId],
        visible: active,
        vessels: !active,
        cells: 1,
      });
    }
    async function checkStage(index) {
      assert.equal(await p.innerText("#stage-name"), waypoints[index].label);
      assert.deepEqual(await marker(), waypoints[index].position);
      assert.ok(
        await p.evaluate(() => {
          const stage = document
            .querySelector("#stage-name")
            .getBoundingClientRect();
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            stage.top >= 0 &&
            stage.bottom <= innerHeight
          );
        }),
      );
    }
    const lab = (i) => p.click("nav button:nth-child(" + i + ")");
    for (let run = 0; run < 3; run++) {
      await p.setViewportSize(
        run === 0 ? { width: 1200, height: 800 } : { width: 390, height: 844 },
      );
      await lab(1);
      await p.selectOption("#organ", "Heart");
      await p.click("#solo");
      await p.focus("canvas");
      await p.keyboard.press("ArrowRight");
      await p.click("#trace");
      await checkOverlay(true);
      assert.equal(await p.locator("#tags button").count(), 0);
      assert.equal(await p.innerText("#solo"), "Isolate");
      await checkStage(0);
      await p.click("#previous");
      await checkStage(9);
      await p.click("#next");
      await checkStage(0);
      if (run === 0) {
        await p.screenshot({ path: "/tmp/trace-desktop.png" });
        await p.click("#speed");
        assert.equal(await p.innerText("#speed"), "2×");
        await p.click("#play");
        await p.waitForFunction(
          () =>
            window.labScene.getObjectByName("Blood cell").position.x < -0.02,
        );
        await p.click("#play");
        const stopped = await marker();
        await p.waitForTimeout(300);
        assert.deepEqual(await marker(), stopped);
        await p.click("#play");
        await p.waitForSelector("#prediction:visible", { timeout: 20000 });
      } else {
        for (let i = 1; i <= 5; i++) {
          await p.click("#next");
          await checkStage(i);
        }
        await p.screenshot({ path: "/tmp/trace-mobile.png" });
      }
      await checkStage(5);
      await p.click("#inside");
      assert.equal(await p.innerText("#inside"), "View route");
      assert.ok(await p.isDisabled("#play"));
      await p.click("#inside");
      await checkStage(5);
      assert.match(await p.innerText("#play"), /Play/);
      assert.ok(await p.isVisible("#prediction"));
      assert.ok(await p.isDisabled("#next"));
      await p.click(run === 1 ? "#less" : "#more");
      assert.match(await p.innerText("#feedback"), /more oxygen/);
      assert.match(await p.innerText("#explanation"), /air sacs/);
      assert.equal(await p.innerText("#blood-oxygen"), "More oxygen");
      await p.click("#next");
      await checkStage(6);
      await p.click("#previous");
      await checkStage(5);
      assert.ok(await p.isHidden("#prediction"));
      for (const i of [6, 7, 8, 9, 0]) {
        await p.click("#next");
        await checkStage(i);
      }
      assert.equal(await p.innerText("#blood-oxygen"), "Less oxygen");
      await p.click("#exit-trace");
      await checkOverlay(false);
      assert.equal(await p.locator("#tags button").count(), 7);
      assert.match(await p.innerText("#reading"), /10.08/);
      await p.click("#solo");
      assert.equal(await p.innerText("#solo"), "Show body");
      await lab(2);
      assert.equal(await p.locator("#trace, #stage").count(), 0);
      await checkOverlay(false);
    }
    await lab(1);
    await p.click("#labels");
    await p.selectOption("#organ", "Lungs");
    await p.click("#trace");
    await p.selectOption("#organ", "Brain");
    await checkOverlay(false);
    assert.equal(await p.innerText("#labels"), "Labels off");
    assert.equal(await p.locator("#trace, #stage").count(), 0);
    await p.selectOption("#organ", "Lungs");
    await p.click("#trace");
    await lab(3);
    await checkOverlay(false);
    assert.equal(await p.locator("#trace, #stage").count(), 0);
    await lab(1);
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.click("#play");
    await p.click("#trace");
    await p.waitForTimeout(250);
    await checkStage(0);
    assert.match(await p.innerText("#play"), /Play/);
    assert.deepEqual(errors, []);
    console.log("passed");
  } finally {
    await browser.close();
  }
})();

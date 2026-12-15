const { chromium } = require("@playwright/test"),
  assert = require("node:assert");
(async () => {
  let b = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    require("fs").mkdirSync("artifacts", { recursive: true });
    let p = await b.newPage({ viewport: { width: 1366, height: 820 } });
    p.setDefaultTimeout(15000);
    p.on("console", (e) => {
      if (e.type() === "error") console.log(e.text().slice(0, 200));
    });
    p.on("pageerror", console.error);
    await p.goto("http://localhost:3100/electronics");
    await p.waitForTimeout(900);
    let q = (s) => p.locator(s),
      click = (s) => q(s).first().click(),
      run = () => click(".goActions button"),
      sel = (i, n) => q("select").nth(i).selectOption(String(n)),
      nav = (n) => q("nav button").nth(n).click(),
      ok = async () =>
        await q("aside b").filter({ hasText: "Đã hoàn thành" }).waitFor();
    for (let n of [1, 2, 3, 4, 5, 0]) {
      await nav(n);
      await q(".goView").waitFor();
      await p.waitForTimeout(350);
      await q(".goScene").screenshot({ path: "artifacts/go" + n + ".png" });
    }
    await p.screenshot({ path: "artifacts/lab.png" });
    const canvas = q(".goCanvas canvas"),
      before = await canvas.screenshot();
    const rect = await canvas.boundingBox();
    await p.mouse.move(rect.x + 200, rect.y + 240);
    await p.mouse.down();
    await p.mouse.move(rect.x + 280, rect.y + 220, { steps: 4 });
    await p.mouse.up();
    assert(!before.equals(await canvas.screenshot()));
    await click(".goView button");
    await run();
    await run();
    await sel(1, 1);
    await p.getByLabel("Góc quay").fill("180");
    await run();
    await ok();
    await nav(1);
    await q(".goView").waitFor();
    await sel(0, 1);
    await run();
    await click(".goMeter button");
    assert((await q("aside").innerText()).includes("Sai màu"));
    await q(".goMeter button").nth(1).click();
    await ok();
    await nav(2);
    await q(".goView").waitFor();
    await p.getByLabel("Màu đèn").selectOption("1");
    await run();
    await q(".goView").waitFor();
    await click(".goTouch");
    await ok();
    await p.waitForTimeout(400);
    await q(".goScene").screenshot({ path: "artifacts/lit.png" });
    await nav(3);
    await q(".goView").waitFor();
    await run();
    await p.waitForTimeout(650);
    await q(".goScene").screenshot({ path: "artifacts/lift.png" });
    await sel(0, 1);
    await run();
    await ok();
    await nav(4);
    await run();
    await sel(0, 1);
    await sel(1, 2);
    await run();
    await ok();
    await nav(5);
    await q(".goView").waitFor();
    for (let n of [0, 1, 2]) await q(".switches button").nth(n).click();
    await ok();
    await p.reload();
    await q(".goHead strong").filter({ hasText: "6/6" }).waitFor();
    await p.setViewportSize({ width: 375, height: 810 });
    for (let n = 0; n < 6; n++) {
      await nav(n);
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= 375),
      );
    }
    await p.route("**/269-6690-000/model.glb", (route) => route.abort());
    await nav(0);
    await q(".goRetry:enabled").waitFor();
    await p.unroute("**/269-6690-000/model.glb");
    await click(".goRetry");
    await q(".goView").waitFor();
    console.log("PASS six lessons, persistence, mobile widths");
  } finally {
    await b.close();
  }
})();

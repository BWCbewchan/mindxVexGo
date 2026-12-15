const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    p.setDefaultTimeout(15000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://localhost:3100/blocky", {
      waitUntil: "domcontentloaded",
    });
    const editor = await p
      .locator('iframe[src="/blocky/index.html"]')
      .elementHandle();
    await p.getByText("Hướng dẫn thiết bị").click();
    const lab = p.frameLocator("dialog iframe"),
      slots = lab.locator(".goSlot"),
      one = slots.first(),
      two = slots.nth(1);
    await one.getByLabel("Góc quay").fill("0.5");
    await expect(one.locator(".goActions button").first()).toBeDisabled();
    await one.getByLabel("Đơn vị").selectOption({ label: "turns" });
    await one.getByLabel("Chiều quay").selectOption({ label: "reverse" });
    await lab.locator(".goAdd button").click();
    await lab.locator(".goPicker button").first().click();
    await two.getByLabel("Góc quay").fill("45");
    await expect(
      two.getByLabel("Cổng thiết bị").locator("option:checked"),
    ).toHaveText("motor 2");
    await one.locator(".goView").waitFor();
    await two.locator(".goView").waitFor();
    for (const s of [one, two])
      await s.locator(".goActions button").first().click();
    await expect(one.locator(".goMeter strong")).toHaveText("-180°");
    await expect(two.locator(".goMeter strong")).toHaveText("45°");
    await one.locator(".goCode").scrollIntoViewIfNeeded();
    await p.screenshot({ path: "artifacts/guide-devices.png" });
    await p.getByText("Quay lại lập trình").click();
    await expect(p.locator("dialog")).not.toBeVisible();
    if (!(await editor.evaluate((el) => el.isConnected)))
      throw Error("editor remounted");
    await p.getByText("Hướng dẫn thiết bị").click();
    await expect(one.getByLabel("Góc quay")).toHaveValue("0.5");
    await one.locator(".goSlotTop button").click();
    await expect(one.getByLabel("Góc quay")).toHaveValue("45");
    console.log("PASS blocky, multi, retention", errors);
  } finally {
    await browser.close();
  }
})();

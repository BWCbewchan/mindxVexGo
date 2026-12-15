import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const output = 'output/pdf';
const projectPath = `${output}/VEX-GO-Beam-Joint-CAD-Demo.assembly.json`;
const pdfPath = `${output}/VEX-GO-Beam-Joint-CAD-Demo.pdf`;
await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  page.on('dialog', dialog => dialog.dismiss());
  await page.addInitScript(() => {
    localStorage.setItem('mindx-vexgo-assembly-v1', JSON.stringify({
      version: 1,
      title: 'VEX GO Beam Joint · CAD Demo',
      parts: [
        { id: 'yellow-beam-base', sku: '228-2500-003', label: 'Yellow Beam · base', position: [0, 0, 0], rotation: [0, 0, 0] },
        { id: 'orange-standoff', sku: '228-2500-2271', label: 'Orange Standoff', position: [0, 0, 0], rotation: [0, 0, 0], mate: { target: 'yellow-beam-base', sourceRef: '1', targetRef: '1', depth: 2.2 } },
      ],
      groups: [],
      steps: [],
    }));
  });

  await page.goto('http://localhost:3120/assembly/editor.html');
  await page.locator('#guide-summary').filter({ hasText: '1 steps generated' }).waitFor({ timeout: 60000 });
  assert.equal(await page.locator('#guide-steps .student-guide-step').count(), 1);
  assert.equal(await page.locator('.fit-issue.penetration').count(), 0, 'the sample does not have detected mesh penetration');
  assert.equal(await page.locator('#export').isEnabled(), true);

  await page.evaluate(() => { window.print = () => {}; });
  await page.locator('#export').click();
  await page.locator('#print-guide .guide-page').nth(1).waitFor({ state: 'attached', timeout: 30000 });
  await page.waitForFunction(() => [...document.querySelectorAll('#print-guide img')].every(image => image.complete && image.naturalWidth > 0));

  const savedProject = await page.evaluate(() => JSON.parse(localStorage.getItem('mindx-vexgo-assembly-v1')));
  assert.equal(savedProject.parts.length, 2);
  assert.ok(savedProject.parts.find(part => part.id === 'orange-standoff').mate, 'the editable project retains its CAD joint');
  await writeFile(projectPath, `${JSON.stringify(savedProject, null, 2)}\n`, 'utf8');
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log(JSON.stringify({ pdfPath, projectPath, steps: 1, parts: savedProject.parts.length }));
} finally {
  await browser.close();
}

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const BASE_URL = process.env.VEXGO_BASE_URL || 'http://localhost:3100';
const CATALOG_PATH = resolve('scripts/vexgo-builds-catalog.json');
const REPORT_PATH = resolve('artifacts/vexgo-loop-report.json');

const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
const readyBuilds = catalog.builds.filter((b) => b.recipePath);

async function verifyBuild(browser, build) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const recipeRaw = readFileSync(resolve(build.recipePath), 'utf8');
  const outcome = {
    id: build.id,
    name: build.name,
    recipePath: build.recipePath,
    ok: false,
    partCount: 0,
    penetrations: null,
    guideReady: false,
    stepCount: 0,
    stepPreviewOk: false,
    error: null,
  };

  try {
    await page.goto(`${BASE_URL}/assembly/editor.html?platform=vexgo`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.assemblyAPI && window.mindxAssembly), { timeout: 30000 });

    const loadRes = await page.evaluate(async (jsonText) => {
      try {
        const res = await window.assemblyAPI.loadJSON(jsonText);
        return { ok: true, res };
      } catch (err) {
        return { ok: false, error: err?.message || String(err) };
      }
    }, recipeRaw);

    if (!loadRes.ok) {
      outcome.error = `loadJSON failed: ${loadRes.error}`;
      return outcome;
    }

    outcome.partCount = loadRes.res.partCount;

    const fit = await page.evaluate(() => window.mindxAssembly.execute('checkFit'));
    if (fit.ok) {
      outcome.penetrations = fit.result.issues.filter((i) => i.kind === 'penetration').length;
    }

    const guide = await page.evaluate(() => window.mindxAssembly.execute('getGuide'));
    if (guide.ok) {
      outcome.guideReady = Boolean(guide.result.ready);
      outcome.stepCount = Array.isArray(guide.result.steps) ? guide.result.steps.length : 0;
    }

    if (outcome.stepCount > 0) {
      const preview = await page.evaluate(() =>
        window.mindxAssembly.execute('renderStepPreview', { stepIndex: 0, view: 'iso' }),
      );
      outcome.stepPreviewOk = Boolean(preview.ok && preview.result?.dataUrl?.startsWith('data:image/png'));
    }

    outcome.ok = outcome.partCount > 0 && outcome.penetrations === 0 && outcome.guideReady;
  } catch (err) {
    outcome.error = err?.message || String(err);
  } finally {
    await page.close();
  }
  return outcome;
}

const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const build of readyBuilds) {
    const res = await verifyBuild(browser, build);
    results.push(res);
    console.log(
      `${res.ok ? 'PASS' : 'FAIL'} | ${res.name} | parts=${res.partCount} | penetrations=${res.penetrations} | steps=${res.stepCount} | preview=${res.stepPreviewOk}${res.error ? ' | ' + res.error : ''}`,
    );
  }
} finally {
  await browser.close();
}

const pending = catalog.builds.filter((b) => !b.recipePath).map((b) => ({ id: b.id, name: b.name, status: b.status }));
mkdirSync(resolve('artifacts'), { recursive: true });
writeFileSync(
  REPORT_PATH,
  JSON.stringify(
    {
      ranAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      totalCatalog: catalog.builds.length,
      tested: results.length,
      passed: results.filter((r) => r.ok).length,
      results,
      pending,
    },
    null,
    2,
  ),
  'utf8',
);
console.log(`\nReport saved to ${REPORT_PATH} (${results.filter((r) => r.ok).length}/${results.length} tested builds passed, ${pending.length} pending recipes).`);

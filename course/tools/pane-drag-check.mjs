#!/usr/bin/env node
// Regression test for the two resizable parts of the lesson page, driven with REAL mouse moves across the embedded
// code-server iframe: the Build sheet's grab handle (height) and the divider between the lesson and the IDE (width).
//
//   node course/tools/pane-drag-check.mjs [--base http://localhost:4300] [--headed] [--lesson 01] [--next 02]   (two lessons that have a task)
//
// It fails (exit 1) when the sheet or the divider does not follow the pointer within ±4px, when a release does not end
// the drag, when a size is not kept after a reload / on the next lesson, or when a remembered size overflows a smaller
// window. The server must be running WITH the IDE (the point is dragging over its iframe). The learner's layout settings
// (splitPct, sheetHeight) are put back at the end. screenshots.mjs runs the same checks through runPaneChecks().
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const TOL = 4;

export async function runPaneChecks({ base = 'http://localhost:4300', headed = false, lesson = '01', next = '02', log = console.log } = {}) {
  const results = [];
  const ok = (pass, text) => { results.push({ pass, text }); log(`  ${pass ? 'ok  ' : 'FAIL'} ${text}`); };
  const near = (a, b, tol = TOL) => Math.abs(a - b) <= tol;
  const before = await fetch(`${base}/api/settings`).then((r) => r.json()).then((r) => r.settings);
  const putSettings = (s) => fetch(`${base}/api/settings`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(s) });
  await putSettings({ ...before, splitPct: 50, sheetHeight: 0 });
  const browser = await chromium.launch({ headless: !headed });
  try {
    const newPage = async (w = 1512, h = 982) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      await ctx.addInitScript(() => { try { localStorage.setItem('ledger-course.drawer', 'true'); localStorage.removeItem('ledger-course.sheet-full'); } catch { /* ignore */ } });
      return { ctx, page: await ctx.newPage() };
    };
    // &motion=1 keeps the app's transitions on: the sheet must follow the pointer with them enabled
    const open = async (page, id) => {
      await page.goto(`${base}/lesson/${id}?pane=ide&theme=dark&motion=1`, { waitUntil: 'domcontentloaded' });
      await page.locator('app-build-drawer.sheet--open').waitFor({ timeout: 30000 });
      await page.locator('app-ide-pane iframe').waitFor({ timeout: 90000 });
      await page.waitForFunction(() => { const s = document.querySelector('app-build-drawer'); return s && getComputedStyle(s).opacity === '1' && s.style.getPropertyValue('--sheet-h'); }, undefined, { timeout: 15000 });
      await page.waitForTimeout(500);
    };
    const geo = (page) => page.evaluate(() => {
      const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; };
      const sheet = document.querySelector('app-build-drawer');
      const host = document.querySelector('app-lesson-page');
      return {
        sheet: r('app-build-drawer'), grab: r('app-build-drawer .grab'), stack: r('.ide-stack'), iframe: r('app-ide-pane iframe'), handle: r('.handle'), lesson: r('.pane--lesson'), side: r('.pane--side'), lp: r('.lp'),
        open: sheet.classList.contains('sheet--open'), dragging: sheet.classList.contains('sheet--dragging') || host.classList.contains('is-sheet-dragging'), splitting: host.classList.contains('is-dragging'),
        aria: Number(document.querySelector('app-build-drawer .grab').getAttribute('aria-valuenow')), ariaSplit: Number(document.querySelector('.handle').getAttribute('aria-valuenow')),
        scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      };
    });
    const frame = (page) => page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(true)))));

    // ------------------------------------------------------------------ the Build sheet
    let { ctx, page } = await newPage();
    await open(page, lesson);
    let g = await geo(page);
    const h0 = g.sheet.h;
    const paneH = g.stack.h;
    const maxH = paneH - 8;
    ok(!!g.iframe && g.iframe.h > 200, `the IDE iframe is on the page under the sheet (${Math.round(g.iframe?.w ?? 0)}×${Math.round(g.iframe?.h ?? 0)})`);
    ok(near(h0, Math.min(paneH * 0.36, 340), 2), `the sheet starts at its default height (${h0}px in a ${paneH}px pane)`);
    const gx = g.grab.x + g.grab.w / 2;
    const gy = g.grab.y + g.grab.h / 2;
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    const expectH = (dy) => Math.round(Math.min(maxH, Math.max(160, h0 - dy)));
    for (const dy of [-20, -60, -120, -200, -300, -(maxH - h0) + 30, -(maxH - h0) - 80, -300, -100, 0, 60, 120]) {
      await page.mouse.move(gx + (dy % 7), gy + dy, { steps: 6 }); // the pointer crosses the code-server iframe on the way up
      await frame(page);
      g = await geo(page);
      const overIframe = gy + dy < g.sheet.y + 1 ? 'pointer over the iframe area' : 'pointer over the sheet';
      ok(near(g.sheet.h, expectH(dy)) && g.dragging, `drag ${dy <= 0 ? 'up' : 'down'} ${Math.abs(Math.round(dy))}px → height ${g.sheet.h} (expected ${expectH(dy)} ±${TOL}; ${overIframe})`);
    }
    await page.mouse.move(gx, gy + 60 - 150, { steps: 5 }); // finish 90px above the start
    await frame(page);
    await page.mouse.up();
    await frame(page);
    g = await geo(page);
    const kept = h0 + 90;
    ok(!g.dragging, 'releasing the button ends the drag (no dragging class left)');
    ok(near(g.sheet.h, kept), `the released height is kept: ${g.sheet.h} (expected ${kept} ±${TOL})`);
    await page.mouse.move(gx, gy - 400, { steps: 4 });
    await frame(page);
    g = await geo(page);
    ok(near(g.sheet.h, kept) && !g.dragging, 'moving the mouse afterwards with no button pressed changes nothing');
    ok(near(g.aria, g.sheet.h, 1), `the handle reports its height (aria-valuenow ${g.aria})`);
    ok(near(g.sheet.bottom, g.stack.bottom, 1) && g.sheet.y >= g.stack.y, 'the sheet sits on the pane\'s bottom edge and inside the pane');

    // persisted by the helper server: a NEW browser context (empty localStorage) gets the same height, and so does the next lesson
    await page.waitForTimeout(500);
    await ctx.close();
    const saved = await fetch(`${base}/api/settings`).then((r) => r.json()).then((r) => r.settings.sheetHeight);
    ok(near(saved, kept), `the height is saved by the helper server (settings.sheetHeight = ${saved})`);
    ({ ctx, page } = await newPage());
    await open(page, lesson);
    g = await geo(page);
    ok(near(g.sheet.h, kept), `after a reload in a fresh browser profile the sheet is ${g.sheet.h}px (expected ${kept} ±${TOL})`);
    await open(page, next);
    g = await geo(page);
    ok(near(g.sheet.h, kept), `on the next lesson the sheet is ${g.sheet.h}px (expected ${kept} ±${TOL})`);

    // keyboard on the handle
    await page.locator('app-build-drawer .grab').focus();
    await page.keyboard.press('ArrowUp'); await frame(page); g = await geo(page);
    ok(near(g.sheet.h, kept + 24, 2), `ArrowUp on the handle grows the sheet by a step (${g.sheet.h})`);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await frame(page); g = await geo(page);
    ok(near(g.sheet.h, kept - 24, 2), `ArrowDown shrinks it (${g.sheet.h})`);
    await page.keyboard.press('Home'); await frame(page); g = await geo(page);
    ok(near(g.sheet.h, 160, 1), `Home makes it as small as it goes (${g.sheet.h})`);
    await page.keyboard.press('End'); await frame(page); g = await geo(page);
    ok(near(g.sheet.h, maxH, 2), `End makes it full height (${g.sheet.h} of a ${paneH}px pane)`);
    await page.keyboard.press('Enter'); await page.waitForTimeout(450); g = await geo(page);
    ok(near(g.sheet.h, 160, 1), `Enter toggles back from full to the remembered height (${g.sheet.h})`);

    // double-click toggles full / remembered; dragging to the very top makes it full; dragging to the bottom closes it
    const grabC = async () => { const q = await geo(page); return [q.grab.x + q.grab.w / 2, q.grab.y + q.grab.h / 2]; };
    let [x, y] = await grabC();
    await page.mouse.dblclick(x, y); await page.waitForTimeout(450); g = await geo(page);
    ok(near(g.sheet.h, maxH, 2) && !g.dragging, `double-click on the handle expands to full height (${g.sheet.h})`);
    [x, y] = await grabC();
    await page.mouse.dblclick(x, y); await page.waitForTimeout(450); g = await geo(page);
    ok(near(g.sheet.h, 160, 1) && !g.dragging, `double-click again returns to the remembered height (${g.sheet.h})`);
    [x, y] = await grabC();
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, g.stack.y - 60, { steps: 8 }); await frame(page); // past the top of the pane, over the side bar
    g = await geo(page);
    ok(near(g.sheet.h, maxH, 2), `dragged past the pane's top the sheet stops just under it (${g.sheet.h}, max ${maxH})`);
    await page.mouse.up(); await frame(page); g = await geo(page);
    ok(near(g.sheet.h, maxH, 2) && !g.dragging, 'released at the top it stays full height');
    [x, y] = await grabC();
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, y + 300, { steps: 8 }); await frame(page); g = await geo(page);
    ok(near(g.sheet.h, maxH - 300), `dragging down from full follows the pointer too (${g.sheet.h}, expected ${maxH - 300})`);
    await page.mouse.move(x, g.stack.bottom - 30, { steps: 8 }); await frame(page);
    await page.mouse.up(); await page.waitForTimeout(600); g = await geo(page);
    ok(!g.open && !g.dragging, 'released near the bottom edge the sheet closes');
    await page.getByRole('button', { name: 'Build sheet' }).click(); await page.waitForTimeout(600); g = await geo(page);
    ok(g.open && near(g.sheet.h, 160, 1) && near(g.sheet.bottom, g.stack.bottom, 1), `reopened, it is back at the remembered height and fully open (${g.sheet.h})`);

    // quick open/close/open never leaves it half-open
    const toggle = page.getByRole('button', { name: 'Build sheet' });
    await toggle.click(); await page.waitForTimeout(60); await toggle.click(); await page.waitForTimeout(60); await toggle.click(); await page.waitForTimeout(60); await toggle.click();
    await page.waitForTimeout(700); g = await geo(page);
    const op = await page.evaluate(() => getComputedStyle(document.querySelector('app-build-drawer')).opacity);
    ok(g.open && near(g.sheet.bottom, g.stack.bottom, 1) && op === '1', `four quick toggles end fully open (bottom ${Math.round(g.sheet.bottom)} = pane bottom ${Math.round(g.stack.bottom)}, opacity ${op})`);
    await toggle.click(); await page.waitForTimeout(700);
    const closed = await page.evaluate(() => { const d = document.querySelector('app-build-drawer'); const st = document.querySelector('.ide-stack').getBoundingClientRect(); return { top: d.getBoundingClientRect().top, bottom: st.bottom, opacity: getComputedStyle(d).opacity, inert: d.hasAttribute('inert') }; });
    ok(closed.top >= closed.bottom && closed.opacity === '0' && closed.inert, 'closed, the sheet is completely below the pane, invisible and inert');
    await toggle.click(); await page.waitForTimeout(700);

    // the tab bar is one row and does not move when a badge appears or the tab changes
    const tabsBox = () => page.evaluate(() => { const t = document.querySelector('app-build-drawer .tabs').getBoundingClientRect(); const d = document.querySelector('app-build-drawer').getBoundingClientRect(); return { y: Math.round(t.top - d.top), h: Math.round(t.height) }; });
    const t0 = await tabsBox();
    await page.locator('app-build-drawer .tabs').getByRole('tab', { name: /Hints/ }).click();
    await page.locator('app-build-drawer').getByRole('button', { name: /Reveal hint/ }).click(); await page.waitForTimeout(300);
    const t1 = await tabsBox();
    await page.locator('app-build-drawer .tabs').getByRole('tab', { name: /Task/ }).click(); await page.waitForTimeout(200);
    ok(t0.h === t1.h && t0.y === t1.y && t0.h < 60, `the tab bar keeps its place and height when a badge appears (${t0.h}px → ${t1.h}px)`);

    // a release outside the window still ends the drag
    [x, y] = await grabC();
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x, y - 120, { steps: 4 }); await frame(page);
    await page.mouse.move(x, -40, { steps: 4 });
    await page.mouse.up(); await frame(page); g = await geo(page);
    ok(!g.dragging, 'a release above the window ends the drag');

    // a remembered height taller than a smaller window is clamped, not overflowing
    await page.locator('app-build-drawer .grab').focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowUp');
    await frame(page); g = await geo(page);
    const tall = g.sheet.h;
    await page.setViewportSize({ width: 1280, height: 560 }); await page.waitForTimeout(400); g = await geo(page);
    ok(g.sheet.h <= g.stack.h - 8 + 1 && g.sheet.y >= g.stack.y && near(g.sheet.bottom, g.stack.bottom, 1), `a ${tall}px sheet in a ${Math.round(g.stack.h)}px pane (window 1280×560) is clamped to ${g.sheet.h}px`);
    await page.setViewportSize({ width: 1512, height: 982 }); await page.waitForTimeout(400); g = await geo(page);
    ok(near(g.sheet.h, tall, 1), `back at 1512×982 the remembered ${tall}px return (${g.sheet.h})`);

    // ------------------------------------------------------------------ the divider between the lesson and the IDE
    g = await geo(page);
    const hx = g.handle.x + g.handle.w / 2;
    const hy = g.stack.y + 120; // level with the editor, well above the sheet
    const w0 = g.lesson.w;
    await page.mouse.move(hx, hy); await page.mouse.down();
    const lpW = g.lp.w;
    const expectW = (dx) => Math.min(Math.min(lpW * 0.75, lpW - 380 - g.handle.w), Math.max(Math.max(480, lpW * 0.25), w0 + dx));
    for (const dx of [40, 120, 220, 600, 150, 0, -100, -260, -900, -60]) {
      await page.mouse.move(hx + dx, hy + (dx % 5), { steps: 6 }); // moving right puts the pointer over the iframe
      await frame(page);
      g = await geo(page);
      ok(near(g.lesson.w, expectW(dx)) && g.splitting, `divider ${dx >= 0 ? 'right' : 'left'} ${Math.abs(dx)}px → lesson ${Math.round(g.lesson.w)}px (expected ${Math.round(expectW(dx))} ±${TOL})`);
    }
    await page.mouse.move(hx + 130, hy, { steps: 5 }); await frame(page);
    await page.mouse.up(); await frame(page); g = await geo(page);
    const keptW = w0 + 130;
    ok(!g.splitting && near(g.lesson.w, keptW), `released, the divider stays (lesson ${Math.round(g.lesson.w)}px, expected ${keptW} ±${TOL}) and the drag has ended`);
    ok(g.scrollW <= g.innerW, 'the page does not scroll sideways');
    await page.waitForTimeout(500);
    await ctx.close();
    ({ ctx, page } = await newPage());
    await open(page, next);
    g = await geo(page);
    ok(near(g.lesson.w, keptW), `after a reload in a fresh browser profile the lesson column is ${Math.round(g.lesson.w)}px (expected ${keptW} ±${TOL})`);
    await page.locator('.handle').focus();
    await page.keyboard.press('ArrowLeft'); await frame(page);
    let g2 = await geo(page);
    ok(near(g2.lesson.w, g.lesson.w - 0.02 * g.lp.w, 3), `ArrowLeft on the divider moves it 2% (${Math.round(g2.lesson.w)}px)`);
    await page.keyboard.press('End'); await frame(page); g2 = await geo(page);
    ok(g2.side.w >= 380 - 1 && near(g2.ariaSplit, (g2.lesson.w / g2.lp.w) * 100, 1), `End moves it as far right as allowed (IDE pane ${Math.round(g2.side.w)}px ≥ 380, aria-valuenow ${g2.ariaSplit})`);
    await page.setViewportSize({ width: 1180, height: 800 }); await page.waitForTimeout(400); g2 = await geo(page);
    ok(g2.lesson.w >= 479 && g2.side.w >= 379 && g2.scrollW <= g2.innerW, `in a 1180px window both panes keep their minimum widths (${Math.round(g2.lesson.w)} | ${Math.round(g2.side.w)})`);
    await page.setViewportSize({ width: 1512, height: 982 }); await page.waitForTimeout(300);
    await page.locator('.handle').dblclick(); await frame(page); g2 = await geo(page);
    ok(near(g2.lesson.w / g2.lp.w, 0.5, 0.01), 'double-click resets the divider to the middle');
    await ctx.close();
  } finally {
    await browser.close();
    await putSettings(before).catch(() => {});
  }
  return results;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : def; };
  const headed = process.argv.includes('--headed');
  console.log(`Pane drag check (${headed ? 'headed' : 'headless'}) against ${arg('base', 'http://localhost:4300')}`);
  const results = await runPaneChecks({ base: arg('base', 'http://localhost:4300'), headed, lesson: arg('lesson', '01'), next: arg('next', '02') });
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) process.exitCode = 1;
}

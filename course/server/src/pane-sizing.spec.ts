import { describe, expect, it } from 'vitest';
import { SHEET_MIN, clampSheet, clampSplit, sheetDefault, sheetFromPointer, sheetHeight, sheetKey, sheetMax, sheetRelease, splitFromPointer, splitKey, splitRange } from '../../ui/src/app/lesson/pane-sizing.js';
import { descendants } from './ide.js';
import { DEFAULT_SETTINGS, sanitizeSettings } from './settings.js';

describe('Build sheet sizing', () => {
  const pane = 931; // the IDE pane at 1512×982
  it('defaults to about a third of the pane, at most 340px', () => {
    expect(sheetDefault(pane)).toBe(335);
    expect(sheetDefault(1400)).toBe(340);
    expect(sheetDefault(300)).toBe(SHEET_MIN);
  });
  it('clamps between the minimum and the pane height minus 8px', () => {
    expect(sheetMax(pane)).toBe(923);
    expect(clampSheet(50, pane)).toBe(160);
    expect(clampSheet(5000, pane)).toBe(923);
    expect(clampSheet(412.4, pane)).toBe(412);
  });
  it('follows the pointer 1:1, keeping the offset inside the handle', () => {
    const bottom = 982, start = 335, grabOffset = 5; // pointer 5px below the sheet's top edge
    const y0 = bottom - start + grabOffset;
    expect(sheetFromPointer(bottom, y0, grabOffset)).toBe(335);
    for (const dy of [-20, -60, -300, 60]) expect(sheetFromPointer(bottom, y0 + dy, grabOffset)).toBe(335 - dy);
  });
  it('keeps the released height, closes near the bottom, goes full at the top', () => {
    expect(sheetRelease(425, pane)).toEqual({ action: 'keep', height: 425 });
    expect(sheetRelease(130, pane)).toEqual({ action: 'keep', height: 160 });
    expect(sheetRelease(95, pane)).toEqual({ action: 'close' });
    expect(sheetRelease(-40, pane)).toEqual({ action: 'close' });
    expect(sheetRelease(920, pane)).toEqual({ action: 'full' });
    expect(sheetRelease(2000, pane)).toEqual({ action: 'full' });
  });
  it('shows full, remembered or default height, re-clamped to the pane as it is now', () => {
    expect(sheetHeight({ paneH: pane, remembered: 0, full: false })).toBe(335);
    expect(sheetHeight({ paneH: pane, remembered: 640, full: false })).toBe(640);
    expect(sheetHeight({ paneH: 509, remembered: 640, full: false })).toBe(501); // a smaller window: clamped, not overflowing
    expect(sheetHeight({ paneH: pane, remembered: 640, full: true })).toBe(923);
    expect(sheetHeight({ paneH: pane, remembered: 640, full: true, dragH: 300.4 })).toBe(300);
  });
  it('keyboard: arrows step, Home smallest, End full', () => {
    expect(sheetKey('ArrowUp', false, 400, pane)).toEqual({ action: 'keep', height: 424 });
    expect(sheetKey('ArrowUp', true, 400, pane)).toEqual({ action: 'keep', height: 496 });
    expect(sheetKey('ArrowUp', false, 910, pane)).toEqual({ action: 'full' });
    expect(sheetKey('ArrowDown', false, 170, pane)).toEqual({ action: 'keep', height: 160 });
    expect(sheetKey('Home', false, 400, pane)).toEqual({ action: 'keep', height: 160 });
    expect(sheetKey('End', false, 400, pane)).toEqual({ action: 'full' });
    expect(sheetKey('a', false, 400, pane)).toBeUndefined();
  });
});

describe('lesson | IDE divider', () => {
  it('keeps 480px for the lesson and 380px for the IDE', () => {
    expect(splitRange(1428)).toEqual({ min: (480 / 1428) * 100, max: 100 - (380 / 1428) * 100 });
    expect(clampSplit(10, 1428)).toBe(33.6);
    expect(clampSplit(90, 1428)).toBe(73.4);
    expect(clampSplit(90, 2476)).toBe(75);
    expect(clampSplit(50, 0)).toBe(50); // size not measured yet
    const narrow = splitRange(800); // both minimums cannot be met: the lesson's wins
    expect(narrow.max).toBe(narrow.min);
  });
  it('follows the pointer and steps with the keyboard', () => {
    expect(splitFromPointer(100 + 714 + 130 + 2, 100, 1428, 2)).toBe(59.1);
    expect(splitKey('ArrowLeft', false, 50, 1428)).toBe(48);
    expect(splitKey('ArrowRight', true, 70, 1428)).toBe(73.4);
    expect(splitKey('Home', false, 50, 1428)).toBe(33.6);
    expect(splitKey('End', false, 50, 1428)).toBe(73.4);
    expect(splitKey('x', false, 50, 1428)).toBeUndefined();
  });
});

describe('layout settings and the IDE process tree', () => {
  it('sanitises splitPct and sheetHeight', () => {
    expect(DEFAULT_SETTINGS.splitPct).toBe(50);
    expect(DEFAULT_SETTINGS.sheetHeight).toBe(0);
    expect(sanitizeSettings({ splitPct: 59.13, sheetHeight: 425.4 })).toMatchObject({ splitPct: 59.1, sheetHeight: 425 });
    expect(sanitizeSettings({ splitPct: 5, sheetHeight: 20 })).toMatchObject({ splitPct: 25, sheetHeight: 160 });
    expect(sanitizeSettings({ splitPct: 'x', sheetHeight: -1 })).toMatchObject({ splitPct: 50, sheetHeight: 0 });
  });
  it('lists every descendant of code-server from ps output', () => {
    const ps = ['  100     1', '  200   100', '  201   100', '  300   200', '  301   300', '  400     1', '  401   400', 'garbage'].join('\n');
    expect(descendants(ps, 100).sort()).toEqual([200, 201, 300, 301]);
    expect(descendants(ps, 301)).toEqual([]);
  });
});

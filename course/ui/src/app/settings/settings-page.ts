import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { type DiagramSpec, renderDiagramSafe } from '../../../../diagrams/src/index';
import { ApiService, errorMessage } from '../core/api.service';
import { CourseStore } from '../core/course.store';
import { ToastService } from '../core/toast.service';
import { HIGHLIGHT_COLORS, type HighlightColor } from '../highlights/anchoring';
import { ConfirmDialog } from '../shared/confirm-dialog';
import { SegmentedThumb } from '../shared/segmented-thumb';
import { DYSLEXIC_FACES, type NumericSetting, type Settings, SettingsService, installedFaces } from '../core/settings.service';

const PREVIEW_FIGURE: DiagramSpec = {
  figure: '0.1', type: 'sequence', width: 420,
  caption: 'A deposit crosses three layers and comes back.',
  look: 'Look at step 2: the only arrow that reaches the database.',
  legend: [{ role: 'frontend', label: 'Angular' }, { role: 'backend', label: 'Spring' }, { role: 'infra', label: 'database' }, { line: 'dashed', label: 'return' }],
  actors: [{ id: 'ui', label: 'Browser', role: 'frontend' }, { id: 'api', label: 'Controller', role: 'backend' }, { id: 'db', label: 'H2', role: 'infra' }],
  messages: [
    { from: 'ui', to: 'api', label: 'POST /deposits', mono: true, step: 1 },
    { from: 'api', to: 'db', label: 'UPDATE', mono: true, step: 2, style: 'accent' },
    { from: 'api', to: 'ui', label: '201', style: 'dashed', step: 3 },
  ],
};

interface SliderDef { key: NumericSetting; label: string; unit: string; help: string }

/** /settings — every control applies instantly (CSS variables on <html>) and is saved by the helper server. */
@Component({
  selector: 'app-settings-page',
  imports: [SegmentedThumb, ConfirmDialog],
  template: `
    @let s = svc.settings();
    <div class="page scroll">
      <div class="inner">
        <header class="head">
          <p class="eyebrow">Ledger course</p>
          <h1>Settings</h1>
          <p class="lede">Changes apply immediately everywhere and are saved in <code>.course-state/settings.json</code>, so they survive restarts and follow you to another browser.</p>
          @if (svc.saveError(); as err) { <p class="warn" role="alert">{{ err }}</p> }
        </header>

        <div class="cols">
          <form class="controls" (submit)="$event.preventDefault()">
            <fieldset class="group card">
              <legend>Appearance</legend>
              <div class="row">
                <span class="row__label" id="lbl-theme">Theme</span>
                <div class="segmented" appSegmentedThumb role="radiogroup" aria-labelledby="lbl-theme">
                  @for (t of themes; track t.id) {
                    <button type="button" class="segmented__item" role="radio" [attr.aria-checked]="s.theme === t.id" [class.segmented__item--active]="s.theme === t.id" (click)="set('theme', t.id)">{{ t.label }}</button>
                  }
                </div>
                <p class="row__help">Dark is true black, built for OLED screens. "Match system" follows your macOS appearance.</p>
              </div>
              <div class="row">
                <label class="check"><input type="checkbox" [checked]="s.reduceMotion" (change)="set('reduceMotion', checked($event))"> <span>Reduce motion</span></label>
                <p class="row__help">Turns off slide and fade animations. The system-wide "Reduce motion" preference is always honoured.</p>
              </div>
            </fieldset>

            <fieldset class="group card">
              <legend>Reading</legend>
              <div class="row">
                <span class="row__label" id="lbl-font">Reading font</span>
                <div class="segmented" appSegmentedThumb role="radiogroup" aria-labelledby="lbl-font">
                  @for (f of fonts; track f.id) {
                    <button type="button" class="segmented__item" role="radio" [attr.aria-checked]="s.readingFont === f.id" [class.segmented__item--active]="s.readingFont === f.id" (click)="set('readingFont', f.id)">{{ f.label }}</button>
                  }
                </div>
                <p class="row__help">{{ dyslexicNote() }}</p>
              </div>
              @for (d of reading; track d.key) {
                <div class="row">
                  <label class="row__label" [for]="'set-' + d.key">{{ d.label }}</label>
                  <div class="slider">
                    <button type="button" class="btn btn--sm btn--icon" (click)="nudge(d.key, -1)" [attr.aria-label]="'Decrease ' + d.label" [disabled]="s[d.key] <= svc.ranges()[d.key].min">−</button>
                    <input type="range" [id]="'set-' + d.key" [min]="svc.ranges()[d.key].min" [max]="svc.ranges()[d.key].max" [step]="svc.ranges()[d.key].step" [value]="s[d.key]" (input)="setNum(d.key, $event)" [attr.aria-valuetext]="shown(d.key, s[d.key])">
                    <button type="button" class="btn btn--sm btn--icon" (click)="nudge(d.key, 1)" [attr.aria-label]="'Increase ' + d.label" [disabled]="s[d.key] >= svc.ranges()[d.key].max">+</button>
                    <output [attr.for]="'set-' + d.key">{{ shown(d.key, s[d.key]) }}</output>
                  </div>
                  <p class="row__help">{{ d.help }}</p>
                </div>
              }
              <div class="row">
                <label class="check"><input type="checkbox" [checked]="s.solutionsExpanded" (change)="set('solutionsExpanded', checked($event))"> <span>Show "Your turn" solutions expanded</span></label>
                <p class="row__help">Off: each solution stays behind "Show solution" until you ask for it.</p>
              </div>
            </fieldset>

            <fieldset class="group card">
              <legend>Highlights</legend>
              <div class="row">
                <span class="row__label" id="lbl-hl">Default highlight colour</span>
                <div class="swatches" role="radiogroup" aria-labelledby="lbl-hl">
                  @for (c of colors; track c) {
                    <button type="button" class="swatch swatch--{{ c }}" role="radio" [attr.aria-checked]="s.highlightColor === c" [class.swatch--current]="s.highlightColor === c" (click)="set('highlightColor', c)" [attr.aria-label]="c" [title]="c"></button>
                  }
                  <mark class="hl hl--{{ s.highlightColor }} swatches__sample">a highlighted phrase</mark>
                </div>
                <p class="row__help">Select text in a lesson to highlight it, add a note or copy it. A new highlight uses this colour until you pick another one. ⌥H highlights the selection with the last colour; "Highlighter" in the lesson header highlights every selection at once.</p>
              </div>
              <div class="row">
                <label class="check"><input type="checkbox" [checked]="s.highlightsVisible" (change)="set('highlightsVisible', checked($event))"> <span>Show highlights in lessons</span></label>
                <p class="row__help">Off hides the colours while you re-read; your highlights and notes are kept.</p>
              </div>
              <div class="row">
                <label class="row__label" for="set-hl-lesson">Clear a lesson's highlights</label>
                @if (hlLessons().length) {
                  <div class="clear">
                    <select id="set-hl-lesson" #pick>
                      @for (l of hlLessons(); track l.lesson) { <option [value]="l.lesson">Lesson {{ l.lesson }} — {{ l.count }} highlight{{ l.count === 1 ? '' : 's' }}, {{ l.notes }} note{{ l.notes === 1 ? '' : 's' }}</option> }
                    </select>
                    <button type="button" class="btn btn--danger btn--sm" (click)="clearing.set(pick.value)">Clear…</button>
                  </div>
                } @else {
                  <p class="row__help" id="set-hl-lesson">No lesson has highlights yet.</p>
                }
                <p class="row__help">Highlights are stored per lesson in <code>.course-state/highlights/</code>.</p>
              </div>
            </fieldset>

            <fieldset class="group card">
              <legend>Embedded IDE</legend>
              <div class="row">
                <label class="check"><input type="checkbox" [checked]="s.ideOpenByDefault" (change)="set('ideOpenByDefault', checked($event))"> <span>Open the IDE pane when a lesson opens</span></label>
                <p class="row__help">Off: lessons open as a wide reading column with "On this page" beside it; the IDE is one click away.</p>
              </div>
              <div class="row">
                <label class="check"><input type="checkbox" [checked]="s.ideFollowsTheme" (change)="set('ideFollowsTheme', checked($event))"> <span>IDE follows the course theme</span></label>
                <p class="row__help">Dark Modern on true black, or Light Modern. Off: the IDE keeps whatever colour theme you choose inside it.</p>
              </div>
              <div class="row">
                <label class="row__label" for="set-ideFontSize">IDE font size</label>
                <div class="slider">
                  <button type="button" class="btn btn--sm btn--icon" (click)="nudge('ideFontSize', -1)" aria-label="Decrease IDE font size" [disabled]="s.ideFontSize <= svc.ranges().ideFontSize.min">−</button>
                  <input type="range" id="set-ideFontSize" [min]="svc.ranges().ideFontSize.min" [max]="svc.ranges().ideFontSize.max" step="1" [value]="s.ideFontSize" (input)="setNum('ideFontSize', $event)" [attr.aria-valuetext]="s.ideFontSize + ' pixels'">
                  <button type="button" class="btn btn--sm btn--icon" (click)="nudge('ideFontSize', 1)" aria-label="Increase IDE font size" [disabled]="s.ideFontSize >= svc.ranges().ideFontSize.max">+</button>
                  <output for="set-ideFontSize">{{ s.ideFontSize }}px</output>
                </div>
                <p class="row__help">Editor and terminal text in the embedded VS Code. @if (!store.ide()?.ready) { The IDE is not running; the size applies when it starts. }</p>
              </div>
            </fieldset>

            <div class="actions">
              <button type="button" class="btn" (click)="reset()" [disabled]="isDefault()">Reset to defaults</button>
              <span class="muted" role="status">{{ isDefault() ? 'Everything is at its default.' : changed() + ' setting(s) changed from the default.' }}</span>
            </div>
          </form>

          <section class="preview" aria-label="Live preview">
            <p class="preview__label">Live preview</p>
            <div class="preview__frame card">
              <div class="lesson-body preview__body" [style.max-width]="'min(100%, ' + s.columnWidth + 'px)'">
                <h2><span class="sec-no">17.2</span> Nothing is sent until someone subscribes</h2>
                <p>Calling <code>list()</code> builds a description of a request. The request leaves the browser only when something <strong>subscribes</strong>, and it comes back later, on its own schedule.</p>
                <div [innerHTML]="code"></div>
                <aside class="callout callout--keyidea"><div class="callout__tab"><span class="callout__kind">Key concept</span><span class="callout__title">A value that has not arrived yet</span></div><div class="callout__body"><p>An <code>Observable</code> is a receipt for a value. Holding the receipt costs nothing; cashing it sends the request.</p></div></aside>
                <div [innerHTML]="figure"></div>
              </div>
            </div>
            <p class="row__help">The preview column is capped by this panel; on the lesson page the column uses the width you set, up to the space available.</p>
          </section>
        </div>
      </div>
    </div>
    @if (clearing(); as id) {
      <app-confirm-dialog animate.leave="overlay-out" [title]="'Delete every highlight and note of lesson ' + id + '?'" body="This cannot be undone. Export them first from the lesson's Highlights & notes list if you want a copy." confirmLabel="Delete highlights" (confirm)="clearLesson(id)" (cancel)="clearing.set(undefined)" />
    }
  `,
  styles: `
    :host { display: block; height: 100%; min-height: 0; }
    .page { height: 100%; }
    .swatches { display: flex; align-items: center; gap: 10px; }
    .swatch { width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--bg); outline: 1px solid var(--border-strong); background: var(--sw); transition: transform var(--t-fast) var(--ease); }
    .swatch:hover { transform: scale(1.1); }
    .swatch--current { outline: 2px solid var(--text); }
    .swatch--yellow { --sw: var(--hl-yellow-dot); } .swatch--green { --sw: var(--hl-green-dot); } .swatch--blue { --sw: var(--hl-blue-dot); } .swatch--pink { --sw: var(--hl-pink-dot); }
    .swatches__sample { margin-left: 8px; font-size: 15px; cursor: default; }
    .clear { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    select { height: 32px; max-width: 100%; padding: 0 10px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg); color: var(--text); }
    .row code { font-size: 0.9em; padding: 1px 5px; border-radius: var(--radius-xs); background: var(--inline-code-bg); }
    .inner { max-width: 1500px; margin: 0 auto; padding: 44px 40px 80px; }
    :host-context(html:not(.vt)) .inner { animation: pop-in var(--t-slow) var(--ease-sheet) both; }
    .eyebrow { margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
    h1 { margin: 0 0 10px; font-size: 40px; line-height: 1.1; font-weight: 600; }
    .lede { margin: 0 0 28px; max-width: 70ch; color: var(--text-2); font-size: 16px; }
    .lede code { font-size: 0.88em; padding: 1px 5px; border-radius: var(--radius-xs); background: var(--inline-code-bg); }
    .warn { margin: -14px 0 24px; color: var(--warning); font-size: 14px; }
    .cols { display: grid; grid-template-columns: minmax(360px, 480px) minmax(0, 1fr); gap: 32px; align-items: start; }
    .controls { display: grid; gap: 18px; }
    .group { margin: 0; padding: 6px 20px 8px; min-width: 0; }
    legend { padding: 0 8px; margin-left: -8px; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
    .row { padding: 14px 0; border-top: 1px solid var(--border); }
    .row:first-of-type { border-top: 0; }
    .row__label { display: block; margin-bottom: 8px; font-size: 14.5px; font-weight: 600; }
    .row__help { margin: 8px 0 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
    .slider { display: grid; grid-template-columns: auto 1fr auto 104px; align-items: center; gap: 10px; }
    .slider output { font-variant-numeric: tabular-nums; font-size: 14px; font-weight: 600; text-align: right; }
    input[type='range'] { width: 100%; accent-color: var(--accent); height: 24px; }
    .check { display: flex; align-items: center; gap: 10px; font-size: 14.5px; font-weight: 600; cursor: pointer; }
    .check input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
    .actions { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 4px 2px; }
    .muted { color: var(--muted); font-size: 13px; }
    .preview { position: sticky; top: 0; min-width: 0; }
    .preview__label { margin: 0 0 8px; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
    .preview__frame { padding: 28px 28px 12px; overflow: hidden; }
    .preview__body { margin: 0 auto; }
    @media (min-width: 2200px) { .row__label, .check { font-size: 18px; } .row__help { font-size: 16px; } legend { font-size: 15px; } .lede { font-size: 20px; } h1 { font-size: 52px; } .slider output { font-size: 17px; } .group { padding: 8px 26px 12px; } .cols { grid-template-columns: minmax(420px, 620px) minmax(0, 1fr); } .muted { font-size: 15px; } }
    @media (max-width: 1100px) { .cols { grid-template-columns: 1fr; } .preview { position: static; } .inner { padding: 28px 22px 60px; } }
  `,
})
export class SettingsPage implements OnInit {
  protected readonly svc = inject(SettingsService);
  protected readonly store = inject(CourseStore);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);
  protected readonly colors = HIGHLIGHT_COLORS;
  protected readonly hlLessons = signal<Array<{ lesson: string; count: number; notes: number }>>([]);
  protected readonly clearing = signal<string | undefined>(undefined);

  ngOnInit(): void { void this.loadHighlightLessons(); }

  private async loadHighlightLessons(): Promise<void> {
    try { this.hlLessons.set((await this.api.highlightSummary()).lessons); } catch { /* the group simply shows none */ }
  }

  async clearLesson(id: string): Promise<void> {
    this.clearing.set(undefined);
    try {
      await this.api.clearHighlights(id);
      try { localStorage.removeItem(`ledger-course.highlights.${id}`); } catch { /* ignore */ }
      this.toasts.success(`Highlights of lesson ${id} deleted.`);
      await this.loadHighlightLessons();
    } catch (e) { this.toasts.error(errorMessage(e)); }
  }

  protected readonly themes: Array<{ id: Settings['theme']; label: string }> = [{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }, { id: 'system', label: 'Match system' }];
  protected readonly fonts: Array<{ id: Settings['readingFont']; label: string }> = [{ id: 'sans', label: 'System sans' }, { id: 'serif', label: 'Serif' }, { id: 'dyslexic', label: 'Dyslexia-friendly' }];
  protected readonly reading: SliderDef[] = [
    { key: 'readingSize', label: 'Reading font size', unit: 'px', help: 'Lesson text. Auto (the default position) fits the screen: 17px on a 14-inch laptop, 18px on mid-size screens, 22px on a 27-inch monitor. Any other value is used exactly, on every screen.' },
    { key: 'codeSize', label: 'Code font size', unit: 'px', help: 'Code blocks and terminal output in lessons. Auto is 15px, or 16px on a 27-inch monitor. Long lines wrap inside their own indentation.' },
    { key: 'lineHeight', label: 'Line height', unit: '', help: 'Spacing between lines of lesson text.' },
    { key: 'columnWidth', label: 'Reading column width', unit: 'px', help: 'The widest a line of lesson text may get. Auto is 1100px, or 1200px on a 27-inch monitor. Figures grow with the text size and shrink to fit the column; they never overflow.' },
  ];
  private readonly faces = signal<string[]>(installedFaces(DYSLEXIC_FACES));
  protected readonly dyslexicNote = computed(() => {
    const f = this.faces();
    return f.length
      ? `Dyslexia-friendly uses the first of these found on this Mac: ${f[0]}${f.length > 1 ? ` (also installed: ${f.slice(1).join(', ')})` : ''}. No font is bundled.`
      : 'Dyslexia-friendly looks for OpenDyslexic, Atkinson Hyperlegible, Lexend or Verdana on this Mac; none was found, so the system sans is used. No font is bundled.';
  });
  protected readonly changed = computed(() => {
    const s = this.svc.settings(), d = this.svc.defaults();
    return (Object.keys(d) as Array<keyof Settings>).filter((k) => s[k] !== d[k]).length;
  });
  protected readonly isDefault = computed(() => this.changed() === 0);

  protected readonly code: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
    '<div class="code-block"><div class="code-block__bar"><span class="code-block__title">accounts-api.ts</span></div><pre class="shiki shiki-plain"><code>' +
    ['list(): Observable&lt;Account[]&gt; {', '  return this.http.get&lt;Account[]&gt;(\'/api/accounts\');   // nothing is sent yet', '}'].map((l) => `<span class="line">${l}</span>`).join('') +
    '</code></pre></div>');
  protected readonly figure: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(renderDiagramSafe(PREVIEW_FIGURE, { idPrefix: 'settings-preview' }).html);

  set<K extends keyof Settings>(key: K, value: Settings[K]): void { this.svc.update({ [key]: value } as Partial<Settings>); }
  setNum(key: NumericSetting, ev: Event): void { this.svc.update({ [key]: Number((ev.target as HTMLInputElement).value) } as Partial<Settings>); }
  nudge(key: NumericSetting, dir: 1 | -1): void {
    const r = this.svc.ranges()[key];
    const v = Math.min(r.max, Math.max(r.min, this.svc.settings()[key] + dir * r.step));
    this.svc.update({ [key]: Math.round(v * 100) / 100 } as Partial<Settings>);
  }
  checked(ev: Event): boolean { return (ev.target as HTMLInputElement).checked; }
  fmt(key: NumericSetting, v: number): string { return key === 'lineHeight' ? v.toFixed(2) : String(v); }
  /** Value shown beside a slider: sizes left at their default are automatic, so show what this screen resolves them to. */
  shown(key: NumericSetting, v: number): string {
    if (key === 'lineHeight') return v.toFixed(2);
    const auto: Partial<Record<NumericSetting, string>> = { readingSize: '--reading-size-auto', codeSize: '--code-size-auto', columnWidth: '--reading-col-auto' };
    const prop = auto[key];
    if (prop && v === this.svc.defaults()[key]) return `Auto · ${getComputedStyle(document.documentElement).getPropertyValue(prop).trim() || `${v}px`}`;
    return `${v}px`;
  }
  async reset(): Promise<void> { await this.svc.reset(); }
}

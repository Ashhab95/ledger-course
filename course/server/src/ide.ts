/** code-server process management: spawn on practice/, write default settings, health-check, restart on crash (max 3). */
import { type ChildProcess, execFile, execFileSync, spawn } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, type WriteStream, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { IDE, PATHS, PORTS, childEnv, pickJavaHome } from './config.js';

export interface IdeStatus {
  enabled: boolean;
  installed: boolean;
  running: boolean;
  ready: boolean;
  url: string;
  folder: string;
  pid?: number;
  restarts: number;
  lastError?: string;
  /** How "open file" is delivered: 'cli' (code-server -r) or 'url' (iframe payload). */
  openMethod: 'cli' | 'url' | 'none';
  embedUrl: string;
}

const MAX_RESTARTS = 3;
let child: ChildProcess | undefined;
let ready = false;
let restarts = 0;
let lastError: string | undefined;
let stopping = false;
let folder = PATHS.practice;
let logStream: WriteStream | undefined;
let openMethod: IdeStatus['openMethod'] = 'cli';

export function ideInstalled(): boolean {
  return existsSync(IDE.bin);
}

export function embedUrl(dir = folder): string {
  return `${IDE.url}/?folder=${encodeURIComponent(dir)}`;
}

export function ideStatus(): IdeStatus {
  return {
    enabled: !IDE.disabled,
    installed: ideInstalled(),
    running: !!child && child.exitCode === null,
    ready,
    url: IDE.url,
    folder,
    pid: child?.pid,
    restarts,
    lastError,
    openMethod: ideInstalled() ? openMethod : 'none',
    embedUrl: embedUrl(),
  };
}

const JAVA_HOME = pickJavaHome() ?? '/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home';

/** OLED colours for the embedded editor: every large surface is pure #000 (pixels off), panels are separated by hairlines. code-server 4.145 names its default theme
 *  "Dark Modern" (theme-defaults/package.json); older builds used "Default Dark Modern", so both scopes are written. */
const OLED_DARK_COLORS: Record<string, string> = {
  'editor.background': '#000000',
  'editorGutter.background': '#000000',
  'editorLineNumber.foreground': '#6e6e73',
  'minimap.background': '#000000',
  'breadcrumb.background': '#000000',
  'editorWidget.background': '#000000',
  'editorGroupHeader.tabsBackground': '#000000',
  'editorGroupHeader.tabsBorder': '#262626',
  'editorGroup.border': '#262626',
  'tab.activeBackground': '#000000',
  'tab.inactiveBackground': '#000000',
  'tab.border': '#262626',
  'tab.activeBorderTop': '#6ea8ff',
  'sideBar.background': '#000000',
  'sideBar.border': '#262626',
  'sideBarSectionHeader.background': '#000000',
  'sideBarSectionHeader.border': '#262626',
  'activityBar.background': '#000000',
  'activityBar.border': '#262626',
  'activityBar.activeBorder': '#6ea8ff',
  'panel.background': '#000000',
  'panel.border': '#262626',
  'panelTitle.activeBorder': '#6ea8ff',
  'terminal.background': '#000000',
  'titleBar.activeBackground': '#000000',
  'titleBar.inactiveBackground': '#000000',
  'titleBar.border': '#262626',
  'statusBar.background': '#000000',
  'statusBar.noFolderBackground': '#000000',
  // VS Code paints the status bar with this colour whenever its window (our iframe) does not have keyboard focus
  'statusBar.inactiveBackground': '#000000',
  'statusBar.border': '#262626',
  'statusBarItem.remoteBackground': '#000000',
  'quickInput.background': '#000000',
  'input.background': '#111111',
  'dropdown.background': '#111111',
  'list.hoverBackground': '#ffffff0d',
  'list.activeSelectionBackground': '#262626',
  'list.inactiveSelectionBackground': '#ffffff12',
  'widget.border': '#262626',
  'focusBorder': '#6ea8ff',
  'scrollbarSlider.background': '#ffffff1f',
  'scrollbarSlider.hoverBackground': '#ffffff33',
};
const OLED_COLOR_CUSTOMIZATIONS: Record<string, Record<string, string>> = {
  '[Dark Modern]': OLED_DARK_COLORS,
  '[Default Dark Modern]': OLED_DARK_COLORS,
};
const COURSE_SCOPES = new Set(['[Dark Modern]', '[Default Dark Modern]']);

const DEFAULT_SETTINGS = {
  'workbench.startupEditor': 'none',
  // never restore unsaved editors: a stale hot-exit backup showed the learner an empty, dirty README.md (⌘S would wipe it)
  'files.hotExit': 'off',
  'window.restoreWindows': 'none',
  'workbench.colorTheme': 'Dark Modern',
  'telemetry.telemetryLevel': 'off',
  'security.workspace.trust.enabled': false,
  'update.mode': 'none',
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'editor.fontFamily': "ui-monospace, 'SF Mono', Menlo, Monaco, 'Courier New', monospace",
  'editor.fontSize': 14,
  'terminal.integrated.fontSize': 13,
  'terminal.integrated.fontFamily': "'SF Mono', Menlo, monospace",
  'terminal.integrated.defaultProfile.osx': 'zsh',
  'terminal.integrated.env.osx': { JAVA_HOME },
  'java.jdt.ls.java.home': JAVA_HOME,
  'java.configuration.runtimes': [{ name: 'JavaSE-21', path: JAVA_HOME, default: true }],
  'java.import.maven.enabled': true,
  'java.configuration.updateBuildConfiguration': 'automatic',
  'java.compile.nullAnalysis.mode': 'disabled',
  'files.exclude': { '**/.git': true, '**/node_modules': true, '**/target': true, '**/.nx': true },
  'workbench.tips.enabled': false,
  'workbench.welcomePage.walkthroughs.openOnInstall': false,
  // keep the workbench focused on code: no AI chat side bar in the embedded pane
  'chat.disableAIFeatures': true,
  'chat.commandCenter.enabled': false,
  'workbench.secondarySideBar.defaultVisibility': 'hidden',
  'workbench.activityBar.location': 'default',
  'window.commandCenter': false,
  'workbench.layoutControl.enabled': false,
  'editor.minimap.enabled': false,
  'explorer.compactFolders': false,
  'extensions.ignoreRecommendations': true,
  // OLED: true black everywhere, like the course UI around it
  'workbench.colorCustomizations': OLED_COLOR_CUSTOMIZATIONS,
};

/** Always enforced, even on an existing install: unsaved-editor restore is a data-loss trap in an embedded IDE. */
const FORCED_SETTINGS: Record<string, unknown> = {
  'files.hotExit': 'off',
  // the course pins its IDE extensions (CLAUDE.md): no silent upgrades. An earlier install held the invalid value "off"
  // for extensions.autoUpdate, which VS Code ignores, and redhat.java updated itself.
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'update.mode': 'none',
};

/** Drop code-server's hot-exit backups (unsaved editor contents from an earlier session) before it starts. */
export function clearIdeBackups(): void {
  try { rmSync(path.join(IDE.userDataDir, 'User', 'Backups'), { recursive: true, force: true }); } catch { /* best effort */ }
}

/** Write settings.json on first start; afterwards only ADD keys that are missing (never override the learner's choices). */
export function ensureSettings(): void {
  mkdirSync(path.dirname(IDE.settingsFile), { recursive: true });
  if (!existsSync(IDE.settingsFile)) {
    writeFileSync(IDE.settingsFile, JSON.stringify(DEFAULT_SETTINGS, null, 2));
    return;
  }
  try {
    const current = JSON.parse(readFileSync(IDE.settingsFile, 'utf8')) as Record<string, unknown>;
    let changed = false;
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      if (!(k in current)) { current[k] = v; changed = true; }
    }
    // settings the course must own for safety (see FORCED_SETTINGS)
    for (const [k, v] of Object.entries(FORCED_SETTINGS)) if (current[k] !== v) { current[k] = v; changed = true; }
    // one-time migrations for installs written by earlier course versions
    const theme = current['workbench.colorTheme'];
    if (theme === 'Default Dark Modern') { current['workbench.colorTheme'] = 'Dark Modern'; changed = true; }
    if (theme === 'Default Light Modern') { current['workbench.colorTheme'] = 'Light Modern'; changed = true; }
    const cc = current['workbench.colorCustomizations'];
    if (cc && typeof cc === 'object' && !Array.isArray(cc)) {
      const keys = Object.keys(cc as object);
      const onlyCourseScopes = keys.length > 0 && keys.every((k) => COURSE_SCOPES.has(k));
      const missingCurrentScope = !('[Dark Modern]' in (cc as object));
      if (onlyCourseScopes && (missingCurrentScope || JSON.stringify((cc as Record<string, unknown>)['[Dark Modern]']) !== JSON.stringify(OLED_DARK_COLORS))) {
        // the learner never edited this block (only our scopes) → replace it with the current palette
        current['workbench.colorCustomizations'] = OLED_COLOR_CUSTOMIZATIONS;
        changed = true;
      }
    }
    if (changed) writeFileSync(IDE.settingsFile, JSON.stringify(current, null, 2));
  } catch {
    /* unparsable (comments/trailing commas) — leave the learner's file alone */
  }
}

async function healthy(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const r = await fetch(`${IDE.url}/healthz`, { signal: ctrl.signal });
    clearTimeout(t);
    return r.ok;
  } catch {
    return false;
  }
}

async function waitHealthy(timeoutMs = 60000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await healthy()) return true;
    if (child && child.exitCode !== null) return false;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function ideArgs(dir: string): string[] {
  return [
    '--auth', 'none',
    '--bind-addr', `127.0.0.1:${PORTS.ide}`,
    '--disable-telemetry',
    '--disable-update-check',
    '--disable-workspace-trust',
    '--disable-getting-started-override',
    '--user-data-dir', IDE.userDataDir,
    '--extensions-dir', IDE.extensionsDir,
    dir,
  ];
}

const BRIDGE_SRC = path.join(PATHS.root, 'course', 'ide-bridge');

/**
 * Install the course-bridge extension (course/ide-bridge) once per version. The web workbench does not notice a change to
 * settings.json on disk, so a theme or font-size change made in the course app reached the editor only after a reload;
 * the extension applies it through VS Code's configuration API instead. code-server deletes extension folders it did not
 * install itself, so the folder is packed as a VSIX and installed with --install-extension. Best effort: without it the
 * editor still works and picks the settings up on its next load.
 */
export function ensureBridge(): void {
  try {
    const version = (JSON.parse(readFileSync(path.join(BRIDGE_SRC, 'package.json'), 'utf8')) as { version: string }).version;
    if (existsSync(path.join(IDE.extensionsDir, `ledger.course-bridge-${version}`, 'extension.js'))) return;
    const stage = mkdtempSync(path.join(tmpdir(), 'ledger-bridge-'));
    try {
      mkdirSync(path.join(stage, 'extension'));
      for (const f of ['package.json', 'extension.js']) copyFileSync(path.join(BRIDGE_SRC, f), path.join(stage, 'extension', f));
      for (const f of ['[Content_Types].xml', 'extension.vsixmanifest']) copyFileSync(path.join(BRIDGE_SRC, f), path.join(stage, f));
      const vsix = path.join(stage, 'course-bridge.vsix');
      execFileSync('zip', ['-qr', vsix, 'extension', '[Content_Types].xml', 'extension.vsixmanifest'], { cwd: stage });
      execFileSync(IDE.bin, ['--user-data-dir', IDE.userDataDir, '--extensions-dir', IDE.extensionsDir, '--install-extension', vsix], { env: childEnv(), timeout: 60_000, stdio: 'ignore' });
    } finally { rmSync(stage, { recursive: true, force: true }); }
  } catch (e) {
    logStream?.write(`[course] course-bridge extension not installed: ${e instanceof Error ? e.message : String(e)}\n`);
  }
}

let lastBridge: { at: number; patch: Record<string, unknown> } | undefined;
/** Hand settings to the running editor (the bridge extension applies them); writes made in quick succession are merged. */
function writeBridge(patch: Record<string, unknown>): void {
  try {
    const at = Date.now();
    const merged = lastBridge && at - lastBridge.at < 1500 ? { ...lastBridge.patch, ...patch } : patch;
    lastBridge = { at, patch: merged };
    mkdirSync(path.dirname(IDE.bridgeFile), { recursive: true });
    writeFileSync(IDE.bridgeFile, JSON.stringify({ _at: at, ...merged }));
  } catch { /* best effort: settings.json has the value for the next load */ }
}

export async function startIde(dir = PATHS.practice): Promise<IdeStatus> {
  folder = existsSync(dir) ? dir : PATHS.root;
  if (!child) writeIdePid(undefined); // a pid file left by a crashed run must never be acted on
  if (IDE.disabled) { lastError = 'disabled by LEDGER_NO_IDE=1'; return ideStatus(); }
  if (!ideInstalled()) { lastError = `code-server not found at ${IDE.bin}`; return ideStatus(); }
  if (child && child.exitCode === null) return ideStatus();
  if (await healthy()) {
    // something already answers on the IDE port (a previous instance) — adopt it rather than fight over the port
    ready = true;
    lastError = undefined;
    return ideStatus();
  }
  ensureSettings();
  clearIdeBackups();
  mkdirSync(PATHS.logs, { recursive: true });
  logStream ??= createWriteStream(path.join(PATHS.logs, 'code-server.log'), { flags: 'a' });
  ensureBridge();
  writeBridge({}); // nothing left over from an earlier run: settings.json is what the editor starts from
  stopping = false;
  ready = false;
  // its own process group, so the whole tree (extension host, file watcher, language servers) can be signalled at once
  child = spawn(IDE.bin, ideArgs(folder), { env: childEnv({ JAVA_HOME, LEDGER_IDE_BRIDGE_FILE: IDE.bridgeFile }), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  writeIdePid(child.pid);
  child.stdout?.on('data', (d: Buffer) => logStream?.write(d));
  child.stderr?.on('data', (d: Buffer) => logStream?.write(d));
  child.on('error', (e) => { lastError = e.message; logStream?.write(`[course] spawn error: ${e.message}\n`); });
  child.on('exit', (code, signal) => {
    ready = false;
    logStream?.write(`[course] code-server exited code=${code} signal=${signal}\n`);
    if (stopping) return;
    if (restarts < MAX_RESTARTS) {
      restarts++;
      lastError = `code-server exited (code ${code}); restarting (${restarts}/${MAX_RESTARTS})`;
      setTimeout(() => { void startIde(folder); }, 1000);
    } else {
      lastError = `code-server crashed ${MAX_RESTARTS} times; giving up. See .course-state/logs/code-server.log`;
    }
  });
  ready = await waitHealthy();
  if (ready) lastError = undefined;
  else if (!lastError) lastError = 'code-server did not become healthy within 60s';
  return ideStatus();
}

/** `.course-state/ide.pid`: the process-group id of the code-server this server started, for the launcher's last-resort cleanup. */
export const ideGroupFile = (): string => path.join(PATHS.state, 'ide.pid');
function writeIdePid(pid: number | undefined): void {
  try {
    if (pid) { mkdirSync(PATHS.state, { recursive: true }); writeFileSync(ideGroupFile(), String(pid)); }
    else rmSync(ideGroupFile(), { force: true });
  } catch { /* best effort */ }
}

/** Every descendant of `root` in `ps -axo pid=,ppid=` output (children first found, then theirs). Exported for tests. */
export function descendants(psOutput: string, root: number): number[] {
  const kids = new Map<number, number[]>();
  for (const line of psOutput.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(line);
    if (!m) continue;
    const pid = Number(m[1]), ppid = Number(m[2]);
    (kids.get(ppid) ?? kids.set(ppid, []).get(ppid)!).push(pid);
  }
  const out: number[] = [];
  const queue = [root];
  while (queue.length) for (const k of kids.get(queue.shift()!) ?? []) if (!out.includes(k) && k !== root) { out.push(k); queue.push(k); }
  return out;
}

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
function signalAll(pids: number[], group: number, signal: NodeJS.Signals): void {
  try { process.kill(-group, signal); } catch { /* the group is gone */ }
  for (const pid of pids) { try { process.kill(pid, signal); } catch { /* already gone */ } }
}

/**
 * Stop code-server AND everything it started. code-server's children (extension host, file watcher, ESLint and Java
 * language servers) outlive a plain SIGTERM to the parent and are then re-parented to launchd, so the tree is listed
 * BEFORE the first signal: SIGTERM to the process group and every listed pid, then SIGKILL to whatever is left after
 * `graceMs`. Resolves when nothing of the tree is alive (or after the SIGKILL).
 */
export async function stopIde(graceMs = 3000): Promise<void> {
  stopping = true;
  const c = child;
  child = undefined;
  ready = false;
  if (!c?.pid) return;
  const root = c.pid;
  let tree: number[] = [];
  try { tree = descendants(execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' }), root); } catch { /* ps unavailable: the group signal still applies */ }
  const all = [root, ...tree];
  signalAll(all, root, 'SIGTERM');
  const deadline = Date.now() + graceMs;
  while (Date.now() < deadline && all.some(alive)) await new Promise((r) => setTimeout(r, 100));
  if (all.some(alive)) {
    signalAll(all.filter(alive), root, 'SIGKILL');
    await new Promise((r) => setTimeout(r, 150));
  }
  writeIdePid(undefined);
}

/** Synchronous last resort for `process.on('exit')`: nothing of the IDE may outlive the helper server. */
export function killIdeNow(): void {
  const pid = child?.pid;
  if (!pid) return;
  try { process.kill(-pid, 'SIGKILL'); } catch { /* gone */ }
  writeIdePid(undefined);
}

/** Resolve a learner file path (relative to practice/ or absolute inside it). */
export function resolvePracticePath(p: string): string | undefined {
  const abs = path.isAbsolute(p) ? path.normalize(p) : path.join(folder, p);
  const rel = path.relative(folder, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return undefined;
  return abs;
}

/**
 * Open a file in the running IDE. Strategy 1: the code-server CLI against the same user-data-dir (`-r <file>`),
 * which talks to the running instance over its IPC socket. The caller falls back to the iframe URL payload if this fails.
 */
export async function openInIde(file: string, line?: number): Promise<{ ok: boolean; method: 'cli' | 'url'; url: string; message?: string }> {
  const abs = resolvePracticePath(file);
  const url = openFileUrl(abs ?? file, line);
  if (!abs) return { ok: false, method: 'url', url, message: 'path is outside the practice folder' };
  if (!existsSync(abs)) return { ok: false, method: 'url', url, message: `file does not exist yet: ${path.relative(folder, abs)}` };
  if (!ready || openMethod !== 'cli') return { ok: false, method: 'url', url };
  const target = line ? `${abs}:${line}` : abs;
  const ok = await new Promise<boolean>((resolve) => {
    const c = execFile(IDE.bin, ['--user-data-dir', IDE.userDataDir, '--extensions-dir', IDE.extensionsDir, '-r', ...(line ? ['-g'] : []), target], { env: childEnv(), timeout: 8000 }, (err, stdout, stderr) => {
      logStream?.write(`[course] open ${target} → ${err ? `error ${err.message}` : 'ok'} ${String(stdout).trim()} ${String(stderr).trim()}\n`);
      resolve(!err);
    });
    c.on('error', () => resolve(false));
  });
  if (!ok) openMethod = 'url';
  return { ok, method: ok ? 'cli' : 'url', url };
}

/** VS Code web payload URL that opens the folder and a file (used when the CLI route is unavailable). */
export function openFileUrl(absFile: string, line?: number): string {
  const payload = JSON.stringify([['openFile', `vscode-remote://localhost:${PORTS.ide}${absFile}${line ? `:${line}` : ''}`]]);
  return `${IDE.url}/?folder=${encodeURIComponent(folder)}&payload=${encodeURIComponent(payload)}`;
}

export function setOpenMethod(m: IdeStatus['openMethod']): void {
  if (m !== 'none') openMethod = m;
}

/** Keep the embedded editor's colour theme in step with the course UI: settings.json for the next load, the bridge for the editor that is open now. */
export function setIdeTheme(theme: 'dark' | 'light'): boolean {
  ensureSettings();
  try {
    const current = JSON.parse(readFileSync(IDE.settingsFile, 'utf8')) as Record<string, unknown>;
    const want = theme === 'light' ? 'Light Modern' : 'Dark Modern';
    writeBridge({ 'workbench.colorTheme': want });
    if (current['workbench.colorTheme'] === want) return true;
    current['workbench.colorTheme'] = want;
    writeFileSync(IDE.settingsFile, JSON.stringify(current, null, 2));
    return true;
  } catch {
    return false;
  }
}

/** Apply the Settings page's IDE font size (editor + terminal): settings.json for the next load, the bridge for the open editor. */
export function setIdeFontSize(px: number): boolean {
  ensureSettings();
  try {
    const current = JSON.parse(readFileSync(IDE.settingsFile, 'utf8')) as Record<string, unknown>;
    const term = Math.max(11, px - 1);
    writeBridge({ 'editor.fontSize': px, 'terminal.integrated.fontSize': term });
    if (current['editor.fontSize'] === px && current['terminal.integrated.fontSize'] === term) return true;
    current['editor.fontSize'] = px;
    current['terminal.integrated.fontSize'] = term;
    writeFileSync(IDE.settingsFile, JSON.stringify(current, null, 2));
    return true;
  } catch {
    return false;
  }
}

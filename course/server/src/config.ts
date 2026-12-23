import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { practiceDir, referenceDir } from '../../../scripts/lib/repos.mjs';

/** Project root (the folder containing package.json, course/, scripts/). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Runtime state (progress, settings, logs). `LEDGER_STATE_DIR` lets tests use a throw-away folder. */
const STATE = process.env['LEDGER_STATE_DIR'] ? path.resolve(process.env['LEDGER_STATE_DIR']) : path.join(ROOT, '.course-state');

/** Lesson content. `LEDGER_CONTENT_DIR` points the server at another content root (fixtures for tools and tests). */
const CONTENT = process.env['LEDGER_CONTENT_DIR'] ? path.resolve(process.env['LEDGER_CONTENT_DIR']) : path.join(ROOT, 'course', 'content');

export const PATHS = {
  root: ROOT,
  content: CONTENT,
  lessons: path.join(CONTENT, 'lessons'),
  sample: path.join(ROOT, 'course', 'content', '_sample'),
  curriculum: path.join(CONTENT, 'curriculum.json'),
  /** The standing map: views for lesson figures and the dashboard's architecture map. */
  map: path.join(CONTENT, '_shared', 'map.json'),
  // one definition for the server, the CLIs and scripts/check.mjs: scripts/lib/repos.mjs
  reference: referenceDir(),
  practice: practiceDir(),
  state: STATE,
  progress: path.join(STATE, 'progress.json'),
  logs: path.join(STATE, 'logs'),
  uiDist: path.join(ROOT, 'course', 'ui', 'dist', 'ui', 'browser'),
  scripts: path.join(ROOT, 'scripts'),
  checkScript: path.join(ROOT, 'scripts', 'check.mjs'),
  diagramsCss: path.join(ROOT, 'course', 'diagrams', 'palette.css'),
};

export const PORTS = {
  server: Number(process.env['LEDGER_PORT'] ?? 4300),
  ide: Number(process.env['LEDGER_IDE_PORT'] ?? 4310),
};

export const HOST = '127.0.0.1';

const ideHome = process.env['LEDGER_IDE_HOME'] ?? path.join(homedir(), '.local', 'share', 'ledger-course', 'ide');
export const IDE = {
  home: ideHome,
  bin: path.join(ideHome, 'code-server-4.145.2-macos-arm64', 'bin', 'code-server'),
  userDataDir: path.join(ideHome, 'user'),
  extensionsDir: path.join(ideHome, 'ext'),
  settingsFile: path.join(ideHome, 'user', 'User', 'settings.json'),
  /** Settings the course wants applied to a RUNNING editor; the course-bridge extension watches this file (see course/ide-bridge). */
  bridgeFile: path.join(ideHome, 'user', 'course-bridge.json'),
  url: `http://${HOST}:${PORTS.ide}`,
  disabled: process.env['LEDGER_NO_IDE'] === '1',
};

/** Same selection order as scripts/env.sh. */
export function pickJavaHome(): string | undefined {
  if (process.env['JAVA_HOME'] && existsSync(path.join(process.env['JAVA_HOME'], 'bin', 'java'))) return process.env['JAVA_HOME'];
  const candidates = [
    '/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home',
    '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
    '/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home',
  ];
  return candidates.find((c) => existsSync(path.join(c, 'bin', 'java')));
}

/** nvm Node 24 bin dir if present (Homebrew Node 23 wins the PATH race in fresh shells; see DECISIONS.md D-001). */
export function nvmNodeBin(): string | undefined {
  const base = path.join(homedir(), '.nvm', 'versions', 'node');
  if (!existsSync(base)) return undefined;
  const v24 = readdirSync(base).filter((d) => d.startsWith('v24.')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const pick = v24.at(-1);
  return pick ? path.join(base, pick, 'bin') : undefined;
}

/** Environment for child processes (git, npm, code-server): nvm Node first, JAVA_HOME set, non-interactive. */
export function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, CI: 'true', NX_DAEMON: process.env['NX_DAEMON'] ?? 'false', FORCE_COLOR: '0', NO_COLOR: '1', ...extra };
  const java = pickJavaHome();
  if (java) {
    env['JAVA_HOME'] = java;
    env['PATH'] = `${path.join(java, 'bin')}:${env['PATH'] ?? ''}`;
  }
  const nodeBin = nvmNodeBin();
  if (nodeBin) env['PATH'] = `${nodeBin}:${env['PATH'] ?? ''}`;
  env['LEDGER_ROOT'] = ROOT;
  return env;
}

export const SAMPLE_ID = 'sample';

declare module '*/scripts/check.mjs' {
  export interface CheckDef { id: string; title: string; cwd?: string; cmd: string; timeoutSec?: number }
  export interface CheckResult { id: string; title: string; status: 'pass' | 'fail' | 'timeout'; exitCode: number | null; durationMs: number; output: string }
  export interface CheckSummary { type: 'done'; lesson: string; passed: number; failed: number; total: number; results: CheckResult[] }
  export function loadCurriculum(): unknown;
  export function loadLesson(id: string): { id: string; slug: string; title: string; dir: string; checks: CheckDef[] };
  export function resolveRepo(repo?: string): string;
  export function defaultRepo(): 'practice' | 'reference';
  export function cleanOutput(out: string): string;
  export function explainSilentFailure(cmd: string, cwd: string, exitCode: number | null): string;
  export function runChecks(opts: { lesson: { id: string; slug: string; title: string; dir: string; checks: CheckDef[] }; repoDir: string; onEvent?: (e: any) => void; only?: string }): Promise<CheckSummary>;
}

declare module '*/scripts/lib/repos.mjs' {
  export const ROOT: string;
  export function practiceDir(): string;
  export function referenceDir(): string;
  export function practiceExists(): boolean;
  export function resolveRepo(repo: string): string;
}

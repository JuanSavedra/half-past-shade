// Web-platform globals available in both browsers and Node 24 that pure modules may use.
// The DOM library stays out of jsconfig.json so pure modules cannot reach window or document.
declare class URLSearchParams {
  constructor(init?: string);
  get(name: string): string | null;
  has(name: string): boolean;
}

// Vite build-time helper used by pure modules, declared here so jsconfig.json keeps the DOM library out.
interface ImportMeta {
  glob(pattern: string | string[], options?: { eager?: boolean; import?: string }): Record<string, unknown>;
}

// HTML structured clone, available in browsers and Node 24.
declare function structuredClone<T>(value: T): T;

// Reporting failures in injected callbacks needs only the shared Node/browser logging API.
declare const console: { error(...data: unknown[]): void };

// Timer handles differ between browsers and Node; consumers only pass them back to clearTimeout.
declare function setTimeout(callback: () => void, delay?: number): unknown;
declare function clearTimeout(handle: unknown): void;

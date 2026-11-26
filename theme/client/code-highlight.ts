// ── Client-side syntax highlighting ──────────────────────────────────
// markdownConfig disables build-time highlighting, so SSR output keeps
// <pre><code class="language-xxx"> with the plain source; highlight.js colors
// it in the browser.

const CDN = "https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.11.1";
const STYLE_ID = "hljs-style";
const SELECTOR = "pre > code:not([data-highlighted])";

interface HLJSApi {
  getLanguage(name: string): object | undefined;
  registerLanguage(name: string, language: unknown): void;
  highlightElement(el: HTMLElement): void;
  configure(options: Record<string, unknown>): void;
}

let loading: Promise<HLJSApi> | null = null;
/** Languages outside the common bundle, loaded once each (false: no such module) */
const extraLanguages = new Map<string, Promise<boolean>>();

function loadHljs(): Promise<HLJSApi> {
  return (loading ??= import(/* @vite-ignore */ `${CDN}/es/highlight.min.js`).then(
    (m) => {
      const hljs = m.default as HLJSApi;
      // The default /\blang(?:uage)?-([\w-]+)\b/i reads "language-c++" as "c"
      hljs.configure({ languageDetectRe: /\blang(?:uage)?-([\w+#-]+)/i });
      return hljs;
    },
    (err) => {
      loading = null; // allow a retry on the next page
      throw err;
    }
  ));
}

function ensureLanguage(hljs: HLJSApi, lang: string): Promise<boolean> {
  if (hljs.getLanguage(lang)) return Promise.resolve(true);
  let p = extraLanguages.get(lang);
  if (!p) {
    p = import(/* @vite-ignore */ `${CDN}/es/languages/${encodeURIComponent(lang)}.min.js`).then(
      (m) => (hljs.registerLanguage(lang, m.default), true),
      () => false // no such language module
    );
    extraLanguages.set(lang, p);
  }
  return p;
}

function addStylesheet() {
  if (document.getElementById(STYLE_ID)) return;
  const link = document.createElement("link");
  link.id = STYLE_ID;
  link.rel = "stylesheet";
  link.href = `${CDN}/styles/atom-one-dark.min.css`;
  document.head.appendChild(link);
}

const languageOf = (el: Element) => /(?:^|\s)language-(\S+)/.exec(el.className)?.[1];

/**
 * Highlight every code block under `root`. Nothing is downloaded when there
 * is none. Blocks in a language highlight.js doesn't know stay plain text.
 */
export async function highlightCode(root: Element | null) {
  const blocks = Array.from(root?.querySelectorAll<HTMLElement>(SELECTOR) ?? []);
  if (blocks.length === 0) return;
  addStylesheet();
  let hljs: HLJSApi;
  try {
    hljs = await loadHljs();
  } catch (err) {
    console.warn("[highlight] failed to load highlight.js", err);
    return;
  }
  await Promise.all(
    blocks.map(async (el) => {
      const lang = languageOf(el);
      const known = lang ? await ensureLanguage(hljs, lang) : true;
      if (!el.isConnected) return; // navigated away
      if (known) hljs.highlightElement(el);
      else el.classList.add("hljs"); // same look as highlighted blocks, no colors
    })
  );
}

// ── Client-side math rendering ───────────────────────────────────────
// The markdown pipeline (use_math_converter in config.ts) emits
//   <span class="math inline">\(…\)</span> / <span class="math display">\[…\]</span>
// with the LaTeX source as text, so SSR output, RSS and no-JS readers keep it.
// In the browser each such span is converted on its own; MathJax never scans
// the page for delimiters.

const MATHJAX_SRC = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-chtml.js";
const SELECTOR = "span.math:not([data-rendered])";

interface MathJaxApi {
  tex2chtmlPromise(tex: string, options: Record<string, unknown>): Promise<HTMLElement>;
  getMetricsFor(node: Element, display?: boolean): Record<string, unknown>;
  texReset(): void;
  startup: {
    defaultReady(): void;
    promise: Promise<void>;
    document: { clear(): unknown; updateDocument(): unknown };
  };
}

declare global {
  interface Window {
    MathJax?: MathJaxApi | Record<string, unknown>;
  }
}

let loading: Promise<MathJaxApi> | null = null;

function loadMathJax(): Promise<MathJaxApi> {
  return (loading ??= new Promise<MathJaxApi>((resolve, reject) => {
    window.MathJax = {
      options: { enableMenu: false },
      startup: {
        typeset: false, // we convert individual elements; no page scan
        ready() {
          const mj = window.MathJax as MathJaxApi;
          mj.startup.defaultReady();
          mj.startup.promise.then(() => resolve(mj), reject);
        }
      }
    };
    const script = document.createElement("script");
    script.src = MATHJAX_SRC;
    script.async = true;
    script.onerror = () => {
      loading = null; // allow a retry on the next page
      reject(new Error(`failed to load ${MATHJAX_SRC}`));
    };
    document.head.appendChild(script);
  }));
}

/** Strip the \(…\) / \[…\] delimiters the markdown renderer added. */
function texOf(el: Element): string {
  const text = el.textContent ?? "";
  return /^\\[([][\s\S]*\\[)\]]$/.test(text) ? text.slice(2, -2) : text;
}

/**
 * Render every math span under `root`. Formulas are converted one after
 * another in document order, so macros from \newcommand carry over to the
 * formulas after them. Spans whose conversion fails keep their LaTeX source.
 */
export async function renderMath(root: Element | null) {
  if (!root?.querySelector(SELECTOR)) return; // no math: don't download MathJax
  let mj: MathJaxApi;
  try {
    mj = await loadMathJax();
  } catch (err) {
    console.warn("[math]", err);
    return;
  }
  if (!root.isConnected) return;

  mj.texReset(); // equation numbers restart on each page
  const metrics = mj.getMetricsFor(root);
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(SELECTOR))) {
    if (!el.isConnected) return; // navigated away
    const display = el.classList.contains("display");
    try {
      const node = await mj.tex2chtmlPromise(texOf(el), { ...metrics, display });
      el.replaceChildren(node);
      el.dataset.rendered = "";
    } catch (err) {
      console.warn("[math] failed to render", texOf(el), err);
    }
  }
  // Add the CSS for the glyphs used by the new nodes
  mj.startup.document.clear();
  mj.startup.document.updateDocument();
}

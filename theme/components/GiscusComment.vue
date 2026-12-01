<template>
  <!-- Hidden until giscus reports it loaded, so a failure leaves no trace (not even the <hr>) -->
  <div v-if="enabled" v-show="loaded" id="Comment">
    <div class="comment-divider" role="separator"></div>
    <div ref="container"></div>
  </div>
</template>

<script setup lang="ts">
import { colorMode } from "@/client/color-mode";
import type { GiscusConfig, ThemeConfig } from "@/node/config";
import { useData } from "vitepress";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";

const GISCUS_ORIGIN = "https://giscus.app";

const { theme, frontmatter, page } = useData<ThemeConfig>();
const container = ref<HTMLElement | null>(null);
const loaded = ref(false);

const config = computed<GiscusConfig | undefined>(() => theme.value.comment);
const enabled = computed(() => !!config.value && frontmatter.value.comment !== false);

/* Discussion title: the page's source path without ".md", e.g. "Article/Contest/foo".
   Independent of base URL and of /foo vs /foo.html, so each article maps to one discussion. */
const term = computed(() => page.value.relativePath.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, ""));

/* Resolve "auto" ourselves: giscus' preferred_color_scheme can't pick transparent_dark,
   which lets the article card's own dark background show through. */
const prefersDark = ref(false);
let media: MediaQueryList | undefined;
const onMediaChange = (e: MediaQueryListEvent) => (prefersDark.value = e.matches);

const giscusTheme = computed(() => {
  const dark = colorMode.value === "auto" ? prefersDark.value : colorMode.value === "dark";
  return dark ? "transparent_dark" : "light";
});

function iframe() {
  return container.value?.querySelector<HTMLIFrameElement>("iframe.giscus-frame") ?? null;
}

function render() {
  loaded.value = false;
  const el = container.value;
  const cfg = config.value;
  if (!el || !cfg) return;
  el.replaceChildren();
  const script = document.createElement("script");
  script.src = `${GISCUS_ORIGIN}/client.js`;
  script.async = true;
  script.crossOrigin = "anonymous";
  const attrs: Record<string, string> = {
    repo: cfg.repo,
    "repo-id": cfg.repoId,
    category: cfg.category,
    "category-id": cfg.categoryId,
    mapping: "specific",
    term: term.value,
    strict: "1",
    "reactions-enabled": cfg.reactionsEnabled === false ? "0" : "1",
    // Metadata messages are how we learn the widget loaded
    "emit-metadata": "1",
    "input-position": cfg.inputPosition ?? "top",
    theme: giscusTheme.value,
    lang: cfg.lang ?? "zh-CN"
    // No loading="lazy": a lazy iframe inside a hidden element would never load
  };
  for (const [k, v] of Object.entries(attrs)) script.setAttribute(`data-${k}`, v);
  el.appendChild(script);
}

function onMessage(event: MessageEvent) {
  if (event.origin !== GISCUS_ORIGIN) return;
  const frame = iframe();
  if (!frame || event.source !== frame.contentWindow) return;
  const data = event.data?.giscus;
  if (!data || typeof data !== "object") return;
  // A discussion was found, or none exists yet and giscus shows the "first comment" box.
  // Any other error keeps the section hidden.
  if ("discussion" in data || (typeof data.error === "string" && data.error.includes("Discussion not found")))
    loaded.value = true;
}

function sendConfig(setConfig: Record<string, unknown>) {
  iframe()?.contentWindow?.postMessage({ giscus: { setConfig } }, GISCUS_ORIGIN);
}

onMounted(() => {
  media = window.matchMedia("(prefers-color-scheme: dark)");
  prefersDark.value = media.matches;
  media.addEventListener("change", onMediaChange);
  window.addEventListener("message", onMessage);
  render();
});
onUnmounted(() => {
  media?.removeEventListener("change", onMediaChange);
  window.removeEventListener("message", onMessage);
});
watch(giscusTheme, (t) => sendConfig({ theme: t }));
/* Re-render if the same instance is reused for another page, or comments get toggled */
watch([term, enabled], () => nextTick(render));
</script>

<style scoped>
#Comment {
  text-indent: 0;
  margin-top: 3em;
}

/* Structural divider: a plain full-width neutral hairline, unlike the centered, fading section breaks inside the article.
   giscus prints its own "N 条评论" header right below, so no label here. */
.comment-divider {
  height: 1px;
  margin-bottom: 1.5em;
  background: light-dark(rgba(0, 0, 0, 0.1), rgba(255, 255, 255, 0.12));
}
</style>

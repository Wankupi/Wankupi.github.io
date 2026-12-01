<template>
  <div class="card" id="article" ref="article">
    <Content />
    <GiscusComment />
  </div>
  <SearchHighlight />
</template>

<script setup lang="ts">
import SearchHighlight from "@/components/SearchHighlight.vue";
import GiscusComment from "@/components/GiscusComment.vue";
import { highlightCode } from "@/client/code-highlight";
import { renderMath } from "@/client/math";
import { onMounted, ref } from "vue";

const article = ref<HTMLElement | null>(null);

onMounted(() => {
  renderMath(article.value);
  highlightCode(article.value);
});
</script>

<style scoped lang="scss">
.card {
  display: block;
  position: relative;
  padding: 2em;
  background-color: var(--card-bg-color);
  box-shadow: 2px 2px 5px 2px rgba(0, 0, 0, 0.5);
  overflow-x: auto;
  border-radius: var(--card-radius);
}

/* Portrait: <main> drops its padding, so the card fills the screen width */
@media (orientation: portrait) {
  .card {
    padding: 1em;
    box-shadow: none;
    border-radius: 0;
  }
}

.card#article {
  /* Long-form reading: slightly larger type, airy leading for CJK, softer-than-pure-black ink */
  font-size: 1.0625rem;
  line-height: 1.7;
  letter-spacing: 0.02em;
  color: light-dark(#2b2b2b, #d4d4d4);
  text-indent: 2em;
  text-align: justify;
  /* Wrap only when a word cannot fit, instead of breaking every English word mid-way */
  overflow-wrap: anywhere;
  tab-size: 4;

  :deep() {
    h1,
    h2,
    h3,
    h4 {
      font-family: var(--font-serif);
      text-align: left;
      text-indent: 0;
      letter-spacing: 0.01em;
      line-height: 1.4;
      color: light-dark(#111, #ececec);
      /* More space above than below, so a heading groups with the text it introduces */
      margin: 1.6em 0 0.6em;
      transition: color 0.2s;
      &:first-child {
        margin-top: 0;
      }
      &:hover {
        color: var(--theme-color);
      }
    }

    h1::before,
    h2::before,
    h3::before,
    h4::before {
      color: var(--theme-color);
      font-family: var(--font-mono);
      font-size: 0.8em;
      margin-right: 0.3rem;
    }

    h1::before {
      content: "#";
    }
    h2::before {
      content: "##";
    }
    h3::before {
      content: "###";
    }
    h4::before {
      content: "####";
    }

    ul,
    ol {
      padding-left: 1.5em;
      text-indent: 0;
    }

    img {
      width: auto;
      height: auto;
      max-width: 100%;
      max-height: 20em;
      margin-left: auto;
      margin-right: auto;
      display: block;
    }

    /* Figure caption — the <em> that immediately follows an <img> */
    img + em {
      display: block;
      text-align: center;
      text-indent: 0;
      margin-top: 0.4em;
      font-size: 0.9em;
      font-style: italic;
      color: light-dark(#555, #999);
    }

    a {
      color: var(--theme-color);
      text-decoration: underline;
    }
    a.header-anchor {
      text-decoration: none;
      color: inherit;
    }

    pre {
      text-indent: 0;
    }
    pre > code {
      display: block;
      padding: 0.5em;
      border-radius: 0.5em;
      overflow-x: auto;
    }
    pre > code:not(.hljs) {
      background-color: #212121;
      color: #eff;
    }

    :not(pre) > code {
      padding: 2px 5px;
      border-radius: 3px;
      background: color-mix(in srgb, var(--theme-color) 8%, transparent);
      color: var(--theme-color);
    }

    p {
      margin: 0.6em 0;
    }

    strong {
      color: light-dark(#111, #f2f2f2);
    }

    li + li {
      margin-top: 0.25em;
    }

    blockquote {
      text-indent: 0;
      margin: 1em 0;
      padding: 0.5em 1em;
      border-left: 3px solid var(--theme-color);
      background: color-mix(in srgb, var(--theme-color) 5%, transparent);
      border-radius: 0 0.3em 0.3em 0;
    }

    table {
      text-indent: 0;
      width: 100%;
      border-collapse: collapse;
      margin: 1em 0;
    }
    th,
    td {
      border: 1px solid #ddd;
      padding: 0.5em 0.8em;
      text-align: left;
    }
    th {
      background: color-mix(in srgb, var(--theme-color) 10%, transparent);
    }
    /* Section break: hairline fading out at both ends, with a small diamond in the middle */
    hr {
      --hr-line: color-mix(in srgb, var(--theme-color) 45%, transparent);
      position: relative;
      overflow: visible;
      height: 1px;
      margin: 2.25em auto;
      border: none;
      background: linear-gradient(
        to right,
        transparent,
        var(--hr-line) 30%,
        transparent calc(50% - 0.75em),
        transparent calc(50% + 0.75em),
        var(--hr-line) 70%,
        transparent
      );
      &::after {
        content: "";
        position: absolute;
        top: 50%;
        left: 50%;
        width: 0.4em;
        height: 0.4em;
        background: color-mix(in srgb, var(--theme-color) 70%, transparent);
        transform: translate(-50%, -50%) rotate(45deg);
      }
    }

    .vp-adaptive-theme[class^="language-"] {
      .lang,
      .copy {
        display: none;
      }
    }
  }
}
</style>

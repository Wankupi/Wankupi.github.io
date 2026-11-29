// ── Keep RSS items stable when articles are moved ────────────────────
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { lastEdit, pathBeforeMoves, resolveHistory, savePersistentCache } from "./time-utils.ts";

/** The parts of vitepress-plugin-rss' PostInfo this hook touches. */
interface FeedPost {
  filepath: string;
  url: string;
  date: string | Date;
  fileContent: string;
  frontmatter: Record<string, any>;
}

export interface FeedIdentityOptions {
  /** Absolute VitePress srcDir */
  srcDir: string;
  /** The `baseUrl` given to vitepress-plugin-rss */
  feedBaseUrl: string;
}

const pageUrl = (rel: string) =>
  rel
    .split(path.sep)
    .join("/")
    .replace(/(^|\/)index\.md$/, "$1")
    .replace(/\.md$/, "");

/**
 * For vitepress-plugin-rss' `filter`. The plugin dates an item by the file's
 * `git log -1` author date and uses its link as guid, so a `git mv` would bump
 * the date and change the guid. Undo both for moves covered by
 * PURE_MOVES_IGNORED_SINCE. An explicit `date` / `guid` in frontmatter wins.
 */
export function stabilizeFeedItem(post: FeedPost, { srcDir, feedBaseUrl }: FeedIdentityOptions) {
  const key = path.relative(srcDir, post.filepath).split(path.sep).join("/");
  const { commits } = resolveHistory(post.filepath, fs.statSync(post.filepath), key);
  savePersistentCache();

  const original = pathBeforeMoves(post.filepath, commits);
  if (original === post.filepath) return; // not moved: leave the plugin's item as is

  // Passing options keeps gray-matter from returning its shared cached object.
  const own = matter(post.fileContent, { excerpt: false }).data;
  const edit = lastEdit(commits);
  if (own.date == null && edit) post.date = new Date(edit.authoredAt);
  if (own.guid == null) {
    const now = pageUrl(path.relative(srcDir, post.filepath));
    const then = pageUrl(path.relative(srcDir, original));
    // post.url is base + page path; swap only the page path
    post.frontmatter.guid = feedBaseUrl + post.url.slice(0, post.url.length - now.length) + then;
  }
}

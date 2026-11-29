// ── Shared persistent cache for git-based page times ─────────────────
// Used by posts.data.ts (content loader), page-times.ts (page hook) and
// feed-identity.ts (RSS items).
import fs from "fs-extra";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const _moduleDir = path.dirname(fileURLToPath(import.meta.url));
const _cacheFile = path.resolve(_moduleDir, "../data/.posts-cache.json");

/**
 * Pure moves (`git mv` without editing, similarity 100%) committed from this
 * time on are not edits: they keep the article's dates, and its RSS guid stays
 * the link it had before. Earlier renames (before the RSS feed existed) still
 * count as edits, so the dates the site already shows don't change.
 */
export const PURE_MOVES_IGNORED_SINCE = Date.parse("2025-10-01T00:00:00Z");

export type GitCommit = {
  /** Committer date (ms) */
  committedAt: number;
  /** Author date (ms) */
  authoredAt: number;
  /** git name-status letter(s) for this file, e.g. "A", "M", "R100" */
  status: string;
  /** For renames: the absolute path before this commit */
  from?: string;
};

export type PersistentCacheEntry = {
  /** The file's commits across renames, newest first; empty if not in git */
  commits: GitCommit[];
  mtimeMs: number;
  size: number;
};

const _persistentCache = new Map<string, PersistentCacheEntry>();
let _cacheLoaded = false;
let _cacheDirty = false;

export function loadPersistentCache(): void {
  if (_cacheLoaded) return;
  _cacheLoaded = true;
  if (!fs.existsSync(_cacheFile)) return;
  try {
    const raw = fs.readJsonSync(_cacheFile) as Record<string, PersistentCacheEntry>;
    for (const [key, value] of Object.entries(raw)) {
      if (
        value &&
        Array.isArray(value.commits) &&
        Number.isFinite(value.mtimeMs) &&
        Number.isFinite(value.size)
      ) {
        _persistentCache.set(key, value);
      }
    }
  } catch {
    // Ignore invalid cache content and rebuild on this run.
  }
}

export function savePersistentCache(): void {
  if (!_cacheDirty) return;
  fs.ensureDirSync(path.dirname(_cacheFile));
  const tmp = `${_cacheFile}.tmp`;
  fs.writeJsonSync(tmp, Object.fromEntries(_persistentCache), { spaces: 2 });
  fs.moveSync(tmp, _cacheFile, { overwrite: true });
  _cacheDirty = false;
}

export function getFileCreatedFallback(stats: fs.Stats): number {
  if (stats.birthtimeMs > 0) return stats.birthtimeMs;
  if (stats.ctimeMs > 0) return stats.ctimeMs;
  return stats.mtimeMs;
}

/** The file's history across renames, newest first. */
export function readGitHistory(file: string): GitCommit[] {
  let output: string;
  try {
    output = execFileSync(
      "git",
      [
        "-c",
        "core.quotePath=false",
        "log",
        "--follow",
        "-M",
        "--format=%x00%ct %at",
        "--name-status",
        "--",
        path.basename(file)
      ],
      { cwd: path.dirname(file), encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }
    );
  } catch {
    return [];
  }

  // Each commit: "<ct> <at>\n\n<status>\t<path>[\t<new path>]". Merges carry no
  // status line and are skipped, like the `git log -1` this replaces.
  const parsed = output
    .split("\0")
    .slice(1)
    .map((chunk) => {
      const [times, line] = chunk.split("\n").filter(Boolean);
      const [ct, at] = (times ?? "").split(" ").map((v) => Number.parseInt(v, 10) * 1000);
      return { committedAt: ct, authoredAt: at, fields: line?.split("\t") };
    })
    .filter((c) => c.committedAt > 0 && c.authoredAt > 0 && c.fields && c.fields.length >= 2);
  if (parsed.length === 0) return [];

  // name-status paths are relative to the repository root
  const current = parsed[0].fields!.at(-1)!;
  const root = file.slice(0, file.length - current.length);

  return parsed.map(({ committedAt, authoredAt, fields }) => {
    const [status, oldPath] = fields!;
    const commit: GitCommit = { committedAt, authoredAt, status };
    if (status.startsWith("R")) commit.from = path.join(root, oldPath);
    return commit;
  });
}

export function resolveHistory(file: string, stats: fs.Stats, cacheKey: string): PersistentCacheEntry {
  loadPersistentCache();

  const cached = _persistentCache.get(cacheKey);
  if (cached && cached.mtimeMs === stats.mtimeMs && cached.size === stats.size) return cached;

  const entry: PersistentCacheEntry = {
    commits: readGitHistory(file),
    mtimeMs: stats.mtimeMs,
    size: stats.size
  };
  _persistentCache.set(cacheKey, entry);
  _cacheDirty = true;
  return entry;
}

const isIgnoredMove = (c: GitCommit) => c.status === "R100" && c.committedAt >= PURE_MOVES_IGNORED_SINCE;

/** The last commit that changed the file's content (or was an old-style rename). */
export function lastEdit(commits: GitCommit[]): GitCommit | undefined {
  return commits.find((c) => !isIgnoredMove(c)) ?? commits.at(-1);
}

export function resolveTimes(
  file: string,
  stats: fs.Stats,
  cacheKey: string
): { createdAt: number; lastCommitAt: number } {
  const { commits } = resolveHistory(file, stats, cacheKey);
  const added = commits.filter((c) => c.status === "A").map((c) => c.committedAt);
  return {
    createdAt: added.length ? Math.min(...added) : getFileCreatedFallback(stats),
    lastCommitAt: lastEdit(commits)?.committedAt ?? stats.mtimeMs
  };
}

/** The path `file` had before the ignored moves, i.e. its path when the feed started. */
export function pathBeforeMoves(file: string, commits: GitCommit[]): string {
  for (const c of commits) if (isIgnoredMove(c) && c.from) file = c.from;
  return file;
}

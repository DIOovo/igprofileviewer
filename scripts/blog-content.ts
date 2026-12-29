import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { mkdtempSync, writeFileSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { blogPosts } from "../lib/blog";
import { publicBlogFilter, seedBlogPost, type BlogRow } from "../lib/blog/record";
import { site } from "../lib/site";

const [action, ...args] = process.argv.slice(2);
const flags = args.filter((arg) => arg !== "--verify-only");
if ((!flags.includes("--local") && !flags.includes("--remote")) ||
    (flags.includes("--remote") && flags.includes("--local"))) {
  throw new Error("Pass either --local or --remote explicitly.");
}
const outputIndex = flags.indexOf("--output");
const outputPath = outputIndex < 0 ? "lib/blog/d1-export.ts" : flags.splice(outputIndex, 2)[1];
if (!outputPath || !outputPath.endsWith(".ts")) throw new Error("Export output must be a TypeScript file.");

function execute(...command: string[]): string {
  return execFileSync(process.execPath, [
    "./node_modules/wrangler/bin/wrangler.js", "d1", "execute", "BLOG_DB", ...flags, ...command,
  ], {
    encoding: "utf8",
    maxBuffer: 12 * 1024 * 1024,
    env: { ...process.env, WRANGLER_WRITE_LOGS: "false", WRANGLER_LOG_SANITIZE: "true" },
  });
}

function readRows(sql: string): BlogRow[] {
  const result = JSON.parse(execute("--command", sql, "--json")) as { success: boolean; results: BlogRow[] }[];
  if (result.length !== 1 || !result[0].success) throw new Error("Unable to read blog rows.");
  return result[0].results;
}

function literal(value: string | number | null): string {
  if (value === null) return "NULL";
  return typeof value === "number" ? String(value) : "'" + value.replaceAll("'", "''") + "'";
}

if (action === "import") {
  const rows = blogPosts.map((post) => seedBlogPost(post, site.url));
  const temp = mkdtempSync(join(tmpdir(), "scaninsta-blog-"));
  try {
    if (!args.includes("--verify-only")) {
      const sql = rows.map((row) => `INSERT INTO blog_posts (${Object.keys(row).join(", ")})
VALUES (${Object.values(row).map(literal).join(", ")}) ON CONFLICT DO NOTHING;`).join("\n");
      const file = join(temp, "import.sql");
      writeFileSync(file, sql, { mode: 0o600 });
      execute("--file", file, "--yes");
    }
    const actual = new Map(readRows("SELECT * FROM blog_posts").map((row) => [row.id, row]));
    for (const row of rows) {
      if (!isDeepStrictEqual(actual.get(row.id), row)) {
        throw new Error(`D1 import did not match the source article ${row.slug}.`);
      }
    }
    console.log(`Verified ${rows.length} imported blog articles, including HTML, dates and SEO fields.`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
} else if (action === "export") {
  const rows = readRows(`SELECT * FROM blog_posts WHERE ${publicBlogFilter} ORDER BY published_at DESC, slug`);
  const destination = resolve(outputPath);
  const temporary = destination + `.${process.pid}.tmp`;
  try {
    writeFileSync(temporary,
      `import type { BlogRow } from "@/lib/blog/record";\n\nexport const exportedBlog: readonly BlogRow[] = ${JSON.stringify(rows, null, 2)};\n`,
      { mode: 0o600 },
    );
    renameSync(temporary, destination);
  } finally {
    rmSync(temporary, { force: true });
  }
  console.log(`Exported ${rows.length} publicly available articles to ${outputPath}.`);
} else {
  throw new Error("Expected import or export.");
}

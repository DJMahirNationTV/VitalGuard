import { gunzipSync } from "node:zlib";
import { validateSitemapUrl, type SitemapURL } from "@power-seo/sitemap";
import { SaxesParser } from "saxes";
import { fetchPage, readBody } from "./http.js";
import { getScanTarget } from "./ssrf.js";

type SitemapStatus = "sitemap" | "index" | "missing" | "invalid" | "unavailable";
type EntryField = "loc" | "lastmod" | "changefreq" | "priority";

export interface SitemapResult {
  url: string;
  status: SitemapStatus;
  entries: number;
  issues: string[];
  issueCount: number;
}

const sitemapNamespace = "http://www.sitemaps.org/schemas/sitemap/0.9";
const fields = new Set<string>(["loc", "lastmod", "changefreq", "priority"]);
const maxSitemapBytes = 2 * 1024 * 1024;
const maxRobotsBytes = 256 * 1024;

function sitemapIssue(url: URL, status: SitemapStatus, message: string): SitemapResult {
  return { url: url.href.slice(0, 2048), status, entries: 0, issues: [message], issueCount: 1 };
}

function webUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

async function findSitemap(page: URL, signal: AbortSignal) {
  try {
    const target = await getScanTarget(new URL("/robots.txt", page).href);
    return await fetchPage(target, async (response) => {
      if (!response.ok || !response.body) return null;

      const robots = await readBody(response.body, maxRobotsBytes, "robots.txt is larger than 256 KB.");
      for (const line of robots.toString("utf8").split(/\r?\n/)) {
        const location = line.match(/^\s*sitemap\s*:\s*([^#\s]+)/i)?.[1];
        const url = location && webUrl(location);
        if (url) return url;
      }

      return null;
    }, signal);
  } catch {
    return null;
  }
}

function parseSitemap(xml: string, url: URL): SitemapResult {
  const report: SitemapResult = { url: url.href.slice(0, 2048), status: "invalid", entries: 0, issues: [], issueCount: 0 };
  const parser = new SaxesParser({ xmlns: true });
  let namespace = "";
  let depth = 0;
  let entry: Partial<Record<EntryField, string>> | null = null;
  let field: EntryField | null = null;
  let value = "";

  function addIssue(message: string) {
    report.issueCount++;
    if (report.issues.length < 20) report.issues.push(message.slice(0, 300));
  }

  parser.on("doctype", () => { throw new Error("Sitemaps do not use document types."); });
  parser.on("opentag", ({ local, uri }) => {
    depth++;
    if (depth === 1) {
      if (local === "urlset") report.status = "sitemap";
      if (local === "sitemapindex") report.status = "index";
      namespace = uri;
      if (uri !== sitemapNamespace) addIssue("The standard sitemap namespace is missing.");
    }

    if (depth === 2 && uri === namespace && (
      (report.status === "sitemap" && local === "url") || (report.status === "index" && local === "sitemap")
    )) {
      entry = {};
    }

    if (depth === 3 && entry && uri === namespace && fields.has(local)) {
      field = local as EntryField;
      value = "";
    }
  });

  function readText(text: string) {
    if (depth === 3 && field) value += text;
  }
  parser.on("text", readText);
  parser.on("cdata", readText);

  parser.on("closetag", () => {
    if (depth === 3 && entry && field) {
      entry[field] = value.trim();
      field = null;
    }
    if (depth === 2 && entry) {
      report.entries++;
      const loc = entry.loc ?? "";
      const priority = entry.priority === undefined ? undefined : Number(entry.priority || NaN);
      const result = validateSitemapUrl({
        loc,
        lastmod: entry.lastmod,
        changefreq: entry.changefreq as SitemapURL["changefreq"],
        priority,
      });

      for (const error of result.errors) addIssue(`Entry ${report.entries}. ${error}`);
      if (loc && result.errors.length === 0 && !webUrl(loc)) {
        addIssue(`Entry ${report.entries} needs a valid web URL.`);
      }
      if (Number.isNaN(priority)) addIssue(`Entry ${report.entries} has an invalid priority.`);
      entry = null;
    }
    depth--;
  });

  try {
    parser.write(xml).close();
  } catch {
    return sitemapIssue(url, "invalid", "The sitemap contains invalid or unsupported XML.");
  }

  if (report.status === "invalid") return sitemapIssue(url, "invalid", "This URL did not return a sitemap.");
  if (report.entries === 0) addIssue("The sitemap has no entries.");
  return report;
}

export async function checkSitemap(page: URL): Promise<SitemapResult> {
  const signal = AbortSignal.timeout(8_000);
  const url = await findSitemap(page, signal) ?? new URL("/sitemap.xml", page);

  try {
    signal.throwIfAborted();
    const target = await getScanTarget(url.href);
    return await fetchPage(target, async (response, finalUrl) => {
      if (response.status === 404 || response.status === 410) {
        return sitemapIssue(finalUrl, "missing", "No sitemap found at this URL.");
      }
      if (!response.ok || !response.body) {
        return sitemapIssue(finalUrl, "unavailable", `The sitemap URL returned HTTP ${response.status}.`);
      }

      const data = await readBody(response.body, maxSitemapBytes, "The sitemap is larger than 2 MB.");
      try {
        const bytes = data[0] === 0x1f && data[1] === 0x8b
          ? gunzipSync(data, { maxOutputLength: maxSitemapBytes })
          : data;
        return parseSitemap(new TextDecoder("utf-8", { fatal: true }).decode(bytes), finalUrl);
      } catch {
        return sitemapIssue(finalUrl, "invalid", "The sitemap could not be decoded within the 2 MB limit.");
      }
    }, signal);
  } catch (error) {
    const message = signal.aborted ? "The sitemap check timed out."
      : error instanceof Error ? error.message : "The sitemap could not be read.";
    return sitemapIssue(url, "unavailable", message);
  }
}

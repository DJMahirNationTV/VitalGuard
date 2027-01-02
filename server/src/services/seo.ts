import { MIMEType } from "node:util";
import { validateMetaDescription, validateTitle } from "@power-seo/core";
import { loadBuffer } from "cheerio";
import { checkSchema, type SchemaResult } from "./schema.js";

const maxPageBytes = 1024 * 1024;
const maxTagLength = 2048;

export interface SeoResult {
  title: string | null;
  description: string | null;
  canonical: string | null;
  robots: string[];
  issues: string[];
  schema?: SchemaResult;
}

function parseUrl(value: string, base: URL) {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}

async function readHtml(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, bytes);

      bytes += value.byteLength;
      if (bytes > maxPageBytes) throw new Error("The HTML is larger than 1 MB.");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function checkSeo(response: Response, url: URL): Promise<SeoResult> {
  if (!response.ok) throw new Error(`The page returned HTTP ${response.status}.`);

  const contentType = response.headers.get("content-type") ?? "";
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (!response.body || (type !== "text/html" && type !== "application/xhtml+xml")) {
    throw new Error("The SEO checker needs an HTML page.");
  }

  const charset = new MIMEType(contentType).params.get("charset");
  const html = await readHtml(response.body);
  const $ = loadBuffer(html, { encoding: { transportLayerEncodingLabel: charset ?? undefined } });
  const head = $("head");
  const title = head.find("title").first().text().trim() || null;
  const description = head.find('meta[name="description" i]').first().attr("content")?.trim() || null;
  const canonical = head.find('link[rel~="canonical" i]').first().attr("href")?.trim() || null;
  const robots = head.find('meta[name="robots" i], meta[name="googlebot" i]').map((_, tag) => {
    const content = $(tag).attr("content")?.trim();
    return content ? `${$(tag).attr("name")}: ${content}` : null;
  }).get();
  const robotsHeader = response.headers.get("x-robots-tag");
  if (robotsHeader) robots.push(`X-Robots-Tag: ${robotsHeader}`);

  const issues: string[] = [];
  if (!title) {
    issues.push("Add a page title.");
  } else if (validateTitle(title).severity !== "info") {
    issues.push("Review the length of the page title.");
  }
  if (!description) {
    issues.push("Add a meta description.");
  } else if (validateMetaDescription(description).severity !== "info") {
    issues.push("Review the length of the meta description.");
  }

  if (!canonical) {
    issues.push("No canonical link found.");
  } else {
    const base = parseUrl(head.find("base[href]").first().attr("href") ?? "", url) ?? url;
    const canonicalUrl = parseUrl(canonical, base);
    if (!canonicalUrl || !["http:", "https:"].includes(canonicalUrl.protocol)) {
      issues.push("The canonical link is not a valid web URL.");
    }
  }

  if (robots.some((rule) => /(?:^|[\s,:])(?:noindex|none)(?=$|[\s,])/i.test(rule))) {
    issues.push("A robots rule tells search engines to leave this page out of search results.");
  }

  return {
    title: title?.slice(0, maxTagLength) ?? null,
    description: description?.slice(0, maxTagLength) ?? null,
    canonical: canonical?.slice(0, maxTagLength) ?? null,
    robots: robots.slice(0, 10).map((rule) => rule.slice(0, maxTagLength)),
    issues,
    schema: checkSchema($('script[type="application/ld+json" i]').map((_, tag) => $(tag).text()).get()),
  };
}

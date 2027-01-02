import { MIMEType } from "node:util";
import { validateMetaDescription, validateTitle } from "@power-seo/core";
import { loadBuffer } from "cheerio";
import { readBody } from "./http.js";
import { checkImages, type ImageAudit } from "./images.js";
import { checkSchema, type SchemaResult } from "./schema.js";
import type { SitemapResult } from "./sitemap.js";

const maxPageBytes = 1024 * 1024;
const maxTagLength = 2048;

type MetaDraft = {
  title: string;
  description: string;
  canonical: string;
  image: string;
};

export interface SeoResult {
  title: string | null;
  description: string | null;
  canonical: string | null;
  robots: string[];
  issues: string[];
  schema?: SchemaResult;
  sitemap?: SitemapResult;
  images?: ImageAudit;
  metaDraft?: MetaDraft;
}

function parseUrl(value: string, base: URL) {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}

function webUrl(value: string | null, base: URL) {
  const url = value ? parseUrl(value, base) : null;
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  return url.href;
}

function shorten(text: string, limit: number) {
  const characters = Array.from(text.replace(/\s+/g, " ").trim());
  if (characters.length <= limit) return characters.join("");

  const start = characters.slice(0, limit + 1).join("");
  const space = start.lastIndexOf(" ");
  return (space > start.length / 2 ? start.slice(0, space) : characters.slice(0, limit).join("")).trim();
}

export async function checkSeo(response: Response, url: URL): Promise<SeoResult> {
  if (!response.ok) throw new Error(`The page returned HTTP ${response.status}.`);

  const contentType = response.headers.get("content-type") ?? "";
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (!response.body || (type !== "text/html" && type !== "application/xhtml+xml")) {
    throw new Error("The SEO checker needs an HTML page.");
  }

  const charset = new MIMEType(contentType).params.get("charset");
  const html = await readBody(response.body, maxPageBytes, "The HTML is larger than 1 MB.");
  const $ = loadBuffer(html, { encoding: { transportLayerEncodingLabel: charset ?? undefined } });
  const head = $("head");
  const title = head.find("title").first().text().trim() || null;
  const description = head.find('meta[name="description" i]').first().attr("content")?.trim() || null;
  const canonical = head.find('link[rel~="canonical" i]').first().attr("href")?.trim() || null;
  const base = parseUrl(head.find("base[href]").first().attr("href") ?? "", url) ?? url;
  const canonicalUrl = webUrl(canonical, base);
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
  } else if (!canonicalUrl) {
    issues.push("The canonical link is not a valid web URL.");
  }

  if (robots.some((rule) => /(?:^|[\s,:])(?:noindex|none)(?=$|[\s,])/i.test(rule))) {
    issues.push("A robots rule tells search engines to leave this page out of search results.");
  }

  const main = $("main, article").first();
  const heading = main.find("h1").first().text().trim() || $("h1").first().text().trim();
  const paragraph = (main.length ? main : $("body")).find("p").toArray()
    .map((tag) => $(tag).text().trim()).find((text) => text.length >= 50) ?? "";
  const socialImage = head.find('meta[property="og:image" i]').first().attr("content")?.trim()
    || head.find('meta[name="twitter:image" i]').first().attr("content")?.trim()
    || null;
  const draftTitle = title && (title.length >= 50 || title.length >= heading.length) ? title : heading;
  const draftDescription = description && (description.length >= 120 || description.length >= paragraph.length)
    ? description : paragraph;

  return {
    title: title?.slice(0, maxTagLength) ?? null,
    description: description?.slice(0, maxTagLength) ?? null,
    canonical: canonical?.slice(0, maxTagLength) ?? null,
    robots: robots.slice(0, 10).map((rule) => rule.slice(0, maxTagLength)),
    issues,
    schema: checkSchema($('script[type="application/ld+json" i]').map((_, tag) => $(tag).text()).get()),
    images: checkImages($),
    metaDraft: {
      title: shorten(draftTitle, 60),
      description: shorten(draftDescription, 160),
      canonical: (canonicalUrl ?? url.href).slice(0, maxTagLength),
      image: (webUrl(socialImage, base) ?? "").slice(0, maxTagLength),
    },
  };
}

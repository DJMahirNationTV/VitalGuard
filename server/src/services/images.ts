import { analyzeAltText, analyzeImageFormats, auditLazyLoading, type ImageInfo, type ImageIssue } from "@power-seo/images";
import type { CheerioAPI } from "cheerio";

type ImageFinding = {
  source: string;
  severity: "error" | "warning";
  message: string;
};

export interface ImageAudit {
  total: number;
  checked: number;
  missingAlt: number;
  issues: ImageFinding[];
  issueCount: number;
}

const maxImages = 250;
const maxIssues = 20;
const messages: Record<string, string> = {
  "alt-missing": "Add alt text, or use an empty alt attribute for a decorative image.",
  "alt-too-short": "Describe what is in the image.",
  "alt-too-long": "Shorten the alt text.",
  "alt-redundant-prefix": "Describe the image without starting with words like Image of.",
  "alt-filename": "Replace the filename with a description of the image.",
  "alt-duplicate": "Use different descriptions when the images show different things.",
  "lazy-above-fold": "This image is set to lazy load and marked high priority.",
  "dimensions-missing": "Add width and height so the page can reserve space for the image.",
};

function dimension(value?: string) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

export function checkImages($: CheerioAPI): ImageAudit {
  const tags = $("img");
  const images: ImageInfo[] = tags.slice(0, maxImages).toArray().map((tag, index) => {
    const image = $(tag);
    const source = image.attr("src")?.trim();
    const src = source && !/^data:/i.test(source) ? source.slice(0, 512) : `Image ${index + 1}`;
    return {
      src,
      alt: image.attr("alt")?.trim(),
      width: dimension(image.attr("width")),
      height: dimension(image.attr("height")),
      loading: image.attr("loading")?.trim().toLowerCase(),
      isAboveFold: image.attr("fetchpriority")?.trim().toLowerCase() === "high" ? true : undefined,
    };
  });

  const issues: ImageFinding[] = [];
  function addImageIssue(issue: ImageIssue) {
    if (issue.severity !== "error" && issue.severity !== "warning") return;
    issues.push({
      source: issue.image?.src ?? "",
      severity: issue.id === "lazy-above-fold" ? "warning" : issue.severity,
      message: messages[issue.id] ?? issue.title,
    });
  }

  const alt = analyzeAltText(images);
  alt.issues.forEach(addImageIssue);
  auditLazyLoading(images).issues.forEach(addImageIssue);
  for (const format of analyzeImageFormats(images).results) {
    if (format.recommendation) {
      issues.push({
        source: format.src,
        severity: "warning",
        message: `Consider using WebP or AVIF for this ${format.currentFormat.toUpperCase()} image.`,
      });
    }
  }

  return {
    total: tags.length,
    checked: images.length,
    missingAlt: images.filter((image) => image.alt === undefined).length,
    issues: issues.slice(0, maxIssues),
    issueCount: issues.length,
  };
}

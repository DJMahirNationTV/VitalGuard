import { Agent } from "undici";
import { getScanTarget, targetLookup, type ScanTarget } from "./ssrf.js";

const headerNames = [
  "Strict-Transport-Security",
  "Content-Security-Policy",
  "X-Frame-Options",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "Permissions-Policy",
];

export interface HeadersResult {
  url: string;
  status: number;
  score: number;
  headers: { name: string; value: string | null; passed: boolean }[];
}

const redirectCodes = [301, 302, 303, 307, 308];
const maxRedirects = 5;

async function readResponse(target: ScanTarget, signal: AbortSignal) {
  const dispatcher = new Agent({ connect: { lookup: targetLookup(target) } });
  const options = { dispatcher, redirect: "manual", signal } as const;

  try {
    const response = await fetch(target.url, options);
    await response.body?.cancel();
    return response;
  } catch {
    throw new Error(signal.aborted
      ? "Die HTTP-Anfrage hat zu lange gedauert."
      : "Die HTTP-Header konnten nicht abgerufen werden.");
  } finally {
    await dispatcher.destroy();
  }
}

export async function checkHeaders(firstTarget: ScanTarget): Promise<HeadersResult> {
  const signal = AbortSignal.timeout(12_000);
  let target = firstTarget;

  for (let redirects = 0; ; redirects++) {
    const response = await readResponse(target, signal);
    const location = response.headers.get("location");

    if (location && redirectCodes.includes(response.status)) {
      if (redirects === maxRedirects) throw new Error("Die URL hat zu oft weitergeleitet.");

      let url: URL;
      try {
        url = new URL(location, target.url);
      } catch {
        throw new Error("Die Website hat eine ungültige Weiterleitungs-URL geliefert.");
      }

      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("Nur HTTP- und HTTPS-Weiterleitungen sind erlaubt.");
      }

      target = await getScanTarget(url.href);
      continue;
    }

    const headers = headerNames.map((name) => {
      const value = response.headers.get(name)?.trim() || null;
      const passed = value !== null && (name !== "Strict-Transport-Security" || target.url.protocol === "https:");
      return { name, value, passed };
    });

    return {
      url: target.url.href,
      status: response.status,
      score: Math.round(headers.filter((header) => header.passed).length / headers.length * 100),
      headers,
    };
  }
}

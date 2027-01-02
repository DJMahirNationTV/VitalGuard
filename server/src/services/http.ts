import { Agent } from "undici";
import { getScanTarget, targetLookup, type ScanTarget } from "./ssrf.js";

const redirects = [301, 302, 303, 307, 308];
const maxRedirects = 5;

export async function fetchPage<T>(
  firstTarget: ScanTarget,
  readPage: (response: Response, url: URL) => Promise<T>,
  signal = AbortSignal.timeout(12_000),
): Promise<T> {
  let target = firstTarget;

  for (let count = 0; ; count++) {
    const dispatcher = new Agent({ connect: { lookup: targetLookup(target) } });
    const options = { dispatcher, redirect: "manual", signal } as const;

    try {
      const response = await fetch(target.url, options).catch(() => {
        throw new Error(signal.aborted
          ? "Die HTTP-Anfrage hat zu lange gedauert."
          : "Die Website konnte nicht abgerufen werden.");
      });
      const location = response.headers.get("location");

      if (!location || !redirects.includes(response.status)) {
        return await readPage(response, target.url);
      }

      await response.body?.cancel();
      if (count === maxRedirects) throw new Error("Die URL hat zu oft weitergeleitet.");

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
    } finally {
      await dispatcher.destroy();
    }
  }
}

export async function readBody(body: ReadableStream<Uint8Array>, limit: number, message: string) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, bytes);

      bytes += value.byteLength;
      if (bytes > limit) throw new Error(message);
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

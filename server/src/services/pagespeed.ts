export type Strategy = "mobile" | "desktop";

export interface MetricResult {
  value: number | null;
  displayValue: string | null;
  score: number | null;
}

export interface PageSpeedResult {
  strategy: Strategy;
  scores: {
    performance: number | null;
    accessibility: number | null;
    bestPractices: number | null;
    seo: number | null;
  };
  vitals: {
    lcp: MetricResult;
    cls: MetricResult;
    fcp: MetricResult;
    tbt: MetricResult;
    ttfb: MetricResult;
    inpFieldMs: number | null;
  };
}

function toScore100(score?: number | null): number | null {
  return typeof score === "number" ? Math.round(score * 100) : null;
}

function extractAudit(audits: Record<string, any>, key: string): MetricResult {
  const audit = audits?.[key];
  return {
    value: typeof audit?.numericValue === "number" ? Math.round(audit.numericValue * 100) / 100 : null,
    displayValue: audit?.displayValue ?? null,
    score: typeof audit?.score === "number" ? audit.score : null,
  };
}

export async function runPageSpeedAudit(
  targetUrl: string,
  strategy: Strategy = "mobile"
): Promise<PageSpeedResult> {
  const params = new URLSearchParams({
    url: targetUrl,
    strategy,
  });

  // We will use all 4 Lighthouse Categories
  for (const cat of ["performance", "accessibility", "best-practices", "seo"]) {
    params.append("category", cat);
  }

  const apiKey = process.env.PAGESPEED_API_KEY;
  if (apiKey) {
    params.set("key", apiKey);
  }

  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;

  const signal = AbortSignal.timeout(45_000);
  let response: Response;
  try {
    response = await fetch(endpoint, { signal });
  } catch {
    throw new Error(signal.aborted ? "PageSpeed audit timed out." : "Could not reach the PageSpeed API.");
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`PageSpeed API error (${response.status}).`);
  }

  const data = (await response.json()) as any;
  const categories = data.lighthouseResult?.categories ?? {};
  const audits = data.lighthouseResult?.audits ?? {};
  const inpField = data.loadingExperience?.metrics?.INTERACTION_TO_NEXT_PAINT?.percentile ?? null;

  return {
    strategy,
    scores: {
      performance: toScore100(categories.performance?.score),
      accessibility: toScore100(categories.accessibility?.score),
      bestPractices: toScore100(categories["best-practices"]?.score),
      seo: toScore100(categories.seo?.score),
    },
    vitals: {
      lcp: extractAudit(audits, "largest-contentful-paint"),
      cls: extractAudit(audits, "cumulative-layout-shift"),
      fcp: extractAudit(audits, "first-contentful-paint"),
      tbt: extractAudit(audits, "total-blocking-time"),
      ttfb: extractAudit(audits, "server-response-time"),
      inpFieldMs: typeof inpField === "number" ? inpField : null,
    },
  };
}

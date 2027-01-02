import { analyzeTrend } from "@power-seo/analytics";
import type { ScanRecord } from "../db/schema.js";

type SavedScore = Pick<ScanRecord, "createdAt" | "pagespeed">;

export function scanAnalytics(scans: SavedScore[]) {
  const points = scans.map(({ createdAt, pagespeed }) => ({
    date: createdAt,
    seo: pagespeed?.scores.seo ?? null,
    performance: pagespeed?.scores.performance ?? null,
  })).filter((point) => point.seo !== null || point.performance !== null);

  function getTrend(metric: "seo" | "performance") {
    const scores = points.flatMap((point) => {
      const value = point[metric];
      return value === null ? [] : [{ date: point.date, value }];
    });
    const latest = scores.at(-1);
    if (!latest) return null;

    return {
      latest: latest.value,
      direction: scores.length > 1 ? analyzeTrend(scores, metric).trend : null,
      change: scores.length > 1 ? latest.value - scores[0].value : null,
    };
  }

  return {
    points,
    seo: getTrend("seo"),
    performance: getTrend("performance"),
  };
}

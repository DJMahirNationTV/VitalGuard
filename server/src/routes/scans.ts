import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { openDb } from "../db/index.js";
import { scans, type ScanRecord } from "../db/schema.js";
import { scanAnalytics } from "../services/analytics.js";
import { checkHeaders } from "../services/headers.js";
import { fetchPage } from "../services/http.js";
import { runPageSpeedAudit } from "../services/pagespeed.js";
import { checkSeo } from "../services/seo.js";
import { checkSitemap } from "../services/sitemap.js";
import { checkSsl } from "../services/ssl.js";
import { getScanTarget, type ScanTarget } from "../services/ssrf.js";

const createScanSchema = z.object({
  url: z.string().trim().min(1, "Bitte eine URL angeben."),
  strategy: z.enum(["mobile", "desktop"]).default("mobile"),
});

async function checkPage(target: ScanTarget) {
  const page = await fetchPage(target, async (response, url) => {
    const headers = checkHeaders(response, url);

    try {
      const seo = await checkSeo(response, url);
      return { headers, seo, seoError: null };
    } catch (error) {
      const seoError = error instanceof Error ? error.message : "The SEO check failed.";
      return { headers, seo: null, seoError };
    }
  });

  if (page.seo) page.seo.sitemap = await checkSitemap(new URL(page.headers.url));
  return page;
}

export async function scansRoutes(app: FastifyInstance, { db }: { db: ReturnType<typeof openDb> }) {
  app.post(
    "/scans",
    {
      config: {
        // Rate limits are pretty much strict here
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const parsedBody = createScanSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return reply.code(400).send({
          error: "Ungültige Eingabe",
          details: parsedBody.error.issues.map((i) => i.message),
        });
      }

      let target: ScanTarget;
      try {
        target = await getScanTarget(parsedBody.data.url);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : "Ungültige URL",
        });
      }

      const { strategy } = parsedBody.data;
      const targetUrl = target.url.toString();

      const [pagespeedRes, sslRes, pageRes] = await Promise.allSettled([
        runPageSpeedAudit(targetUrl, strategy),
        checkSsl(target),
        checkPage(target),
      ]);

      const errors: ScanRecord["errors"] = {};
      const pagespeed =
        pagespeedRes.status === "fulfilled" ? pagespeedRes.value : null;
      const ssl = sslRes.status === "fulfilled" ? sslRes.value : null;
      const page = pageRes.status === "fulfilled" ? pageRes.value : null;

      if (pagespeedRes.status === "rejected") {
        request.log.error(pagespeedRes.reason, "PageSpeed audit failed");
        errors.pagespeed =
          pagespeedRes.reason instanceof Error
            ? pagespeedRes.reason.message
            : "PageSpeed-Abfrage fehlgeschlagen";
      }

      if (sslRes.status === "rejected") {
        request.log.warn(sslRes.reason, "TLS check failed");
        errors.ssl =
          sslRes.reason instanceof Error
            ? sslRes.reason.message
            : "TLS-Prüfung fehlgeschlagen";
      }

      if (pageRes.status === "rejected") {
        request.log.warn(pageRes.reason, "Page request failed");
        errors.headers =
          pageRes.reason instanceof Error
            ? pageRes.reason.message
            : "HTTP-Header-Prüfung fehlgeschlagen";
        errors.seo = errors.headers;
      }

      if (page?.seoError) errors.seo = page.seoError;

      const record: ScanRecord = {
        id: randomUUID(),
        url: targetUrl,
        strategy,
        createdAt: new Date().toISOString(),
        pagespeed,
        ssl,
        headers: page?.headers ?? null,
        seo: page?.seo ?? null,
        errors,
      };

      db.insert(scans).values(record).run();

      return reply.code(201).send(record);
    }
  );


  app.get("/scans", async () => {
    const items = db.select().from(scans).orderBy(desc(scans.createdAt)).limit(20).all();
    return { items };
  });


  app.get<{ Params: { id: string } }>("/scans/:id", async (request, reply) => {
    const scan = db.select().from(scans).where(eq(scans.id, request.params.id)).get();
    if (!scan) {
      return reply.code(404).send({ error: "Scan nicht gefunden." });
    }
    return scan;
  });

  app.get<{ Params: { id: string } }>("/scans/:id/analytics", async (request, reply) => {
    const scan = db.select({ url: scans.url, strategy: scans.strategy })
      .from(scans).where(eq(scans.id, request.params.id)).get();
    if (!scan) return reply.code(404).send({ error: "Scan nicht gefunden." });

    const history = db.select({ createdAt: scans.createdAt, pagespeed: scans.pagespeed })
      .from(scans)
      .where(and(eq(scans.url, scan.url), eq(scans.strategy, scan.strategy)))
      .orderBy(desc(scans.createdAt), desc(scans.id))
      .limit(20)
      .all()
      .reverse();

    return scanAnalytics(history);
  });
}

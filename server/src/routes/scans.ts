import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { checkHeaders, type HeadersResult } from "../services/headers.js";
import {
  runPageSpeedAudit,
  type PageSpeedResult,
  type Strategy,
} from "../services/pagespeed.js";
import { checkSsl, type SslResult } from "../services/ssl.js";
import { getScanTarget, type ScanTarget } from "../services/ssrf.js";

const createScanSchema = z.object({
  url: z.string().trim().min(1, "Bitte eine URL angeben."),
  strategy: z.enum(["mobile", "desktop"]).default("mobile"),
});

export interface ScanRecord {
  id: string;
  url: string;
  strategy: Strategy;
  createdAt: string;
  pagespeed: PageSpeedResult | null;
  ssl: SslResult | null;
  headers: HeadersResult | null;
  errors: {
    pagespeed?: string;
    ssl?: string;
    headers?: string;
  };
}

// Temp memory store for scans. In the future, this will be replaced with a database
const scanStore = new Map<string, ScanRecord>();

export async function scansRoutes(app: FastifyInstance) {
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

      const [pagespeedRes, sslRes, headersRes] = await Promise.allSettled([
        runPageSpeedAudit(targetUrl, strategy),
        checkSsl(target),
        checkHeaders(target),
      ]);

      const errors: ScanRecord["errors"] = {};
      const pagespeed =
        pagespeedRes.status === "fulfilled" ? pagespeedRes.value : null;
      const ssl = sslRes.status === "fulfilled" ? sslRes.value : null;
      const headers = headersRes.status === "fulfilled" ? headersRes.value : null;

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

      if (headersRes.status === "rejected") {
        request.log.warn(headersRes.reason, "Security header check failed");
        errors.headers =
          headersRes.reason instanceof Error
            ? headersRes.reason.message
            : "HTTP-Header-Prüfung fehlgeschlagen";
      }

      const record: ScanRecord = {
        id: randomUUID(),
        url: targetUrl,
        strategy,
        createdAt: new Date().toISOString(),
        pagespeed,
        ssl,
        headers,
        errors,
      };

      // TODO: Persist the scan record to a database instead of in-memory storage
      scanStore.set(record.id, record);

      return reply.code(201).send(record);
    }
  );


  app.get("/scans", async () => {
    const items = Array.from(scanStore.values()).reverse().slice(0, 20);
    return { items };
  });


  app.get<{ Params: { id: string } }>("/scans/:id", async (request, reply) => {
    const scan = scanStore.get(request.params.id);
    if (!scan) {
      return reply.code(404).send({ error: "Scan nicht gefunden." });
    }
    return scan;
  });
}

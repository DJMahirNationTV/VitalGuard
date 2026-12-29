import { randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  runPageSpeedAudit,
  type PageSpeedResult,
  type Strategy,
} from "../services/pagespeed.js";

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
  errors: {
    pagespeed?: string;
  };
}

// Temp memory store for scans. In the future, this will be replaced with a database
const scanStore = new Map<string, ScanRecord>();

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;

  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // Link-Local / Cloud Metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224 // Multicast & Reserved
  );
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    return isPrivateIpv4(ip);
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("::ffff:")) {
      return isPrivateIpv4(normalized.slice(7));
    }
    // Unique Local (fc00::/7) & Link-Local (fe80::/10)
    if (
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return true;
    }
  }

  return false;
}

async function normalizeAndValidateUrl(rawUrl: string): Promise<string> {
  const withProtocol = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : `https://${rawUrl}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("Ungültige URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Nur http:// und https:// sind erlaubt.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs mit Zugangsdaten sind nicht erlaubt.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Lokale oder interne Ziele dürfen nicht gescannt werden.");
  }

  // SSRF Protection: DNS lookup to check if the hostname resolves to a private IP address
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error("Private IP-Adressen dürfen nicht gescannt werden.");
    }
  } else {
    let addresses: { address: string }[];
    try {
      addresses = await dns.lookup(hostname, { all: true });
    } catch {
      throw new Error("Domain konnte nicht aufgelöst werden.");
    }

    if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
      throw new Error("Ziel zeigt auf eine private oder ungültige IP-Adresse.");
    }
  }

  return parsed.toString();
}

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

      let targetUrl: string;
      try {
        targetUrl = await normalizeAndValidateUrl(parsedBody.data.url);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : "Ungültige URL",
        });
      }

      const { strategy } = parsedBody.data;

      // Run the PageSpeed audit and handle errors gracefully
      const [pagespeedRes] = await Promise.allSettled([
        runPageSpeedAudit(targetUrl, strategy),
      ]);

      const errors: ScanRecord["errors"] = {};
      const pagespeed =
        pagespeedRes.status === "fulfilled" ? pagespeedRes.value : null;

      if (pagespeedRes.status === "rejected") {
        request.log.error(pagespeedRes.reason, "PageSpeed audit failed");
        errors.pagespeed =
          pagespeedRes.reason instanceof Error
            ? pagespeedRes.reason.message
            : "PageSpeed-Abfrage fehlgeschlagen";
      }

      const record: ScanRecord = {
        id: randomUUID(),
        url: targetUrl,
        strategy,
        createdAt: new Date().toISOString(),
        pagespeed,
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
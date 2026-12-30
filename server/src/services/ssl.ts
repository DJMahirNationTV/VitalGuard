import { isIP } from "node:net";
import { connect } from "node:tls";
import { targetLookup, type ScanTarget } from "./ssrf.js";

export interface SslResult {
  hostname: string;
  port: number;
  issuer: string | null;
  expiresAt: string;
  daysRemaining: number;
  valid: boolean;
  error: string | null;
}

export function checkSsl(target: ScanTarget): Promise<SslResult> {
  const { url, hostname } = target;
  const port = url.protocol === "https:" && url.port ? Number(url.port) : 443;

  return new Promise((resolve, reject) => {
    const socket = connect({
      host: hostname,
      port,
      servername: isIP(hostname) ? undefined : hostname,
      lookup: targetLookup(target),
      // Read expired or untrusted certificates without sending an HTTP request.
      rejectUnauthorized: false,
    });

    const timer = setTimeout(() => {
      reject(new Error("Die TLS-Verbindung hat zu lange gedauert."));
      socket.destroy();
    }, 10_000);

    socket.once("error", () => {
      reject(new Error("Die TLS-Verbindung konnte nicht hergestellt werden."));
      socket.destroy();
    });
    socket.once("close", () => {
      clearTimeout(timer);
      reject(new Error("Der TLS-Server hat die Verbindung geschlossen."));
    });
    socket.once("secureConnect", () => {
      const cert = socket.getPeerCertificate();
      const expiresAt = new Date(cert.valid_to);

      if (!Number.isFinite(expiresAt.getTime())) {
        reject(new Error("Der Server hat kein lesbares TLS-Zertifikat geliefert."));
        socket.destroy();
        return;
      }

      const issuer = cert.issuer?.O || cert.issuer?.CN;
      resolve({
        hostname,
        port,
        issuer: Array.isArray(issuer) ? issuer.join(", ") : issuer || null,
        expiresAt: expiresAt.toISOString(),
        daysRemaining: Math.floor((expiresAt.getTime() - Date.now()) / 86_400_000),
        valid: socket.authorized,
        error: socket.authorizationError?.toString() || null,
      });
      socket.destroy();
    });
  });
}

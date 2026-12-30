import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { openDb } from "./db/index.js";
import { scansRoutes } from "./routes/scans.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT) || 3000;
const clientDist = path.resolve(__dirname, "../../client/dist");


const app = Fastify({
  logger: true,
  trustProxy: true,
});

// Security Headers
await app.register(helmet, {
  contentSecurityPolicy: isProd
    ? {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'"],
        },
      }
    : false,
});

// Rate limit settings (100 req/min)
await app.register(rateLimit, {
  max: 100,
  timeWindow: "1 minute",
});


app.get("/api/health", async () => {
  return {
    status: "ok",
    uptime: Math.floor(process.uptime()),
  };
});

const db = openDb();
app.addHook("onClose", async () => {
  db.$client.close();
});
await app.register(scansRoutes, { prefix: "/api", db });

const hasClientBuild = fs.existsSync(clientDist);

if (hasClientBuild) {
  await app.register(fastifyStatic, {
    root: clientDist,
    prefix: "/",
  });
}

// Catch all route for SPA and 404 handling
app.setNotFoundHandler((request, reply) => {
  const pathname = request.url.split("?")[0];

  if (pathname.startsWith("/api/") || !hasClientBuild) {
    return reply.code(404).send({ error: "Not found" });
  }

  if (request.method === "GET" && path.extname(pathname) === "") {
    return reply.sendFile("index.html");
  }

  return reply.code(404).send({ error: "Not found" });
});

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);


try {
  await app.listen({ port, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

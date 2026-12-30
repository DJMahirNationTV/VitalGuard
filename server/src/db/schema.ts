import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { HeadersResult } from "../services/headers.js";
import type { PageSpeedResult } from "../services/pagespeed.js";
import type { SslResult } from "../services/ssl.js";

type ScanErrors = {
  pagespeed?: string;
  ssl?: string;
  headers?: string;
};

export const scans = sqliteTable("scans", {
  id: text("id").primaryKey(),
  url: text("url").notNull(),
  strategy: text("strategy", { enum: ["mobile", "desktop"] }).notNull(),
  createdAt: text("created_at").notNull(),
  pagespeed: text("pagespeed", { mode: "json" }).$type<PageSpeedResult>(),
  ssl: text("ssl", { mode: "json" }).$type<SslResult>(),
  headers: text("headers", { mode: "json" }).$type<HeadersResult>(),
  errors: text("errors", { mode: "json" }).$type<ScanErrors>().notNull(),
}, (table) => [index("scans_created_at").on(table.createdAt)]);

export type ScanRecord = typeof scans.$inferSelect;

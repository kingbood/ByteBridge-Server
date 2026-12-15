import { sqliteTable, text, integer, primaryKey } from "drizzle-orm/sqlite-core";
export const members = sqliteTable("members", {
  id: text().primaryKey(),
  name: text().notNull(),
  role: text().notNull(),
  blocked: integer().default(0),
  prefs: text().default("{}"),
});
export const lots = sqliteTable("lots", {
  id: text().primaryKey(),
  seller: text().notNull(),
  data: text().notNull(),
  state: text().notNull(),
  created: integer().notNull(),
  photo: text(),
});
export const orders = sqliteTable("orders", {
  id: text().primaryKey(),
  buyer: text().notNull(),
  lot: text().notNull(),
  state: text().notNull(),
  created: integer().notNull(),
  note: text(),
  result: text(),
});
export const checks = sqliteTable("checks", {
  id: text().primaryKey(),
  actor: text().notNull(),
  ref: text().notNull(),
  created: integer().notNull(),
  result: text().notNull(),
});

export const reviews = sqliteTable("reviews", {
  orderId: text().primaryKey(),
  stars: integer().notNull(),
  body: text().notNull(),
  created: integer().notNull(),
});
export const questions = sqliteTable("questions", {
  id: text().primaryKey(),
  lot: text().notNull(),
  buyer: text().notNull(),
  body: text().notNull(),
  answer: text(),
  created: integer().notNull(),
});
export const activity = sqliteTable("activity", {
  id: text().primaryKey(),
  actor: text().notNull(),
  action: text().notNull(),
  ref: text().notNull(),
  created: integer().notNull(),
});
export const sessions = sqliteTable("test_sessions", {
  tokenHash: text().primaryKey(),
  actor: text().notNull(),
  lot: text().notNull(),
  orderId: text(),
  created: integer().notNull(),
  expires: integer().notNull(),
  used: text(),
});
export const reports = sqliteTable("gpu_reports", {
  id: text().primaryKey(),
  lot: text().notNull(),
  orderId: text(),
  created: integer().notNull(),
  payload: text().notNull(),
  signature: text().notNull(),
  evidence: text().notNull(),
  comparison: text(),
});
export const support = sqliteTable("support", {
  id: text().primaryKey(),
  actor: text().notNull(),
  body: text().notNull(),
  created: integer().notNull(),
  reply: text(),
  repliedAt: integer(),
});
export const sellerStatus = sqliteTable("seller_status", {
  seller: text().primaryKey(),
  badge: text().notNull(),
});
export const ruleVersions = sqliteTable("rule_versions", {
  id: text().primaryKey(),
  model: text().notNull(),
  actor: text().notNull(),
  created: integer().notNull(),
  seconds: integer().notNull(),
  enabled: integer().notNull(),
});
export const decisions = sqliteTable("decisions", {
  orderId: text().primaryKey(),
  kind: text().notNull(),
});
export const subscriptions = sqliteTable("subscriptions", {
  subscriber: text().notNull(),
  seller: text().notNull(),
  created: integer().notNull(),
}, (table) => [primaryKey({ columns: [table.subscriber, table.seller] })]);

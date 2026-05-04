import { sql } from "drizzle-orm";
import { pgTable, text, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const settings = pgTable("settings", {
  id: varchar("id")
    .primaryKey()
    .default(sql`'default'`),
  pixelId: text("1229767995751211"),
  pixelToken: text(
    "EAAMnHcdw6FEBQtj5vmkgj9Y3osZAv01S8xiNs07DtorPgFSVlyIXDviyrhPiOeLoPoKbDZAojZBpZCN9ukmidok8ImTL4zBxm9EwhZBgORZB3vvB3Agt6PrXANnRxTSwZBSKLhDcDBGtcPrJattla4xFYbL69ZCnAafjTENroELlHsLF01JPUnZCmgtUVOg06GyVkyAZDZD",
  ),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertSettingsSchema = createInsertSchema(settings);
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settings.$inferSelect;

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

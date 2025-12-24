import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, jsonb, boolean, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const assets = pgTable("assets", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  type: text("type").notNull(),
  url: text("url").notNull(),
  thumbnail: text("thumbnail"),
  tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
  category: text("category").notNull().default("company"),
  size: text("size"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertAssetSchema = createInsertSchema(assets).omit({
  id: true,
  createdAt: true,
});
export type InsertAsset = z.infer<typeof insertAssetSchema>;
export type Asset = typeof assets.$inferSelect;

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  type: text("type").notNull(),
  status: text("status").notNull().default("draft"),
  prompt: text("prompt"),
  settings: jsonb("settings"),
  referenceImages: text("reference_images").array().notNull().default(sql`ARRAY[]::text[]`),
  generatedAssets: text("generated_assets").array().notNull().default(sql`ARRAY[]::text[]`),
  thumbnail: text("thumbnail"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertProjectSchema = createInsertSchema(projects).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projects.$inferSelect;

export const integrationConfigs = pgTable("integration_configs", {
  id: serial("id").primaryKey(),
  integrationId: text("integration_id").notNull().unique(),
  name: text("name").notNull(),
  connected: boolean("connected").notNull().default(false),
  apiKey: text("api_key"),
  settings: jsonb("settings"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertIntegrationConfigSchema = createInsertSchema(integrationConfigs).omit({
  id: true,
  updatedAt: true,
});
export type InsertIntegrationConfig = z.infer<typeof insertIntegrationConfigSchema>;
export type IntegrationConfig = typeof integrationConfigs.$inferSelect;

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
});

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

export const renders = pgTable("renders", {
  id: serial("id").primaryKey(),
  prompt: text("prompt").notNull(),
  aspectRatio: text("aspect_ratio").notNull().default("1:1"),
  model: text("model").notNull().default("Nano Pro v2"),
  referenceImages: text("reference_images").array().notNull().default(sql`ARRAY[]::text[]`),
  outputImages: text("output_images").array().notNull().default(sql`ARRAY[]::text[]`),
  thumbnail: text("thumbnail"),
  previewImages: text("preview_images").array().notNull().default(sql`ARRAY[]::text[]`),
  settings: jsonb("settings"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertRenderSchema = createInsertSchema(renders).omit({
  id: true,
  createdAt: true,
});
export type InsertRender = z.infer<typeof insertRenderSchema>;
export type Render = typeof renders.$inferSelect;

export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  renderId: integer("render_id").notNull().references(() => renders.id, { onDelete: "cascade" }),
  imageIndex: integer("image_index").notNull(),
  rating: integer("rating").notNull(),
  suggestion: text("suggestion"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertFeedbackSchema = createInsertSchema(feedback).omit({
  id: true,
  createdAt: true,
});
export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
export type Feedback = typeof feedback.$inferSelect;

export const promptTemplates = pgTable("prompt_templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  prompt: text("prompt").notNull(),
  aspectRatio: text("aspect_ratio").default("1:1"),
  resolution: text("resolution").default("1K"),
  variations: integer("variations").default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPromptTemplateSchema = createInsertSchema(promptTemplates).omit({
  id: true,
  createdAt: true,
});
export type InsertPromptTemplate = z.infer<typeof insertPromptTemplateSchema>;
export type PromptTemplate = typeof promptTemplates.$inferSelect;

export const creativePrompts = pgTable("creative_prompts", {
  id: serial("id").primaryKey(),
  prompt: text("prompt").notNull(),
  category: text("category").notNull().default("general"),
  theme: text("theme"),
  used: boolean("used").notNull().default(false),
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
});

export const insertCreativePromptSchema = createInsertSchema(creativePrompts).omit({
  id: true,
  generatedAt: true,
});
export type InsertCreativePrompt = z.infer<typeof insertCreativePromptSchema>;
export type CreativePrompt = typeof creativePrompts.$inferSelect;

export const apiCallLogs = pgTable("api_call_logs", {
  id: serial("id").primaryKey(),
  service: text("service").notNull(), // e.g., "gemini-image", "gemini-text", "veo"
  model: text("model").notNull(), // e.g., "gemini-3-pro-image-preview", "gemini-2.5-flash"
  endpoint: text("endpoint").notNull(), // API endpoint called
  method: text("method").notNull().default("POST"), // HTTP method
  requestData: jsonb("request_data"), // Request parameters
  responseStatus: integer("response_status"), // HTTP status code
  tokensUsed: integer("tokens_used"), // Input/output tokens if applicable
  cost: numeric("cost", { precision: 10, scale: 6 }).notNull().default("0"), // Calculated cost in USD
  costBreakdown: jsonb("cost_breakdown"), // Detailed cost calculation
  pricingDocUrl: text("pricing_doc_url"), // Link to pricing documentation
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertApiCallLogSchema = createInsertSchema(apiCallLogs).omit({
  id: true,
  createdAt: true,
});
export type InsertApiCallLog = z.infer<typeof insertApiCallLogSchema>;
export type ApiCallLog = typeof apiCallLogs.$inferSelect;

export const scheduledPosts = pgTable("scheduled_posts", {
  id: serial("id").primaryKey(),
  renderId: integer("render_id").references(() => renders.id, { onDelete: "set null" }),
  imageUrl: text("image_url").notNull(),
  content: text("content"),
  scheduledAt: timestamp("scheduled_at").notNull(),
  networks: text("networks").array().notNull().default(sql`ARRAY[]::text[]`),
  blotatoPostId: text("blotato_post_id"),
  blotatoMediaUrl: text("blotato_media_url"),
  status: text("status").notNull().default("draft"), // draft, scheduled, published, failed
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertScheduledPostSchema = createInsertSchema(scheduledPosts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertScheduledPost = z.infer<typeof insertScheduledPostSchema>;
export type ScheduledPost = typeof scheduledPosts.$inferSelect;

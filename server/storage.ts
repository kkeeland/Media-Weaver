import { 
  users, 
  assets,
  projects,
  integrationConfigs,
  renders,
  feedback,
  promptTemplates,
  creativePrompts,
  apiCallLogs,
  scheduledPosts,
  type User, 
  type InsertUser,
  type Asset,
  type InsertAsset,
  type Project,
  type InsertProject,
  type IntegrationConfig,
  type InsertIntegrationConfig,
  type Render,
  type InsertRender,
  type Feedback,
  type InsertFeedback,
  type PromptTemplate,
  type InsertPromptTemplate,
  type CreativePrompt,
  type InsertCreativePrompt,
  type ApiCallLog,
  type InsertApiCallLog,
  type ScheduledPost,
  type InsertScheduledPost
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, gte, lte } from "drizzle-orm";

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Asset methods
  getAssets(): Promise<Asset[]>;
  getAsset(id: number): Promise<Asset | undefined>;
  createAsset(asset: InsertAsset): Promise<Asset>;
  updateAsset(id: number, asset: Partial<InsertAsset>): Promise<Asset>;
  deleteAsset(id: number): Promise<void>;
  getAssetsNeedingMigration(limit: number): Promise<Asset[]>;
  
  // Project methods
  getProjects(): Promise<Project[]>;
  getProject(id: number): Promise<Project | undefined>;
  createProject(project: InsertProject): Promise<Project>;
  updateProject(id: number, project: Partial<InsertProject>): Promise<Project>;
  deleteProject(id: number): Promise<void>;
  
  // Integration Config methods
  getIntegrationConfigs(): Promise<IntegrationConfig[]>;
  getIntegrationConfig(integrationId: string): Promise<IntegrationConfig | undefined>;
  upsertIntegrationConfig(config: InsertIntegrationConfig): Promise<IntegrationConfig>;
  
  // Render methods
  getRenders(): Promise<Render[]>;
  getRender(id: number): Promise<Render | undefined>;
  createRender(render: InsertRender): Promise<Render>;
  updateRender(id: number, render: Partial<InsertRender>): Promise<Render>;
  deleteRender(id: number): Promise<void>;
  
  // Feedback methods
  getFeedbackForRender(renderId: number): Promise<Feedback[]>;
  createFeedback(fb: InsertFeedback): Promise<Feedback>;
  updateFeedback(id: number, fb: Partial<InsertFeedback>): Promise<Feedback>;
  deleteFeedback(id: number): Promise<void>;
  
  // Prompt Template methods
  getPromptTemplates(): Promise<PromptTemplate[]>;
  getPromptTemplate(id: number): Promise<PromptTemplate | undefined>;
  createPromptTemplate(template: InsertPromptTemplate): Promise<PromptTemplate>;
  deletePromptTemplate(id: number): Promise<void>;
  
  // Creative Prompts methods
  getCreativePrompts(limit?: number): Promise<CreativePrompt[]>;
  getUnusedCreativePrompts(limit?: number): Promise<CreativePrompt[]>;
  createCreativePrompt(prompt: InsertCreativePrompt): Promise<CreativePrompt>;
  markCreativePromptUsed(id: number): Promise<CreativePrompt>;
  deleteCreativePrompt(id: number): Promise<void>;
  clearOldCreativePrompts(): Promise<void>;
  
  // API Call Log methods
  createApiCallLog(log: InsertApiCallLog): Promise<ApiCallLog>;
  getApiCallLogs(filters?: { service?: string; startDate?: Date; endDate?: Date; limit?: number; offset?: number }): Promise<ApiCallLog[]>;
  getApiCallStats(filters?: { service?: string; startDate?: Date; endDate?: Date }): Promise<{ totalCost: number; callCount: number; byService: Record<string, { cost: number; count: number }> }>;
  
  // Scheduled Post methods
  getScheduledPosts(filters?: { startDate?: Date; endDate?: Date; status?: string }): Promise<ScheduledPost[]>;
  getScheduledPost(id: number): Promise<ScheduledPost | undefined>;
  createScheduledPost(post: InsertScheduledPost): Promise<ScheduledPost>;
  updateScheduledPost(id: number, post: Partial<InsertScheduledPost>): Promise<ScheduledPost>;
  deleteScheduledPost(id: number): Promise<void>;
  getScheduledPostsByDateRange(startDate: Date, endDate: Date): Promise<ScheduledPost[]>;
}

export class DatabaseStorage implements IStorage {
  // User methods
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }
  
  // Asset methods
  async getAssets(): Promise<Asset[]> {
    return await db.select().from(assets).orderBy(desc(assets.createdAt));
  }
  
  async getAsset(id: number): Promise<Asset | undefined> {
    const [asset] = await db.select().from(assets).where(eq(assets.id, id));
    return asset || undefined;
  }
  
  async createAsset(insertAsset: InsertAsset): Promise<Asset> {
    const [asset] = await db
      .insert(assets)
      .values(insertAsset)
      .returning();
    return asset;
  }
  
  async updateAsset(id: number, updateData: Partial<InsertAsset>): Promise<Asset> {
    const [asset] = await db
      .update(assets)
      .set(updateData)
      .where(eq(assets.id, id))
      .returning();
    return asset;
  }

  async deleteAsset(id: number): Promise<void> {
    await db.delete(assets).where(eq(assets.id, id));
  }
  
  async getAssetsNeedingMigration(limit: number): Promise<Asset[]> {
    const allAssets = await db.select().from(assets);
    return allAssets
      .filter(a => a.url?.startsWith('data:') && (!a.thumbnail || a.thumbnail.length < 100))
      .slice(0, limit);
  }
  
  // Project methods
  async getProjects(): Promise<Project[]> {
    return await db.select().from(projects).orderBy(desc(projects.updatedAt));
  }
  
  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project || undefined;
  }
  
  async createProject(insertProject: InsertProject): Promise<Project> {
    const [project] = await db
      .insert(projects)
      .values(insertProject)
      .returning();
    return project;
  }
  
  async updateProject(id: number, updateData: Partial<InsertProject>): Promise<Project> {
    const [project] = await db
      .update(projects)
      .set({ ...updateData, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return project;
  }
  
  async deleteProject(id: number): Promise<void> {
    await db.delete(projects).where(eq(projects.id, id));
  }
  
  // Integration Config methods
  async getIntegrationConfigs(): Promise<IntegrationConfig[]> {
    return await db.select().from(integrationConfigs);
  }
  
  async getIntegrationConfig(integrationId: string): Promise<IntegrationConfig | undefined> {
    const [config] = await db.select().from(integrationConfigs).where(eq(integrationConfigs.integrationId, integrationId));
    return config || undefined;
  }
  
  async upsertIntegrationConfig(config: InsertIntegrationConfig): Promise<IntegrationConfig> {
    const [result] = await db
      .insert(integrationConfigs)
      .values(config)
      .onConflictDoUpdate({
        target: integrationConfigs.integrationId,
        set: { ...config, updatedAt: new Date() },
      })
      .returning();
    return result;
  }
  
  // Render methods
  async getRenders(): Promise<Render[]> {
    return await db.select().from(renders).orderBy(desc(renders.createdAt));
  }
  
  async getRender(id: number): Promise<Render | undefined> {
    const [render] = await db.select().from(renders).where(eq(renders.id, id));
    return render || undefined;
  }
  
  async createRender(insertRender: InsertRender): Promise<Render> {
    const [render] = await db
      .insert(renders)
      .values(insertRender)
      .returning();
    return render;
  }
  
  async updateRender(id: number, updateData: Partial<InsertRender>): Promise<Render> {
    const [render] = await db
      .update(renders)
      .set(updateData)
      .where(eq(renders.id, id))
      .returning();
    return render;
  }
  
  async deleteRender(id: number): Promise<void> {
    await db.delete(renders).where(eq(renders.id, id));
  }
  
  // Feedback methods
  async getFeedbackForRender(renderId: number): Promise<Feedback[]> {
    return await db.select().from(feedback).where(eq(feedback.renderId, renderId)).orderBy(desc(feedback.createdAt));
  }
  
  async createFeedback(insertFeedback: InsertFeedback): Promise<Feedback> {
    const [fb] = await db.insert(feedback).values(insertFeedback).returning();
    return fb;
  }
  
  async updateFeedback(id: number, updateData: Partial<InsertFeedback>): Promise<Feedback> {
    const [fb] = await db.update(feedback).set(updateData).where(eq(feedback.id, id)).returning();
    return fb;
  }
  
  async deleteFeedback(id: number): Promise<void> {
    await db.delete(feedback).where(eq(feedback.id, id));
  }
  
  // Prompt Template methods
  async getPromptTemplates(): Promise<PromptTemplate[]> {
    return await db.select().from(promptTemplates).orderBy(desc(promptTemplates.createdAt));
  }
  
  async getPromptTemplate(id: number): Promise<PromptTemplate | undefined> {
    const [template] = await db.select().from(promptTemplates).where(eq(promptTemplates.id, id));
    return template || undefined;
  }
  
  async createPromptTemplate(insertTemplate: InsertPromptTemplate): Promise<PromptTemplate> {
    const [template] = await db.insert(promptTemplates).values(insertTemplate).returning();
    return template;
  }
  
  async deletePromptTemplate(id: number): Promise<void> {
    await db.delete(promptTemplates).where(eq(promptTemplates.id, id));
  }
  
  // Creative Prompts methods
  async getCreativePrompts(limit: number = 10): Promise<CreativePrompt[]> {
    return await db.select().from(creativePrompts).orderBy(desc(creativePrompts.generatedAt)).limit(limit);
  }
  
  async getUnusedCreativePrompts(limit: number = 5): Promise<CreativePrompt[]> {
    return await db.select().from(creativePrompts)
      .where(eq(creativePrompts.used, false))
      .orderBy(desc(creativePrompts.generatedAt))
      .limit(limit);
  }
  
  async createCreativePrompt(insertPrompt: InsertCreativePrompt): Promise<CreativePrompt> {
    const [prompt] = await db.insert(creativePrompts).values(insertPrompt).returning();
    return prompt;
  }
  
  async markCreativePromptUsed(id: number): Promise<CreativePrompt> {
    const [prompt] = await db.update(creativePrompts).set({ used: true }).where(eq(creativePrompts.id, id)).returning();
    return prompt;
  }
  
  async deleteCreativePrompt(id: number): Promise<void> {
    await db.delete(creativePrompts).where(eq(creativePrompts.id, id));
  }
  
  async clearOldCreativePrompts(): Promise<void> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    await db.delete(creativePrompts).where(eq(creativePrompts.used, true));
  }
  
  // API Call Log methods
  async createApiCallLog(insertLog: InsertApiCallLog): Promise<ApiCallLog> {
    const [log] = await db.insert(apiCallLogs).values(insertLog).returning();
    return log;
  }
  
  async getApiCallLogs(filters?: { service?: string; startDate?: Date; endDate?: Date; limit?: number; offset?: number }): Promise<ApiCallLog[]> {
    let query = db.select().from(apiCallLogs);
    const conditions = [];
    
    if (filters?.service) {
      conditions.push(eq(apiCallLogs.service, filters.service));
    }
    if (filters?.startDate) {
      conditions.push(gte(apiCallLogs.createdAt, filters.startDate));
    }
    if (filters?.endDate) {
      conditions.push(lte(apiCallLogs.createdAt, filters.endDate));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }
    
    query = query.orderBy(desc(apiCallLogs.createdAt));
    
    if (filters?.limit) {
      query = query.limit(filters.limit) as any;
    }
    if (filters?.offset) {
      query = query.offset(filters.offset) as any;
    }
    
    return await query;
  }
  
  async getApiCallStats(filters?: { service?: string; startDate?: Date; endDate?: Date }): Promise<{ totalCost: number; callCount: number; byService: Record<string, { cost: number; count: number }> }> {
    let query = db.select().from(apiCallLogs);
    const conditions = [];
    
    if (filters?.service) {
      conditions.push(eq(apiCallLogs.service, filters.service));
    }
    if (filters?.startDate) {
      conditions.push(gte(apiCallLogs.createdAt, filters.startDate));
    }
    if (filters?.endDate) {
      conditions.push(lte(apiCallLogs.createdAt, filters.endDate));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }
    
    const logs = await query;
    
    let totalCost = 0;
    const byService: Record<string, { cost: number; count: number }> = {};
    
    for (const log of logs) {
      const cost = parseFloat(log.cost || "0");
      totalCost += cost;
      
      if (!byService[log.service]) {
        byService[log.service] = { cost: 0, count: 0 };
      }
      byService[log.service].cost += cost;
      byService[log.service].count += 1;
    }
    
    return {
      totalCost,
      callCount: logs.length,
      byService,
    };
  }
  
  // Scheduled Post methods
  async getScheduledPosts(filters?: { startDate?: Date; endDate?: Date; status?: string }): Promise<ScheduledPost[]> {
    let query = db.select().from(scheduledPosts);
    const conditions = [];
    
    if (filters?.startDate) {
      conditions.push(gte(scheduledPosts.scheduledAt, filters.startDate));
    }
    if (filters?.endDate) {
      conditions.push(lte(scheduledPosts.scheduledAt, filters.endDate));
    }
    if (filters?.status) {
      conditions.push(eq(scheduledPosts.status, filters.status));
    }
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }
    
    return await query.orderBy(scheduledPosts.scheduledAt);
  }
  
  async getScheduledPost(id: number): Promise<ScheduledPost | undefined> {
    const [post] = await db.select().from(scheduledPosts).where(eq(scheduledPosts.id, id));
    return post || undefined;
  }
  
  async createScheduledPost(insertPost: InsertScheduledPost): Promise<ScheduledPost> {
    const [post] = await db
      .insert(scheduledPosts)
      .values(insertPost)
      .returning();
    return post;
  }
  
  async updateScheduledPost(id: number, updateData: Partial<InsertScheduledPost>): Promise<ScheduledPost> {
    const [post] = await db
      .update(scheduledPosts)
      .set({ ...updateData, updatedAt: new Date() })
      .where(eq(scheduledPosts.id, id))
      .returning();
    return post;
  }
  
  async deleteScheduledPost(id: number): Promise<void> {
    await db.delete(scheduledPosts).where(eq(scheduledPosts.id, id));
  }
  
  async getScheduledPostsByDateRange(startDate: Date, endDate: Date): Promise<ScheduledPost[]> {
    return await db
      .select()
      .from(scheduledPosts)
      .where(and(
        gte(scheduledPosts.scheduledAt, startDate),
        lte(scheduledPosts.scheduledAt, endDate)
      ))
      .orderBy(scheduledPosts.scheduledAt);
  }
}

export const storage = new DatabaseStorage();

import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { toolConfigTable } from "@workspace/db/schema";
import { requireApiKey } from "../middlewares/auth";
import { requireAdmin } from "../middlewares/admin";

const router: IRouter = Router();

const DEFAULT_CONFIG = {
  emailProvider: "cybertemp",
  zeusxApiKey: "",
  hotmail007ClientKey: "",
  cybertempApiKey: "",
  browser: "chrome",
  threads: 1,
  target: 0,
  proxyEnabled: false,
  proxyUrl: "",
  adbEnabled: false,
  adbPath: "",
};

async function getOrCreateConfig() {
  const rows = await db.select().from(toolConfigTable).limit(1);
  if (rows.length === 0) {
    const inserted = await db.insert(toolConfigTable).values({ config: DEFAULT_CONFIG }).returning();
    return inserted[0].config;
  }
  return rows[0].config;
}

router.get("/config", requireApiKey, async (_req: Request, res: Response) => {
  try {
    const cfg = await getOrCreateConfig();
    res.json({ config: cfg });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load config", detail: err?.message });
  }
});

router.put("/config", requireApiKey, requireAdmin, async (req: Request, res: Response) => {
  try {
    const incoming = req.body as Record<string, unknown>;
    const current = await getOrCreateConfig() as Record<string, unknown>;
    const merged = { ...DEFAULT_CONFIG, ...current, ...incoming };

    const rows = await db.select().from(toolConfigTable).limit(1);
    if (rows.length === 0) {
      await db.insert(toolConfigTable).values({ config: merged });
    } else {
      const { eq } = await import("drizzle-orm");
      await db.update(toolConfigTable).set({ config: merged, updatedAt: new Date() }).where(eq(toolConfigTable.id, rows[0].id));
    }

    res.json({ success: true, config: merged });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to save config", detail: err?.message });
  }
});

export default router;

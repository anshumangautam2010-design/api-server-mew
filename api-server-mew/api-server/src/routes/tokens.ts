import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { tokensTable, workersTable } from "@workspace/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { requireApiKey } from "../middlewares/auth";
import { requireAdmin } from "../middlewares/admin";

const router: IRouter = Router();

router.post("/tokens/save", requireApiKey, async (req: Request, res: Response) => {
  const { token, email, workerKey, status } = req.body;

  if (!token) {
    res.status(400).json({ error: "token is required" });
    return;
  }

  const [worker] = workerKey
    ? await db.select().from(workersTable).where(eq(workersTable.workerKey, workerKey)).limit(1)
    : [null];

  const existing = await db.select().from(tokensTable).where(eq(tokensTable.token, token)).limit(1);

  if (existing.length > 0) {
    await db.update(tokensTable).set({ status: status || "VALID", checkedAt: new Date() }).where(eq(tokensTable.token, token));
    res.json({ success: true, updated: true });
    return;
  }

  await db.insert(tokensTable).values({
    token,
    email: email || null,
    status: status || "VALID",
    workerId: worker ? worker.id : null,
    workerKey: workerKey || null,
  });

  res.json({ success: true, created: true });
});

router.get("/tokens/fetch", requireApiKey, requireAdmin, async (req: Request, res: Response) => {
  const { workerKey, discordId, status } = req.query as Record<string, string>;

  let query = db.select({
    id: tokensTable.id,
    token: tokensTable.token,
    email: tokensTable.email,
    status: tokensTable.status,
    workerKey: tokensTable.workerKey,
    createdAt: tokensTable.createdAt,
    checkedAt: tokensTable.checkedAt,
    discordUsername: workersTable.discordUsername,
  })
    .from(tokensTable)
    .leftJoin(workersTable, eq(tokensTable.workerId, workersTable.id));

  const conditions = [];

  if (workerKey) conditions.push(eq(tokensTable.workerKey, workerKey));
  if (discordId) conditions.push(eq(workersTable.discordId, discordId));
  if (status) conditions.push(eq(tokensTable.status, status.toUpperCase()));

  const results = conditions.length > 0
    ? await query.where(and(...conditions))
    : await query;

  res.json({ tokens: results, count: results.length });
});

router.post("/tokens/check", requireApiKey, requireAdmin, async (req: Request, res: Response) => {
  const { tokens } = req.body as { tokens: string[] };

  if (!tokens || !Array.isArray(tokens) || tokens.length === 0) {
    res.status(400).json({ error: "tokens array is required" });
    return;
  }

  const results = await db
    .select()
    .from(tokensTable)
    .where(inArray(tokensTable.token, tokens));

  const found = new Set(results.map((r) => r.token));
  const response = tokens.map((t) => {
    const found_token = results.find((r) => r.token === t);
    return {
      token: t,
      status: found_token ? found_token.status : "NOT_IN_DB",
      email: found_token?.email || null,
      checkedAt: found_token?.checkedAt || null,
    };
  });

  res.json({ results: response });
});

export default router;

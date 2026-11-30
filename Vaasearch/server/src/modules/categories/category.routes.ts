import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { DIVISIONS, Category } from "./category.model.js";

export const categoryRouter = Router();

categoryRouter.get("/", asyncHandler(async (_req, res) => {
  const items = await Category.find({ isActive: true }).sort({ division: 1, name: 1 }).limit(500).lean();
  res.json({ success: true, data: items });
}));

const createBody = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).max(60),
  name: z.string().min(1).max(80),
  division: z.enum(DIVISIONS),
  parent: z.string().optional(),
  attributeSchema: z
    .array(
      z.object({
        key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/),
        label: z.string().max(80),
        type: z.enum(["text", "number", "boolean", "select", "date"]),
        options: z.array(z.string()).optional(),
        required: z.boolean().optional(),
      }),
    )
    .default([]),
});

categoryRouter.post("/", requireAuth, requireRole("admin"), validate({ body: createBody }), asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await Category.create(req.body) });
}));

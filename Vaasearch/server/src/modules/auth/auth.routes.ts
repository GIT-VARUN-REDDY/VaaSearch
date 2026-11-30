import { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../../utils/async-handler.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { loginBody, refreshBody, registerBody } from "./auth.schemas.js";
import * as svc from "./auth.service.js";
import { User } from "./user.model.js";

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });

export const authRouter = Router();

authRouter.post("/register", limiter, validate({ body: registerBody }), asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await svc.register(req.body) });
}));

authRouter.post("/login", limiter, validate({ body: loginBody }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.login(req.body.email, req.body.password) });
}));

authRouter.post("/refresh", limiter, validate({ body: refreshBody }), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.refresh(req.body.refreshToken) });
}));

authRouter.post("/logout", validate({ body: refreshBody }), asyncHandler(async (req, res) => {
  await svc.logout(req.body.refreshToken);
  res.json({ success: true, data: null });
}));

authRouter.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user!.id).select("email name role verificationStatus emailVerified");
  res.json({ success: true, data: user });
}));

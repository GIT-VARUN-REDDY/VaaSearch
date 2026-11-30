import { z } from "zod";

// Self-registration can never create an admin.
export const registerBody = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
  name: z.string().trim().min(1).max(120),
  role: z.enum(["customer", "owner", "agent", "builder", "service_provider"]).default("customer"),
});

export const loginBody = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

export const refreshBody = z.object({ refreshToken: z.string().min(20) });

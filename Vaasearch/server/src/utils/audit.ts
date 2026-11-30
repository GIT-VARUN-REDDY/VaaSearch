import { Schema, model } from "mongoose";
import { logger } from "./logger.js";

const auditSchema = new Schema(
  {
    actor: { type: String, default: "system" },
    action: { type: String, required: true, index: true },
    entity: String,
    entityId: String,
    meta: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: "at", updatedAt: false } },
);
auditSchema.index({ at: -1 });
export const AuditLog = model("AuditLog", auditSchema);

/** Audit writes must never break the business operation. */
export async function audit(actor: string | null, action: string, entity?: string, entityId?: string, meta?: unknown) {
  try {
    await AuditLog.create({ actor: actor ?? "system", action, entity, entityId, meta });
  } catch (err) {
    logger.error({ err }, "audit write failed");
  }
}

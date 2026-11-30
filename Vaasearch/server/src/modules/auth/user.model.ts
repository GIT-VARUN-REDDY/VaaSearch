import { Schema, model, type InferSchemaType } from "mongoose";
import { ROLES } from "../../middleware/auth.js";

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: { type: String, enum: ROLES, default: "customer", index: true },
    emailVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    verificationStatus: {
      type: String,
      enum: ["unverified", "pending", "verified_identity", "documents_submitted", "admin_reviewed", "rejected", "suspended"],
      default: "unverified",
    },
    // Hashed refresh tokens (rotation): only the latest ones are kept.
    refreshTokenHashes: { type: [String], select: false, default: [] },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);

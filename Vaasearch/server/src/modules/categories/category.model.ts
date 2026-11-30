import { Schema, model } from "mongoose";

export const DIVISIONS = ["stay", "rent", "buy", "lease", "services"] as const;

// Database-driven taxonomy: admins add categories without code changes.
// `attributeSchema` drives dynamic listing forms (e.g. land: survey number).
const categorySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true },
    name: { type: String, required: true },
    division: { type: String, enum: DIVISIONS, required: true, index: true },
    parent: { type: Schema.Types.ObjectId, ref: "Category", default: null, index: true },
    attributeSchema: {
      type: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          type: { type: String, enum: ["text", "number", "boolean", "select", "date"], required: true },
          options: [String],
          required: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Category = model("Category", categorySchema);

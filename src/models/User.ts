import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ROLE_VALUES } from "@/lib/auth/roles";

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, enum: ROLE_VALUES, required: true },
    /** Never returned unless explicitly selected with .select("+passwordHash"). */
    passwordHash: { type: String, required: true, select: false },
    active: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;

export const User: Model<UserDoc> =
  (mongoose.models.User as Model<UserDoc> | undefined) ?? mongoose.model("User", userSchema);

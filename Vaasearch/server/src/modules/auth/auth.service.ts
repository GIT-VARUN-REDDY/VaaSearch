import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { conflict, unauthorized } from "../../utils/errors.js";
import type { Role } from "../../middleware/auth.js";
import { User } from "./user.model.js";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const MAX_SESSIONS = 5;

function signTokens(userId: string, role: Role) {
  const accessToken = jwt.sign({ sub: userId, role }, env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
  const refreshToken = jwt.sign({ sub: userId, jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: "30d",
  });
  return { accessToken, refreshToken };
}

async function issue(userId: string, role: Role, oldHash?: string) {
  const tokens = signTokens(userId, role);
  const newHash = sha256(tokens.refreshToken);
  if (oldHash) {
    // Rotation: swap atomically so a token can be used once.
    const res = await User.updateOne(
      { _id: userId, refreshTokenHashes: oldHash },
      { $set: { "refreshTokenHashes.$": newHash } },
    );
    if (res.modifiedCount !== 1) throw unauthorized("Refresh token already used or revoked");
  } else {
    await User.updateOne(
      { _id: userId },
      { $push: { refreshTokenHashes: { $each: [newHash], $slice: -MAX_SESSIONS } } },
    );
  }
  return tokens;
}

export async function register(input: {
  email: string;
  password: string;
  name: string;
  role: Exclude<Role, "admin">;
}) {
  if (await User.exists({ email: input.email.toLowerCase() })) throw conflict("Email already registered");
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({ email: input.email, passwordHash, name: input.name, role: input.role });
  const tokens = await issue(user.id, user.role as Role);
  return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, ...tokens };
}

export async function login(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  // Same error for unknown user / bad password / deactivated: no account enumeration.
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !ok || !user.isActive) throw unauthorized("Invalid email or password");
  const tokens = await issue(user.id, user.role as Role);
  return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, ...tokens };
}

export async function refresh(refreshToken: string) {
  let sub: string;
  try {
    sub = (jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { sub: string }).sub;
  } catch {
    throw unauthorized("Invalid or expired session");
  }
  const user = await User.findById(sub);
  if (!user || !user.isActive) throw unauthorized();
  return issue(user.id, user.role as Role, sha256(refreshToken));
}

export async function logout(refreshToken: string) {
  await User.updateOne({ refreshTokenHashes: sha256(refreshToken) }, { $pull: { refreshTokenHashes: sha256(refreshToken) } });
}

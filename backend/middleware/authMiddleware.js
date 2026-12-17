import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/User.js";

const isTruthyFlag = (val) => val === true || String(val).toLowerCase() === "true";

const getTokenSecret = () =>
  process.env.AUTH_TOKEN_SECRET ||
  process.env.SESSION_SECRET ||
  "dev_only_change_in_prod";

export const signAuthToken = (userId) => {
  const payload = Buffer.from(
    JSON.stringify({
      uid: String(userId),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
};

export const verifyAuthToken = (token) => {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (!parsed?.uid || !parsed?.exp || Date.now() > Number(parsed.exp)) {
    return null;
  }
  return String(parsed.uid);
};

export const resolveAuthenticatedUserId = (req) => {
  const sessionUserId = String(req.session?.userId || "").trim();
  if (sessionUserId) return sessionUserId;

  const authHeader = String(req.headers?.authorization || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const rawToken = authHeader.slice(7).trim();
    const tokenUid = verifyAuthToken(rawToken);
    if (tokenUid) return tokenUid;
  }

  return "";
};

export const protect = async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const sessionUserId = resolveAuthenticatedUserId(req);
    if (!sessionUserId) {
      return res
        .status(401)
        .json({ ok: false, message: "Not authorized, please login first" });
    }

    if (!mongoose.Types.ObjectId.isValid(sessionUserId)) {
      if (req.session) {
        req.session.userId = null;
        req.session.role = null;
      }
      return res.status(401).json({ ok: false, message: "Invalid session user" });
    }

    const user = await User.findById(sessionUserId).select("-password").lean();
    if (!user) {
      if (req.session) {
        req.session.userId = null;
        req.session.role = null;
      }
      return res.status(401).json({ ok: false, message: "User not found" });
    }

    if (user.isActive === false || isTruthyFlag(user.isBlocked)) {
      return res
        .status(403)
        .json({ ok: false, message: "Account is disabled or blocked" });
    }

    req.user = user;
    const elapsedMs = Date.now() - startedAt;
    if (elapsedMs > 500) {
      console.warn(
        `[authMiddleware] slow lookup (${elapsedMs}ms) on ${req.method} ${req.originalUrl}`
      );
    }
    return next();
  } catch (error) {
    return res
      .status(401)
      .json({ ok: false, message: "Invalid or expired session" });
  }
};

export const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res
      .status(401)
      .json({ ok: false, message: "Not authorized, please login first" });
  }

  const role = String(req.user.role || "").trim().toLowerCase();
  if (role !== "admin") {
    return res
      .status(403)
      .json({ ok: false, message: "Admin access required" });
  }

  return next();
};
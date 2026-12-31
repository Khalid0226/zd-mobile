import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import session from "express-session";
import MongoStore from "connect-mongo";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";

if (!process.env.SESSION_SECRET) {
  console.warn(
    "Warning: SESSION_SECRET is not set in .env. Set a strong secret in production."
  );
}

if (!process.env.MONGO_URI) {
  console.warn(
    "Warning: MONGO_URI is not set in .env. Session store requires MONGO_URI."
  );
}

connectDB();

const app = express();
const isProd = process.env.NODE_ENV === "production";

app.set("trust proxy", 1);

// Track /api/products duration in server logs
app.use("/api/products", (req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(
      `[GET/API] ${req.originalUrl} -> ${res.statusCode} in ${Date.now() - start}ms`
    );
  });
  next();
});

const rawEnvOrigins = [
  process.env.CLIENT_URL || "",
  process.env.CORS_ORIGIN || "",
].join(",");

const envOrigins = rawEnvOrigins
  .split(",")
  .map((o) => o.trim().toLowerCase().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    "https://zdmobile.co",
    "https://www.zdmobile.co",
    "https://zd-mobiles.vercel.app",
    ...envOrigins,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ])
);

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  const cleanOrigin = String(origin).trim().toLowerCase().replace(/\/+$/, "");
  return allowedOrigins.includes(cleanOrigin);
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Cache-Control",
    "Pragma",
    "Expires",
    "If-Modified-Since",
  ],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));
app.use(cookieParser());

const sessionConfig = {
  name: "zd.sid",
  secret: process.env.SESSION_SECRET || "dev_only_change_in_prod",
  resave: false,
  saveUninitialized: false,
  rolling: false,
  proxy: isProd,
  cookie: {
    httpOnly: true,
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
};

if (process.env.MONGO_URI) {
  const store = MongoStore.create({
    mongoUrl: process.env.MONGO_URI,
    collectionName: "sessions",
    ttl: 7 * 24 * 60 * 60,
    touchAfter: 24 * 3600,
  });

  if (typeof store.on === "function") {
    store.on("error", (err) => {
      console.error("Session store error:", err?.message || err);
    });
  }

  sessionConfig.store = store;
}

app.use(session(sessionConfig));

app.get("/", (req, res) => {
  res.json({ ok: true, message: "ZD Mobile & Accessories API is running" });
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, status: "healthy" });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/cart", cartRoutes);

app.use((err, req, res, next) => {
  const reqOrigin = req.headers?.origin;
  if (reqOrigin && isOriginAllowed(reqOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", reqOrigin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }

  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      ok: false,
      message: "Request data bahut bada hai. Images ka size thoda kam karein.",
    });
  }
  if (err?.message === "Not allowed by CORS") {
    return res.status(403).json({
      ok: false,
      message: "CORS policy ne is origin ko block kiya hai.",
    });
  }
  return next(err);
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const { rateLimit } = require("express-rate-limit");

function loadLocalEnvironment() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, "$2");
    process.env[match[1]] = value;
  }
}

loadLocalEnvironment();

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SUPPORTED_CURRENCIES = new Set(["XAF", "XOF", "EUR", "USD", "RWF", "KES"]);
const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || "okoume_session";

function createDatabase(databasePath) {
  if (databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  }

  const db = new Database(databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS payment_requests (
      id TEXT PRIMARY KEY,
      public_token TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS payment_requests_owner_idx
      ON payment_requests(user_id, created_at DESC);
  `);
  return db;
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function sendError(res, status, error) {
  return res.status(status).json({ error });
}

function createApp(options = {}) {
  const databasePath = options.databasePath || process.env.DATABASE_PATH || "./data/okoume-pay.sqlite";
  const db = options.db || createDatabase(databasePath);
  const app = express();
  const isProduction = process.env.NODE_ENV === "production";
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json({
    limit: "16kb",
    strict: true,
    verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); }
  }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Trop de tentatives. Réessayez dans quelques minutes." }
  });
  const checkoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Trop de demandes. Réessayez dans quelques minutes." }
  });
  const allowedOrigins = new Set((process.env.ALLOWED_ORIGIN || "").split(",").map((origin) => origin.trim()).filter(Boolean));

  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (req.method === "OPTIONS") {
      if (!origin || !allowedOrigins.has(origin)) return sendError(res, 403, "Origine non autorisée.");
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Signature-256");
      res.vary("Origin");
      return res.status(204).end();
    }
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.vary("Origin");
    }
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();
    if (!origin) return next();
    try {
      if (!allowedOrigins.has(origin) && new URL(origin).host !== req.get("host")) {
        return sendError(res, 403, "Origine non autorisée.");
      }
    } catch {
      return sendError(res, 403, "Origine non autorisée.");
    }
    return next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", app: "OKOUME PAY", paymentProcessing: "not_configured" });
  });

  app.post("/api/checkout-link", checkoutLimiter, (req, res) => {
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const amount = req.body?.amount;
    const currency = typeof req.body?.currency === "string" ? req.body.currency.toUpperCase() : "XAF";
    if (!description || description.length > 160) return sendError(res, 400, "Description requise (160 caractères maximum).");
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000) {
      return sendError(res, 400, "Montant invalide.");
    }
    if (!SUPPORTED_CURRENCIES.has(currency)) return sendError(res, 400, "Devise non prise en charge.");
    const minorFactor = ["XAF", "XOF", "RWF"].includes(currency) ? 1 : 100;
    const amountMinor = Math.round(amount * minorFactor);
    if (!Number.isSafeInteger(amountMinor) || Math.abs(amount * minorFactor - amountMinor) > 1e-8) {
      return sendError(res, 400, "Le montant ne peut pas être représenté dans cette devise.");
    }
    res.status(201).json({
      ok: true,
      ref: `PAY_${crypto.randomBytes(8).toString("hex").toUpperCase()}`,
      description,
      amount,
      amountMinor,
      currency,
      checkoutUrl: null,
      status: "not_configured",
      paymentProcessing: false,
      note: "Référence de démonstration uniquement. Aucun checkout ou paiement réel n'est créé."
    });
  });

  app.post("/api/webhooks/psp", (req, res) => {
    const secret = process.env.OKP_WEBHOOK_SECRET;
    if (!secret) return sendError(res, 503, "La vérification webhook n'est pas configurée.");
    const signature = req.get("x-signature-256") || "";
    const match = signature.match(/^sha256=([a-f0-9]{64})$/i);
    if (!match || !req.rawBody) return sendError(res, 401, "Signature webhook invalide.");
    const expected = crypto.createHmac("sha256", secret).update(req.rawBody).digest();
    const received = Buffer.from(match[1], "hex");
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
      return sendError(res, 401, "Signature webhook invalide.");
    }
    const eventType = typeof req.body?.type === "string" ? req.body.type.slice(0, 100) : "payment.update";
    return res.json({
      ok: true,
      received: true,
      processed: false,
      eventType,
      note: "Événement vérifié uniquement. Aucun paiement ni solde n'est mis à jour."
    });
  });

  app.post("/api/auth/register", authLimiter, (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (name.length < 2 || name.length > 100) return sendError(res, 400, "Le nom doit contenir entre 2 et 100 caractères.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return sendError(res, 400, "Adresse e-mail invalide.");
    }
    if (password.length < 12 || password.length > 72) {
      return sendError(res, 400, "Le mot de passe doit contenir entre 12 et 72 caractères.");
    }

    const user = { id: crypto.randomUUID(), name, email, passwordHash: bcrypt.hashSync(password, 12), createdAt: new Date().toISOString() };
    try {
      db.prepare("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
        .run(user.id, user.name, user.email, user.passwordHash, user.createdAt);
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return sendError(res, 409, "Un compte existe déjà avec cette adresse e-mail.");
      throw error;
    }
    createSession(req, res, db, user.id, isProduction);
    res.status(201).json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  app.post("/api/auth/login", authLimiter, (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (password.length < 12 || password.length > 72) {
      return sendError(res, 401, "Adresse e-mail ou mot de passe incorrect.");
    }
    const user = db.prepare("SELECT id, name, email, password_hash FROM users WHERE email = ? COLLATE NOCASE").get(email);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return sendError(res, 401, "Adresse e-mail ou mot de passe incorrect.");
    }
    createSession(req, res, db, user.id, isProduction);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = readCookie(req, COOKIE_NAME);
    if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    res.clearCookie(COOKIE_NAME, cookieOptions(isProduction));
    res.status(204).end();
  });

  app.get("/api/me", (req, res) => {
    const token = readCookie(req, COOKIE_NAME);
    if (!token) return res.json({ user: null });
    const user = getSessionUser(db, token);
    return res.json({ user: user || null });
  });

  app.get("/api/dashboard", requireUser(db), (req, res) => {
    const paymentRequests = db.prepare(
      "SELECT id, description, amount_minor AS amountMinor, currency, created_at AS createdAt FROM payment_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20"
    ).all(req.user.id);
    res.json({
      user: req.user,
      paymentRequests,
      capabilities: {
        paymentProcessing: false,
        balances: false,
        cardStorage: false,
        escrow: false,
        fxExecution: false
      }
    });
  });

  app.post("/api/payment-requests", requireUser(db), (req, res) => {
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const amountMinor = req.body?.amountMinor;
    const currency = typeof req.body?.currency === "string" ? req.body.currency.toUpperCase() : "";
    if (!description || description.length > 160) return sendError(res, 400, "Le libellé doit contenir entre 1 et 160 caractères.");
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 1 || amountMinor > 1_000_000_000_000) {
      return sendError(res, 400, "Montant invalide : fournissez un montant positif en unités mineures.");
    }
    if (!SUPPORTED_CURRENCIES.has(currency)) return sendError(res, 400, "Devise non prise en charge.");

    const request = {
      id: crypto.randomUUID(),
      publicToken: crypto.randomBytes(24).toString("base64url"),
      userId: req.user.id,
      description,
      amountMinor,
      currency,
      createdAt: new Date().toISOString()
    };
    db.prepare("INSERT INTO payment_requests (id, public_token, user_id, description, amount_minor, currency, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(request.id, request.publicToken, request.userId, request.description, request.amountMinor, request.currency, request.createdAt);
    res.status(201).json({
      paymentRequest: {
        id: request.id,
        description: request.description,
        amountMinor: request.amountMinor,
        currency: request.currency,
        createdAt: request.createdAt,
        url: `${getPublicOrigin(req)}/pay/${request.publicToken}`,
        status: "draft",
        notice: "Demande créée uniquement. Aucun moyen de paiement n'est connecté."
      }
    });
  });

  app.get("/api/payment-requests", requireUser(db), (req, res) => {
    const requests = db.prepare(
      "SELECT id, description, amount_minor AS amountMinor, currency, created_at AS createdAt, public_token AS publicToken FROM payment_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 100"
    ).all(req.user.id).map(({ publicToken, ...item }) => ({
      ...item,
      url: `${getPublicOrigin(req)}/pay/${publicToken}`,
      status: "draft"
    }));
    res.json({ paymentRequests: requests });
  });

  app.get("/api/payment-requests/:token", (req, res) => {
    const request = db.prepare(
      "SELECT description, amount_minor AS amountMinor, currency, created_at AS createdAt FROM payment_requests WHERE public_token = ?"
    ).get(req.params.token);
    if (!request) return sendError(res, 404, "Cette demande de paiement est introuvable.");
    res.json({
      paymentRequest: request,
      status: "not_payable",
      notice: "Cette demande ne peut pas encore être payée : aucun prestataire de paiement n'est connecté."
    });
  });

  app.get("/pay/:token", (_req, res) => {
    res.sendFile(path.join(__dirname, "public", "payment.html"));
  });

  app.use("/api", (_req, res) => sendError(res, 404, "Route API introuvable."));
  app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"], maxAge: isProduction ? "1h" : 0 }));
  app.use((_req, res) => res.status(404).sendFile(path.join(__dirname, "public", "404.html")));

  app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && "body" in error) return sendError(res, 400, "Corps JSON invalide.");
    console.error(JSON.stringify({ level: "error", message: "request_failed", name: error.name }));
    return sendError(res, 500, "Une erreur interne est survenue.");
  });

  app.locals.db = db;
  return app;
}

function cookieOptions(isProduction) {
  return { httpOnly: true, secure: isProduction, sameSite: "strict", path: "/" };
}

function createSession(req, res, db, userId, isProduction) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .run(hashToken(token), userId, expiresAt, new Date().toISOString());
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(isProduction), maxAge: SESSION_TTL_MS });
}

function readCookie(req, name) {
  const prefix = `${name}=`;
  const entry = (req.headers.cookie || "").split(";").map((value) => value.trim()).find((value) => value.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : "";
}

function requireUser(db) {
  return (req, res, next) => {
    const token = readCookie(req, COOKIE_NAME);
    if (!token) return sendError(res, 401, "Connexion requise.");
    const user = getSessionUser(db, token);
    if (!user) return sendError(res, 401, "Session expirée. Veuillez vous reconnecter.");
    req.user = user;
    return next();
  };
}

function getSessionUser(db, token) {
  return db.prepare(`
    SELECT users.id, users.name, users.email
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(hashToken(token), Date.now());
}

function getPublicOrigin(req) {
  const configuredOrigin = process.env.APP_ORIGIN;
  if (configuredOrigin) return configuredOrigin.replace(/\/+$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

if (require.main === module) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(JSON.stringify({ level: "info", event: "server_started", port }));
  });
}

module.exports = { createApp, createDatabase };

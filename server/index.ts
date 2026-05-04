import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";

const app = express();
const httpServer = createServer(app);

// Simple bot detection patterns
const BOT_PATTERNS = [
  /bot/i,
  /spider/i,
  /crawl/i,
  /slurp/i,
  /lucky/i,
  /phantom/i,
  /headless/i,
];

function isBot(userAgent: string): boolean {
  // Exclude common browser patterns from being flagged as bots
  const isBrowser = /Mozilla|Chrome|Safari|Edge|Opera/i.test(userAgent);
  if (isBrowser && !/headless/i.test(userAgent)) {
    return false;
  }
  return BOT_PATTERNS.some((pattern) => pattern.test(userAgent));
}

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

const BLOCKED_REDIRECT_URL = "https://www.alibaba.com/";
const ALLOWED_COUNTRY = "IN";

function normalizeIp(ip: string | undefined | null): string {
  if (!ip) return "";
  const s = String(ip).trim();
  // Normalize IPv6-mapped IPv4 like ::ffff:127.0.0.1
  return s.startsWith("::ffff:") ? s.slice(7) : s;
}

function isLocalOrPrivateIp(ip: string): boolean {
  const normalized = normalizeIp(ip);
  if (!normalized) return true;

  if (normalized === "127.0.0.1" || normalized === "::1") return true;
  if (normalized.startsWith("10.")) return true;
  if (normalized.startsWith("192.168.")) return true;

  const m = normalized.match(/^172\.(\d{1,3})\./);
  if (m) {
    const secondOctet = Number(m[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }

  return false;
}

function isStaticOrDevAssetPath(p: string): boolean {
  // Vite dev endpoints + common static assets
  return (
    p.startsWith("/assets/") ||
    p.startsWith("/@vite/") ||
    p.startsWith("/@react-refresh") ||
    p.startsWith("/src/") ||
    p === "/favicon.ico" ||
    p === "/favicon.png" ||
    p === "/robots.txt" ||
    p === "/sitemap.xml" ||
    /\.[a-zA-Z0-9]+$/.test(p) // any file extension
  );
}

function getCountryHeader(req: express.Request): string {
  const raw =
    (req.headers["x-vercel-ip-country"] as string | undefined) ||
    (req.headers["cf-ipcountry"] as string | undefined) ||
    (req.headers["x-appengine-country"] as string | undefined) ||
    "";
  return raw.trim().toUpperCase();
}

function getClientIp(req: express.Request): string {
  const xff = (req.headers["x-forwarded-for"] as string | undefined) || "";
  if (xff) return normalizeIp(xff.split(",")[0].trim());
  return normalizeIp(req.socket.remoteAddress || "");
}

app.use(async (req, res, next) => {
  const userAgent = String(req.headers["user-agent"] || "");
  const clientIp = getClientIp(req);
  const country = getCountryHeader(req);

  log(
    `Request path=${req.path} IP=${clientIp || "unknown"} Country=${country || "none"} UA=${userAgent}`,
    "debug"
  );

  // 0) Always allow API routes to function (optional; remove if you want to block API too)
  if (req.path.startsWith("/api")) return next();

  // 1) Block bots everywhere (including assets)
  if (isBot(userAgent)) {
    log(`Blocked BOT: ${userAgent} from IP: ${clientIp}`, "security");
    return res.status(403).send("Bots are not allowed.");
  }

  // 2) Allow static/dev assets so the app can load
  if (isStaticOrDevAssetPath(req.path)) return next();

  // 3) If a country header exists, enforce India-only (EVEN on localhost so you can test with curl)
  if (country) {
    if (country === ALLOWED_COUNTRY) return next();
    log(`Redirecting non-India country (${country}) IP: ${clientIp}`, "security");
    return res.redirect(302, BLOCKED_REDIRECT_URL);
  }

  // 4) Dev convenience: if no header and local/private IP, allow
  if (process.env.NODE_ENV === "development" && isLocalOrPrivateIp(clientIp)) {
    return next();
  }

  // 5) Fallback: IP lookup if header missing (production / real network)
  try {
    const ipForLookup = clientIp;
    if (!ipForLookup) {
      log(`Missing IP, redirecting (fail-closed)`, "security");
      return res.redirect(302, BLOCKED_REDIRECT_URL);
    }

    const response = await fetch(
      `https://ip-api.com/json/${encodeURIComponent(ipForLookup)}?fields=status,countryCode`,
      { signal: AbortSignal.timeout(2500) }
    );

    const data: any = await response.json().catch(() => null);

    const code = String(data?.countryCode || "").toUpperCase();
    if (data?.status === "success" && code === ALLOWED_COUNTRY) {
      return next();
    }

    log(
      `Redirecting non-India via IP lookup (${code || "unknown"}) IP: ${clientIp}`,
      "security"
    );
    return res.redirect(302, BLOCKED_REDIRECT_URL);
  } catch (err) {
    log(`Geo lookup failed for IP: ${clientIp} (${String(err)})`, "error");
    return res.redirect(302, BLOCKED_REDIRECT_URL);
  }
});

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) return next(err);
    return res.status(status).json({ message });
  });

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);

  // Windows-safe defaults for dev
  const host =
    process.env.HOST ||
    (process.platform === "win32" ? "127.0.0.1" : "0.0.0.0");

  const listenOptions: any = { port, host };

  // reusePort is NOT supported on Windows
  if (process.platform !== "win32") {
    listenOptions.reusePort = true;
  }

  httpServer.listen(listenOptions, () => {
    log(`serving on http://${host}:${port}`);
  });
})();
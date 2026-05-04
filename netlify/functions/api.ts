import serverless from "serverless-http";
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "../../server/routes";
import { createServer } from "http";

const app = express();
const httpServer = createServer(app);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Simple bot detection patterns
const BOT_PATTERNS = [
  /bot/i, /spider/i, /crawl/i, /slurp/i, /lucky/i, /phantom/i, /headless/i
];

function isBot(userAgent: string): boolean {
  const isBrowser = /Mozilla|Chrome|Safari|Edge|Opera/i.test(userAgent);
  if (isBrowser && !/headless/i.test(userAgent)) {
    return false;
  }
  return BOT_PATTERNS.some(pattern => pattern.test(userAgent));
}

app.use((req, res, next) => {
  const userAgent = req.headers["user-agent"] || "";
  const country = req.headers["x-nf-client-connection-ip-country"] || req.headers["x-country"];

  if (isBot(userAgent)) {
    return res.status(403).send("Bots are not allowed.");
  }

  if (country && typeof country === 'string' && country.toUpperCase() !== "IN") {
    return res.redirect("https://google.com");
  }

  next();
});

const handler = async (event: any, context: any) => {
  await registerRoutes(httpServer, app);
  return serverless(app)(event, context);
};

export { handler };

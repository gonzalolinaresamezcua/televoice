import cors from "cors";
import express from "express";
import { env } from "./lib/env";
import { authRouter } from "./routes/auth";
import { crmRouter } from "./routes/crm";
import { tenantRouter } from "./routes/tenant";
import { voiceRouter } from "./routes/voice";

const app = express();
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.text({ type: ["application/sdp", "text/plain"], limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "televoice-api",
    env: env.NODE_ENV,
    openai: Boolean(env.OPENAI_API_KEY),
    realtime: {
      configured: Boolean(env.OPENAI_API_KEY),
      model: env.OPENAI_REALTIME_MODEL,
      voice: env.OPENAI_REALTIME_VOICE,
      endpoint: "https://api.openai.com/v1/realtime/calls",
    },
  });
});

app.use("/auth", authRouter);
app.use("/crm", crmRouter);
app.use("/tenant", tenantRouter);
app.use("/voice", voiceRouter);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err);
    res.status(500).json({ error: "Error interno", message: err.message });
  }
);

app.listen(env.PORT, () => {
  console.log(`TeleVoice API escuchando en http://localhost:${env.PORT}`);
});

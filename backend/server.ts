import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { configuredOrigins } from "./corsOrigins";

import { supabaseAdmin } from "./supabase";
import authRoutes from "./routes/auth";
import { authMiddleware, AuthenticatedRequest } from "./middleware";
import budgetsRoutes from "./routes/budgets";
import transacoesRoutes, {
  payInstallmentHandler,
} from "./routes/transacoes";
import metasRoutes from "./routes/metas";
import cardsRoutes from "./routes/cards";
import subscriptionsRoutes from "./routes/subscriptions";
import logosRoutes from "./routes/logos";
import financeRoutes from "./routes/finance";

// ====================
// ENV
// ====================
dotenv.config();
dotenv.config({ path: ".env.local", override: false });

const app = express();

// ====================
// CORS (VERSÃO ESTÁVEL PRA VERCEL)
// ====================
const allowedOrigins = configuredOrigins(process.env);
app.use(cors({
  origin(origin, callback) { callback(null, !origin || allowedOrigins.includes(origin)); },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204,
}));

// ====================
// MIDDLEWARES
// ====================
app.use(express.json());

// Log simples (debug)
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

// ====================
// HEALTH
// ====================
app.get("/", (_req, res) => {
  res.json({
    message: "Dashboard Financeiro API",
    status: "online",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (_req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

// ====================
// AUTH
// ====================
app.use("/api/auth", authRoutes);

// ====================
// CONVITES
// ====================
app.get("/api/invite/:token", async (req, res) => {
  try {
    const { token } = req.params;

    const { data: invitation, error } = await supabaseAdmin
      .from("dashboard_invitations")
      .select(
        `
        id,
        invite_token,
        email,
        message,
        status,
        created_at,
        dashboards:dashboard_id (
          id,
          name,
          description
        ),
        inviter:inviter_id (
          id,
          name,
          email
        )
      `,
      )
      .eq("invite_token", token)
      .eq("status", "pending")
      .single();

    if (error || !invitation) {
      return res
        .status(404)
        .json({ error: "Convite não encontrado ou já utilizado" });
    }

    const { data: existingUser } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("email", invitation.email)
      .single();

    res.json({
      invitation,
      needsAccount: !existingUser,
    });
  } catch (err) {
    console.error("Erro ao buscar convite:", err);
    res.status(500).json({ error: "Erro interno do servidor" });
  }
});

app.post("/api/invite/:token/accept", async (req, res) => {
  try {
    const { token } = req.params;
    const { name, password } = req.body;

    const { data: invitation } = await supabaseAdmin
      .from("dashboard_invitations")
      .select("*")
      .eq("invite_token", token)
      .eq("status", "pending")
      .single();

    if (!invitation) {
      return res.status(404).json({ error: "Convite inválido" });
    }

    let { data: user } = await supabaseAdmin
      .from("users")
      .select("*")
      .eq("email", invitation.email)
      .single();

    if (!user && name && password) {
      const { authService } = await import("./authService");
      const result = await authService.register(
        invitation.email,
        password,
        name,
      );
      user = result.user;
    }

    if (!user) {
      return res.status(400).json({ error: "Usuário não encontrado" });
    }

    const { authService } = await import("./authService");
    await authService.respondToInvitation(user.id, invitation.id, true);

    res.json({ ok: true });
  } catch (err) {
    console.error("Erro ao aceitar convite:", err);
    res.status(500).json({ error: "Erro interno do servidor" });
  }
});

// ====================
// ROTAS DE DOMÍNIO
// ====================
app.use("/api/logos", logosRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/budgets", budgetsRoutes);
/** Rota explícita: garante POST pay-installment (evita 404 com sub-router em alguns ambientes). */
app.post(
  "/api/transacoes/:id/pay-installment",
  authMiddleware,
  payInstallmentHandler,
);
app.use("/api/transacoes", transacoesRoutes);
app.use("/api/metas", metasRoutes);
app.use("/api/cards", cardsRoutes);
app.use("/api/subscriptions", subscriptionsRoutes);

// ====================
// NOTIFICAÇÕES
// ====================
app.get(
  "/api/notifications",
  authMiddleware,
  async (req: AuthenticatedRequest, res) => {
    const { data, error } = await supabaseAdmin
      .from("notifications")
      .select("*")
      .eq("user_id", req.user!.userId)
      .order("created_at", { ascending: false });

    if (error) {
      return res.status(500).json({ error });
    }

    res.json(data);
  },
);

// ====================
// GLOBAL ERROR HANDLER
// ====================
app.use(
  (
    error: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    console.error("Global error handler:", {
      error: error.message,
      stack: error.stack,
      method: req.method,
      url: req.originalUrl,
    });

    res.status(500).json({
      error: "Internal server error",
      message:
        process.env.NODE_ENV === "development"
          ? error.message
          : "Something went wrong",
    });
  },
);

// ====================
// 404
// ====================
app.use((req, res) => {
  res.status(404).json({
    error: "Rota não encontrada",
    method: req.method,
    path: req.originalUrl,
  });
});

// ====================
// EXPORT (Vercel)
// ====================
// For Vercel serverless functions
export default app;

// Vercel uses the exported app; other hosts use the configured port.
if (!process.env.VERCEL) {
  const PORT = Number(process.env.PORT) || 3002;
  // 0.0.0.0: aceita conexões do celular na mesma rede (Wi‑Fi), não só localhost
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Server: http://localhost:${PORT} | LAN: http://<seu-ip>:${PORT}`);
  });
}

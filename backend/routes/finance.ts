import { Router, type Response } from "express";
import { supabaseAdmin } from "../supabase";
import { authMiddleware, type AuthenticatedRequest } from "../middleware";

const router = Router();
router.use(authMiddleware);
router.use((_req, res, next) => {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
    return res
      .status(503)
      .json({
        code: "FINANCE_SETUP_REQUIRED",
        error:
          "O serviço financeiro precisa ser configurado no servidor antes do primeiro uso.",
      });
  return next();
});
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const actions = new Set([
  "save_card",
  "save_budget",
  "save_goal",
  "goal_move",
  "save_subscription",
  "add_entry",
  "release_income",
  "receive_income",
  "pay_invoice",
  "pay_charge",
  "delete_entry",
  "save_settings", "save_account", "transfer", "reconcile", "save_income_plan", "receive_plan", "allocate_income", "save_allocation_profile", "refund_entry", "reverse_payment", "save_review", "close_month", "reopen_month",
]);

function reportError(res: Response, error: { code?: string; message: string }) {
  if (
    error.code === "PGRST202" ||
    error.code === "42P01" ||
    error.code === "42883"
  ) {
    return res
      .status(503)
      .json({
        code: "FINANCE_SETUP_REQUIRED",
        error:
          "A atualização financeira ainda não foi aplicada ao banco. Aplique as migrações 001 e 002 antes de usar esta versão.",
      });
  }
  if (error.code === "42501")
    return res
      .status(403)
      .json({ error: "Você não tem acesso a este painel." });
  if (error.code === "P0001")
    return res.status(400).json({ error: error.message });
  if (/^(22|23)/.test(error.code || ""))
    return res
      .status(400)
      .json({
        error:
          "Confira valores, datas e campos obrigatórios. O pedido não foi salvo.",
      });
  console.error("Falha no serviço financeiro", { code: error.code });
  return res
    .status(500)
    .json({
      error:
        "Não foi possível confirmar a operação. Tente novamente com o mesmo pedido.",
    });
}

router.get("/snapshot", async (req: AuthenticatedRequest, res) => {
  try {
    const dashboard = String(req.query.dashboard_id || "");
    if (!uuid.test(dashboard))
      return res.status(400).json({ error: "Painel inválido." });
    const { data, error } = await supabaseAdmin.rpc("finance_snapshot", {
      p_user: req.user!.userId,
      p_dashboard: dashboard,
    });
    if (error) return reportError(res, error);
    res.setHeader("Cache-Control", "no-store");
    return res.json(data);
  } catch {
    return reportError(res, { message: "Falha inesperada de conexão." });
  }
});

router.post("/commands", async (req: AuthenticatedRequest, res) => {
  try {
    const { dashboard_id, action, payload, request_id } = req.body;
    if (
      !uuid.test(String(dashboard_id)) ||
      !uuid.test(String(request_id)) ||
      !actions.has(action) ||
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      return res.status(400).json({ error: "Pedido financeiro inválido." });
    }
    const { data, error } = await supabaseAdmin.rpc("finance_execute", {
      p_user: req.user!.userId,
      p_dashboard: dashboard_id,
      p_action: action,
      p_payload: payload,
      p_request: request_id,
    });
    if (error) return reportError(res, error);
    res.setHeader("Cache-Control", "no-store");
    return res.json(data);
  } catch {
    return reportError(res, { message: "Falha inesperada de conexão." });
  }
});

export default router;

import { API_BASE_URL } from "../utils/api";
import type { ExtendedAction as Action, Snapshot } from "./model";

export class FinanceError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/finance/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("authToken")}`,
      ...init.headers,
    },
  }).catch(() => {
    throw new FinanceError(
      "Sem confirmação do servidor. Confira a conexão e tente novamente para consultar o mesmo pedido.",
    );
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new FinanceError(
      data.error || "Não foi possível confirmar a operação.",
      data.code,
    );
  return data;
}
export const financeApi = {
  snapshot: (dashboard: string) =>
    request<Snapshot>(`snapshot?dashboard_id=${encodeURIComponent(dashboard)}`),
  command: (
    dashboard: string,
    action: Action,
    payload: Record<string, unknown>,
    requestId: string,
  ) =>
    request<{ id: string }>("commands", {
      method: "POST",
      body: JSON.stringify({
        dashboard_id: dashboard,
        action,
        payload,
        request_id: requestId,
      }),
    }),
};

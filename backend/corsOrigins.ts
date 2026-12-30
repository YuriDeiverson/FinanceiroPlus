/** Exact browser origins; credentials must never be paired with a wildcard. */
export function configuredOrigins(env: Record<string, string | undefined>) {
  const values = [
    "https://financeiroplus.vercel.app",
    ...(env.NODE_ENV === "production" ? [] : ["http://localhost:5173", "http://127.0.0.1:5173"]),
    env.FRONTEND_URL || "",
    ...(env.ALLOWED_ORIGINS || "").split(","),
  ];
  return [...new Set(values.map(value => {
    try {
      const parsed = new URL(value.trim());
      return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.origin : "";
    } catch { return ""; }
  }).filter(Boolean))];
}

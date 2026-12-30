import { useState } from "react";
import {
  ArrowLeftRight,
  CheckCheck,
  Landmark,
  Pencil,
  Plus,
  Wallet,
} from "lucide-react";
import { accountBalance } from "./planning";
import { displayDate, sumMoney, type Snapshot } from "./model";
import type { PlanningDialogSpec } from "./PlanningDialog";
import { Empty, Metric, Panel } from "./ui";
interface Props {
  snapshot: Snapshot;
  format: (n: number) => string;
  onDialog: (s: PlanningDialogSpec) => void;
}
const labels: Record<string, string> = {
  initial: "Saldo inicial",
  income: "Recebimento",
  expense: "Pagamento",
  invoice: "Fatura paga",
  transfer_out: "Saída entre contas",
  transfer_in: "Entrada entre contas",
  valuation: "Atualização de investimento",
  adjustment: "Ajuste conferido",
  refund: "Estorno recebido",
  payment_reversal: "Pagamento estornado",
  income_cancellation: "Receita anulada",
};
export default function AccountsView({
  snapshot: s,
  format: value,
  onDialog,
}: Props) {
  const [account, setAccount] = useState("all"),
    [visible, setVisible] = useState(25),
    accounts = s.accounts || [];
  const rows = [...(s.movements || [])]
    .filter(
      (m) =>
        m.date <= s.today && (account === "all" || m.account_id === account),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || String(b.id).localeCompare(a.id),
    );
  return (
    <>
      <div className="f-metric-grid">
        <Metric
          label="Nas contas e na carteira"
          amount={value(
            sumMoney(
              accounts.filter((a) => a.kind !== "investment"),
              (a) => accountBalance(s, a.id),
            ),
          )}
          note="Inclui os valores que você mantém reservados."
        />
        <Metric
          label="Em investimentos"
          amount={value(
            sumMoney(
              accounts.filter((a) => a.kind === "investment"),
              (a) => accountBalance(s, a.id),
            ),
          )}
          note="Valores informados por você, sem cotação bancária."
        />
        <Metric
          label="Total registrado nas contas"
          amount={value(sumMoney(accounts, (a) => accountBalance(s, a.id)))}
          note="Saldos manuais, sujeitos à sua conferência."
        />
      </div>
      <div className="f-section-heading">
        <div>
          <h2>Seu dinheiro, por localização</h2>
          <p>Contas mostram onde está. Reservas mostram para que será usado.</p>
        </div>
        <div className="f-inline-actions">
          <button
            className="f-secondary-btn"
            disabled={accounts.length < 2}
            onClick={() => onDialog({ kind: "transfer" })}
          >
            <ArrowLeftRight size={15} />
            Mover dinheiro
          </button>
          <button
            className="f-primary-btn"
            onClick={() => onDialog({ kind: "account" })}
          >
            <Plus size={15} />
            Nova conta
          </button>
        </div>
      </div>
      <div className="f-account-grid">
        {accounts.map((a) => {
          const reconciliation = (s.reconciliations || [])
            .filter((r) => r.account_id === a.id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
          return (
            <Panel
              key={a.id}
              title={a.name}
              subtitle={
                {
                  checking: "Conta corrente",
                  cash: "Dinheiro",
                  investment: "Investimento",
                }[a.kind]
              }
              action={
                <button
                  className="f-icon-btn"
                  aria-label={`Editar conta ${a.name}`}
                  onClick={() => onDialog({ kind: "account", item: a })}
                >
                  <Pencil size={15} />
                </button>
              }
            >
              <span className="f-account-symbol">
                {a.kind === "cash" ? (
                  <Wallet size={24} />
                ) : (
                  <Landmark size={24} />
                )}
              </span>
              <strong className="f-account-balance">
                {value(accountBalance(s, a.id))}
              </strong>
              <p className="f-field-note">
                {reconciliation
                  ? `Conferência em ${displayDate(reconciliation.date)}${reconciliation.difference !== 0 && !reconciliation.adjusted ? ` · diferença ${value(reconciliation.difference)} ainda sem ajuste` : " · saldo conferido"}`
                  : "Ainda não conferida com o saldo real."}
              </p>
              <button
                className="f-secondary-btn f-full-button"
                onClick={() => onDialog({ kind: "reconcile", account: a })}
              >
                <CheckCheck size={15} />
                Conferir saldo
              </button>
            </Panel>
          );
        })}
      </div>
      <Panel
        title="Movimentações das contas"
        subtitle="Transferências não são novas receitas nem despesas de consumo."
        action={
          <select
            aria-label="Filtrar conta"
            value={account}
            onChange={(e) => {
              setAccount(e.target.value);
              setVisible(25);
            }}
          >
            <option value="all">Todas as contas</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        }
      >
        {rows.length ? (
          <div className="f-ledger-list">
            {rows.slice(0, visible).map((m) => (
              <article key={m.id}>
                <span
                  className={`f-transaction-icon ${m.amount > 0 ? "is-paid" : ""}`}
                >
                  <ArrowLeftRight size={16} />
                </span>
                <div>
                  <strong>{labels[m.kind] || "Movimentação"}</strong>
                  <p>
                    {accounts.find((a) => a.id === m.account_id)?.name} ·{" "}
                    {displayDate(m.date)}
                  </p>
                  <small>{m.description}</small>
                </div>
                <strong className={m.amount < 0 ? "" : "f-text-green"}>
                  {value(m.amount)}
                </strong>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="Seus saldos começam com uma conferência"
            text="Cadastre o que já tinha como saldo inicial e registre as novas entradas e saídas no dia a dia."
          />
        )}
        {rows.length > visible && (
          <button
            className="f-load-more"
            onClick={() => setVisible((n) => n + 25)}
          >
            Mostrar mais movimentações
          </button>
        )}
      </Panel>
      <Panel
        title="Aportes, resgates e transferências"
        subtitle="Principal não é rendimento. O resultado informado do resgate fica separado."
      >
        {(s.transfers || []).length ? (
          <div className="f-ledger-list">
            {s.transfers?.slice(0, 20).map((t) => (
              <article key={t.id}>
                <span className="f-transaction-icon">
                  <ArrowLeftRight size={16} />
                </span>
                <div>
                  <strong>
                    {t.kind === "contribution"
                      ? "Aporte"
                      : t.kind === "redemption"
                        ? "Resgate"
                        : "Transferência"}
                  </strong>
                  <p>
                    {accounts.find((a) => a.id === t.from_account)?.name} →{" "}
                    {accounts.find((a) => a.id === t.to_account)?.name}
                  </p>
                  <small>
                    {displayDate(t.date)}
                    {t.kind === "redemption"
                      ? ` · principal ${value(t.principal)} · resultado ${value(t.earnings)}`
                      : ""}
                  </small>
                </div>
                <strong>{value(t.amount)}</strong>
              </article>
            ))}
          </div>
        ) : (
          <p className="f-field-note">
            Use “Mover dinheiro” para transferir entre contas e registrar
            aportes ou resgates sem inflar seus gastos.
          </p>
        )}
      </Panel>
    </>
  );
}

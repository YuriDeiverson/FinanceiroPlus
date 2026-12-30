import type { ReactNode } from "react";
import HelpTip from "./HelpTip";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  CreditCard,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import {
  displayDate,
  methodName,
  type ChargeRow,
  type Entry,
  type Snapshot,
} from "./model";

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`f-panel ${className}`}>
      <div className="f-panel-header">
        <div>
          <div className="n-section-line"><h2>{title}</h2>{subtitle && <HelpTip text={subtitle}/>}</div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="f-empty">
      <span>
        <Sparkles size={22} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Progress({
  value,
  color,
  label,
}: {
  value: number;
  color?: string;
  label: string;
}) {
  return (
    <div
      className="f-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.max(0, Math.min(100, value)))}
    >
      <span
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
          background:
            value > 100 ? "var(--f-danger)" : color || "var(--f-accent)",
        }}
      />
    </div>
  );
}
export function Metric({
  label,
  amount,
  note,
  danger,
}: {
  label: string;
  amount: string;
  note: string;
  danger?: boolean;
}) {
  return (
    <div className={`f-metric ${danger ? "is-danger" : ""}`}>
      <span>
        {label} <HelpTip text={note} />
      </span>
      <strong>{amount}</strong>
      <small>{note}</small>
    </div>
  );
}
export function Insight({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="f-insight">
      <span>{icon}</span>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </div>
  );
}
export function ChargeList({
  rows,
  snapshot,
  format,
  onPay,
  compact = false,
  onRefund,
}: {
  rows: ChargeRow[];
  snapshot: Snapshot;
  format: (n: number) => string;
  onPay: (row: ChargeRow) => void;
  compact?: boolean;
  onRefund?: (entry: Entry) => void;
}) {
  if (!rows.length)
    return (
      <Empty
        title="Tudo em ordem por aqui"
        text="As despesas deste período aparecerão aqui, com vencimento e status de pagamento."
      />
    );
  return (
    <div className={`f-charge-list ${compact ? "is-compact" : ""}`}>
      {rows.map((row) => (
        <article
          className={`f-charge-row ${row.overdue ? "is-overdue" : ""}`}
          key={row.id}
        >
          <span
            className={`f-transaction-icon ${row.open === 0 ? "is-paid" : ""}`}
          >
            {row.entry.method === "credit" ? (
              <CreditCard size={17} />
            ) : row.open === 0 ? (
              <CheckCheck size={17} />
            ) : (
              <ArrowUpRight size={17} />
            )}
          </span>
          <div className="f-charge-description">
            <strong>{row.entry.description}</strong>
            <p>
              {row.entry.category} <span>·</span>{" "}
              {row.entry.method === "credit"
                ? snapshot.cards.find((c) => c.id === row.entry.card_id)?.name
                : methodName(row.entry.method)}
              {row.entry.installments > 1 &&
                ` · ${row.installment}/${row.entry.installments}`}
            </p>
            <small className="purchase-date">Compra {row.entry.date.split("-").reverse().join("/")} · venc. {row.due_date.split("-").reverse().join("/")}</small>
          </div>
          <div className="f-charge-date">
            <span>{displayDate(row.due_date)}</span>
            <small>
              {row.entry.subscription_id
                ? "Recorrente"
                : row.entry.installments > 1
                  ? "Parcelamento"
                  : "Vencimento"}
            </small>
          </div>
          <div className="f-charge-value">
            <strong>{format(row.amount)}</strong>
            <span
              className={`f-badge ${row.open === 0 ? "green" : row.overdue ? "red" : row.paid_amount > 0 ? "amber" : ""}`}
            >
              {row.open === 0
                ? "Pago"
                : row.overdue
                  ? "Atrasado"
                  : row.paid_amount > 0
                    ? "Parcial"
                    : "Pendente"}
            </span>
            {row.paid_amount > 0 && row.open > 0 && (
              <small>Falta {format(row.open)}</small>
            )}
          </div>
          <div className="f-row-actions">
            {row.open > 0 && (
              <button
                className="f-row-action"
                onClick={() => onPay(row)}
                disabled={row.entry.date > snapshot.today}
              >
                {row.entry.method === "credit" ? "Fatura" : "Pagar"}
                <ArrowRight size={14} />
              </button>
            )}
            {onRefund && (
              <button
                className="f-icon-btn"
                aria-label={`Estornar ${row.entry.description}`}
                onClick={() => onRefund(row.entry)}
              >
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

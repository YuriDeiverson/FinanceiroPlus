import {bankColor} from "./bankColors";
import { useState, type CSSProperties } from "react";
import { ArrowRight, CreditCard, Pencil, Plus, Wifi } from "lucide-react";
import {
  cardSummary,
  displayDate,
  monthName,
  sumMoney,
  type Snapshot,
} from "./model";
import type { DialogSpec } from "./FinanceDialog";
import { Empty, Panel, Progress } from "./ui";
export default function WalletView({
  snapshot: s,
  month,
  format: value,
  onDialog,
}: {
  snapshot: Snapshot;
  month: string;
  format: (n: number) => string;
  onDialog: (spec: DialogSpec) => void;
}) {
  const [selected, setSelected] = useState(s.cards[0]?.id || "");
  const card = s.cards.find((c) => c.id === selected) || s.cards[0];
  const summary = card ? cardSummary(s, card, month) : null;
  if (!card || !summary)
    return (
      <Panel title="Sua carteira">
        <Empty
          title="Seu primeiro cartão começa aqui"
          text="Cadastre limite, fechamento e vencimento para organizar suas faturas."
          action={
            <button
              className="f-primary-btn"
              aria-label="Novo cartão"
              onClick={() => onDialog({ kind: "card" })}
            >
              <Plus size={16} />
              Adicionar cartão
            </button>
          }
        />
      </Panel>
    );
  const credit = sumMoney(
    (s.card_credits || []).filter((c) => c.card_id === card.id),
    (c) => c.remaining,
  );
  return (
    <>
      <section className="f-wallet-layout">
        <div className="f-wallet-stage">
          <div className="f-wallet-heading">
            <div>
              <span className="f-eyebrow">CARTEIRA</span>
              <h1>Seus cartões.</h1>
            </div>
            <button
              className="f-icon-btn"
              aria-label="Novo cartão"
              onClick={() => onDialog({ kind: "card" })}
            >
              <Plus size={21} />
            </button>
          </div>
          <div className="f-wallet-stack">
            <div className="f-wallet-back" />
            <div className="f-wallet-back second" />
            <div
              className="f-wallet-card"
              style={
                { "--wallet-color": bankColor(card.bank,card.name,card.color) } as CSSProperties
              }
            >
              <div className="f-wallet-card-top">
                <strong>{card.bank || "Financeiro Plus"}</strong>
                <Wifi size={23} />
              </div>
              <span className="f-wallet-chip" />
              <h2>{card.name}</h2>
              <p className="f-wallet-digits">•••• &nbsp; •••• &nbsp; ••••</p>
              <div className="f-wallet-card-bottom">
                <span>
                  FECHAMENTO<strong>Dia {card.closing_day}</strong>
                </span>
                <span>
                  VENCIMENTO<strong>Dia {card.due_day}</strong>
                </span>
                <CreditCard size={28} />
              </div>
            </div>
            <div className="f-wallet-pocket">
              <span>MINHA CARTEIRA</span>
              <i />
            </div>
          </div>
          <div className="f-wallet-tabs" aria-label="Selecionar cartão">
            {s.cards.map((c) => (
              <button
                key={c.id}
                aria-pressed={c.id === card.id}
                onClick={() => setSelected(c.id)}
              >
                <i style={{ background: bankColor(c.bank,c.name,c.color) }} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="f-wallet-invoice">
          <div className="f-wallet-invoice-heading">
            <span>Fatura de {monthName(month)}</span>
            <button
              className="f-icon-btn"
              aria-label={`Editar ${card.name}`}
              onClick={() => onDialog({ kind: "card", item: card })}
            >
              <Pencil size={17} />
            </button>
          </div>
          <strong className="f-wallet-total">{value(summary.open)}</strong>
          <span className={`f-badge ${summary.overdue ? "red" : "green"}`}>
            {summary.overdue
              ? `${value(summary.overdue)} em atraso`
              : "Fatura organizada"}
          </span>
          <div className="f-wallet-limit">
            <div>
              <span>Limite disponível</span>
              <strong>{value(summary.available)}</strong>
            </div>
            <Progress
              value={(summary.used / card.credit_limit) * 100}
              color={card.color}
              label="Limite utilizado"
            />
            <div>
              <small>Ocupado {value(summary.used)}</small>
              <small>Total {value(card.credit_limit)}</small>
            </div>
          </div>
          {credit > 0 && (
            <p className="f-field-note">
              Crédito de estorno: {value(credit)}. Usado automaticamente nas
              próximas cobranças.
            </p>
          )}
          <button
            className="f-primary-btn"
            disabled={summary.payable <= 0}
            onClick={() =>
              onDialog({
                kind: "invoice",
                card,
                amount: summary.payable,
                month,
              })
            }
          >
            {summary.payable > 0
              ? "Pagar fatura ou parte dela"
              : "Nenhum valor a pagar"}
            <ArrowRight size={16} />
          </button>
          <p className="f-field-note">
            O pagamento parcial libera apenas o valor pago. Parcelas futuras
            continuam ocupando limite.
          </p>
        </div>
      </section>
      <section className="f-wallet-transactions">
        <div className="f-section-heading">
          <h2>Compras desta fatura</h2>
          <span>{summary.invoiceRows.length} lançamento(s)</span>
        </div>
        {summary.invoiceRows.length ? (
          <div className="f-wallet-purchases">
            {summary.invoiceRows.map((row) => (
              <article key={row.id}>
                <span className="f-transaction-icon">
                  <CreditCard size={18} />
                </span>
                <div>
                  <strong>{row.entry.description}</strong>
                  <small>
                    {row.entry.category} · {displayDate(row.entry.date)}
                    {row.entry.installments > 1
                      ? ` · parcela ${row.installment}/${row.entry.installments}`
                      : ""}
                  </small>
                </div>
                <div>
                  <strong>{value(row.amount)}</strong>
                  <small
                    className={
                      row.open === 0
                        ? "f-text-green"
                        : row.overdue
                          ? "f-text-danger"
                          : ""
                    }
                  >
                    {row.open === 0
                      ? "Pago"
                      : row.paid_amount > 0
                        ? `Falta ${value(row.open)}`
                        : "Pendente"}
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="Fatura sem compras neste mês"
            text="As próximas compras aparecerão aqui conforme a data de fechamento."
          />
        )}
      </section>
    </>
  );
}

import { useState } from "react";
import { ArrowRight, Settings2 } from "lucide-react";
import { financialForecast, spendingMargin } from "./planning";
import { displayDate, monthName, type Snapshot } from "./model";
import HelpTip from "./HelpTip";
export default function ForecastSummary({
  snapshot: s,
  format: value,
  onSettings,
  onSimulate,
}: {
  snapshot: Snapshot;
  format: (n: number) => string;
  onSettings: () => void;
  onSimulate: () => void;
}) {
  const margin = spendingMargin(s),
    forecast = financialForecast(s);
  const [expanded, setExpanded] = useState(false);
  const items = forecast.events.filter(
    (e) =>
      e.kind === "charge" || e.kind === "subscription" || e.kind === "income",
  );
  return (
    <div className="n-plan">
      <section className="n-plan-focus">
        <div>
          <span>
            Você pode planejar até {displayDate(margin.end)}{" "}
            <HelpTip text="Estimativa: saldo liberado menos pagamentos pendentes, orçamento ainda não usado, aportes planejados e proteção adicional. Reservas ficam de fora. Não é garantia de saldo futuro." />
          </span>
          <strong>{value(margin.amount)}</strong>
          <p>
            {margin.next
              ? `Próximo recebimento previsto: ${displayDate(margin.next)}`
              : "Cadastre seu próximo salário para uma previsão mais precisa."}
          </p>
        </div>
        <button className="f-primary-btn" onClick={onSimulate}>
          Posso fazer uma compra?
          <ArrowRight size={16} />
        </button>
      </section>
      <section className="n-plan-breakdown">
        <div>
          <span>Pagamentos previstos</span>
          <strong>{value(margin.commitments)}</strong>
        </div>
        <div>
          <span>
            Orçamento e metas{" "}
            <HelpTip text="Parte do planejamento preservada para os tetos de gastos ainda não utilizados e para os aportes das metas. Não representa pagamento já realizado." />
          </span>
          <strong>{value(margin.variable + margin.goals)}</strong>
        </div>
        <button className="f-text-btn" onClick={onSettings}>
          <Settings2 size={16} />
          Ajustar minha previsão
        </button>
      </section>
      <section className="n-projection">
        <div className="n-section-line">
          <h2>Se continuar assim</h2>
          <HelpTip text="Projeção do mês atual e dos dois seguintes. Usa apenas receitas previstas, despesas, assinaturas, orçamentos e metas que você cadastrou. Os valores podem mudar." />
        </div>
        {forecast.months.map((m, i) => (
          <div className="n-projection-row" key={m.month}>
            <span className="n-month-number">0{i + 1}</span>
            <div>
              <strong>{monthName(m.month)}</strong>
              <small>Sobra estimada ao fim do mês</small>
            </div>
            <strong className={m.ending < 0 ? "f-text-danger" : ""}>
              {value(m.ending)}
            </strong>
          </div>
        ))}
      </section>
      <details className="n-explanation">
        <summary>O que está sendo considerado?</summary>
        <p>
          Somamos os lançamentos pendentes e as receitas previstas. Os tetos que
          você ainda pode gastar e os aportes das metas também ficam protegidos,
          conforme suas configurações.
        </p>
        <button className="f-text-btn" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Recolher lançamentos" : "Conferir próximos lançamentos"}
        </button>
        {expanded && (
          <div className="n-events">
            {items.slice(0, 8).map((e) => (
              <div key={e.id}>
                <span>
                  {e.label}
                  <small>
                    {displayDate(e.date)} ·{" "}
                    {e.estimated ? "Previsto" : "Registrado"}
                  </small>
                </span>
                <strong>{value(e.amount)}</strong>
              </div>
            ))}
            {!items.length && (
              <p>Você ainda não cadastrou lançamentos para este período.</p>
            )}
            {items.length > 8 && (
              <p>
                Mostrando os 8 próximos. Consulte Receitas e Despesas para o
                histórico completo.
              </p>
            )}
          </div>
        )}
      </details>
    </div>
  );
}

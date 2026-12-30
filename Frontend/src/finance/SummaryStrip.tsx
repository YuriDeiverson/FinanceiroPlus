import { Children, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function SummaryStrip({ children, period }: { children: ReactNode; period?: string }) {
  const metrics = Children.toArray(children);
  const [index, setIndex] = useState(0);
  function move(delta: number) {
    setIndex(i => (i + delta + metrics.length) % metrics.length);
  }
  return <section className="f-metric-grid summary-strip" aria-label="Resumo">
    {period && <span className="summary-period">{period}</span>}
    {metrics.map((node, i) => <div key={i} className="summary-item" data-active={i === index} aria-live="polite">{node}</div>)}
    <div className="summary-switch">
      <button aria-label="Indicador anterior" onClick={() => move(-1)}><ChevronLeft size={17}/></button>
      <span aria-live="polite">{index + 1} / {metrics.length}</span>
      <button aria-label="Próximo indicador" onClick={() => move(1)}><ChevronRight size={17}/></button>
    </div>
  </section>;
}

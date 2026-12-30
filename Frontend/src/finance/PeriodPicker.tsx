import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addMonth, monthName } from "./model";
import "./calendar.css";
const Calendar = lazy(() => import("react-calendar"));
export default function PeriodPicker({
  month,
  onChange,
}: {
  month: string;
  onChange: (month: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <div className="f-period" ref={ref}>
      <button
        aria-label="Mês anterior"
        onClick={() => onChange(addMonth(month, -1))}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className="f-period-trigger"
        aria-label="Mês de referência"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CalendarDays size={16} />
        {monthName(month)}
      </button>
      <button
        aria-label="Próximo mês"
        onClick={() => onChange(addMonth(month, 1))}
      >
        <ChevronRight size={16} />
      </button>
      {open && (
        <div
          className="f-period-popover"
          role="dialog"
          aria-label="Escolher período"
        >
          <div className="f-calendar-heading">
            <span>PERÍODO DO PAINEL</span>
            <strong>Qual mês você quer consultar?</strong>
            <p>Selecione um dia para ver os registros daquele mês.</p>
          </div>
          <Suspense fallback={<p role="status">Abrindo calendário…</p>}>
            <Calendar
              locale="pt-BR"
              value={new Date(month + "-15T12:00:00")}
              defaultView="month"
              maxDetail="month"
              minDetail="decade"
              prev2Label={null}
              next2Label={null}
              prevLabel={<ChevronLeft size={17} />}
              nextLabel={<ChevronRight size={17} />}
              prevAriaLabel="Mostrar mês anterior"
              nextAriaLabel="Mostrar próximo mês"
              navigationAriaLabel="Alterar mês ou ano"
              formatShortWeekday={(_, date) =>
                ["D", "S", "T", "Q", "Q", "S", "S"][date.getDay()]
              }
              onChange={(value) => {
                if (value instanceof Date) {
                  onChange(
                    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`,
                  );
                  setOpen(false);
                }
              }}
            />
          </Suspense>
          <button
            className="f-text-btn"
            onClick={() => {
              const now = new Date();
              onChange(
                `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
              );
              setOpen(false);
            }}
          >
            Voltar ao mês atual
          </button>
        </div>
      )}
    </div>
  );
}

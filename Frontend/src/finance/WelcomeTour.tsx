import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import type { ExtendedPage } from "./model";
const steps: { page: ExtendedPage; title: string; text: string }[] = [
  {
    page: "dashboard",
    title: "Seu dinheiro, sem complicação",
    text: "Aqui você acompanha o saldo que pode usar, o que está guardado e o que falta pagar. Tudo vem dos registros que você fizer.",
  },
  {
    page: "income",
    title: "Recebeu? Registre aqui",
    text: "Use Recebi. O salário fica disponível para despesas. Outras receitas começam reservadas; você pode liberar qualquer valor quando quiser.",
  },
  {
    page: "expenses",
    title: "Registre o gasto na hora",
    text: "Toque em Nova despesa, informe o valor e como pagou. Parcelas e opções extras ficam recolhidas. O sistema confirma quando salvar.",
  },
  {
    page: "cards",
    title: "Cada compra na fatura certa",
    text: "Cadastre limite, fechamento e vencimento. Escolha o cartão ao lançar a compra. No fechamento, ela passa para a próxima fatura. Confirme o pagamento para liberar limite.",
  },
  {
    page: "goals",
    title: "Guarde com intenção",
    text: "Crie uma meta se quiser separar dinheiro. Orçamentos definem quanto pode gastar; metas definem quanto quer guardar. Nenhuma reserva é criada só por você abrir esta tela.",
  },
  {
    page: "planning",
    title: "Olhe antes de comprar",
    text: "Planejamento estima o que sobra e permite simular compras sem salvar. Toque no símbolo de ajuda para entender cada valor.",
  },
  {
    page: "review",
    title: "Feche o mês com calma",
    text: "Confira o que foi registrado e pago. O fechamento é opcional e preserva um resumo. Ao clicar no seu perfil no sidebar, você mantém espaços pessoais e compartilhados separados.",
  },
];

export default function WelcomeTour({
  onClose,
  onNavigate,
  onMenuChange,
}: {
  onClose: () => void;
  onNavigate: (page: ExtendedPage) => void;
  onMenuChange: (open: boolean) => void;
}) {
  const [step, setStep] = useState(0),
    [box, setBox] = useState({ x: 0, y: 0, width: 0, height: 0 }),
    [position, setPosition] = useState({ left: 16, top: 100 });
  const panel = useRef<HTMLDivElement>(null),
    callbacks = useRef({ onNavigate, onMenuChange, onClose });
  callbacks.current = { onNavigate, onMenuChange, onClose };
  const mask = useId().replaceAll(":", "");
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        callbacks.current.onClose();
      }
      if (event.key === "Tab") {
        const items = panel.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled)",
        );
        if (!items?.length) return;
        const first = items[0],
          last = items[items.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === panel.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      callbacks.current.onMenuChange(false);
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    callbacks.current.onNavigate(steps[step].page);
    callbacks.current.onMenuChange(innerWidth < 1100);
    let frame = 0;
    const measure = () => {
      const target = document.querySelector<HTMLElement>(
        '[data-tour-page="' + steps[step].page + '"]',
      );
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const x = Math.max(4, rect.left - 5),
        y = Math.max(4, rect.top - 5),
        width = rect.width + 10,
        height = rect.height + 10;
      setBox({ x, y, width, height });
      const pw = Math.min(340, innerWidth - 32),
        ph = panel.current?.offsetHeight || 290;
      const left =
        innerWidth >= 700
          ? Math.min(innerWidth - pw - 16, rect.right + 22)
          : 16;
      const below = rect.bottom + 18;
      const top =
        innerWidth >= 700
          ? Math.max(16, Math.min(rect.top - 12, innerHeight - ph - 16))
          : below + ph < innerHeight - 16
            ? below
            : Math.max(16, rect.top - ph - 18);
      setPosition({ left, top });
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const timer = window.setTimeout(update, 240);
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step]);
  const current = steps[step];
  return createPortal(
    <div className="f-workspace s-tour-layer">
      <svg className="s-tour-shade" aria-hidden="true">
        <defs>
          <mask id={mask}>
            <rect width="100%" height="100%" fill="white" />
            <rect
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              rx="11"
              fill="black"
            />
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="#071b14"
          opacity=".78"
          mask={"url(#" + mask + ")"}
        />
        <rect
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.height}
          rx="11"
          fill="none"
          stroke="#b1e7cb"
          strokeWidth="2"
        />
      </svg>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-description"
        tabIndex={-1}
        className="s-tour-panel"
        style={position}
      >
        <button
          className="f-icon-btn s-tour-close"
          aria-label="Pular apresentação"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <p className="s-tour-count">
          PASSO {step + 1} DE {steps.length}
        </p>
        <h2 id="tour-title">{current.title}</h2>
        <p id="tour-description">{current.text}</p>
        <footer>
          <button
            className="f-text-btn"
            onClick={() => (step ? setStep(step - 1) : onClose())}
          >
            {step ? (
              <>
                <ArrowLeft size={14} />
                Voltar
              </>
            ) : (
              "Pular tour"
            )}
          </button>
          <button
            className="f-primary-btn"
            onClick={() => {
              if (step === steps.length - 1) {
                callbacks.current.onNavigate("dashboard");
                onClose();
              } else setStep(step + 1);
            }}
          >
            {step === steps.length - 1 ? (
              <>
                Concluir
                <Check size={15} />
              </>
            ) : (
              <>
                Próximo
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Wallet, Check, X } from "lucide-react";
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
    text: "Confira o que foi registrado e pago. O fechamento é opcional e preserva um resumo. No menu Dashboards e casal, você mantém espaços pessoais e compartilhados separados.",
  },
];
export default function WelcomeTour({
  onClose,
  onNavigate,
}: {
  onClose: () => void;
  onNavigate: (page: ExtendedPage) => void;
}) {
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const current = steps[step];
  return (
    <dialog
      ref={dialog}
      className="n-tour"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="tour-title"
    >
      <button
        className="f-icon-btn n-tour-close"
        aria-label="Pular apresentação"
        onClick={onClose}
      >
        <X size={20} />
      </button>
      <div className="n-tour-art">
        <Wallet size={48} />
        <span>{step + 1}</span>
      </div>
      <p className="f-eyebrow">
        SEU GUIA · {step + 1} DE {steps.length}
      </p>
      <h2 id="tour-title">{current.title}</h2>
      <p>{current.text}</p>
      <div className="n-tour-dots">
        {steps.map((s, i) => (
          <span className={i === step ? "is-active" : ""} key={s.page} />
        ))}
      </div>
      <footer>
        <button className="f-text-btn" onClick={onClose}>
          Explorar sozinho
        </button>
        <button
          className="f-primary-btn"
          onClick={() => {
            if (step === steps.length - 1) {
              onNavigate("dashboard");
              onClose();
            } else {
              setStep(step + 1);
              onNavigate(steps[step + 1].page);
            }
          }}
        >
          {step === steps.length - 1 ? (
            <>
              Começar
              <Check size={16} />
            </>
          ) : (
            <>
              Próximo
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </footer>
    </dialog>
  );
}

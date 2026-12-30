import { useEffect, useRef, useState, type FormEvent } from "react";
import { X, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { Transaction, TransactionType, PaymentMethod } from "../utils/types";
import type { BudgetCategory } from "../utils/api";
import { INCOME_CATEGORIES } from "../utils/incomeCategories";

interface Props {
  type: TransactionType;
  preferenceKey: string;
  budgets: BudgetCategory[];
  cards: { id: string; name: string }[];
  onSave: (transaction: Omit<Transaction, "id" | "industry">) => Promise<void>;
  onClose: () => void;
  onSetup: (page: string) => void;
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function readPreference(key: string): { account?: string; budgetId?: string } {
  try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; }
  catch { return {}; }
}

export default function QuickTransactionSheet({ type, preferenceKey, budgets, cards, onSave, onClose, onSetup }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const savingLock = useRef(false);
  const expense = type === "expense";
  const availableBudgets = budgets.filter(b => b.type === type);
  const [preference] = useState(() => readPreference(preferenceKey));
  const [account, setAccount] = useState(() => cards.find(c => c.id === preference.account)?.id || (cards.length === 1 ? cards[0].id : ""));
  const [budgetId, setBudgetId] = useState(() => availableBudgets.find(b => b.id === preference.budgetId)?.id || (availableBudgets.length === 1 ? availableBudgets[0].id : ""));
  const [category, setCategory] = useState<string>("Salário");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(localToday);
  const [method, setMethod] = useState<PaymentMethod>("PIX");
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (savingLock.current) return;
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0 || !/^\d+([.,]\d{1,2})?$/.test(amount)) {
      setError("Informe um valor maior que zero, com até duas casas decimais.");
      return;
    }
    if (!navigator.onLine) { setError("Você está sem conexão. Conecte-se para salvar este lançamento."); return; }
    if (!account || (expense && !budgetId) || !description.trim()) return;
    savingLock.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave({ description: description.trim(), amount: value, date, type,
        account, method: expense ? method : "Salário", status: pending ? "pending" : "completed",
        category: expense ? availableBudgets.find(b => b.id === budgetId)!.name : category,
        ...(expense ? { budgetId } : {}),
      });
      // Store only selection preferences, scoped to the user and dashboard.
      try { localStorage.setItem(preferenceKey, JSON.stringify({ account, budgetId })); } catch { /* Storage is optional. */ }
      onClose();
    } catch {
      setError("Não foi possível confirmar o lançamento. Seus campos foram mantidos. Confira a lista antes de tentar novamente.");
    } finally { savingLock.current = false; setSaving(false); }
  }

  const needsSetup = !cards.length || (expense && !availableBudgets.length);
  return (
    <dialog ref={dialog} className="quick-sheet" aria-labelledby="quick-title" onCancel={event => { event.preventDefault(); if (!savingLock.current) onClose(); }}>
      <div className="sheet-handle" />
      <div className="quick-heading">
        <span className={`quick-icon ${expense ? "expense" : "income"}`}>{expense ? <ArrowUpRight /> : <ArrowDownLeft />}</span>
        <div><p className="eyebrow">LANÇAMENTO RÁPIDO</p><h2 id="quick-title">{expense ? "Registre seu gasto" : "O que você recebeu?"}</h2></div>
        <button type="button" className="icon-button" aria-label="Fechar lançamento" disabled={saving} onClick={onClose}><X size={22} /></button>
      </div>
      {needsSetup ? <div className="quick-setup"><p>{!cards.length ? "Cadastre uma conta/cartão para registrar seus lançamentos." : "Crie uma categoria de despesa em Orçamentos para começar."}</p><button className="primary-action" onClick={() => { onClose(); onSetup(!cards.length ? "cards" : "budgets"); }}>Configurar agora</button></div> :
      <form onSubmit={submit} className="quick-form">
        <label className="amount-label" htmlFor="quick-amount">Valor <span>R$</span></label>
        <input id="quick-amount" className="quick-amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={event => setAmount(event.target.value)} required autoFocus autoComplete="off" />
        <label htmlFor="quick-description">Descrição<input id="quick-description" placeholder={expense ? "Ex.: almoço, mercado, transporte" : "Ex.: salário, freelance, venda"} value={description} onChange={e => setDescription(e.target.value)} maxLength={255} required /></label>
        <div className="quick-fields">
          <label htmlFor="quick-category">Categoria{expense ? <select id="quick-category" value={budgetId} onChange={e => setBudgetId(e.target.value)} required><option value="">Selecione</option>{availableBudgets.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : <select id="quick-category" value={category} onChange={e => setCategory(e.target.value)}>{INCOME_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>}</label>
          <label htmlFor="quick-account">Conta/cartão<select id="quick-account" value={account} onChange={e => setAccount(e.target.value)} required><option value="">Selecione</option>{cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        </div>
        <details><summary>Mais opções <span>Data, {expense ? "pagamento e " : ""}status</span></summary><div className="quick-fields extra-fields">
          <label htmlFor="quick-date">Data<input id="quick-date" type="date" value={date} onChange={e => setDate(e.target.value)} required /></label>
          {expense && <label htmlFor="quick-method">Pagamento<select id="quick-method" value={method} onChange={e => setMethod(e.target.value as PaymentMethod)}><option>PIX</option><option>Débito</option><option>Cartão de Crédito</option></select></label>}
          <label className="check-label"><input type="checkbox" checked={pending} onChange={e => setPending(e.target.checked)} /> Ainda {expense ? "não paguei" : "não recebi"}</label>
        </div></details>
        <p className="quick-hint">Hoje e {expense ? "pago" : "recebido"} por padrão. Sua última conta e categoria ficam selecionadas nos próximos lançamentos.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-action" type="submit" disabled={saving}>{saving ? "Salvando…" : expense ? "Salvar gasto" : "Salvar receita"}</button>
      </form>}
    </dialog>
  );
}

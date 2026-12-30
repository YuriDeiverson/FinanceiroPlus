import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  CircleAlert,
  CreditCard,
  Eye,
  EyeOff,
  House,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Repeat2,
  ShieldCheck,
  Sun,
  Target,
  Wallet,
  X,
  CalendarCheck2,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../contexts/ThemeContext";
import { DashboardSelector } from "../components/DashboardSelector";
import FinanceDialog, { type DialogSpec } from "./FinanceDialog";
import FinanceOverview from "./FinanceOverview";
import FinanceViews from "./FinanceViews";
import PlanningViews from "./PlanningViews";
import AccountsView from "./AccountsView";
import ReviewView from "./ReviewView";
import PlanningDialog, { type PlanningDialogSpec } from "./PlanningDialog";
import { Empty, Panel } from "./ui";
import { financeApi, FinanceError } from "./api";
import {
  cardSummary,
  chargeRows,
  displayDate,
  methodName,
  money,
  monthOf,
  overview,
  type ExtendedAction as Action,
  type ChargeRow,
  type ExtendedPage as Page,
  type Snapshot,
} from "./model";
import "./workspace.css";
import "./planning.css";
import "./refresh.css";
import "./calm.css";
import "./sidebar.css";
import WelcomeTour from "./WelcomeTour";
import PeriodPicker from "./PeriodPicker";

const nav = [
  { id: "dashboard", label: "Visão geral", icon: House },
  { id: "income", label: "Receitas", icon: ArrowDownLeft },
  { id: "expenses", label: "Despesas", icon: ArrowUpRight },
  { id: "cards", label: "Cartões", icon: CreditCard },
  { id: "budgets", label: "Orçamentos", icon: LayoutGrid },
  { id: "goals", label: "Metas e reservas", icon: Target },
  { id: "subscriptions", label: "Assinaturas", icon: Repeat2 },
  { id: "planning", label: "Planejamento", icon: TrendingUp },
  { id: "review", label: "Revisão e histórico", icon: CalendarCheck2 },
] as const;
function stored(key: string) {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

export default function FinanceWorkspace() {
  const { user, logout, currentDashboard, dashboards, switchDashboard } =
    useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [tourOpen, setTourOpen] = useState(false);
  const tourKey = `finance-tour-v5:${user?.id}:${currentDashboard?.id}`;
  useEffect(() => {
    if (!snapshotReady()) return;
    try {
      if (localStorage.getItem(tourKey) !== "done") setTourOpen(true);
    } catch {
      /* Optional. */
    }
    function snapshotReady() {
      return !!user?.id && !!currentDashboard?.id;
    }
  }, [tourKey, user?.id, currentDashboard?.id]);
  function closeTour() {
    setTourOpen(false);
    try {
      localStorage.setItem(tourKey, "done");
    } catch {
      /* Optional. */
    }
  }
  const [page, setPage] = useState<Page>("dashboard");
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  });
  const [collapsed, setCollapsed] = useState(() =>
    stored("finance-sidebar-collapsed"),
  );
  const [privateValues, setPrivateValues] = useState(() =>
    stored("finance-private"),
  );
  const [menu, setMenu] = useState(false);
  const [reminders, setReminders] = useState(false);
  const [selector, setSelector] = useState(false);

  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [planningDialog, setPlanningDialog] =
    useState<PlanningDialogSpec | null>(null);
  const [profile, setProfile] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const currentId = useRef(currentDashboard?.id);
  currentId.current = currentDashboard?.id;
  const value = (n: number) => (privateValues ? "••••" : money(n));

  const load = useCallback(async () => {
    if (!currentDashboard?.id) {
      setLoading(false);
      return;
    }
    const serial = ++sequence.current;
    setLoading(true);
    setLoadError("");
    try {
      const result = await financeApi.snapshot(currentDashboard.id);
      if (result.version < 3)
        throw new FinanceError(
          "O servidor ainda precisa da atualização de planejamento (migração 002).",
        );
      if (serial === sequence.current) setSnapshot(result);
    } catch (error) {
      if (serial === sequence.current)
        setLoadError(
          error instanceof FinanceError
            ? error.message
            : "Sem conexão com o servidor. Conecte-se e atualize para ver seus dados.",
        );
    } finally {
      if (serial === sequence.current) setLoading(false);
    }
  }, [currentDashboard?.id]);
  useEffect(() => {
    const counter = sequence;
    setSnapshot(null);
    setDialog(null);
    setPlanningDialog(null);
    void load();
    return () => {
      counter.current++;
    };
  }, [load]);
  useEffect(() => {
    try {
      localStorage.setItem("finance-sidebar-collapsed", String(collapsed));
      localStorage.setItem("finance-private", String(privateValues));
    } catch {
      /* Optional. */
    }
  }, [collapsed, privateValues]);
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (
        document.visibilityState === "visible" &&
        !document.querySelector("dialog[open]") &&
        Date.now() - last > 60000
      ) {
        last = Date.now();
        void load();
      }
    };
    const online = () => {
      if (!document.querySelector("dialog[open]")) void load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", online);
    const interval = window.setInterval(refresh, 60000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", online);
      clearInterval(interval);
    };
  }, [load]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        setReminders(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  const data = useMemo(
    () => (snapshot ? overview(snapshot, month) : null),
    [snapshot, month],
  );
  const go = (next: Page) => {
    setPage(next);
    setMenu(false);
    setReminders(false);
    setProfile(false);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  };

  async function command(
    action: Action,
    payload: Record<string, unknown>,
    request: string,
  ) {
    const dashboard = currentDashboard?.id;
    if (!dashboard) throw new Error("Selecione um painel.");
    await financeApi.command(dashboard, action, payload, request);
    if (currentId.current !== dashboard) return;
    setDialog(null);
    setPlanningDialog(null);
    const labels: Record<string, string> = {
      save_goal: "Meta criada e salva.",
      add_entry:
        payload.type === "income"
          ? "Receita registrada."
          : "Despesa registrada.",
      save_budget: "Orçamento salvo.",
      save_card: "Cartão salvo.",
      save_subscription: "Assinatura salva.",
      pay_invoice: "Pagamento de fatura confirmado.",
      save_review: "Progresso salvo.",
      close_month: "Mês fechado. Resumo preservado.",
    };
    setNotice(labels[action] || "Alteração salva.");
    // Refresh failures cannot turn a confirmed payment into a second payment.
    await load();
  }
  async function quickCommand(
    action: Action,
    payload: Record<string, unknown>,
  ) {
    try {
      await command(action, payload, crypto.randomUUID());
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Não foi possível confirmar.",
      );
    }
  }
  function exportCsv() {
    if (!snapshot) return;
    const cell = (input: unknown) => {
      const text = String(input ?? "");
      return `"${(/^[=+\-@]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
    };
    const rows = [
      [
        "Vencimento",
        "Descrição",
        "Categoria",
        "Método",
        "Parcela",
        "Valor",
        "Pago",
        "Pendente",
      ],
      ...chargeRows(snapshot)
        .filter((r) => monthOf(r.due_date) === month)
        .map((r) => [
          r.due_date,
          r.entry.description,
          r.entry.category,
          methodName(r.entry.method),
          `${r.installment}/${r.entry.installments}`,
          r.amount,
          r.paid_amount,
          r.open,
        ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + rows.map((row) => row.map(cell).join(";")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `financeiro-${month}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  function payRow(row: ChargeRow) {
    if (!snapshot) return;
    const card = snapshot.cards.find((c) => c.id === row.entry.card_id);
    if (row.entry.method === "credit" && card) {
      const summary = cardSummary(snapshot, card, monthOf(row.due_date));
      setDialog({
        kind: "invoice",
        card,
        month: monthOf(row.due_date),
        amount: summary.payable,
      });
    } else setDialog({ kind: "charge", charge: row });
  }
  function openDialog(spec: DialogSpec) {
    setPlanningDialog(null);
    setDialog(spec.kind === "budget" ? { ...spec, month } : spec);
  }
  function openPlanning(spec: PlanningDialogSpec) {
    setDialog(null);
    setPlanningDialog(spec);
  }
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      )
        setProfile(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfile(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <div
      className={`f-workspace f-page-${page} ${collapsed ? "is-collapsed" : ""}`}
    >
      <a className="f-skip-link" href="#finance-main">
        Ir para o conteúdo
      </a>
      {menu && (
        <button
          className="f-menu-overlay"
          aria-label="Fechar menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside
        className={`f-sidebar ${menu ? "is-open" : ""}`}
        aria-label="Menu principal"
      >
        <div className="f-brand">
          <span className="f-brand-symbol">
            <Wallet size={23} strokeWidth={1.7} />
          </span>
          <div>
            <strong>
              financeiro<span>plus</span>
            </strong>
            <small>Seu dinheiro. Suas escolhas.</small>
          </div>
          <button
            className="f-collapse-btn f-brand-collapse"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
          <button
            className="f-icon-btn f-mobile-close"
            aria-label="Fechar menu"
            onClick={() => setMenu(false)}
          >
            <X size={20} />
          </button>
        </div>
        <button
          className="f-sidebar-account"
          aria-label="Selecionar dashboard"
          onClick={() => {
            setSelector(true);
            setMenu(false);
          }}
          title={currentDashboard?.name || "Selecionar dashboard"}
        >
          <span>{user?.name?.slice(0, 2).toUpperCase()}</span>
          <div>
            <strong>{user?.name || "Minha conta"}</strong>
            <small>{currentDashboard?.name || "Meu painel"}</small>
            <small>
              {currentDashboard?.is_shared
                ? "Espaço compartilhado"
                : "Espaço pessoal"}
            </small>
          </div>
          <span className="f-account-dot" />
        </button>
        <p className="f-nav-label">SEU ESPAÇO</p>
        <nav>
          {nav.map(({ id, label, icon: Icon }, i) => (
            <button
              key={id}
              data-tour-page={id}
              className={page === id ? "is-active" : ""}
              aria-label={label}
              title={collapsed ? label : undefined}
              aria-current={page === id ? "page" : undefined}
              onClick={() => go(id)}
            >
              <Icon size={19} strokeWidth={1.7} />
              <span>{label}</span>
              {i === 2 && !!data?.overdue.length && (
                <em>{data.overdue.length}</em>
              )}
            </button>
          ))}
        </nav>
        <div className="f-sidebar-bottom">
          <div className="f-sidebar-note">
            <ShieldCheck size={20} />
            <div>
              <strong>Um pouco a cada dia.</strong>
              <p>Registrar agora é entender melhor depois.</p>
            </div>
          </div>
        </div>
      </aside>
      <div className="f-workspace-body">
        <header className="f-topbar">
          <div className="f-topbar-left">
            <button
              className="f-icon-btn f-mobile-menu"
              aria-label="Abrir menu"
              onClick={() => setMenu(true)}
            >
              <Menu size={21} />
            </button>
            <span className="f-breadcrumb">
              Meu espaço <ChevronRight size={13} />
              <strong>{nav.find((n) => n.id === page)?.label}</strong>
            </span>
          </div>
          <div className="f-topbar-actions">
            {dashboards.length > 1 ? (
              <select
                aria-label="Selecionar painel"
                value={currentDashboard?.id}
                onChange={(e) => void switchDashboard(e.target.value)}
              >
                {dashboards.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            ) : (
              <button
                className="f-workspace-name"
                onClick={() => setSelector(true)}
              >
                {currentDashboard?.name || "Meu painel"}
                <ChevronRight size={13} />
              </button>
            )}
            <span className="f-topbar-separator" />
            <button
              className="f-icon-btn"
              aria-label={privateValues ? "Mostrar valores" : "Ocultar valores"}
              onClick={() => setPrivateValues(!privateValues)}
            >
              {privateValues ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
            <button
              className="f-icon-btn"
              aria-label={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
              onClick={toggleTheme}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className="f-reminder-wrapper">
              <button
                className="f-icon-btn"
                aria-label="Lembretes financeiros"
                aria-expanded={reminders}
                onClick={() => setReminders(!reminders)}
              >
                <Bell size={18} />
                {!!data?.overdue.length && <i className="f-notification-dot" />}
              </button>
              {reminders && (
                <div className="f-reminders">
                  <h3>Seus lembretes</h3>
                  {data?.overdue.length ? (
                    <>
                      <p className="f-text-danger">
                        {data.overdue.length} compromisso(s) em atraso
                      </p>
                      {data.overdue.slice(0, 4).map((r) => (
                        <button key={r.id} onClick={() => go("expenses")}>
                          <span>
                            {r.entry.description}
                            <small>Venceu em {displayDate(r.due_date)}</small>
                          </span>
                          <strong>{value(r.open)}</strong>
                        </button>
                      ))}
                    </>
                  ) : (
                    <p>
                      Nenhum pagamento em atraso. Confira os próximos
                      vencimentos no painel.
                    </p>
                  )}
                  <small>
                    Parcelas só são quitadas após confirmação. Não há alertas
                    com o aplicativo fechado.
                  </small>
                </div>
              )}
            </div>
            <div className="f-profile-wrapper" ref={profileRef}>
              <button
                className="f-avatar f-profile-button"
                aria-label="Perfil do usuário"
                aria-expanded={profile}
                onClick={() => setProfile(!profile)}
              >
                {user?.name?.slice(0, 1).toUpperCase() || "U"}
              </button>
              {profile && (
                <section
                  className="f-profile-menu"
                  aria-label="Opções do perfil"
                >
                  <strong>{user?.name || "Minha conta"}</strong>
                  <small>{user?.email}</small>
                  <button
                    onClick={() => {
                      setProfile(false);
                      setSelector(true);
                    }}
                  >
                    <LayoutGrid size={16} />
                    Gerenciar dashboards e convites
                  </button>
                  <button
                    onClick={() => {
                      setProfile(false);
                      setTourOpen(true);
                      go("dashboard");
                    }}
                  >
                    Tutorial de configuração
                  </button>
                  <button onClick={() => go("planning")}>
                    <SettingsProfileIcon />
                    Planejamento e preferências
                  </button>
                  <button onClick={logout}>
                    <LogOut size={16} />
                    Sair da conta
                  </button>
                </section>
              )}
            </div>
          </div>
        </header>
        <main id="finance-main" className="f-main">
          {page === "dashboard" && (
            <div className="f-workspace-toolbar">
              <div className="f-context-title">
                {page !== "dashboard" && page !== "cards" && (
                  <h1>{nav.find((n) => n.id === page)?.label}</h1>
                )}
              </div>
              <div className="f-toolbar-controls">
                <PeriodPicker month={month} onChange={setMonth} />
                <button
                  className="f-icon-btn"
                  aria-label="Atualizar dados"
                  disabled={loading}
                  onClick={() => void load()}
                >
                  <RefreshCw
                    size={16}
                    className={loading ? "f-spinning" : ""}
                  />
                </button>
                <div className="f-quick-actions">
                  <div>
                    <button
                      className="f-received-btn"
                      disabled={!snapshot}
                      onClick={() =>
                        setDialog({ kind: "entry", type: "income" })
                      }
                    >
                      <ArrowDownLeft size={17} />
                      Recebi
                    </button>
                    <button
                      className="f-primary-btn"
                      disabled={!snapshot}
                      onClick={() =>
                        setDialog({ kind: "entry", type: "expense" })
                      }
                    >
                      <Plus size={17} />
                      Nova despesa
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
          {notice && (
            <div className="f-notice" role="status">
              <Check size={17} />
              <span>{notice}</span>
              <button
                className="f-icon-btn"
                aria-label="Dispensar aviso"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loadError && (
            <div className="f-error-state" role="alert">
              <CircleAlert size={24} />
              <div>
                <h2>Não foi possível atualizar os dados</h2>
                <p>{loadError}</p>
                {snapshot && (
                  <p>A visualização abaixo pode estar desatualizada.</p>
                )}
              </div>
              <button className="f-secondary-btn" onClick={() => void load()}>
                Tentar novamente
              </button>
            </div>
          )}
          {!currentDashboard && !loading && (
            <Panel title="Seu espaço financeiro">
              <Empty
                title="Crie seu painel pessoal"
                text="Seu planejamento fica organizado em um painel."
                action={
                  <button
                    className="f-primary-btn"
                    onClick={() => setSelector(true)}
                  >
                    Configurar painel
                  </button>
                }
              />
            </Panel>
          )}
          {loading && !snapshot && (
            <div className="f-loading" role="status">
              <RefreshCw className="f-spinning" />
              <span>Organizando suas finanças…</span>
            </div>
          )}
          {snapshot && data && (
            <>
              {page === "dashboard" ? (
                <FinanceOverview
                  snapshot={snapshot}
                  month={month}
                  format={value}
                  onNavigate={go}
                  onDialog={openDialog}
                  onPay={payRow}
                />
              ) : page === "planning" ? (
                <PlanningViews
                  snapshot={snapshot}
                  month={month}
                  format={value}
                  onDialog={openPlanning}
                  onEntry={openDialog}
                />
              ) : page === "accounts" ? (
                <AccountsView
                  snapshot={snapshot}
                  format={value}
                  onDialog={openPlanning}
                />
              ) : page === "review" ? (
                <ReviewView
                  snapshot={snapshot}
                  month={month}
                  format={value}
                  onDialog={openPlanning}
                  onNavigate={go}
                  onCommand={command}
                />
              ) : (
                <FinanceViews
                  key={page}
                  page={page}
                  snapshot={snapshot}
                  month={month}
                  format={value}
                  onDialog={openDialog}
                  onPlanning={openPlanning}
                  onPay={payRow}
                  onCommand={(action, payload) =>
                    void quickCommand(action, payload)
                  }
                  onExport={exportCsv}
                />
              )}
            </>
          )}
          <footer className="f-page-footer">
            <span>
              Financeiro Plus <i /> Clareza para suas escolhas.
            </span>
            <span>
              <ShieldCheck size={13} />
              Você registra. Você mantém o controle.
            </span>
          </footer>
        </main>
      </div>
      <nav className="f-bottom-nav" aria-label="Navegação rápida">
        <button
          aria-current={page === "dashboard" ? "page" : undefined}
          onClick={() => go("dashboard")}
        >
          <House size={20} />
          <span>Início</span>
        </button>
        <button
          aria-current={page === "expenses" ? "page" : undefined}
          onClick={() => go("expenses")}
        >
          <ArrowUpRight size={20} />
          <span>Despesas</span>
        </button>
        {page === "dashboard" && (
          <button
            className="f-bottom-add"
            aria-label="Registrar despesa"
            disabled={!snapshot}
            onClick={() => setDialog({ kind: "entry", type: "expense" })}
          >
            <Plus size={24} />
            <span>Registrar</span>
          </button>
        )}
        <button
          aria-current={page === "cards" ? "page" : undefined}
          onClick={() => go("cards")}
        >
          <CreditCard size={20} />
          <span>Cartões</span>
        </button>
        <button onClick={() => setMenu(true)}>
          <MoreHorizontal size={20} />
          <span>Mais</span>
        </button>
      </nav>
      {dialog && snapshot && (
        <FinanceDialog
          key={`${currentDashboard?.id}:${JSON.stringify(dialog)}`}
          spec={dialog}
          snapshot={snapshot}
          preferenceKey={`finance-quick:${user?.id}:${currentDashboard?.id}:${dialog.kind === "entry" ? dialog.type : dialog.kind}`}
          onClose={() => setDialog(null)}
          onSubmit={command}
        />
      )}
      {tourOpen && snapshot && (
        <WelcomeTour
          onClose={closeTour}
          onNavigate={go}
          onMenuChange={setMenu}
        />
      )}
      {selector && <DashboardSelector onClose={() => setSelector(false)} />}
      {planningDialog && snapshot && (
        <PlanningDialog
          key={`${currentDashboard?.id}:${JSON.stringify(planningDialog)}`}
          spec={planningDialog}
          snapshot={snapshot}
          onClose={() => setPlanningDialog(null)}
          onSubmit={command}
        />
      )}
    </div>
  );
}
function SettingsProfileIcon() {
  return <TrendingUp size={16} />;
}

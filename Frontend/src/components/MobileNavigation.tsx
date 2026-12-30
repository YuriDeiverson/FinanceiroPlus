import { House, ArrowDownLeft, ArrowUpRight, Menu, Plus } from "lucide-react";

interface Props { activePage: string; onNavigate: (page: string) => void; onAdd: () => void; onMenu: () => void }

export default function MobileNavigation({ activePage, onNavigate, onAdd, onMenu }: Props) {
  return <nav className="mobile-navigation" aria-label="Navegação principal">
    {[{ page: "dashboard", label: "Início", Icon: House }, { page: "income", label: "Receitas", Icon: ArrowDownLeft }].map(({ page, label, Icon }) => <button key={page} aria-current={activePage === page ? "page" : undefined} onClick={() => onNavigate(page)}><Icon size={21} /><span>{label}</span></button>)}
    <button className="mobile-add" onClick={onAdd} aria-label="Registrar gasto"><Plus size={26} /><span>Registrar</span></button>
    <button aria-current={activePage === "expenses" ? "page" : undefined} onClick={() => onNavigate("expenses")}><ArrowUpRight size={21} /><span>Gastos</span></button>
    <button onClick={onMenu}><Menu size={21} /><span>Mais</span></button>
  </nav>;
}

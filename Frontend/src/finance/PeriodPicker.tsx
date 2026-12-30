import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { addMonth, monthOf } from './model';
import { monthRange, rangeLabel, type DateRange } from './period';
import './calendar.css';
const Calendar = lazy(() => import('react-calendar'));
const asDate = (value: string) => new Date(value + 'T12:00:00');
const iso = (date: Date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
export default function PeriodPicker({ range, onChange }: {
    range: DateRange;
    onChange: (range: DateRange) => void;
}) {
    const [open, setOpen] = useState(false), [draft, setDraft] = useState(range), [partial, setPartial] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => { const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node))
        setOpen(false); }; const escape = (event: KeyboardEvent) => { if (event.key === 'Escape')
        setOpen(false); }; document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape); return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); }; }, []);
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(draft.start) && /^\d{4}-\d{2}-\d{2}$/.test(draft.end) && draft.start <= draft.end && !partial;
    function apply(next: DateRange) { onChange(next); setOpen(false); }
    function preset(offset: number) { const now = new Date(); apply(monthRange(addMonth(iso(now).slice(0, 7), offset))); }
    return <div className="f-period" ref={ref}><button aria-label="Mês anterior" onClick={() => apply(monthRange(addMonth(monthOf(range.start), -1)))}><ChevronLeft size={16}/></button><button className="f-period-trigger" aria-label="Período de referência" aria-haspopup="dialog" aria-expanded={open} title={range.start + ' a ' + range.end} onClick={() => { setDraft(range); setPartial(false); setOpen(!open); }}><CalendarDays size={16}/>{rangeLabel(range)}</button><button aria-label="Próximo mês" onClick={() => apply(monthRange(addMonth(monthOf(range.end), 1)))}><ChevronRight size={16}/></button>{open && <div className="f-period-popover" role="dialog" aria-label="Escolher período"><div className="f-calendar-heading"><span>PERÍODO DO PAINEL</span><strong>De quando até quando?</strong><p>Gráficos e lançamentos seguem o intervalo escolhido.</p></div><div className="f-period-presets"><button onClick={() => preset(0)}>Este mês</button><button onClick={() => preset(-1)}>Mês passado</button></div><div className="f-range-inputs"><label>Data inicial<input type="date" value={draft.start} onChange={e => { setDraft({ ...draft, start: e.target.value }); setPartial(false); }}/></label><label>Data final<input type="date" value={draft.end} min={draft.start} onChange={e => { setDraft({ ...draft, end: e.target.value }); setPartial(false); }}/></label></div><Suspense fallback={<p role="status">Abrindo calendário…</p>}><Calendar locale="pt-BR" selectRange allowPartialRange value={partial ? [asDate(draft.start), null] : [asDate(draft.start), asDate(draft.end)]} maxDetail="month" minDetail="decade" prev2Label={null} next2Label={null} prevLabel={<ChevronLeft size={17}/>} nextLabel={<ChevronRight size={17}/>} onChange={value => { if (Array.isArray(value) && value[0]) {
        setDraft({ start: iso(value[0]), end: value[1] ? iso(value[1]) : iso(value[0]) });
        setPartial(!value[1]);
    } }}/></Suspense>{!valid && <p className="f-field-note">{partial ? 'Agora escolha a data final.' : 'Informe a data final igual ou posterior à inicial.'}</p>}<button className="f-primary-btn f-range-apply" disabled={!valid} onClick={() => apply(draft)}><Check size={16}/>Aplicar período</button></div>}</div>;
}

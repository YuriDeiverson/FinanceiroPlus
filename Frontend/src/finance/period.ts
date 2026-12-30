import { addMonth, dayInMonth, displayDate, monthName, monthOf, sumMoney, type Snapshot } from './model';
export interface DateRange {
    start: string;
    end: string;
}
export const monthRange = (month: string): DateRange => ({ start: month + '-01', end: dayInMonth(month, 31) });
export const inRange = (date: string, range: DateRange) => date.slice(0, 10) >= range.start && date.slice(0, 10) <= range.end;
export function rangeLabel(range: DateRange) { const full = monthRange(monthOf(range.end)); return range.start === full.start && range.end === full.end ? monthName(monthOf(range.end)) : `${displayDate(range.start)} — ${displayDate(range.end)}`; }
export function rangeFlow(s: Snapshot, range: DateRange) {
    const days = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86400000) + 1, buckets: {
        start: string;
        end: string;
        name: string;
    }[] = [];
    if (days <= 62) {
        for (let date = range.start; date <= range.end;) {
            const next = new Date(date + 'T12:00:00Z');
            next.setUTCDate(next.getUTCDate() + 1);
            buckets.push({ start: date, end: date, name: displayDate(date) });
            date = next.toISOString().slice(0, 10);
        }
    }
    else
        for (let month = monthOf(range.start); month <= monthOf(range.end); month = addMonth(month, 1)) {
            const r = monthRange(month);
            buckets.push({ start: r.start < range.start ? range.start : r.start, end: r.end > range.end ? range.end : r.end, name: monthName(month) });
        }
    return buckets.map(b => ({ name: b.name, Receitas: s.movements ? sumMoney(s.movements.filter(m => ['income', 'income_cancellation'].includes(m.kind) && inRange(m.date, b)), m => m.amount) : sumMoney(s.entries.filter(e => e.type === 'income' && e.received && !e.cancelled && inRange(e.received_on || e.date, b)), e => e.amount), Saídas: s.movements ? -sumMoney(s.movements.filter(m => ['expense', 'invoice', 'refund', 'payment_reversal'].includes(m.kind) && inRange(m.date, b)), m => m.amount) : sumMoney(s.payments.filter(p => p.kind !== 'card_credit' && inRange(p.paid_on, b)), p => p.amount) }));
}

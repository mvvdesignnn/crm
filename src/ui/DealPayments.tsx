import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { appApi } from '../platform';
import { displayDate, localDate, money, parseMoney, paymentTotal, remainingPayment } from '../shared/domain';
import { uiText } from '../shared/typography';
import type { Deal } from '../shared/types';
import { useHub } from './hub';

type PaymentDraft = { id?: string; amount: string; date: string };

export function DealPayments({ deal, readOnly }: { deal: Deal; readOnly: boolean }) {
  const { execute } = useHub();
  const [draft, setDraft] = useState<PaymentDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const balance = remainingPayment(deal.amount, deal.advance, paymentTotal(deal.payments));
  const rows = [...deal.payments].sort((a, b) => b.date.localeCompare(a.date));

  function openDraft(next: PaymentDraft) {
    setError('');
    setDraft(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy || readOnly) return;
    let amount: number;
    try {
      amount = parseMoney(draft.amount) ?? 0;
      if (amount <= 0) throw new Error('Введи сумму доплаты больше нуля');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Проверь сумму доплаты');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (await execute(appApi.saveDealPayment(deal.id, { id: draft.id, amount, date: draft.date }), 'Доплата сохранена'))
        setDraft(null);
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!window.confirm('Удалить доплату? Остаток оплаты будет пересчитан')) return;
    setBusy(true);
    try {
      if (await execute(appApi.deleteDealPayment(deal.id, id), 'Доплата удалена') && draft?.id === id) setDraft(null);
    } finally { setBusy(false); }
  }

  return <section className="panel deal-payments" aria-labelledby="deal-payments-title">
    <div className="section-heading">
      <h2 id="deal-payments-title">Доплаты</h2>
      {!readOnly && <button className="text-button" disabled={busy || draft !== null || !balance}
        onClick={() => openDraft({ amount: '', date: localDate() })}>
        <Plus size={16} /> Добавить доплату
      </button>}
    </div>
    {rows.length ? <ul className="payment-list">
      {rows.map((payment) => <li key={payment.id}>
        <strong>{money(payment.amount)}</strong>
        <time dateTime={payment.date}>{displayDate(payment.date)}</time>
        {!readOnly && <div className="payment-actions">
          <button type="button" className="icon-button" disabled={busy} title="Редактировать доплату" aria-label="Редактировать доплату"
            onClick={() => openDraft({ id: payment.id, amount: String(payment.amount / 100).replace('.', ','), date: payment.date })}>
            <Pencil size={15} />
          </button>
          <button type="button" className="icon-button" disabled={busy} title="Удалить доплату" aria-label="Удалить доплату"
            onClick={() => void remove(payment.id)}><Trash2 size={15} /></button>
        </div>}
      </li>)}
    </ul> : !draft && <p className="payment-hint">{uiText(readOnly ? 'Доплат пока нет' : balance === null
      ? 'Укажи бюджет сделки, чтобы записать доплату' : balance === 0 ? 'Бюджет полностью оплачен' : 'Доплат пока нет')}</p>}
    {draft && !readOnly && <form className="payment-form" aria-label={draft.id ? 'Редактировать доплату' : 'Новая доплата'} onSubmit={submit}>
      <label className="field">
        <span>Сумма доплаты, ₽</span>
        <input autoFocus required inputMode="decimal" value={draft.amount} disabled={busy}
          onChange={(event) => setDraft({ ...draft, amount: event.target.value })} />
      </label>
      <label className="field">
        <span>Дата оплаты</span>
        <input type="date" required min="0001-01-01" max="9999-12-31" value={draft.date} disabled={busy}
          onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
      </label>
      {error && <p role="alert" className="payment-error">{uiText(error)}</p>}
      <div className="payment-actions">
        <button type="button" className="secondary" disabled={busy} onClick={() => setDraft(null)}>Отмена</button>
        <button type="submit" className="primary" disabled={busy}>Сохранить доплату</button>
      </div>
    </form>}
  </section>;
}

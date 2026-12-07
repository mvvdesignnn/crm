import { SelectControl } from '../components/ui/select';
import type { DealResult, Stage } from '../shared/types';
import { money, parseMoney, remainingPayment } from '../shared/domain';
import { Field } from './fields';
import { StageLabel } from './StageLabel';
import { uiText } from '../shared/typography';
export type WorkValues = {
  stageId: string;
  startDate: string;
  dueDate: string;
  finishedDate: string;
  amount: string;
  advance: string;
};
export function WorkFields({
  values,
  stages,
  change,
  disabled = false,
  outcomeWithoutStage,
  supplements = 0,
}: {
  values: WorkValues;
  stages: Stage[];
  change: (key: keyof WorkValues, value: string) => void;
  disabled?: boolean;
  outcomeWithoutStage?: DealResult | null;
  supplements?: number;
}) {
  const field = (key: keyof WorkValues) => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => change(key, event.target.value),
  });
  const completed = (values.stageId ? stages.find((stage) => stage.id === values.stageId)?.kind : outcomeWithoutStage) === 'won';
  let balance: number | null = null;
  try {
    balance = remainingPayment(parseMoney(values.amount), parseMoney(values.advance), supplements);
  } catch {
    /* Validate the full amount on save. */
  }
  return (
    <fieldset className="work-fields" disabled={disabled}>
      <Field label="Статус работы">
        <SelectControl {...field('stageId')}>
          <option value=""><StageLabel stage={null} /></option>
          {stages.map((stage) => (
            <option key={stage.id} value={stage.id}>
              <StageLabel stage={stage} />
            </option>
          ))}
        </SelectControl>
      </Field>
      <div className="form-grid">
        <Field label="Старт">
          <input type="date" {...field('startDate')} />
        </Field>
        <Field label="Дедлайн">
          <input type="date" {...field('dueDate')} />
        </Field>
      </div>
      <Field label="Завершение">
        <input type="date" disabled={!completed} {...field('finishedDate')} />
      </Field>
      <p className="form-hint work-date-hint">
        {uiText(
          'Фактическая дата. При завершении работы подставляется сегодняшний день; дату можно изменить',
        )}
      </p>
      <div className="form-grid">
        <Field label="Бюджет, ₽">
          <input inputMode="decimal" placeholder={uiText("Не указан")} {...field('amount')} />
        </Field>
        <Field label="Аванс, ₽">
          <input inputMode="decimal" placeholder={uiText("Не указан")} {...field('advance')} />
        </Field>
      </div>
      <Field label="Остаток оплаты">
        <input
          readOnly
          value={balance === null ? '' : balance < 0 ? 'Оплата больше бюджета' : money(balance)}
          placeholder="Укажи бюджет"
        />
      </Field>
      <p className="form-hint work-date-hint">{uiText('Бюджет за вычетом аванса и доплат')}</p>
    </fieldset>
  );
}

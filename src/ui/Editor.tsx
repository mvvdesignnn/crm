import { SelectControl } from '../components/ui/select';
import { appApi } from '../platform';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { StagePalette } from './StageLabel';
import { ClientSocialEditor } from './ClientSocials';
import { AvatarEditor } from './ClientAvatar';
import { defaultStageColor, stageColorLabel, stageKindLabels, stagePalette, type StageColor } from '../shared/stages';
import type { SocialLink } from '../shared/social';
import { X, Plus, Trash2 } from 'lucide-react';
import { useHub, formRecord, type Editor as EditorType } from './hub';
import { localDate, parseMoney, paymentTotal } from '../shared/domain';
import { uiText } from '../shared/typography';
import type { Result, Stage } from '../shared/types';
import { Field } from './fields';
import { WorkFields, type WorkValues } from './WorkFields';
import { Tag } from './Tag';
export function Editor({ target }: { target: NonNullable<EditorType> }) {
  const { data, edit, execute } = useHub();
  const record = formRecord(data, target) as Record<string, unknown> | undefined;
  const stage = data.stages.find((s) => s.id === target.id);
  const primaryWork =
    target.kind === 'client' ? data.deals.find((d) => d.id === record?.primaryDealId) : undefined;
  const workRecord = target.kind === 'client' ? primaryWork : record;
  const defaultStageId = data.stages.find((item) => item.kind === 'active')?.id ?? '';
  const amountText = (value: unknown) =>
    value === null || value === undefined ? '' : String(Number(value) / 100).replace('.', ',');
  const initial = {
    name: String(record?.name ?? stage?.name ?? ''),
    stageColor: (stage?.color ?? null) as StageColor | null,
    stageKind: stage?.kind ?? 'active',
    type: String(record?.type ?? 'person'),
    contact: String(record?.contact ?? ''),
    phone: String(record?.phone ?? ''),
    email: String(record?.email ?? ''),
    socials: (record?.socials as SocialLink[] | undefined) ?? [],
    avatar: (record?.avatar as string | null | undefined) ?? null,
    tags: (record?.tags as string[] | undefined)?.join(', ') ?? '',
    tagColors: JSON.stringify(record?.tagColors ?? {}),
    niche: String(record?.niche ?? ''),
    workDealId: String(record?.primaryDealId ?? (target.id ? 'none' : 'new')),
    title: String(record?.title ?? ''),
    amount: amountText(workRecord?.amount),
    advance: amountText(workRecord?.advance),
    startDate: String(workRecord?.startDate ?? ''),
    finishedDate: String(workRecord?.finishedDate ?? ''),
    clientId: String(
      record?.clientId ??
        target.clientId ??
        (target.dealId ? data.deals.find((d) => d.id === target.dealId)?.clientId : '') ??
        '',
    ),
    stageId: workRecord ? String(workRecord.stageId ?? '') : target.stageId === undefined ? defaultStageId : target.stageId ?? '',
    dueDate: String(workRecord?.dueDate ?? (!target.id && target.kind === 'task' ? target.dueDate ?? '' : '')),
    description: String(record?.description ?? ''),
    completed: record?.completed ? 'yes' : '',
    dealId: String(record?.dealId ?? target.dealId ?? ''),
    body: String(record?.body ?? ''),
  };
  const [baseline] = useState(() => JSON.stringify(initial));
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const [origin] = useState(() => document.activeElement as HTMLElement | null);
  const dialog = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(values) !== baseline;
  const close = () => {
    if (!busy && !avatarBusy && (!dirty || window.confirm('Закрыть форму без сохранения изменений?'))) setOpen(false);
  };
  function initialFocus() {
    const firstField = dialog.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'form input:not([hidden]):not([type="hidden"]):not([type="file"]):not([aria-hidden="true"]), form textarea',
    );
    if (firstField instanceof HTMLInputElement && firstField.type === 'text' && firstField.value) {
      firstField.setSelectionRange(0, firstField.value.length);
      firstField.scrollLeft = 0;
    }
    if (firstField instanceof HTMLTextAreaElement) {
      firstField.setSelectionRange(0, 0);
      firstField.scrollTop = 0;
    }
    return firstField ?? true;
  }
  useEffect(() => {
    if (!dirty) return;
    const before = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, [dirty]);
  useEffect(() => {
    if (error) dialog.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  const field = <K extends keyof typeof values,>(key: K) => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [key]: event.target.value })),
  });
  const id = target.id;
  const colorMap = Object.assign(Object.create(null), JSON.parse(values.tagColors)) as Record<string, StageColor>;
  const tags = [
    ...new Set(
      values.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
  function chooseTagColor(tag: string, value: string) {
    const color = stagePalette.find((entry) => entry === value);
    setValues((previous) => {
      const colors = Object.assign(Object.create(null), JSON.parse(previous.tagColors)) as Record<string, StageColor>;
      if (color) colors[tag] = color;
      else delete colors[tag];
      return { ...previous, tagColors: JSON.stringify(colors) };
    });
  }
  const selectedWork = data.deals.find((d) => d.id === values.workDealId);
  const savedWork = target.kind === 'client' ? selectedWork : data.deals.find((deal) => target.kind === 'deal' && deal.id === target.id);
  const archivedClient = target.kind === 'client' && !!record?.archived;
  const workDisabled = archivedClient || !!selectedWork?.archived || values.workDealId === 'none';
  const changeWork = (key: keyof WorkValues, value: string) =>
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(key === 'stageId'
        ? {
            finishedDate:
              (value ? data.stages.find((s) => s.id === value)?.kind : savedWork?.outcome) === 'won'
                ? v.finishedDate || savedWork?.finishedDate || localDate() : '',
          }
        : {}),
    }));
  const chooseWork = (workDealId: string) => {
    const deal = data.deals.find((d) => d.id === workDealId);
    setValues((v) => ({
      ...v,
      workDealId,
      stageId: deal ? deal.stageId ?? '' : defaultStageId,
      startDate: deal?.startDate ?? '',
      dueDate: deal?.dueDate ?? '',
      finishedDate: deal?.finishedDate ?? '',
      amount: amountText(deal?.amount),
      advance: amountText(deal?.advance),
    }));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || avatarBusy) return;
    setBusy(true);
    setError('');
    try {
      let result: Result<string>;
      if (target.kind === 'client')
        result = await appApi.saveClient({
          id,
          name: values.name,
          type: values.type as 'person' | 'company',
          contact: values.contact,
          phone: values.phone,
          email: values.email,
          socials: values.socials,
          avatar: values.avatar,
          niche: values.niche,
          tagColors: Object.fromEntries(Object.entries(colorMap).filter(([tag]) => tags.includes(tag))),
          work:
            archivedClient || selectedWork?.archived
              ? undefined
              : values.workDealId === 'none'
                ? null
                : {
                    dealId: values.workDealId === 'new' ? null : values.workDealId,
                    stageId: values.stageId || null,
                    startDate: values.startDate || null,
                    dueDate: values.dueDate || null,
                    finishedDate: values.finishedDate || null,
                    budget: parseMoney(values.amount),
                    advance: parseMoney(values.advance),
                  },
          tags: values.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        });
      else if (target.kind === 'deal')
        result = await appApi.saveDeal({
          id,
          clientId: values.clientId,
          title: values.title,
          amount: parseMoney(values.amount),
          stageId: values.stageId || null,
          dueDate: values.dueDate || null,
          startDate: values.startDate || null,
          finishedDate: values.finishedDate || null,
          advance: parseMoney(values.advance),
        });
      else if (target.kind === 'task')
        result = await appApi.saveTask({
          id,
          title: values.title,
          description: values.description,
          dueDate: values.dueDate || null,
          completed: values.completed === 'yes',
          clientId: values.clientId || null,
          dealId: values.dealId || null,
        });
      else if (target.kind === 'note')
        result = await appApi.saveNote({
          id,
          body: values.body,
          clientId: values.clientId || null,
          dealId: values.dealId || null,
        });
      else result = await appApi.saveStage({ id, name: values.name, color: values.stageColor, kind: id ? undefined : values.stageKind });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (await execute(Promise.resolve(result), 'Изменения сохранены')) setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить изменения');
    } finally {
      setBusy(false);
    }
  };
  const labels = {
    client: ['Новый клиент', 'Редактировать клиента'],
    deal: ['Новая сделка', 'Редактировать сделку'],
    task: ['Новая задача', 'Редактировать задачу'],
    note: ['Новая заметка', 'Редактировать заметку'],
    stage: ['Новый этап', 'Редактировать этап'],
  };
  const clients = data.clients.filter((c) => !c.archived || c.id === values.clientId);
  const deals = data.deals.filter(
    (d) => (!d.archived || d.id === values.dealId) && (!values.clientId || d.clientId === values.clientId),
  );
  const selectClient = (value: string) =>
    setValues((v) => ({
      ...v,
      clientId: value,
      dealId: data.deals.find((d) => d.id === v.dealId)?.clientId === value || !value ? v.dealId : '',
    }));
  return (
    <Dialog.Root open={open} disablePointerDismissal onOpenChange={(next) => { if (!next) close(); }}
      onOpenChangeComplete={(next) => { if (!next) edit(null); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="editor-backdrop" />
        <Dialog.Popup ref={dialog} className="editor-dialog" initialFocus={initialFocus} finalFocus={() => origin}>
      <div className="dialog-heading">
        <div>
          <Dialog.Title>{labels[target.kind][id ? 1 : 0]}</Dialog.Title>
        </div>
        <Dialog.Close
          type="button"
          className="icon-button"
          aria-label="Закрыть форму"
          disabled={busy}
        >
          <X size={20} />
        </Dialog.Close>
      </div>
      <form onSubmit={submit}>
        <div className="dialog-body" data-lenis-prevent>
          <fieldset disabled={busy}>
            {target.kind === 'client' && (
              <>
                <AvatarEditor name={values.name} avatar={values.avatar} setBusy={setAvatarBusy}
                  change={(avatar) => setValues((v) => ({ ...v, avatar }))} />
                <Field label={uiText("Имя или название")}>
                  <input required maxLength={240} {...field('name')} />
                </Field>
                <Field label="Тип клиента">
                  <SelectControl {...field('type')}>
                    <option value="person">Частное лицо</option>
                    <option value="company">Компания</option>
                  </SelectControl>
                </Field>
                {values.type === 'company' && (
                  <Field label="Контактное лицо">
                    <input maxLength={240} {...field('contact')} />
                  </Field>
                )}
                <div className="form-grid">
                  <Field label="Телефон">
                    <input type="tel" maxLength={100} {...field('phone')} />
                  </Field>
                  <Field label="Электронная почта">
                    <input type="email" {...field('email')} />
                  </Field>
                </div>
                <ClientSocialEditor links={values.socials} change={(socials) => setValues((v) => ({ ...v, socials }))} />
                <Field label={uiText("Теги через запятую")}>
                  <input placeholder="Постоянный, дизайн, рекомендации" {...field('tags')} />
                </Field>
                {tags.length > 0 && (
                  <div className="tag-color-editor">
                    <h3>Цвета тегов</h3>
                    {tags.map((tag) => (
                      <div className="tag-color-row" key={tag}>
                        <Tag name={tag} color={colorMap[tag]} />
                        <SelectControl aria-label={uiText(`Цвет тега «${tag}»`)} value={colorMap[tag] ?? ''}
                          onChange={(event) => chooseTagColor(tag, event.target.value)}>
                          {stagePalette.map((color) => (
                            <option key={color ?? 'neutral'} value={color ?? ''}>
                              <span className="tag-color-option" data-stage-color={color ?? 'neutral'}>
                                <span className="stage-swatch" aria-hidden="true" /> {stageColorLabel(color)}
                              </span>
                            </option>
                          ))}
                        </SelectControl>
                      </div>
                    ))}
                  </div>
                )}
                <div className="form-section-heading">
                  <h3>{uiText("Работа и оплата")}</h3>
                  <p>{uiText('Одна основная сделка: статус, даты и суммы общие с доской сделок')}</p>
                </div>
                <Field label="Ниша">
                  <input
                    maxLength={240}
                    placeholder={uiText("Например, недвижимость или образование")}
                    {...field('niche')}
                  />
                </Field>
                {target.id && (
                  <Field label="Основная сделка">
                    <SelectControl
                      disabled={archivedClient}
                      value={values.workDealId}
                      onChange={(event) => chooseWork(event.target.value)}
                    >
                      <option value="none">{uiText("Не выбрана")}</option>
                      <option value="new">Создать новую рабочую карточку</option>
                      {data.deals
                        .filter(
                          (d) => d.clientId === target.id && (!d.archived || d.id === record?.primaryDealId),
                        )
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.archived ? 'Архив · ' : ''}
                            {d.title}
                          </option>
                        ))}
                    </SelectControl>
                  </Field>
                )}
                <p className="form-hint">
                  {uiText(
                    archivedClient || selectedWork?.archived
                      ? 'Сначала восстанови клиента и основную сделку из архива'
                      : values.workDealId === 'none'
                        ? 'Выбери существующую сделку или создай рабочую карточку'
                        : values.workDealId === 'new'
                          ? 'При сохранении появится одна карточка сделки'
                          : 'Изменения будут сохранены в выбранной сделке. Новая карточка не создаётся',
                  )}
                </p>
                <WorkFields
                  values={values}
                  stages={data.stages}
                  change={changeWork}
                  disabled={workDisabled}
                  outcomeWithoutStage={savedWork?.outcome}
                  supplements={savedWork ? paymentTotal(savedWork.payments) : 0}
                />
              </>
            )}
            {target.kind === 'deal' && (
              <>
                <Field label="Название сделки">
                  <input required maxLength={240} {...field('title')} />
                </Field>
                <Field label="Клиент">
                  <SelectControl
                    required
                    disabled={
                      !!target.id && data.clients.some((client) => client.primaryDealId === target.id)
                    }
                    {...field('clientId')}
                  >
                    <option value="">Выбери клиента</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </SelectControl>
                </Field>
                {!clients.length && (
                  <div className="form-hint">
                    {uiText("Для сделки нужен клиент")}{' '}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        if (
                          !dirty ||
                          confirm('Перейти к созданию клиента? Изменения сделки не будут сохранены')
                        )
                          edit({ kind: 'client' });
                      }}
                    >
                      <Plus size={13} />
                      Создать клиента
                    </button>
                  </div>
                )}
                {target.id && data.clients.some((client) => client.primaryDealId === target.id) && (
                  <p className="form-hint">
                    {uiText("Основная сделка клиента. Даты и оплата также доступны в карточке клиента")}
                  </p>
                )}
                <WorkFields values={values} stages={data.stages} change={changeWork} outcomeWithoutStage={savedWork?.outcome}
                  supplements={savedWork ? paymentTotal(savedWork.payments) : 0} />
              </>
            )}
            {target.kind === 'task' && (
              <>
                <Field label="Название задачи">
                  <input required maxLength={240} {...field('title')} />
                </Field>
                <Field label="Описание">
                  <textarea rows={4} maxLength={10000} {...field('description')} />
                </Field>
                <Field label="Срок">
                  <input type="date" {...field('dueDate')} />
                </Field>
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={values.completed === 'yes'}
                    onChange={(e) => setValues((v) => ({ ...v, completed: e.target.checked ? 'yes' : '' }))}
                  />
                  Задача выполнена
                </label>
              </>
            )}
            {target.kind === 'note' && (
              <Field label="Текст заметки">
                <textarea
                  required
                  rows={8}
                  maxLength={50000}
                  placeholder="Что важно сохранить?"
                  {...field('body')}
                />
              </Field>
            )}
            {(target.kind === 'task' || target.kind === 'note') && (
              <div className="form-grid">
                <Field label="Клиент">
                  <SelectControl value={values.clientId} onChange={(e) => selectClient(e.target.value)}>
                    <option value="">{uiText("Без клиента")}</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </SelectControl>
                </Field>
                <Field label="Сделка">
                  <SelectControl
                    value={values.dealId}
                    onChange={(e) => {
                      const dealId = e.target.value;
                      setValues((v) => ({
                        ...v,
                        dealId,
                        clientId: dealId
                          ? (data.deals.find((d) => d.id === dealId)?.clientId ?? '')
                          : v.clientId,
                      }));
                    }}
                  >
                    <option value="">{uiText("Без сделки")}</option>
                    {deals.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </SelectControl>
                </Field>
              </div>
            )}
            {target.kind === 'note' && (
              <p className="form-hint">{uiText("Выбери клиента или сделку, чтобы сохранить контекст")}</p>
            )}
            {target.kind === 'stage' && (
              <>
                <Field label="Название этапа">
                  <input required maxLength={240} {...field('name')} />
                </Field>
                {!id && <Field label="Тип этапа">
                  <SelectControl value={values.stageKind} onChange={(event) => {
                    const kind = event.target.value as Stage['kind'];
                    setValues((v) => ({ ...v, stageKind: kind,
                      stageColor: v.stageColor === defaultStageColor(v.stageKind) ? defaultStageColor(kind) : v.stageColor }));
                  }}>
                    <option value="active">Рабочий</option>
                    <option value="won">{stageKindLabels.won}</option>
                    <option value="lost">{stageKindLabels.lost}</option>
                  </SelectControl>
                </Field>}
                <StagePalette value={values.stageColor} onChange={(color) => setValues((v) => ({ ...v, stageColor: color }))} />
                <p className="form-hint">{uiText('Цвет применится к метке этого этапа во всех сделках')}</p>
              </>
            )}
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {uiText(error)}
            </p>
          )}
        </div>
        <div className="dialog-actions">
          <div className="dialog-minor">
            {id && (target.kind === 'task' || target.kind === 'note') && (
              <button type="button" className="text-button delete-record" disabled={busy} onClick={async () => {
                if (!window.confirm(target.kind === 'task' ? 'Удалить задачу?' : 'Удалить заметку?')) return;
                setBusy(true);
                const result = await (target.kind === 'task' ? appApi.deleteTask(id) : appApi.deleteNote(id));
                if (!result.ok) setError(result.error);
                else if (await execute(Promise.resolve(result), target.kind === 'task' ? 'Задача удалена' : 'Заметка удалена')) setOpen(false);
                setBusy(false);
              }}><Trash2 size={16} /> Удалить</button>
            )}
          </div>
          <button type="button" className="secondary" disabled={busy} onClick={close}>
            Отмена
          </button>
          <button type="submit" className="primary" disabled={busy || avatarBusy}>
            {busy ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

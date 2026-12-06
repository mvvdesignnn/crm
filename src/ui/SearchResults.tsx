import { ArrowUpRight, BriefcaseBusiness, CheckSquare, FileText, Users } from 'lucide-react';
import { includes, useHub, relatedClientId } from './hub';
import { isVisibleTask } from '../shared/domain';
import { uiText } from '../shared/typography';
import { Empty, PageTitle } from './primitives';
export function SearchResults() {
  const { data, search, select, edit } = useHub();
  const clients = data.clients.filter(
    (c) =>
      !c.archived &&
      includes([c.name, c.niche, c.contact, c.phone, c.email, ...c.tags, ...c.socials.map((link) => link.value)].join(' '), search),
  );
  const deals = data.deals.filter(
    (d) =>
      !d.archived && !data.clients.find((c) => c.id === d.clientId)?.archived && includes(d.title, search),
  );
  const tasks = data.tasks.filter(
    (t) => isVisibleTask(t, data) && includes(`${t.title} ${t.description}`, search),
  );
  const notes = data.notes.filter(
    (n) =>
      !data.clients.find((c) => c.id === relatedClientId(data, n))?.archived &&
      !data.deals.find((d) => d.id === n.dealId)?.archived &&
      includes(n.body, search),
  );
  const results = [
    ...clients.map((c) => ({
      id: c.id,
      title: c.name,
      label: 'Клиент',
      icon: Users,
      action: () => select({ kind: 'client', id: c.id }),
    })),
    ...deals.map((d) => ({
      id: d.id,
      title: d.title,
      label: 'Сделка',
      icon: BriefcaseBusiness,
      action: () => select({ kind: 'deal', id: d.id }),
    })),
    ...tasks.map((t) => ({
      id: t.id,
      title: t.title,
      label: 'Задача',
      icon: CheckSquare,
      action: () => edit({ kind: 'task', id: t.id }),
    })),
    ...notes.map((n) => ({
      id: n.id,
      title: n.body,
      label: 'Заметка',
      icon: FileText,
      action: () => edit({ kind: 'note', id: n.id }),
    })),
  ];
  return (
    <>
      <PageTitle

        title="Найти важное"
        description={
          search.trim()
            ? `По запросу «${search}» · найдено ${results.length}`
            : 'Введи запрос в строке поиска сверху'
        }
      />
      <div className="panel">
        {search.trim() && results.length ? (
          results.map((result) => (
            <button
              className="search-result"
              key={result.id}
              title={result.title.length > 240 ? `${result.title.slice(0, 240)}…` : result.title}
              onClick={result.action}
            >
              <result.icon size={20} />
              <span>
                <small>{result.label}</small>
                <strong>{uiText(result.title)}</strong>
              </span>
              <ArrowUpRight size={17} />
            </button>
          ))
        ) : (
          <Empty
            title={search.trim() ? 'Совпадений пока нет' : 'Что будем искать?'}
            text="Поиск по клиентам, сделкам, задачам и текстам заметок. Архивные записи скрыты"
          />
        )}
      </div>
    </>
  );
}

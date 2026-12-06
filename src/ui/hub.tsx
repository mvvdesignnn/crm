import { createContext, useContext } from 'react';
import type { Client, Deal, Note, Snapshot, Task, Result, Settings } from '../shared/types';
export type View = 'overview' | 'clients' | 'deals' | 'tasks' | 'notes' | 'settings' | 'search';
export type Selection = { kind: 'client' | 'deal'; id: string } | null;
export type Editor = {
  kind: 'client' | 'deal' | 'task' | 'note' | 'stage';
  id?: string;
  clientId?: string;
  dealId?: string;
  stageId?: string;
} | null;
export type Hub = {
  data: Snapshot;
  settings: Settings | null;
  view: View;
  search: string;
  selection: Selection;
  editor: Editor;
  demo: boolean;
  navigate: (view: View) => void;
  select: (selection: Selection) => void;
  edit: (editor: Editor) => void;
  execute: <T>(action: Promise<Result<T>>, message?: string) => Promise<boolean>;
};
export const HubContext = createContext<Hub | null>(null);
export function useHub(): Hub {
  const hub = useContext(HubContext);
  if (!hub) throw new Error('Hub provider is missing');
  return hub;
}
export function includes(text: string, query: string) {
  return text.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'));
}
export function clientLabel(data: Snapshot, id: string | null | undefined) {
  return data.clients.find((c) => c.id === id)?.name ?? 'Без клиента';
}
export function dealLabel(data: Snapshot, id: string | null | undefined) {
  return data.deals.find((d) => d.id === id)?.title ?? '';
}
export function relatedClientId(data: Snapshot, item: Task | Note) {
  return item.clientId ?? data.deals.find((d) => d.id === item.dealId)?.clientId;
}
export function visibleDeals(data: Snapshot) {
  return data.deals.filter((d) => !d.archived && !data.clients.find((c) => c.id === d.clientId)?.archived);
}
export function clientInitials(client: Client) {
  return client.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
}
export function formRecord(
  data: Snapshot,
  editor: NonNullable<Editor>,
): Client | Deal | Task | Note | undefined {
  return editor.kind === 'client'
    ? data.clients.find((i) => i.id === editor.id)
    : editor.kind === 'deal'
      ? data.deals.find((i) => i.id === editor.id)
      : editor.kind === 'task'
        ? data.tasks.find((i) => i.id === editor.id)
        : editor.kind === 'note'
          ? data.notes.find((i) => i.id === editor.id)
          : undefined;
}

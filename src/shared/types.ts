import type { SocialLink } from './social';
import type { StageColor } from './stages';

export type Client = {
  id: string;
  name: string;
  type: 'person' | 'company';
  contact: string;
  phone: string;
  email: string;
  socials: SocialLink[];
  avatar: string | null;
  tags: string[];
  tagColors: Record<string, StageColor>;
  niche: string;
  primaryDealId: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};
export type Stage = { id: string; name: string; kind: 'active' | 'won' | 'lost'; position: number; color: StageColor | null };
export type DealResult = Exclude<Stage['kind'], 'active'>;
export type DealPayment = { id: string; amount: number; date: string };
export type DealPaymentInput = Omit<DealPayment, 'id'> & { id?: string };
export type Deal = {
  id: string;
  clientId: string;
  title: string;
  amount: number | null;
  stageId: string | null;
  outcome: DealResult | null;
  dueDate: string | null;
  completedAt: string | null;
  startDate: string | null;
  finishedDate: string | null;
  lostDate: string | null;
  advance: number | null;
  payments: DealPayment[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};
export type Task = {
  id: string;
  title: string;
  description: string;
  dueDate: string | null;
  completed: boolean;
  completedAt: string | null;
  clientId: string | null;
  dealId: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Note = {
  id: string;
  body: string;
  clientId: string | null;
  dealId: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Activity = { id: string; dealId: string; body: string; createdAt: string };
export type Snapshot = {
  clients: Client[];
  stages: Stage[];
  deals: Deal[];
  tasks: Task[];
  notes: Note[];
  activities: Activity[];
};
export type ClientInput = Pick<Client, 'name' | 'type' | 'contact' | 'phone' | 'email' | 'tags'> & {
  id?: string;
  niche?: string;
  socials?: SocialLink[];
  avatar?: string | null;
  tagColors?: Client['tagColors'];
  work?: ClientWorkInput | null;
};
export type ClientWorkInput = {
  dealId: string | null;
  stageId: Deal['stageId'];
  startDate: string | null;
  dueDate: string | null;
  finishedDate: string | null;
  budget: number | null;
  advance: number | null;
};
export type DealInput = Pick<Deal, 'clientId' | 'title' | 'amount' | 'stageId' | 'dueDate'> & {
  id?: string;
  startDate?: string | null;
  finishedDate?: string | null;
  advance?: number | null;
};
export type TaskInput = Pick<
  Task,
  'title' | 'description' | 'dueDate' | 'completed' | 'clientId' | 'dealId'
> & { id?: string };
export type NoteInput = Pick<Note, 'body' | 'clientId' | 'dealId'> & { id?: string };
export type StageInput = { id?: string; name: string; color?: StageColor | null; kind?: Stage['kind'] };
export type BackupInfo = { name: string; createdAt: string; size: number };
export const textScales = [100, 110, 125, 150] as const;
export type TextScale = (typeof textScales)[number];
export type Settings = {
  textScale: TextScale;
  dataDirectory: string;
  backups: BackupInfo[];
  version: string;
  backupWarning: string | null;
};
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export interface AppApi {
  snapshot(): Promise<Result<Snapshot>>;
  saveClient(input: ClientInput): Promise<Result<string>>;
  archiveClient(id: string, archived: boolean): Promise<Result<void>>;
  saveDeal(input: DealInput): Promise<Result<string>>;
  saveDealPayment(dealId: string, input: DealPaymentInput): Promise<Result<void>>;
  deleteDealPayment(dealId: string, paymentId: string): Promise<Result<void>>;
  archiveDeal(id: string, archived: boolean): Promise<Result<void>>;
  moveDeal(id: string, stageId: Deal['stageId']): Promise<Result<void>>;
  saveTask(input: TaskInput): Promise<Result<string>>;
  saveNote(input: NoteInput): Promise<Result<string>>;
  deleteTask(id: string): Promise<Result<void>>;
  deleteNote(id: string): Promise<Result<void>>;
  saveStage(input: StageInput): Promise<Result<string>>;
  reorderStages(ids: string[]): Promise<Result<void>>;
  deleteStage(id: string): Promise<Result<void>>;
  settings(): Promise<Result<Settings>>;
  setTextScale(scale: TextScale): Promise<Result<void>>;
  exportBackup(): Promise<Result<boolean>>;
  restoreBackup(): Promise<Result<boolean>>;
  exportPreviousBackup?(): Promise<Result<boolean>>;
}
declare global {
  interface Window {
    appApi: AppApi;
  }
}

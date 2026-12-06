import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { localDate } from '../src/shared/domain';
import type { Snapshot } from '../src/shared/types';
import { maxBackupBytes, newWorkspace, parseWorkspace, serializeWorkspace } from '../src/shared/workspace';

function readWorkspace(file: string) {
  if (statSync(file).size > maxBackupBytes) throw new Error('Размер файла превышает 32 МБ');
  return readFileSync(file, 'utf8');
}

function writeAtomic(file: string, raw: string) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, raw, { encoding: 'utf8', flag: 'wx', flush: true });
    renameSync(temporary, file);
  } finally {
    try { unlinkSync(temporary); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}

export class WorkspaceFiles {
  readonly path: string;
  readonly backups: string;

  constructor(readonly folder: string) {
    this.path = join(folder, 'workspace.json');
    this.backups = join(folder, 'backups');
    mkdirSync(this.backups, { recursive: true });
  }

  read(): Snapshot {
    let raw: string;
    try {
      raw = readWorkspace(this.path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const workspace = newWorkspace();
      writeAtomic(this.path, serializeWorkspace(workspace));
      return workspace;
    }
    return parseWorkspace(raw);
  }

  async write<T>(change: (data: Snapshot) => T) {
    const workspace = this.read();
    const result = change(workspace);
    writeAtomic(this.path, serializeWorkspace(workspace));
    return result;
  }

  export(file: string) {
    writeAtomic(file, serializeWorkspace(this.read()));
  }

  restore(file: string) {
    const replacement = parseWorkspace(readWorkspace(file));
    let current: string | null = null;
    try { current = readWorkspace(this.path); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        // Keep even an unreadable workspace before replacing it.
        const preserved = join(this.backups, `before-restore-${randomUUID()}.json`);
        renameSync(this.path, preserved);
        try { writeAtomic(this.path, serializeWorkspace(replacement)); } catch (cause) {
          renameSync(preserved, this.path);
          throw cause;
        }
        return;
      }
    }
    if (current !== null) writeAtomic(join(this.backups, `before-restore-${Date.now()}-${randomUUID()}.json`), current);
    writeAtomic(this.path, serializeWorkspace(replacement));
  }

  list() {
    return readdirSync(this.backups)
      .filter((name) => /^(daily-\d{4}-\d{2}-\d{2}|before-restore-[\da-f-]+)\.json$/.test(name))
      .map((name) => {
        const stat = statSync(join(this.backups, name));
        return { name, size: stat.size, createdAt: stat.mtime.toISOString() };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  daily() {
    const file = join(this.backups, `daily-${localDate()}.json`);
    try { statSync(file); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      this.export(file);
    }
    for (const backup of this.list().filter((entry) => entry.name.startsWith('daily-')).slice(14))
      unlinkSync(join(this.backups, backup.name));
  }
}

import Dexie, { type Table } from 'dexie';
import type { DiveLogEntry, Session } from './types';

class DescentDB extends Dexie {
  sessions!: Table<Session, string>;
  diveLogs!: Table<DiveLogEntry, string>;
  constructor() {
    super('descent');
    this.version(1).stores({ sessions: 'id, createdAt, discipline' });
    this.version(2).stores({ diveLogs: 'id, createdAt' });
  }
}

const db = new DescentDB();

export async function saveSession(s: Session): Promise<void> {
  await db.sessions.put(s);
}

export async function listSessions(): Promise<Session[]> {
  return db.sessions.orderBy('createdAt').reverse().toArray();
}

export async function deleteSession(id: string): Promise<void> {
  await db.sessions.delete(id);
}

export async function saveDiveLog(entry: DiveLogEntry): Promise<void> {
  await db.diveLogs.put(entry);
}

export async function listDiveLogs(): Promise<DiveLogEntry[]> {
  return db.diveLogs.orderBy('createdAt').reverse().toArray();
}

export async function deleteDiveLog(id: string): Promise<void> {
  await db.diveLogs.delete(id);
}

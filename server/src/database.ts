import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const file = path.join(__dirname, '..', 'db.json');
const lock = file + '.lock';

export interface Step { id: number; title: string; completed: boolean }
export interface Task {
  id: number;
  owner: string;
  title: string;
  steps: Step[];
  status: 'todo' | 'in_progress' | 'done';
}

interface Proposal {
  id: string;
  title: string;
  steps: string[];
  status: 'pending' | 'created' | 'cancelled';
}

interface Database {
  tasks: Task[];
  nextId: number;
  messages: { username: string; proposal?: Proposal }[];
}

function readDatabase(): Database {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// FastAPI и Express занимают один и тот же файл блокировки перед записью.
async function acquire() {
  for (let attempt = 0; attempt < 500; attempt++) {
    try {
      fs.closeSync(fs.openSync(lock, 'wx'));
      return;
    } catch (error) {
      if (!['EEXIST', 'EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code || '')) throw error;
      await wait(10);
    }
  }
  throw new Error('Не удалось получить блокировку db.json');
}

export async function changeTasks(update: (db: Database) => Task | null | undefined) {
  await acquire();
  try {
    const db = readDatabase();
    const result = update(db);
    if (result === undefined) return undefined;
    fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 2));
    fs.renameSync(file + '.tmp', file);
    return result;
  } finally {
    fs.unlinkSync(lock);
  }
}

export async function listTasks(owner: string) {
  await acquire();
  try {
    return readDatabase().tasks.filter(task => task.owner === owner);
  } finally {
    fs.unlinkSync(lock);
  }
}

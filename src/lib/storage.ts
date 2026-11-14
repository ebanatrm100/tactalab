import type { AuditEntry, Lesson, LocationHierarchy, MediaClip, OutboxItem, ProgressRecord, Student, User } from '../types';
import { DEFAULT_LOCATION } from '../types';
import { seedLessons, seedProgress, seedStudents, seedUsers } from '../data/seed';
import { encryptJson, hashPassword, randomSalt } from './crypto';
import { idbClear, idbDelete, idbGet, idbGetAll, idbPut } from './idb';

const SEED_FLAG = 'seed-version';
const SEED_VERSION = 5;

export interface LocalDatabase {
  users: User[];
  students: Student[];
  lessons: Lesson[];
  progress: ProgressRecord[];
  outbox: OutboxItem[];
}

export async function loadDatabase(): Promise<LocalDatabase> {
  const [users, students, lessons, progress, outbox] = await Promise.all([
    idbGetAll<User>('users'),
    idbGetAll<Student>('students'),
    idbGetAll<Lesson>('lessons'),
    idbGetAll<ProgressRecord>('progress'),
    idbGetAll<OutboxItem>('outbox'),
  ]);
  return { users, students, lessons, progress, outbox };
}

/** Creates the demo accounts, learner profiles and three Rwandan lessons. */
export async function seedDatabase(force = false): Promise<void> {
  const flag = await idbGet<{ key: string; value: number }>('kv', SEED_FLAG);
  if (!force && flag?.value === SEED_VERSION) return;
  const shouldClear = force || (flag && flag.value !== SEED_VERSION);

  const users: User[] = [];
  for (const seed of seedUsers) {
    const salt = randomSalt();
    users.push({
      id: seed.id,
      name: seed.name,
      email: seed.email.toLowerCase(),
      role: seed.role,
      salt,
      passwordHash: await hashPassword(seed.password, salt),
      studentId: seed.studentId,
      childIds: seed.childIds,
      avatar: seed.avatar,
      location: (seed as { location?: LocationHierarchy }).location ?? DEFAULT_LOCATION,
    });
  }

  const students: Student[] = [];
  const now = Date.now();
  for (const seed of seedStudents) {
    students.push({
      id: seed.id,
      name: seed.name,
      classLevel: seed.classLevel,
      mode: seed.mode,
      avatar: seed.avatar,
      teacherId: seed.teacherId,
      guardianId: seed.guardianId,
      birthDate: seed.birthDate,
      consentStatus: seed.birthDate
        ? (Date.now() - Date.parse(seed.birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
          ? 'pending'
          : 'not-required'
        : 'not-required',
      a11y: seed.a11y,
      gender: (seed as { gender?: Student['gender'] }).gender,
      location: (seed as { location?: LocationHierarchy }).location ?? DEFAULT_LOCATION,
      iep: seed.iep,
      sensitive: await encryptJson(seed.sensitive),
      createdAt: now,
      updatedAt: now,
    });
  }

  if (shouldClear) {
    await Promise.all([
      idbClear('users'),
      idbClear('students'),
      idbClear('lessons'),
      idbClear('progress'),
      idbClear('outbox'),
      idbClear('media'),
      idbClear('auditLog'),
    ]);
  }

  await Promise.all([
    ...users.map((user) => idbPut('users', user)),
    ...students.map((student) => idbPut('students', student)),
    ...seedLessons.map((lesson) => idbPut('lessons', lesson)),
    ...seedProgress.map((record) => idbPut('progress', record)),
  ]);

  await idbPut('kv', { key: SEED_FLAG, value: SEED_VERSION });
}

export async function saveUser(user: User): Promise<void> {
  await idbPut('users', user);
}

export async function saveStudent(student: Student): Promise<void> {
  await idbPut('students', student);
}

export async function deleteStudentRecord(id: string): Promise<void> {
  await idbPut('kv', { key: 'deleted-student', value: id });
  // IndexedDB has no hard delete helper in our wrapper for records; use kv flag
  // plus an actual delete through the outbox-aware helper below.
  await idbDelete('students', id);
}

export async function saveLesson(lesson: Lesson): Promise<void> {
  await idbPut('lessons', lesson);
}

export async function deleteLessonRecord(id: string): Promise<void> {
  await idbDelete('lessons', id);
}

export async function saveProgress(record: ProgressRecord): Promise<void> {
  await idbPut('progress', record);
}

export async function readKv<T>(key: string): Promise<T | undefined> {
  const entry = await idbGet<{ key: string; value: T }>('kv', key);
  return entry?.value;
}

export async function writeKv<T>(key: string, value: T): Promise<void> {
  await idbPut('kv', { key, value });
}

export async function removeKv(key: string): Promise<void> {
  await idbDelete('kv', key);
}

export async function enqueue(item: OutboxItem): Promise<void> {
  await idbPut('outbox', item);
}

export async function clearOutbox(): Promise<void> {
  await idbClear('outbox');
}

export async function takeOutbox(): Promise<OutboxItem[]> {
  return idbGetAll<OutboxItem>('outbox');
}

export async function resetDemoData(): Promise<void> {
  await idbClear('users');
  await idbClear('students');
  await idbClear('lessons');
  await idbClear('progress');
  await idbClear('outbox');
  await idbClear('kv');
  await seedDatabase(true);
}

export async function saveMediaClip(clip: MediaClip): Promise<void> {
  await idbPut('media', clip);
}

export async function loadMediaClips(): Promise<MediaClip[]> {
  return idbGetAll<MediaClip>('media');
}

export async function deleteMediaClip(id: string): Promise<void> {
  await idbDelete('media', id);
}

export async function appendAudit(entry: AuditEntry): Promise<void> {
  await idbPut('auditLog', entry);
}

export async function loadAuditLog(): Promise<AuditEntry[]> {
  const entries = await idbGetAll<AuditEntry>('auditLog');
  return entries.sort((a, b) => b.at - a.at);
}

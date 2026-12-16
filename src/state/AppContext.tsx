import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  A11yProfile,
  Lesson,
  Locale,
  Mode,
  OutboxItem,
  ProgressRecord,
  Role,
  AuditEntry,
  MediaClip,
  Student,
  StudentSensitive,
  SyncState,
  User,
} from '../types';
import { composeProfile, defaultProfile, profileForMode } from '../types';
import {
  decryptJson,
  encryptJson,
  hashPassword,
  randomId,
  randomSalt,
} from '../lib/crypto';
import {
  clearOutbox,
  appendAudit,
  deleteLessonRecord,
  deleteMediaClip,
  deleteStudentRecord,
  enqueue,
  loadAuditLog,
  loadDatabase,
  loadMediaClips,
  readKv,
  resetDemoData,
  saveLesson as persistLesson,
  saveMediaClip as persistMediaClip,
  saveProgress,
  saveStudent as persistStudent,
  saveUser,
  seedDatabase,
  takeOutbox,
  writeKv,
} from '../lib/storage';
import { getDeviceId, pushOutbox } from '../lib/sync';
import { tts } from '../lib/speech';
import { loadServerNativeClips } from '../lib/kinyarwandaTts';
import {
  clearOfflineSession,
  fetchServerSession,
  loadValidOfflineSession,
  loginWithServer,
  logoutFromServer,
  saveOfflineSession,
} from '../lib/authClient';

export interface Toast {
  id: string;
  message: string;
  kind: 'info' | 'success' | 'error' | 'flash';
}

export type LoginResult =
  | { ok: true; user: User }
  | { ok: false; error: string };

export interface StudentInput {
  id?: string;
  birthDate?: string;
  gender?: 'male' | 'female' | 'other';
  location?: import('../types').LocationHierarchy;
  a11y?: A11yProfile;
  name: string;
  classLevel: string;
  mode: Mode;
  avatar: string;
  iep: Student['iep'];
  sensitive: StudentSensitive;
  guardianId?: string;
  email?: string;
  password?: string;
}

interface AppContextValue {
  ready: boolean;
  bootError: string | null;
  users: User[];
  students: Student[];
  lessons: Lesson[];
  progress: ProgressRecord[];
  mediaClips: MediaClip[];
  sessionUser: User | null;
  isOfflineSession: boolean;
  effectiveRole: Role | null;
  activeStudent: Student | null;
  previewStudentId: string | null;
  a11y: A11yProfile;
  locale: Locale;
  sync: SyncState;
  toasts: Toast[];
  accessibleStudents: Student[];
  lessonsForUser: Lesson[];
  notify: (message: string, kind?: Toast['kind']) => void;
  dismissToast: (id: string) => void;
  login: (
    email: string,
    password: string,
    options?: { portal?: string; schoolCode?: string },
  ) => Promise<LoginResult>;
  logout: () => void;
  setA11y: (patch: Partial<A11yProfile>) => void;
  setMode: (mode: Mode) => void;
  toggleMode: (mode: Mode) => void;
  setModes: (modes: Mode[]) => void;
  setLocale: (locale: Locale) => void;
  viewAsStudent: (studentId: string) => Promise<void>;
  exitPreview: () => void;
  saveLesson: (lesson: Lesson) => Promise<void>;
  removeLesson: (id: string) => Promise<void>;
  saveStudent: (input: StudentInput) => Promise<Student>;
  removeStudent: (id: string) => Promise<void>;
  grantParentalConsent: (studentId: string) => Promise<void>;
  revokeParentalConsent: (studentId: string) => Promise<void>;
  eraseStudentData: (studentId: string) => Promise<void>;
  saveMediaClip: (clip: MediaClip) => Promise<void>;
  removeMediaClip: (id: string) => Promise<void>;
  recordQuizResult: (args: {
    studentId: string;
    lessonId: string;
    mode: Mode;
    score: number;
    total: number;
    minutes: number;
  }) => Promise<void>;
  setLessonComplete: (args: {
    studentId: string;
    lessonId: string;
    mode: Mode;
    minutes: number;
  }) => Promise<void>;
  decryptSensitive: (studentId: string) => Promise<StudentSensitive>;
  syncNow: () => Promise<void>;
  resetDemo: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const SERVER_ROLES: Role[] = [
  'teacher',
  'director',
  'student',
  'org_admin',
  'org_member',
  'developer',
  'parent',
  'sneco',
];

function normalizeServerUser(raw: {
  id?: unknown;
  name?: unknown;
  email?: unknown;
  role?: unknown;
  avatar?: unknown;
  studentId?: unknown;
  childIds?: unknown;
}): User {
  const role = SERVER_ROLES.includes(raw.role as Role) ? (raw.role as Role) : 'teacher';
  const email = typeof raw.email === 'string' ? raw.email : '';
  const fallbackName = email ? email.split('@')[0] : 'TACTALAB User';
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : fallbackName;
  const defaultAvatar =
    role === 'teacher' || role === 'director' || role === 'sneco'
      ? '👩🏾‍🏫'
      : role === 'student'
        ? '🧑🏾'
        : role === 'parent'
          ? '👨🏾‍👧🏾'
          : '👤';
  const avatar =
    typeof raw.avatar === 'string' && raw.avatar ? raw.avatar : defaultAvatar;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `server-${email || name}`,
    name,
    email,
    role,
    passwordHash: '',
    salt: '',
    avatar,
    ...(typeof raw.studentId === 'string' && raw.studentId ? { studentId: raw.studentId } : {}),
    ...(Array.isArray(raw.childIds)
      ? { childIds: raw.childIds.filter((item): item is string => typeof item === 'string') }
      : {}),
  };
}

function mergeUser(current: User[], user: User): User[] {
  const exists = current.some((candidate) => candidate.id === user.id);
  return exists
    ? current.map((candidate) => (candidate.id === user.id ? user : candidate))
    : [...current, user];
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<ProgressRecord[]>([]);
  const [mediaClips, setMediaClips] = useState<MediaClip[]>([]);
  const [sessionUserState, setSessionUserState] = useState<User | null>(null);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [previewStudentId, setPreviewStudentId] = useState<string | null>(null);
  const [a11y, setA11yState] = useState<A11yProfile>(defaultProfile('standard'));
  const [sync, setSync] = useState<SyncState>({ status: 'pending', pending: 0, lastSyncAt: null });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const sensitiveCache = useRef(new Map<string, StudentSensitive>());
  const syncTimer = useRef<number | null>(null);
  const booted = useRef(false);

  const sessionUser = sessionUserState;

  const previewStudent = useMemo(
    () => (previewStudentId ? students.find((student) => student.id === previewStudentId) ?? null : null),
    [previewStudentId, students],
  );

  const activeStudent = useMemo(() => {
    if (previewStudent) return previewStudent;
    if (sessionUser?.role === 'student' && sessionUser.studentId) {
      return students.find((student) => student.id === sessionUser.studentId) ?? null;
    }
    return null;
  }, [previewStudent, sessionUser, students]);

  const effectiveRole: Role | null = previewStudent ? 'student' : sessionUser?.role ?? null;

  const identityKey = previewStudent
    ? `student:${previewStudent.id}`
    : sessionUser
      ? `user:${sessionUser.id}`
      : 'guest';

  const notify = useCallback((message: string, kind: Toast['kind'] = 'info') => {
    const toast: Toast = { id: randomId('toast'), message, kind };
    setToasts((current) => [...current.slice(-2), toast]);
    if (kind !== 'error') {
      window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== toast.id));
      }, 4200);
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  /* ---------------------------------------------------------------- */
  /* Boot: seed demo data, restore session and reading preferences     */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    (async () => {
      try {
        await seedDatabase();
        const db = await loadDatabase();
        setUsers(db.users);
        setStudents(db.students);
        setLessons(db.lessons);
        setProgress(db.progress);
        const localClips = await loadMediaClips();
        setMediaClips(localClips);
        // Tier 1 — pick up human Kinyarwanda recordings saved in the shared
        // server database (recorded on another teacher's device on the LAN).
        void loadServerNativeClips('rw').then(async (serverClips) => {
          if (!serverClips.length) return;
          const known = new Set(localClips.map((clip) => clip.id));
          const incoming = serverClips.filter((clip) => !known.has(clip.id));
          if (!incoming.length) return;
          for (const clip of incoming) await persistMediaClip(clip);
          setMediaClips((current) => {
            const ids = new Set(current.map((clip) => clip.id));
            return [...incoming.filter((clip) => !ids.has(clip.id)), ...current];
          });
        });

        const serverSession = await fetchServerSession();
        let bootUser: User | null = null;
        if ('offline' in serverSession) {
          const cached = loadValidOfflineSession();
          if (cached) {
            bootUser = normalizeServerUser(cached.user);
            setIsOfflineSession(true);
          } else {
            setIsOfflineSession(false);
          }
        } else if (serverSession.authenticated && serverSession.user) {
          bootUser = normalizeServerUser(serverSession.user);
          saveOfflineSession(bootUser);
          setIsOfflineSession(false);
        } else {
          clearOfflineSession();
          setIsOfflineSession(false);
        }

        if (bootUser) {
          setSessionUserState(bootUser);
          setUsers((current) => mergeUser(current, bootUser as User));
          const student = bootUser.studentId
            ? db.students.find((s) => s.id === bootUser?.studentId)
            : undefined;
          const key =
            bootUser.role === 'student' && student
              ? `student:${student.id}`
              : `user:${bootUser.id}`;
          const stored = await readKv<A11yProfile>(`${key}:a11y`);
          const profile = student?.a11y ?? stored ?? defaultProfile('standard');
          setA11yState({ ...profile, readingTheme: profile.readingTheme ?? 'standard' });
        } else {
          setSessionUserState(null);
          const stored = await readKv<A11yProfile>('guest:a11y');
          if (stored) setA11yState({ ...stored, readingTheme: stored.readingTheme ?? 'standard' });
        }
        const lastSync = await readKv<number>('last-sync');
        setSync((current) => ({
          ...current,
          pending: db.outbox.length,
          lastSyncAt: lastSync ?? null,
        }));
        setReady(true);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'unknown';
        setBootError(
          message.includes('secure context') || message.includes('Encryption')
            ? 'TACTALAB needs a secure connection (https:// or localhost) to encrypt private learner profiles. Open the app on localhost or over HTTPS.'
            : `TACTALAB could not start: ${message}`,
        );
        setReady(true);
      }
    })();
  }, []);

  /* Apply the active profile to the document so every component responds. */
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mode = a11y.mode;
    root.dataset.contrast = a11y.contrast;
    root.dataset.readingTheme = a11y.readingTheme ?? 'standard';
    root.lang = a11y.locale;
    root.dir = a11y.locale === 'ar' ? 'rtl' : 'ltr';
    root.style.setProperty('--font-scale', String(a11y.fontScale));
    root.classList.toggle('dyslexic-font', a11y.dyslexiaFont);
    root.classList.toggle('reduce-motion', a11y.reduceMotion);
    root.classList.toggle('large-targets', a11y.largeTargets);
    root.classList.toggle('focus-mode', a11y.easyRead);
    tts.setConfig({ rate: a11y.ttsRate, pitch: a11y.ttsPitch, lang: a11y.locale });
  }, [a11y]);

  const persistProfile = useCallback(
    (next: A11yProfile, student: Student | null) => {
      void writeKv(`${identityKey}:a11y`, next);
      if (student) {
        const updated: Student = { ...student, a11y: next, mode: next.mode, updatedAt: Date.now() };
        setStudents((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        void persistStudent(updated).then(() =>
          enqueue({
            id: randomId('out'),
            entity: 'student',
            op: 'upsert',
            payload: updated,
            at: Date.now(),
          }),
        );
      }
    },
    [identityKey],
  );

  const setA11y = useCallback(
    (patch: Partial<A11yProfile>) => {
      setA11yState((current) => {
        const next = { ...current, ...patch, readingTheme: patch.readingTheme ?? current.readingTheme ?? 'standard' };
        persistProfile(next, activeStudent && previewStudent ? activeStudent : activeStudent);
        return next;
      });
    },
    [activeStudent, persistProfile],
  );

  const setMode = useCallback(
    (mode: Mode) => {
      const under16 = activeStudent?.birthDate
        ? (Date.now() - Date.parse(activeStudent.birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
        : false;
      if (under16 && activeStudent?.consentStatus !== 'granted' && mode !== 'standard') {
        notify('Parental consent required (Rwanda Law No. 058/2021, Art. 9) before activating a disability profile.', 'error');
        return;
      }
      setA11yState((current) => {
        const next = composeProfile(current, [mode]);
        persistProfile(next, activeStudent);
        return next;
      });
    },
    [activeStudent, notify, persistProfile],
  );

  const toggleMode = useCallback(
    (mode: Mode) => {
      const under16 = activeStudent?.birthDate
        ? (Date.now() - Date.parse(activeStudent.birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
        : false;
      if (under16 && activeStudent?.consentStatus !== 'granted' && mode !== 'standard') {
        notify('Parental consent required (Rwanda Law No. 058/2021, Art. 9) before activating a disability profile.', 'error');
        return;
      }
      setA11yState((current) => {
        const currentModes = current.modes && current.modes.length ? current.modes : [current.mode];
        const nextModes = currentModes.includes(mode)
          ? currentModes.filter((item) => item !== mode)
          : [...currentModes, mode];
        const next = composeProfile(current, nextModes.length ? nextModes : ['standard']);
        persistProfile(next, activeStudent);
        return next;
      });
    },
    [activeStudent, notify, persistProfile],
  );

  const setModes = useCallback(
    (modes: Mode[]) => {
      const under16 = activeStudent?.birthDate
        ? (Date.now() - Date.parse(activeStudent.birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
        : false;
      const requestedNonStandard = modes.some((mode) => mode !== 'standard');
      if (under16 && activeStudent?.consentStatus !== 'granted' && requestedNonStandard) {
        notify('Parental consent required (Rwanda Law No. 058/2021, Art. 9) before activating a disability profile.', 'error');
        return;
      }
      setA11yState((current) => {
        const next = composeProfile(current, modes.length ? modes : ['standard']);
        persistProfile(next, activeStudent);
        return next;
      });
    },
    [activeStudent, notify, persistProfile],
  );

  const setLocale = useCallback(
    (locale: Locale) => {
      setA11yState((current) => {
        const next = { ...current, locale };
        persistProfile(next, activeStudent);
        return next;
      });
    },
    [activeStudent, persistProfile],
  );

  /* ---------------------------------------------------------------- */
  /* Sync                                                              */
  /* ---------------------------------------------------------------- */
  const flush = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const pending = (await takeOutbox()).length;
      setSync({ status: 'offline', pending, lastSyncAt: sync.lastSyncAt });
      return;
    }
    const items = await takeOutbox();
    if (items.length === 0) {
      setSync((current) => ({
        status: navigator.onLine === false ? 'offline' : 'synced',
        pending: 0,
        lastSyncAt: current.lastSyncAt,
      }));
      return;
    }
    setSync((current) => ({ ...current, status: 'syncing', pending: items.length }));
    try {
      const result = await pushOutbox(items, getDeviceId());
      await clearOutbox();
      const remaining = (await takeOutbox()).length;
      const lastSyncAt = result.serverTime || Date.now();
      await writeKv('last-sync', lastSyncAt);
      setSync({ status: remaining ? 'pending' : 'synced', pending: remaining, lastSyncAt });
    } catch (error) {
      const pending = (await takeOutbox()).length;
      setSync({
        status: 'pending',
        pending,
        lastSyncAt: sync.lastSyncAt,
        message:
          error instanceof Error && error.message === 'offline'
            ? 'Saved locally — waiting for internet'
            : 'Sync server not reachable — saved locally',
      });
    }
  }, [sync.lastSyncAt]);

  const scheduleSync = useCallback(() => {
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      void flush();
    }, 900);
  }, [flush]);

  const syncNow = useCallback(async () => {
    await flush();
  }, [flush]);

  useEffect(() => {
    if (!ready) return;
    void flush();
    const onOnline = () => {
      setSync((current) => ({ ...current, status: 'syncing' }));
      void flush();
    };
    const onOffline = () => {
      setSync((current) => ({ ...current, status: 'offline' }));
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  /* ---------------------------------------------------------------- */
  /* Auth                                                              */
  /* ---------------------------------------------------------------- */
  const login = useCallback(
    async (
      email: string,
      password: string,
      options?: { portal?: string; schoolCode?: string },
    ): Promise<LoginResult> => {
      const result = await loginWithServer({
        identifier: email.trim(),
        password,
        portal: options?.portal,
        schoolCode: options?.schoolCode,
      });
      if (!result.ok) {
        return { ok: false, error: result.message };
      }
      const user = normalizeServerUser(result.user);
      tts.stop();
      setSessionUserState(user);
      setUsers((current) => mergeUser(current, user));
      setPreviewStudentId(null);
      setIsOfflineSession(false);
      saveOfflineSession(user);
      const student = students.find((item) => item.id === user.studentId) ?? null;
      const stored = await readKv<A11yProfile>(
        `${student ? `student:${student.id}` : `user:${user.id}`}:a11y`,
      );
      setA11yState(student?.a11y ?? stored ?? defaultProfile('standard'));
      return { ok: true, user };
    },
    [students],
  );

  const logout = useCallback(() => {
    tts.stop();
    clearOfflineSession();
    void logoutFromServer();
    setSessionUserState(null);
    setIsOfflineSession(false);
    setPreviewStudentId(null);
    void readKv<A11yProfile>('guest:a11y').then((stored) => {
      setA11yState(stored ?? defaultProfile('standard'));
    });
  }, []);

  const viewAsStudent = useCallback(
    async (studentId: string) => {
      if (sessionUser?.role !== 'teacher') return;
      const student = students.find((item) => item.id === studentId);
      if (!student) return;
      tts.stop();
      setPreviewStudentId(student.id);
      setA11yState(student.a11y);
      notify(`${t('viewingAs', student.a11y.locale)} ${student.name}`, 'flash');
    },
    [notify, sessionUser, students],
  );

  const exitPreview = useCallback(() => {
    tts.stop();
    setPreviewStudentId(null);
    void readKv<A11yProfile>(`user:${sessionUserState?.id ?? ''}:a11y`).then((stored) => {
      setA11yState(stored ?? defaultProfile('standard'));
    });
  }, [sessionUserState?.id]);

  /* ---------------------------------------------------------------- */
  /* Data mutations                                                    */
  /* ---------------------------------------------------------------- */
  const queue = useCallback(
    (item: OutboxItem) => {
      void enqueue(item).then(() => {
        setSync((current) => ({ ...current, status: 'pending', pending: current.pending + 1 }));
        scheduleSync();
      });
    },
    [scheduleSync],
  );

  const saveLesson = useCallback(
    async (lesson: Lesson) => {
      const next = { ...lesson, updatedAt: Date.now() };
      setLessons((current) => {
        const exists = current.some((item) => item.id === next.id);
        return exists ? current.map((item) => (item.id === next.id ? next : item)) : [...current, next];
      });
      await persistLesson(next);
      queue({ id: randomId('out'), entity: 'lesson', op: 'upsert', payload: next, at: Date.now() });
      notify(t('saved', a11y.locale), 'success');
    },
    [a11y.locale, notify, queue],
  );

  const removeLesson = useCallback(
    async (id: string) => {
      setLessons((current) => current.filter((lesson) => lesson.id !== id));
      await deleteLessonRecord(id);
      queue({ id: randomId('out'), entity: 'lesson', op: 'delete', payload: { id }, at: Date.now() });
    },
    [queue],
  );

  const saveStudent = useCallback(
    async (input: StudentInput): Promise<Student> => {
      const existing = input.id ? students.find((student) => student.id === input.id) : undefined;
      const birthDate = input.birthDate || existing?.birthDate;
      const under16 = birthDate
        ? (Date.now() - Date.parse(birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
        : false;
      const consentGranted = existing?.consentStatus === 'granted';
      const requestedModes = input.a11y?.modes ?? [input.mode];
      if (under16 && !consentGranted && (input.mode !== 'standard' || requestedModes.some((mode) => mode !== 'standard'))) {
        throw new Error('Parental consent required (Rwanda Law No. 058/2021, Art. 9) before activating a disability profile for a learner under 16.');
      }
      const profile = input.a11y ?? existing?.a11y ?? defaultProfile(input.mode);
      const nextProfile: A11yProfile = { ...profile, mode: input.mode, locale: profile.locale };
      const student: Student = {
        id: existing?.id ?? randomId('s'),
        name: input.name.trim().slice(0, 80),
        gender: input.gender ?? existing?.gender,
        location: input.location ?? existing?.location,
        birthDate: input.birthDate || existing?.birthDate,
        consentStatus: (() => {
          const birthDate = input.birthDate || existing?.birthDate;
          const under16 = birthDate
            ? (Date.now() - Date.parse(birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
            : false;
          if (!under16) return 'not-required';
          if (existing?.consentStatus === 'granted' || existing?.consentStatus === 'revoked') return existing.consentStatus;
          return 'pending';
        })(),
        classLevel: input.classLevel.trim().slice(0, 20),
        mode: input.mode,
        avatar: input.avatar || '🧑🏾',
        teacherId: existing?.teacherId ?? sessionUser?.id ?? 'u-teacher-1',
        guardianId: input.guardianId || existing?.guardianId,
        a11y: nextProfile,
        iep: {
          goal: input.iep.goal.slice(0, 240),
          goalRw: input.iep.goalRw.slice(0, 240),
          targetLessons: Math.max(1, Math.min(20, Number(input.iep.targetLessons) || 1)),
          reviewDate: input.iep.reviewDate,
        },
        sensitive: await encryptJson(input.sensitive),
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      };
      setStudents((current) => {
        const exists = current.some((item) => item.id === student.id);
        return exists
          ? current.map((item) => (item.id === student.id ? student : item))
          : [...current, student];
      });
      sensitiveCache.current.set(student.id, input.sensitive);
      await persistStudent(student);
      void appendAudit({
        id: randomId('audit'),
        actorId: sessionUser?.id ?? 'system',
        actorName: sessionUser?.name ?? 'System',
        role: sessionUser?.role ?? 'teacher',
        action: 'student.upsert',
        entityType: 'student',
        entityId: student.id,
        at: Date.now(),
      });
      queue({ id: randomId('out'), entity: 'student', op: 'upsert', payload: student, at: Date.now() });

      if (input.email && input.password) {
        const email = input.email.trim().toLowerCase();
        if (users.some((user) => user.email.toLowerCase() === email)) {
          notify('That email already has an account.', 'error');
        } else {
          const salt = randomSalt();
          const user: User = {
            id: randomId('u'),
            name: student.name,
            email,
            role: 'student',
            salt,
            passwordHash: await hashPassword(input.password, salt),
            studentId: student.id,
            avatar: student.avatar,
          };
          setUsers((current) => [...current, user]);
          await saveUser(user);
          notify(`${student.name} can now sign in.`, 'success');
        }
      }
      return student;
    },
    [notify, queue, sessionUser, students, users],
  );

  const removeStudent = useCallback(
    async (id: string) => {
      setStudents((current) => current.filter((student) => student.id !== id));
      setProgress((current) => current.filter((record) => record.studentId !== id));
      await deleteStudentRecord(id);
      queue({ id: randomId('out'), entity: 'student', op: 'delete', payload: { id }, at: Date.now() });
      void appendAudit({
        id: randomId('audit'),
        actorId: sessionUser?.id ?? 'system',
        actorName: sessionUser?.name ?? 'System',
        role: sessionUser?.role ?? 'teacher',
        action: 'student.delete',
        entityType: 'student',
        entityId: id,
        at: Date.now(),
      });
    },
    [queue, sessionUser],
  );

  const saveMediaClip = useCallback(
    async (clip: MediaClip) => {
      setMediaClips((current) => [clip, ...current.filter((item) => item.id !== clip.id)]);
      await persistMediaClip(clip);
      queue({ id: randomId('out'), entity: 'media', op: 'upsert', payload: clip, at: Date.now() });
      void appendAudit({
        id: randomId('audit'),
        actorId: sessionUser?.id ?? 'system',
        actorName: sessionUser?.name ?? 'System',
        role: sessionUser?.role ?? 'teacher',
        action: 'media.upsert',
        entityType: 'media',
        entityId: clip.id,
        detail: clip.title,
        at: Date.now(),
      });
    },
    [queue, sessionUser],
  );

  const removeMediaClip = useCallback(
    async (id: string) => {
      setMediaClips((current) => current.filter((clip) => clip.id !== id));
      await deleteMediaClip(id);
    },
    [],
  );

  const recordQuizResult = useCallback(
    async ({
      studentId,
      lessonId,
      mode,
      score,
      total,
      minutes,
    }: {
      studentId: string;
      lessonId: string;
      mode: Mode;
      score: number;
      total: number;
      minutes: number;
    }) => {
      const id = `${studentId}:${lessonId}:${mode}`;
      const existing = progress.find((record) => record.id === id);
      const record: ProgressRecord = {
        id,
        studentId,
        lessonId,
        mode,
        completed: true,
        score,
        total,
        minutes: (existing?.minutes ?? 0) + Math.max(1, Math.round(minutes)),
        attempts: (existing?.attempts ?? 0) + 1,
        lastAt: Date.now(),
      };
      setProgress((current) => [...current.filter((item) => item.id !== id), record]);
      await saveProgress(record);
      queue({ id: randomId('out'), entity: 'progress', op: 'upsert', payload: record, at: Date.now() });
    },
    [progress, queue],
  );

  const setLessonComplete = useCallback(
    async ({
      studentId,
      lessonId,
      mode,
      minutes,
    }: {
      studentId: string;
      lessonId: string;
      mode: Mode;
      minutes: number;
    }) => {
      const id = `${studentId}:${lessonId}:${mode}`;
      const existing = progress.find((record) => record.id === id);
      const record: ProgressRecord = {
        id,
        studentId,
        lessonId,
        mode,
        completed: true,
        score: existing?.score ?? 0,
        total: existing?.total ?? 0,
        minutes: (existing?.minutes ?? 0) + Math.max(1, Math.round(minutes)),
        attempts: existing?.attempts ?? 0,
        lastAt: Date.now(),
      };
      setProgress((current) => [...current.filter((item) => item.id !== id), record]);
      await saveProgress(record);
      queue({ id: randomId('out'), entity: 'progress', op: 'upsert', payload: record, at: Date.now() });
      notify(t('lessonComplete', a11y.locale), 'success');
    },
    [a11y.locale, notify, progress, queue],
  );

  const decryptSensitive = useCallback(
    async (studentId: string): Promise<StudentSensitive> => {
      const student = students.find((item) => item.id === studentId);
      if (!student) throw new Error('Student not found');
      const allowed =
        sessionUser?.role === 'teacher' ||
        sessionUser?.role === 'student' && sessionUser.studentId === studentId ||
        sessionUser?.role === 'parent' && (sessionUser.childIds ?? []).includes(studentId);
      if (!allowed) throw new Error('Not authorised to open this private profile.');
      const under16 = student.birthDate
        ? (Date.now() - Date.parse(student.birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16
        : false;
      if (under16 && student.consentStatus !== 'granted') {
        throw new Error('Pending parental consent (Rwanda Law No. 058/2021, Art. 9).');
      }
      const cached = sensitiveCache.current.get(studentId);
      if (cached) return cached;
      void appendAudit({
        id: randomId('audit'),
        actorId: sessionUser?.id ?? 'system',
        actorName: sessionUser?.name ?? 'System',
        role: sessionUser?.role ?? 'teacher',
        action: 'student.sensitive.read',
        entityType: 'student',
        entityId: studentId,
        at: Date.now(),
      });
      const decrypted = await decryptJson<StudentSensitive>(student.sensitive);
      sensitiveCache.current.set(studentId, decrypted);
      return decrypted;
    },
    [sessionUser, students],
  );

  const grantParentalConsent = useCallback(
    async (studentId: string) => {
      const student = students.find((item) => item.id === studentId);
      if (!student || !sessionUser) return;
      const receiptSeed = `${studentId}:${sessionUser.id}:${Date.now()}`;
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(receiptSeed));
      const receipt = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      const updated: Student = { ...student, consentStatus: 'granted', consentReceiptId: receipt, updatedAt: Date.now() };
      setStudents((current) => current.map((item) => (item.id === studentId ? updated : item)));
      await persistStudent(updated);
      await appendAudit({
        id: randomId('audit'),
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        role: sessionUser.role,
        action: 'consent.granted',
        entityType: 'student',
        entityId: studentId,
        detail: `receipt:${receipt}`,
        at: Date.now(),
      });
      notify('Parental consent recorded (cryptographic receipt stored).', 'success');
    },
    [notify, persistStudent, sessionUser, students],
  );

  const revokeParentalConsent = useCallback(
    async (studentId: string) => {
      const student = students.find((item) => item.id === studentId);
      if (!student || !sessionUser) return;
      const updated: Student = { ...student, consentStatus: 'revoked', updatedAt: Date.now() };
      setStudents((current) => current.map((item) => (item.id === studentId ? updated : item)));
      await persistStudent(updated);
      await appendAudit({
        id: randomId('audit'),
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        role: sessionUser.role,
        action: 'consent.revoked',
        entityType: 'student',
        entityId: studentId,
        at: Date.now(),
      });
      notify('Consent revoked.', 'success');
    },
    [notify, persistStudent, sessionUser, students],
  );

  const eraseStudentData = useCallback(
    async (studentId: string) => {
      if (!sessionUser) return;
      setStudents((current) => current.filter((student) => student.id !== studentId));
      setProgress((current) => current.filter((record) => record.studentId !== studentId));
      await deleteStudentRecord(studentId);
      await appendAudit({
        id: randomId('audit'),
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        role: sessionUser.role,
        action: 'erasure.completed',
        entityType: 'student',
        entityId: studentId,
        detail: 'Right to erasure — personal data removed',
        at: Date.now(),
      });
      notify('Student data erased.', 'success');
    },
    [notify, sessionUser],
  );

  const resetDemo = useCallback(async () => {
    tts.stop();
    await resetDemoData();
    const db = await loadDatabase();
    setUsers(db.users);
    setStudents(db.students);
    setLessons(db.lessons);
    setProgress(db.progress);
    setMediaClips(await loadMediaClips());
    sensitiveCache.current.clear();
    clearOfflineSession();
    setSessionUserState(null);
    setIsOfflineSession(false);
    setPreviewStudentId(null);
    setA11yState(defaultProfile('standard'));
    setSync({ status: 'pending', pending: 0, lastSyncAt: null });
    notify('Demo data restored.', 'success');
  }, [notify]);

  const accessibleStudents = useMemo(() => {
    if (!sessionUser) return [];
    if (sessionUser.role === 'teacher' || sessionUser.role === 'sneco') {
      return students.filter((student) =>
        sessionUser.role === 'sneco' ? true : student.teacherId === sessionUser.id,
      );
    }
    if (sessionUser.role === 'parent') {
      return students.filter((student) => (sessionUser.childIds ?? []).includes(student.id));
    }
    return students.filter((student) => student.id === sessionUser.studentId);
  }, [sessionUser, students]);

  const lessonsForUser = useMemo(() => {
    const sorted = [...lessons].sort((a, b) => b.updatedAt - a.updatedAt);
    if (sessionUser?.role === 'teacher') return sorted;
    return sorted.filter((lesson) => lesson.published);
  }, [lessons, sessionUser]);

  const value: AppContextValue = {
    ready,
    bootError,
    users,
    students,
    lessons,
    progress,
    mediaClips,
    sessionUser,
    isOfflineSession,
    effectiveRole,
    activeStudent,
    previewStudentId,
    a11y,
    locale: a11y.locale,
    sync,
    toasts,
    accessibleStudents,
    lessonsForUser,
    notify,
    dismissToast,
    login,
    logout,
    setA11y,
    setMode,
    toggleMode,
    setModes,
    setLocale,
    viewAsStudent,
    exitPreview,
    saveLesson,
    removeLesson,
    saveStudent,
    removeStudent,
    grantParentalConsent,
    revokeParentalConsent,
    eraseStudentData,
    saveMediaClip,
    removeMediaClip,
    recordQuizResult,
    setLessonComplete,
    decryptSensitive,
    syncNow,
    resetDemo,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// Imported lazily inside the provider body would be circular; the dictionary is
// a leaf module so a direct import is safe.
import { t } from '../i18n';

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}

export function useT(): (key: string) => string {
  const { locale } = useApp();
  return useCallback((key: string) => t(key, locale), [locale]);
}

export type Locale = 'en' | 'rw' | 'fr' | 'sw' | 'ha' | 'ar';
export type PackLocale = 'en' | 'rw' | 'fr' | 'sw';
export type Mode = 'standard' | 'visual' | 'hearing' | 'motor' | 'cognitive';
export type Role =
  | 'teacher'
  | 'director'
  | 'student'
  | 'org_admin'
  | 'org_member'
  | 'developer'
  | 'parent'
  | 'sneco';
export type ContrastTheme = 'default' | 'yellow-black' | 'white-black' | 'black-white';
export type ReadingTheme = 'standard' | 'low-vision-dark' | 'low-vision-light' | 'warm-paper';

export interface A11yProfile {
  lowRam?: boolean;
  mode: Mode;
  /** Stackable disability modes. `mode` is kept as the primary mode for display. */
  modes?: Mode[];
  locale: Locale;
  contrast: ContrastTheme;
  readingTheme: ReadingTheme;
  fontScale: number;
  dyslexiaFont: boolean;
  readingRuler: boolean;
  ttsRate: number;
  ttsPitch: number;
  captions: boolean;
  visualAlerts: boolean;
  dwell: boolean;
  scan: boolean;
  voice: boolean;
  easyRead: boolean;
  reduceMotion: boolean;
  largeTargets: boolean;
}

export interface LocationHierarchy {
  province: string;
  district: string;
  sector: string;
  school: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  passwordHash: string;
  salt: string;
  studentId?: string;
  schoolId?: string | null;
  childIds?: string[];
  avatar: string;
  location?: LocationHierarchy;
  gender?: 'male' | 'female' | 'other';
}

/** Sensitive data — always stored AES-GCM encrypted at rest. */
export interface StudentSensitive {
  diagnosis: string;
  notes: string;
  accommodations: string[];
  guardianName: string;
  guardianPhone: string;
}

export interface IepGoal {
  goal: string;
  goalRw: string;
  targetLessons: number;
  reviewDate: string;
}

export interface Student {
  id: string;
  name: string;
  classLevel: string;
  mode: Mode;
  avatar: string;
  gender?: 'male' | 'female' | 'other';
  location?: LocationHierarchy;
  teacherId: string;
  guardianId?: string;
  a11y: A11yProfile;
  iep: IepGoal;
  /** AES-GCM ciphertext of StudentSensitive. Never rendered before decryption. */
  sensitive: EncryptedPayload;
  birthDate?: string;
  schoolId?: string | null;
  academicYear?: string;
  classId?: string | null;
  gradeLevel?: string;
  enrolmentStatus?: 'active' | 'promoted' | 'graduated' | 'transferred';
  effectiveDate?: string | null;
  promotionHistory?: Array<{
    id: string;
    fromAcademicYear: string | null;
    toAcademicYear: string | null;
    fromClassId: string | null;
    toClassId: string | null;
    fromGradeLevel: string | null;
    toGradeLevel: string | null;
    effectiveDate: string | null;
    promotedBy: string | null;
    recordedAt: number | null;
  }>;
  consentStatus?: 'not-required' | 'pending' | 'granted' | 'revoked';
  consentReceiptId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface EncryptedPayload {
  iv: string;
  data: string;
  v: 1;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  promptRw?: string;
  options: string[];
  optionsRw?: string[];
  answerIndex: number;
  explanation?: string;
  explanationRw?: string;
  icon?: string;
}

export type GlossaryMedia =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'video'; src: string; poster?: string; alt: string };

export interface GlossaryEntry {
  id: string;
  term: string;
  termRw: string;
  definition: string;
  definitionRw: string;
  emoji: string;
  media?: GlossaryMedia;
}

export interface Lesson {
  id: string;
  title: string;
  titleRw: string;
  subject: string;
  language: Locale;
  summary: string;
  summaryRw: string;
  objectives: string[];
  objectivesRw: string[];
  content: string;
  contentRw: string;
  quiz: QuizQuestion[];
  glossary: GlossaryEntry[];
  authorId: string;
  createdAt: number;
  updatedAt: number;
  published: boolean;
  countryBoard?: 'rw-reb' | 'ke-kicd' | 'ng-nerdc' | 'custom';
  educationLevel?: 'primary' | 'olevel' | 'alevel' | 'tvet';
  unitNumber?: string;
  learningObjective?: string;
  location?: LocationHierarchy;
}

export interface ProgressRecord {
  id: string;
  studentId: string;
  lessonId: string;
  mode: Mode;
  completed: boolean;
  score: number;
  total: number;
  minutes: number;
  attempts: number;
  lastAt: number;
}

export interface OutboxItem {
  id: string;
  entity: 'lesson' | 'student' | 'progress' | 'media';
  op: 'upsert' | 'delete';
  payload: unknown;
  at: number;
}

export type SyncStatus = 'synced' | 'pending' | 'offline' | 'syncing' | 'error';

export interface SyncState {
  status: SyncStatus;
  pending: number;
  lastSyncAt: number | null;
  message?: string;
}

export type SignRegion = 'rw-rsl' | 'ug-usl' | 'ke-ksl';

export interface MediaClip {
  id: string;
  kind: 'audio' | 'video';
  lessonId?: string;
  paragraphIndex?: number;
  termId?: string;
  locale: PackLocale;
  title: string;
  mimeType: string;
  dataUrl: string;
  region?: SignRegion;
  createdBy: string;
  createdAt: number;
}

export interface AuditEntry {
  id: string;
  actorId: string;
  actorName: string;
  role: Role;
  action: string;
  entityType: string;
  entityId: string;
  detail?: string;
  at: number;
}

export const DEFAULT_LOCATION: LocationHierarchy = {
  province: 'Western Province',
  district: 'Nyabihu',
  sector: 'Mukamira',
  school: 'Mukamira Secondary School',
};

export const MODES: Mode[] = ['standard', 'visual', 'hearing', 'motor', 'cognitive'];

export function defaultProfile(mode: Mode = 'standard'): A11yProfile {
  return {
    mode,
    modes: [mode],
    locale: 'en',
    contrast: mode === 'visual' ? 'yellow-black' : 'default',
    readingTheme: 'standard',
    fontScale: mode === 'visual' ? 1.5 : 1,
    dyslexiaFont: mode === 'cognitive',
    readingRuler: mode === 'cognitive',
    ttsRate: 1,
    ttsPitch: 1,
    captions: mode === 'hearing',
    visualAlerts: mode === 'hearing',
    dwell: mode === 'motor',
    scan: mode === 'motor',
    voice: mode === 'motor',
    easyRead: mode === 'cognitive',
    reduceMotion: false,
    largeTargets: mode === 'motor' || mode === 'visual',
  };
}

export function profileForMode(mode: Mode, base: A11yProfile): A11yProfile {
  const d = defaultProfile(mode);
  return {
    ...base,
    mode,
    contrast: mode === 'visual' ? 'yellow-black' : base.contrast === 'black-white' ? 'default' : base.contrast,
    readingTheme: base.readingTheme ?? 'standard',
    fontScale: mode === 'visual' ? Math.max(base.fontScale, 1.5) : base.fontScale,
    dyslexiaFont: mode === 'cognitive' ? true : mode === 'standard' ? false : base.dyslexiaFont,
    readingRuler: mode === 'cognitive' ? true : base.readingRuler,
    easyRead: mode === 'cognitive' ? true : mode === 'standard' ? false : base.easyRead,
    captions: mode === 'hearing' ? true : base.captions,
    visualAlerts: mode === 'hearing' ? true : base.visualAlerts,
    dwell: mode === 'motor' ? true : base.dwell,
    scan: mode === 'motor' ? true : base.scan,
    voice: mode === 'motor' ? true : base.voice,
    largeTargets: mode === 'visual' || mode === 'motor' || mode === 'cognitive' ? true : base.largeTargets,
    ttsRate: base.ttsRate,
    ttsPitch: base.ttsPitch,
    locale: base.locale,
    reduceMotion: base.reduceMotion,
  };
}

/**
 * Compose an accessibility profile from a set of stackable disability modes.
 * Unlike `profileForMode`, this never un-selects an accommodation that another
 * selected mode needs, so a learner with multiple disabilities keeps every
 * relevant support (e.g. high contrast + sign alerts + dwell click + easy-read).
 */
export function composeProfile(base: A11yProfile, modes: Mode[]): A11yProfile {
  const selected: Mode[] = modes.length ? (Array.from(new Set(modes)) as Mode[]) : ['standard'];
  const next: A11yProfile = {
    ...base,
    mode: selected[0],
    modes: selected,
    contrast: 'default',
    readingTheme: base.readingTheme ?? 'standard',
    fontScale: Math.max(1, base.fontScale >= 1 ? base.fontScale : 1),
    dyslexiaFont: false,
    readingRuler: false,
    easyRead: false,
    captions: false,
    visualAlerts: false,
    dwell: false,
    scan: false,
    voice: false,
    largeTargets: false,
  };
  if (selected.includes('visual')) {
    next.contrast = base.contrast !== 'default' ? base.contrast : 'yellow-black';
    next.fontScale = Math.max(next.fontScale, 1.5);
    next.largeTargets = true;
  }
  if (selected.includes('hearing')) {
    next.captions = true;
    next.visualAlerts = true;
  }
  if (selected.includes('motor')) {
    next.dwell = true;
    next.scan = true;
    next.voice = true;
    next.largeTargets = true;
  }
  if (selected.includes('cognitive')) {
    next.dyslexiaFont = true;
    next.readingRuler = true;
    next.easyRead = true;
    next.largeTargets = true;
  }
  next.ttsRate = base.ttsRate;
  next.ttsPitch = base.ttsPitch;
  next.locale = base.locale;
  next.reduceMotion = base.reduceMotion;
  next.lowRam = base.lowRam;
  return next;
}

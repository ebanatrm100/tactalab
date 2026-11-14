import type {
  A11yProfile,
  GlossaryEntry,
  Lesson,
  LocationHierarchy,
  Mode,
  ProgressRecord,
  StudentSensitive,
} from '../types';
import { composeProfile, defaultProfile, DEFAULT_LOCATION } from '../types';

/** Demo credentials are intentionally public — they exist to let judges test. */
export interface SeedUser {
  id: string;
  name: string;
  email: string;
  role: 'teacher' | 'student' | 'parent' | 'sneco';
  password: string;
  studentId?: string;
  childIds?: string[];
  avatar: string;
}

export interface SeedStudent {
  birthDate?: string;
  gender?: 'male' | 'female' | 'other';
  location?: any;
  id: string;
  name: string;
  classLevel: string;
  mode: Mode;
  avatar: string;
  teacherId: string;
  guardianId?: string;
  a11y: A11yProfile;
  sensitive: StudentSensitive;
  iep: { goal: string; goalRw: string; targetLessons: number; reviewDate: string };
}

const TEACHER_ID = 'u-teacher-1';
const PARENT_ID = 'u-parent-1';

function profile(mode: Mode, over: Partial<A11yProfile> = {}): A11yProfile {
  return { ...defaultProfile(mode), locale: 'en', ...over };
}

export const seedUsers: SeedUser[] = [
  {
    id: TEACHER_ID,
    name: 'Marie Claire Uwimana',
    email: 'teacher@tactalab.rw',
    role: 'teacher',
    password: 'Teach123!',
    avatar: '👩🏾‍🏫',
  },
  {
    id: 'u-student-aline',
    name: 'Aline Uwase',
    email: 'aline@tactalab.rw',
    role: 'student',
    password: 'Learn123!',
    studentId: 's-aline',
    avatar: '👧🏾',
  },
  {
    id: 'u-student-eric',
    name: 'Eric Niyonzima',
    email: 'eric@tactalab.rw',
    role: 'student',
    password: 'Learn123!',
    studentId: 's-eric',
    avatar: '👦🏾',
  },
  {
    id: 'u-student-claudine',
    name: 'Claudine Mukamana',
    email: 'claudine@tactalab.rw',
    role: 'student',
    password: 'Learn123!',
    studentId: 's-claudine',
    avatar: '👩🏾',
  },
  {
    id: 'u-student-jb',
    name: 'Jean Bosco Habimana',
    email: 'jeanbosco@tactalab.rw',
    role: 'student',
    password: 'Learn123!',
    studentId: 's-jb',
    avatar: '🧑🏾',
  },
  {
    id: 'u-student-keza',
    name: 'Keza Uwera',
    email: 'keza@tactalab.rw',
    role: 'student',
    password: 'Learn123!',
    studentId: 's-keza',
    avatar: '👧🏾',
  },
  {
    id: PARENT_ID,
    name: 'Patrick Habimana',
    email: 'parent@tactalab.rw',
    role: 'parent',
    password: 'Parent123!',
    childIds: ['s-aline', 's-jb', 's-keza'],
    avatar: '👨🏾',
  },
  {
    id: 'u-sneco-1',
    name: 'Grace Mukeshimana',
    email: 'sneco@tactalab.rw',
    role: 'sneco',
    password: 'SNECO123!',
    avatar: '👩🏾‍⚕️',
  },
];

export const seedStudents: SeedStudent[] = [
  {
    id: 's-aline',
    name: 'Aline Uwase',
    gender: 'female',
    classLevel: 'S2',
    mode: 'visual',
    avatar: '👧🏾',
    teacherId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    guardianId: PARENT_ID,
    a11y: profile('visual', { locale: 'en', ttsRate: 1, ttsPitch: 1, fontScale: 1.75 }),
    sensitive: {
      diagnosis: 'Blind since birth (total vision loss)',
      notes: 'Reads Grade 1 Braille fluently; prefers audio at 1.25× in English, 1.0× in Kinyarwanda.',
      accommodations: ['Braille printouts', 'Audio lessons', 'Extra time in quizzes'],
      guardianName: 'Patrick Habimana',
      guardianPhone: '+250 788 000 111',
    },
    iep: {
      goal: 'Independently complete one ICT lesson per week with audio + Braille.',
      goalRw: 'Kurangiza isomo rimwe rya ICT ku cyumweru akoresheje amajwi na Braille.',
      targetLessons: 4,
      reviewDate: '2026-12-05',
    },
  },
  {
    id: 's-eric',
    name: 'Eric Niyonzima',
    gender: 'male',
    classLevel: 'S2',
    mode: 'hearing',
    avatar: '👦🏾',
    teacherId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    a11y: profile('hearing', { locale: 'en', captions: true, visualAlerts: true }),
    sensitive: {
      diagnosis: 'Profound bilateral hearing loss',
      notes: 'Uses Rwandan Sign Language at home. Needs written transcripts and visual alerts.',
      accommodations: ['Synchronized captions', 'Sign-language glossary', 'Seat near the front'],
      guardianName: 'Vestine Nyirahabimana',
      guardianPhone: '+250 788 000 222',
    },
    iep: {
      goal: 'Explain the water cycle using 5 key sign glossary terms.',
      goalRw: 'Gusobanura uruzi rw\'amazi akoresheje amagambo 5 y\'ibimenyetso.',
      targetLessons: 3,
      reviewDate: '2026-12-10',
    },
  },
  {
    id: 's-claudine',
    name: 'Claudine Mukamana',
    gender: 'female',
    classLevel: 'S2',
    mode: 'motor',
    avatar: '👩🏾',
    teacherId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    a11y: profile('motor', { locale: 'en', dwell: true, scan: false, voice: true }),
    sensitive: {
      diagnosis: 'Cerebral palsy — limited fine motor control in both hands',
      notes: 'Controls a tablet with a head pointer. Voice commands work well in a quiet room.',
      accommodations: ['Dwell click', 'Voice answers', 'Large buttons', 'No timed tests'],
      guardianName: 'Jeanne d\'Arc Mukandayisenga',
      guardianPhone: '+250 788 000 333',
    },
    iep: {
      goal: 'Answer quiz questions using voice or dwell click for 3 lessons.',
      goalRw: 'Gusubiza ibibazo akoresheje ijwi cyangwa gukanda ku buto.',
      targetLessons: 3,
      reviewDate: '2026-11-28',
    },
  },
  {
    id: 's-jb',
    name: 'Jean Bosco Habimana',
    gender: 'male',
    classLevel: 'S1',
    mode: 'cognitive',
    avatar: '🧑🏾',
    teacherId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    guardianId: PARENT_ID,
    a11y: profile('cognitive', { locale: 'rw', easyRead: true, dyslexiaFont: true, readingRuler: true }),
    sensitive: {
      diagnosis: 'Moderate intellectual disability',
      notes: 'Reads short sentences in Kinyarwanda. Needs one idea per line and encouraging feedback.',
      accommodations: ['Easy-read text', 'Reading ruler', 'Step-by-step quizzes', 'Extra praise'],
      guardianName: 'Patrick Habimana',
      guardianPhone: '+250 788 000 111',
    },
    iep: {
      goal: 'Finish one easy-read lesson each week and score 60% on the micro-quiz.',
      goalRw: 'Kurangiza isomo rimwe ryoroshye ku cyumweru no kubona 60%.',
      targetLessons: 4,
      reviewDate: '2026-12-15',
    },
  },
  {
    id: 's-keza',
    name: 'Keza Uwera',
    gender: 'female',
    classLevel: 'S1',
    mode: 'visual',
    avatar: '👧🏾',
    teacherId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    guardianId: PARENT_ID,
    birthDate: '2015-06-10',
    a11y: composeProfile(profile('visual', { locale: 'en', ttsRate: 1, fontScale: 1.6 }), ['visual', 'motor']),
    sensitive: {
      diagnosis: 'Low vision plus motor impairment (multiple disabilities)',
      notes: 'Uses high-contrast large text with dwell-click motor controls. Needs both visual and motor accommodations at the same time.',
      accommodations: ['High contrast', 'Large text', 'Dwell click', 'Large buttons', 'Audio support'],
      guardianName: 'Patrick Habimana',
      guardianPhone: '+250 788 000 111',
    },
    iep: {
      goal: 'Use stacked visual and motor supports to finish two lessons per week.',
      goalRw: 'Gukoresha ubufasha bwo kutabona no kugenda kurangiza amasomo abiri ku cyumweru.',
      targetLessons: 4,
      reviewDate: '2026-12-20',
    },
  },
  {
    id: 's-diane',
    name: 'Diane Ingabire',
    gender: 'female',
    classLevel: 'S1',
    mode: 'standard',
    avatar: '👩🏾‍🎓',
    teacherId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    a11y: profile('standard', { locale: 'en' }),
    sensitive: {
      diagnosis: 'No disability recorded',
      notes: 'Peer helper who tests lessons before they are shared with the class.',
      accommodations: [],
      guardianName: 'Emmanuel Nkurunziza',
      guardianPhone: '+250 788 000 444',
    },
    iep: {
      goal: 'Complete all three demo lessons to help review accessibility.',
      goalRw: 'Kurangiza amasomo atatu yose.',
      targetLessons: 3,
      reviewDate: '2026-12-01',
    },
  },
];

function signCard(emoji: string, label: string): GlossaryEntry['media'] {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360" role="img" aria-label="${label} sign card">
  <rect width="640" height="360" fill="#0b3d2e"/>
  <rect x="24" y="24" width="592" height="312" rx="24" fill="#0f5440" stroke="#ffdd57" stroke-width="4"/>
  <text x="320" y="190" font-size="130" text-anchor="middle">${emoji}</text>
  <text x="320" y="280" font-size="42" font-family="Verdana, sans-serif" fill="#ffffff" text-anchor="middle">${label}</text>
  <text x="320" y="320" font-size="20" font-family="Verdana, sans-serif" fill="#c9f0df" text-anchor="middle">Rwandan Sign Language · demo card</text>
</svg>`;
  return {
    kind: 'image',
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    alt: `${label} — illustrated sign-language card`,
  };
}

const ICT_CONTENT = `A computer is a machine that takes information in, works on it, and gives results back. The information we give to a computer is called input. The result the computer gives back is called output.

The main parts of a desktop computer are the monitor, the keyboard, the mouse and the system unit. The monitor shows pictures and words. The keyboard is used to type letters and numbers. The mouse moves a pointer on the screen. The system unit is the box that does the thinking.

To switch on a computer, press the power button on the system unit. Wait for the screen to show the desktop. Always save your work before you switch off.

A mouse has three main actions. Click means press the left button once. Double-click means press the left button twice quickly. Drag means hold the button down and move the mouse.

Computers need care. Keep them away from water and dust. Do not eat near the keyboard. Shut down the computer properly instead of pulling the plug.`;

const ICT_CONTENT_RW = `Mudasobwa ni imashini yakira amakuru, ikayakoraho, hanyuma igatanga ibisubizo. Amakuru tuyitanze twita input. Ibisubizo itanga twita output.

Ibice by'ingenzi bya mudasobwa yo ku meza ni ecran, klavye, imbeba na boîte ya sisitemu. Ecran yerekana amashusho n'amagambo. Klavye ikoreshwa mu kwandika inyuguti n'imibare. Imbeba yimura akamenyetso ku ecran. Boîte ya sisitemu ni yo ikora ibyo kwibuka.

Kugira ngo utangize mudasobwa, kanda buto y'ingufu kuri boîte ya sisitemu. Tegereza ecran yerekane Desktop. Buri gihe bika akazi kawe mbere yo kuzimya.

Imbeba ifite ibikorwa bitatu. Gukanda ni ukanda buto y'ibumoso rimwe. Gukanda kabiri ni ukanda buto y'ibumoso inshuro ebyiri vuba. Gukurura ni ugukomeza buto uyimura.

Mudasobwa ikeneye kwitabwaho. Yibuke kure y'amazi n'ivumbi. Ntukarye hafi ya klavye. Zimya mudasobwa neza aho gukuraho umugozi.`;

const ICT_QUIZ = [
  {
    id: 'q-ict-1',
    prompt: 'What do we call the information we give to a computer?',
    promptRw: 'Amakuru tuyita twagira mudasobwa yitwa iki?',
    options: ['Output', 'Input', 'Monitor', 'Printer'],
    optionsRw: ['Output', 'Input', 'Ecran', 'Imashini y\'icapa'],
    answerIndex: 1,
    explanation: 'Input is the information we put into a computer, such as typing on a keyboard.',
    explanationRw: 'Input ni amakuru tuyinjiza muri mudasobwa, urugero nko kwandika kuri klavye.',
    icon: '⌨️',
  },
  {
    id: 'q-ict-2',
    prompt: 'Which part shows pictures and words?',
    promptRw: 'Ni iyihe ngingo yerekana amashusho n\'amagambo?',
    options: ['The mouse', 'The keyboard', 'The monitor', 'The system unit'],
    optionsRw: ['Imbeba', 'Klavye', 'Ecran', 'Boîte ya sisitemu'],
    answerIndex: 2,
    explanation: 'The monitor is the screen. It displays everything the computer produces.',
    explanationRw: 'Ecran ni yo yerekana ibintu byose mudasobwa itanga.',
    icon: '🖥️',
  },
  {
    id: 'q-ict-3',
    prompt: 'How many times do you press the left mouse button for a double-click?',
    promptRw: 'Ukanda inshuro zingahe buto y\'imbeba y\'ibumoso kugira ngo ukande kabiri?',
    options: ['Once', 'Twice quickly', 'Three times', 'You hold it down'],
    optionsRw: ['Rimwe', 'Kabiri vuba', 'Gatatu', 'Uyikomeza'],
    answerIndex: 1,
    explanation: 'A double-click is two quick presses of the left mouse button.',
    explanationRw: 'Gukanda kabiri ni ugukanda buto y\'ibumoso inshuro ebyiri vuba.',
    icon: '🖱️',
  },
  {
    id: 'q-ict-4',
    prompt: 'What should you do before switching off a computer?',
    promptRw: 'Ugomba gukora iki mbere yo kuzimya mudasobwa?',
    options: ['Pull the plug', 'Save your work', 'Close the window', 'Remove the keyboard'],
    optionsRw: ['Gukuraho umugozi', 'Bika akazi kawe', 'Funga idirishya', 'Kuraho klavye'],
    answerIndex: 1,
    explanation: 'Saving first prevents losing your work when the computer shuts down.',
    explanationRw: 'Gubika mbere birinda gutakaza akazi kawe.',
    icon: '💾',
  },
];

const SCIENCE_CONTENT = `Water is always moving. The movement of water between the ground, the air and the clouds is called the water cycle.

The sun heats water in lakes, rivers and the ocean. The water turns into an invisible gas called water vapour. This is evaporation. Water vapour rises into the air.

High in the sky the air is cold. Water vapour cools down and turns back into tiny drops of water. This is condensation. The tiny drops join together to make clouds.

When the drops in a cloud become heavy, they fall as rain. This is precipitation. Rain runs into rivers and sinks into the ground. Some of it is taken up by plant roots.

Plants also release water vapour through their leaves. This is transpiration. The cycle then begins again, and it never stops.`;

const SCIENCE_CONTENT_RW = `Amazi ari mu rugendo ruhamya. Urugendo rw'amazi hagati y'ubutaka, umwuka n'ibicu bitwa uruzi rw'amazi.

Izuba rishyushya amazi yo mu biyaga, imigezi n'inyanja. Amazi ahinduka umwuka utabonwa witwa umwuka w'amazi. Iki ni uguhumuka. Umwuka w'amazi uzamuka mu kirere.

Hejuru mu kirere hakonje. Umwuka w'amazi urakonja hanyuma uhinduka utudodo duto tw'amazi. Iki ni uguhinduka kw'amazi. Utudodo duto duhura tukaba ibicu.

Iyo utudodo two mu bicu turemereye, tugaruka hasi nk'imvura. Iki ni kugwa kw'imvura. Imvura ijya mu migezi no mu butaka. Ibimera bifata amwe mu mazi.

Ikimera gisohora umwuka w'amazi binyuze ku mababi. Iki ni uguhumuka kw'ibimera. Uruz rwongera gutangira, kandi ntiruhagarara.`;

const SCIENCE_QUIZ = [
  {
    id: 'q-sci-1',
    prompt: 'What is the movement of water between ground, air and clouds called?',
    promptRw: 'Urugendo rw\'amazi hagati y\'ubutaka, umwuka n\'ibicu rwitwa iki?',
    options: ['The water cycle', 'Evaporation only', 'A rainstorm', 'The sun path'],
    optionsRw: ['Uruz rw\'amazi', 'Uguhumuka gusa', 'Ikibyimba', 'Inzira y\'izuba'],
    answerIndex: 0,
    explanation: 'The water cycle is the continuous movement of water through the environment.',
    explanationRw: 'Uruz rw\'amazi ni urugendo ruhamya rw\'amazi mu bidukikije.',
    icon: '🌍',
  },
  {
    id: 'q-sci-2',
    prompt: 'The sun heats water and it turns into water vapour. What is this step?',
    promptRw: 'Izuba rishyushya amazi, ahinduka umwuka w\'amazi. Iyi ntambwe ni iyihe?',
    options: ['Condensation', 'Precipitation', 'Evaporation', 'Transpiration'],
    optionsRw: ['Uguhinduka', 'Kugwa kw\'imvura', 'Uguhumuka', 'Uguhumuka kw\'ibimera'],
    answerIndex: 2,
    explanation: 'Evaporation happens when heat turns liquid water into vapour.',
    explanationRw: 'Uguhumuka ni iyo ubushyuhe buhindura amazi akaba umwuka.',
    icon: '☀️',
  },
  {
    id: 'q-sci-3',
    prompt: 'Tiny water drops join together to form what?',
    promptRw: 'Utudodo duto tw\'amazi duhura tugana iki?',
    options: ['Clouds', 'Rivers', 'Leaves', 'Roots'],
    optionsRw: ['Ibicu', 'Imigezi', 'Amababi', 'Imizi'],
    answerIndex: 0,
    explanation: 'Condensed drops gather to form clouds.',
    explanationRw: 'Utudodo twahinze duhura tugakora ibicu.',
    icon: '☁️',
  },
  {
    id: 'q-sci-4',
    prompt: 'Which step describes plants releasing water vapour from their leaves?',
    promptRw: 'Ni iyihe ntambwe y\'ibimera isohora umwuka w\'amazi ku mababi?',
    options: ['Evaporation', 'Transpiration', 'Condensation', 'Precipitation'],
    optionsRw: ['Uguhumuka', 'Uguhumuka kw\'ibimera', 'Uguhinduka', 'Kugwa kw\'imvura'],
    answerIndex: 1,
    explanation: 'Transpiration is water vapour leaving the leaves of plants.',
    explanationRw: 'Uguhumuka kw\'ibimera ni umwuka w\'amazi usohoka ku mababi.',
    icon: '🌿',
  },
];

const LITERACY_CONTENT = `Inyuguti ni ibimenyetso byo kwandika. Inyuguti nkeya mu Kinyarwanda ni a, e, i, o, u. Izi nyuguti zikora amajwi yoroshye yo kuvuga.

Ijambo "umwana" rigizwe n'inyuguti ezi: u, m, w, a, n, a. Ijambo "amazi" rigizwe na a, m, a, z, i.

Gusoma ni ukumenya inyuguti, ukazihuriza hamwe, ugakora ijambo, hanyuma ugasoma interuro. Soma buhoro, unyuzemo ijwi.

Interuro itangira n'inyuguti nini, iganirwaho n'akamenyetso ko gusozanya. Urugero: "Aline ariga." Aha, A ni nini, kandi hari akamenyetso (.) gusoza.

Kwandika ni ukwandika inyuguti neza. Banza wige inyuguti, hanyuma amagambo, hanyuma interuro. Kwiga gusoma no kwandika bifasha mu buzima bwose.

Amagambo mashya muri iki somo: inyuguti, ijambo, interuro, gusoma, kwandika.`;

const LITERACY_CONTENT_EN = `A letter is a sign we use for writing. The five vowels in Kinyarwanda are a, e, i, o, u. Vowels make open, singing sounds.

The word "umwana" (child) is made of the letters u, m, w, a, n, a. The word "amazi" (water) is made of a, m, a, z, i.

Reading means knowing letters, joining them into words, and then reading sentences. Read slowly and say the sounds aloud.

A sentence starts with a capital letter and ends with a full stop. For example: "Aline ariga." (Aline is studying.) The A is a capital letter and the dot is a full stop.

Writing means forming letters clearly. Learn letters first, then words, then sentences. Reading and writing help you for your whole life.

New words in this lesson: letter, word, sentence, reading, writing.`;

const LITERACY_QUIZ = [
  {
    id: 'q-lit-1',
    prompt: 'Which group are the five vowels in Kinyarwanda?',
    promptRw: 'Ni iyihe tsinda ry\'inyuguti nkeya mu Kinyarwanda?',
    options: ['a, e, i, o, u', 'b, c, d, f, g', 'm, n, w, z, r', 'a, b, c, d, e'],
    optionsRw: ['a, e, i, o, u', 'b, c, d, f, g', 'm, n, w, z, r', 'a, b, c, d, e'],
    answerIndex: 0,
    explanation: 'Kinyarwanda has five vowels: a, e, i, o, u.',
    explanationRw: 'Ikinyarwanda gifite inyuguti nkeya eshanu: a, e, i, o, u.',
    icon: '🔤',
  },
  {
    id: 'q-lit-2',
    prompt: 'How many letters are in the word "amazi"?',
    promptRw: 'Ijambo "amazi" rifite inyuguti zingahe?',
    options: ['3', '4', '5', '6'],
    optionsRw: ['3', '4', '5', '6'],
    answerIndex: 2,
    explanation: 'a-m-a-z-i is five letters.',
    explanationRw: 'a-m-a-z-i ni inyuguti eshanu.',
    icon: '💧',
  },
  {
    id: 'q-lit-3',
    prompt: 'What mark ends the sentence "Aline ariga"?',
    promptRw: 'Ni ikihe kimenyetso gisoza interuro "Aline ariga"?',
    options: ['A comma (,)', 'A full stop (.)', 'A question mark (?)', 'A capital letter'],
    optionsRw: ['Akamenyetso k\'ikoma (,)', 'Akamenyetso ko gusozanya (.)', 'Akamenyetso k\'ikibazo (?)', 'Inyuguti nini'],
    answerIndex: 1,
    explanation: 'A full stop closes a statement.',
    explanationRw: 'Akamenyetso ko gusozanya gasoza interuro isobanura.',
    icon: '✏️',
  },
  {
    id: 'q-lit-4',
    prompt: 'What should you learn first when you start writing?',
    promptRw: 'Wakwiga iki mbere iyo utangiye kwandika?',
    options: ['Long sentences', 'Letters', 'Whole stories', 'Numbers only'],
    optionsRw: ['Interuro ndende', 'Inyuguti', 'Inkuru zose', 'Imibare gusa'],
    answerIndex: 1,
    explanation: 'Start with letters, then words, then sentences.',
    explanationRw: 'Tangira ku nyuguti, hanyuma amagambo, hanyuma interuro.',
    icon: '🔠',
  },
];

export const seedLessons: Lesson[] = [
  {
    id: 'l-ict-1',
    title: 'Introduction to Computers',
    titleRw: 'Intangiriro ya Mudasobwa',
    subject: 'ICT',
    language: 'en',
    summary: 'Learn the parts of a computer, how to switch it on, and how to use a mouse safely.',
    summaryRw: 'Menya ibice bya mudasobwa, uko wayitangiza, n\'uko ukoresha imbeba neza.',
    objectives: [
      'Name four main parts of a desktop computer',
      'Explain the difference between input and output',
      'Switch a computer on and off correctly',
    ],
    objectivesRw: [
      'Vuga ibice bine by\'ingenzi bya mudasobwa',
      'Sobanura itandukaniro rya input na output',
      'Tangiza kandi uzimye mudasobwa neza',
    ],
    content: ICT_CONTENT,
    contentRw: ICT_CONTENT_RW,
    quiz: ICT_QUIZ,
    glossary: [
      {
        id: 'g-input',
        term: 'Input',
        termRw: 'Ibwinjizwa',
        definition: 'Information that a person gives to a computer, such as typing or clicking.',
        definitionRw: 'Amakuru umuntu agira mudasobwa, urugero nko kwandika cyangwa gukanda.',
        emoji: '⌨️',
        media: signCard('⌨️', 'Input'),
      },
      {
        id: 'g-output',
        term: 'Output',
        termRw: 'Ibisohoka',
        definition: 'What the computer gives back, on the screen or through a speaker.',
        definitionRw: 'Ibyo mudasobwa itanga, ku ecran cyangwa mu ijwi.',
        emoji: '🖥️',
        media: signCard('🖥️', 'Output'),
      },
      {
        id: 'g-mouse',
        term: 'Mouse',
        termRw: 'Imbeba',
        definition: 'A small device that moves the pointer and clicks on the screen.',
        definitionRw: 'Akabintu gato gakoreshwa mu kwimura akamenyetso no gukanda ku ecran.',
        emoji: '🖱️',
        media: signCard('🖱️', 'Mouse'),
      },
      {
        id: 'g-keyboard',
        term: 'Keyboard',
        termRw: 'Klavye',
        definition: 'The set of keys used to type letters and numbers.',
        definitionRw: 'Urufunguzo rukoreshwa mu kwandika inyuguti n\'imibare.',
        emoji: '⌨️',
      },
    ],
    authorId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    createdAt: Date.parse('2026-09-01T08:00:00Z'),
    updatedAt: Date.parse('2026-09-01T08:00:00Z'),
    published: true,
    countryBoard: 'rw-reb',
    educationLevel: 'olevel',
    unitNumber: 'Unit 1',
    learningObjective: 'Understand the core concepts of this lesson.',
  },
  {
    id: 'l-sci-1',
    title: 'The Water Cycle',
    titleRw: 'Uruz rw\'Amazi',
    subject: 'Science',
    language: 'en',
    summary: 'Follow water as it evaporates, condenses into clouds, falls as rain and returns to plants.',
    summaryRw: 'Kurikirana amazi iyo ahumuka, agahinduka ibicu, agwa nk\'imvura, agasubira ku bimera.',
    objectives: [
      'Describe the four main steps of the water cycle',
      'Use the words evaporation, condensation and precipitation',
      'Give one example of transpiration',
    ],
    objectivesRw: [
      'Sobanura intambwe enye z\'uruz rw\'amazi',
      'Koresha amagambo uguhumuka, uguhinduka na kugwa kw\'imvura',
      'Tanga urugero rumwe rw\'uguhumuka kw\'ibimera',
    ],
    content: SCIENCE_CONTENT,
    contentRw: SCIENCE_CONTENT_RW,
    quiz: SCIENCE_QUIZ,
    glossary: [
      {
        id: 'g-evap',
        term: 'Evaporation',
        termRw: 'Uguhumuka',
        definition: 'When heat turns liquid water into water vapour in the air.',
        definitionRw: 'Iyo ubushyuhe buhindura amazi akaba umwuka w\'amazi mu kirere.',
        emoji: '☀️',
        media: signCard('☀️', 'Evaporation'),
      },
      {
        id: 'g-cond',
        term: 'Condensation',
        termRw: 'Uguhinduka',
        definition: 'When water vapour cools and becomes tiny drops that form clouds.',
        definitionRw: 'Iyo umwuka w\'amazi ukonze uhinduka utudodo duto dukora ibicu.',
        emoji: '☁️',
        media: signCard('☁️', 'Condensation'),
      },
      {
        id: 'g-precip',
        term: 'Precipitation',
        termRw: 'Kugwa kw\'imvura',
        definition: 'Water falling from clouds as rain.',
        definitionRw: 'Amazi agwa ava mu bicu nk\'imvura.',
        emoji: '🌧️',
      },
      {
        id: 'g-transp',
        term: 'Transpiration',
        termRw: 'Uguhumuka kw\'ibimera',
        definition: 'Water vapour released by plant leaves.',
        definitionRw: 'Umwuka w\'amazi usohorwa n\'amababi y\'ibimera.',
        emoji: '🌿',
      },
    ],
    authorId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    createdAt: Date.parse('2026-09-08T08:00:00Z'),
    updatedAt: Date.parse('2026-09-08T08:00:00Z'),
    published: true,
    countryBoard: 'rw-reb',
    educationLevel: 'olevel',
    unitNumber: 'Unit 1',
    learningObjective: 'Understand the core concepts of this lesson.',
  },
  {
    id: 'l-lit-1',
    title: 'Reading and Writing: Letters and Words',
    titleRw: 'Gusoma no Kwandika: Inyuguti n\'Amagambo',
    subject: 'Kinyarwanda / Literacy',
    language: 'rw',
    summary: 'Practise the five vowels, build words and read your first sentences.',
    summaryRw: 'Wige inyuguti nkeya eshanu, ube amagambo, usome interuro za mbere.',
    objectives: [
      'Say the five Kinyarwanda vowels',
      'Build a word from letters',
      'Read and write one short sentence',
    ],
    objectivesRw: [
      'Vuga inyuguti nkeya eshanu z\'Ikinyarwanda',
      'Kora ijambo uhereye ku nyuguti',
      'Soma kandi wandike interuro ngufi',
    ],
    content: LITERACY_CONTENT_EN,
    contentRw: LITERACY_CONTENT,
    quiz: LITERACY_QUIZ,
    glossary: [
      {
        id: 'g-letter',
        term: 'Letter',
        termRw: 'Inyuguti',
        definition: 'A written sign that stands for a sound.',
        definitionRw: 'Ikimenyetso cyanditse gisobanura ijwi.',
        emoji: '🔤',
        media: signCard('🔤', 'Letter'),
      },
      {
        id: 'g-word',
        term: 'Word',
        termRw: 'Ijambo',
        definition: 'Letters joined together that mean something.',
        definitionRw: 'Inyuguti zihujwe hamwe zisobanura ikintu.',
        emoji: '📝',
        media: signCard('📝', 'Word'),
      },
      {
        id: 'g-sentence',
        term: 'Sentence',
        termRw: 'Interuro',
        definition: 'A group of words that makes a complete idea.',
        definitionRw: 'Itsinda ry\'amagambo akora igitekerezo cyuzuye.',
        emoji: '📖',
      },
      {
        id: 'g-read',
        term: 'Reading',
        termRw: 'Gusoma',
        definition: 'Looking at letters and words and saying them aloud or silently.',
        definitionRw: 'Kureba inyuguti n\'amagambo no kuyavuga cyangwa kuyasoma mu mutwe.',
        emoji: '👀',
      },
    ],
    authorId: TEACHER_ID,
    location: DEFAULT_LOCATION,
    createdAt: Date.parse('2026-09-15T08:00:00Z'),
    updatedAt: Date.parse('2026-09-15T08:00:00Z'),
    published: true,
    countryBoard: 'rw-reb',
    educationLevel: 'olevel',
    unitNumber: 'Unit 1',
    learningObjective: 'Understand the core concepts of this lesson.',
  },
];

const day = 24 * 60 * 60 * 1000;

export const seedProgress: ProgressRecord[] = [
  {
    id: 's-aline:l-ict-1:visual',
    studentId: 's-aline',
    lessonId: 'l-ict-1',
    mode: 'visual',
    completed: true,
    score: 4,
    total: 4,
    minutes: 26,
    attempts: 1,
    lastAt: Date.now() - 2 * day,
  },
  {
    id: 's-aline:l-sci-1:visual',
    studentId: 's-aline',
    lessonId: 'l-sci-1',
    mode: 'visual',
    completed: true,
    score: 3,
    total: 4,
    minutes: 31,
    attempts: 2,
    lastAt: Date.now() - 1 * day,
  },
  {
    id: 's-eric:l-sci-1:hearing',
    studentId: 's-eric',
    lessonId: 'l-sci-1',
    mode: 'hearing',
    completed: true,
    score: 4,
    total: 4,
    minutes: 22,
    attempts: 1,
    lastAt: Date.now() - 3 * day,
  },
  {
    id: 's-claudine:l-ict-1:motor',
    studentId: 's-claudine',
    lessonId: 'l-ict-1',
    mode: 'motor',
    completed: false,
    score: 2,
    total: 4,
    minutes: 18,
    attempts: 1,
    lastAt: Date.now() - 5 * day,
  },
  {
    id: 's-jb:l-lit-1:cognitive',
    studentId: 's-jb',
    lessonId: 'l-lit-1',
    mode: 'cognitive',
    completed: true,
    score: 3,
    total: 4,
    minutes: 14,
    attempts: 2,
    lastAt: Date.now() - 1 * day,
  },
  {
    id: 's-diane:l-ict-1:standard',
    studentId: 's-diane',
    lessonId: 'l-ict-1',
    mode: 'standard',
    completed: true,
    score: 4,
    total: 4,
    minutes: 17,
    attempts: 1,
    lastAt: Date.now() - 4 * day,
  },
];

export const DEMO_IDS = { TEACHER_ID, PARENT_ID };

import type { Mode } from '../types';

export interface ModeMeta {
  mode: Mode;
  icon: string;
  labelKey: string;
  shortKey: string;
  descKey: string;
  tagline: { en: string; rw: string };
}

export const MODE_META: Record<Mode, ModeMeta> = {
  standard: {
    mode: 'standard',
    icon: '📘',
    labelKey: 'modeStandard',
    shortKey: 'modeStandard',
    descKey: 'modeStandard',
    tagline: { en: 'The original lesson, adapted on demand.', rw: 'Isomo ry\'umwimerere.' },
  },
  visual: {
    mode: 'visual',
    icon: '🦯',
    labelKey: 'modeVisual',
    shortKey: 'modeShortVisual',
    descKey: 'targetVisual',
    tagline: {
      en: 'Screen reader, speech, high contrast, 250% text and Braille export.',
      rw: 'Isomwa ry\'ijwi, amabara, inyandiko nini na Braille.',
    },
  },
  hearing: {
    mode: 'hearing',
    icon: '🤟🏾',
    labelKey: 'modeHearing',
    shortKey: 'modeShortHearing',
    descKey: 'targetHearing',
    tagline: {
      en: 'Captions, transcripts, visual alerts and sign-language cards.',
      rw: 'Inyandiko, ibimenyetso n\'amakarita y\'ibimenyetso.',
    },
  },
  motor: {
    mode: 'motor',
    icon: '🦾',
    labelKey: 'modeMotor',
    shortKey: 'modeShortMotor',
    descKey: 'targetMotor',
    tagline: {
      en: 'Voice commands, 64px targets, dwell click and switch scanning.',
      rw: 'Amabwiriza y\'ijwi, buto nini na gusimbuka.',
    },
  },
  cognitive: {
    mode: 'cognitive',
    icon: '🧩',
    labelKey: 'modeCognitive',
    shortKey: 'modeShortCognitive',
    descKey: 'targetCognitive',
    tagline: {
      en: 'One idea per line, reading ruler, focus view and micro-quizzes.',
      rw: 'Igitekerezo kimwe ku murongo, uburyo bworoshye.',
    },
  },
};

export const MODE_ORDER: Mode[] = ['standard', 'visual', 'hearing', 'motor', 'cognitive'];

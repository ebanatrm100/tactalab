export interface NavEntry {
  key: 'portal' | 'accessibility' | 'language';
  label: string;
  icon: string;
  /** `true` renders a plain button that opens the accessibility dialog. */
  asButton?: boolean;
  ariaLabel: string;
  onClick?: () => void;
}

export interface HeaderLanguageOption {
  value: string;
  label: string;
}

export interface HeaderProps {
  langs: HeaderLanguageOption[];
  lang: string;
  onLanguage: (value: string) => void;
  /** Opens the existing accessibility dialog. */
  onOpenAccessibility: () => void;
  t: (key: string) => string;
}
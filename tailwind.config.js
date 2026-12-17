/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: 'var(--color-navy)',
        teal: 'var(--color-teal)',
        mint: 'var(--color-mint)',
        gold: 'var(--color-gold)',
        'bg-soft': 'var(--color-bg-soft)',
        surface: 'var(--color-surface)',
        'text-main': 'var(--color-text-main)',
        'text-secondary': 'var(--color-text-secondary)',
        'app-bg': 'var(--color-app-bg)',
        'app-bg-secondary': 'var(--color-app-bg-secondary)',
        border: 'var(--color-border)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        dyslexic: ['OpenDyslexic', 'Atkinson Hyperlegible', 'Verdana', 'sans-serif'],
      },
      minHeight: {
        target: '64px',
      },
      minWidth: {
        target: '64px',
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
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

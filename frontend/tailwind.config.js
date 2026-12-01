/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        border: 'var(--border)',
        'cmr-bg': 'var(--cmr-bg)',
        text: 'var(--text)',
        muted: 'var(--text-muted)',
        accent: 'var(--accent)',
        'accent-ink': 'var(--accent-ink)',
        myo: 'var(--myo)',
        edema: 'var(--edema)',
        scar: 'var(--scar)',
      },
      fontFamily: {
        sans: ['IBM Plex Sans', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      fontSize: {
        /* All sizes in rem (1rem = 18px at html 112.5%); minimum 13.5px */
        label: ['0.75rem', { lineHeight: '1.35' }],       /* 13.5px */
        body: ['0.875rem', { lineHeight: '1.5' }],        /* 15.75px */
        panel: ['0.945rem', { lineHeight: '1.35' }],      /* ~17px */
        metric: ['1.55rem', { lineHeight: '1.15' }],      /* ~28px */
      },
    },
  },
  plugins: [],
};

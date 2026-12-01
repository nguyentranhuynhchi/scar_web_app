/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        pacs: {
          bg: '#0A0D12',
          panel: '#11161F',
          surface: '#161D29',
          hover: '#1D2738',
          border: '#202A3B',
          borderStrong: '#2D3B52',
          text: '#E6ECF5',
          sub: '#92A2BA',
          muted: '#5D6E87',
          accent: '#0EA5E9',
          myo: '#2DD4BF',
          edema: '#F59E0B',
          scar: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

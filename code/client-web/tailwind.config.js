/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        aw: {
          base: 'var(--bg-base)',
          glow: 'var(--bg-glow)',
          panel: 'var(--bg-panel)',
          surface: 'var(--surface)',
          elevated: 'var(--surface-elevated)',
          sunken: 'var(--surface-sunken)',
          border: 'var(--border)',
          text: 'var(--text)',
          muted: 'var(--text-muted)',
          accent: 'var(--accent)',
          success: 'var(--success)',
          warning: 'var(--warning)',
          danger: 'var(--danger)',
        },
        trophy: {
          platinum: 'var(--trophy-platinum)',
          gold: 'var(--trophy-gold)',
          silver: 'var(--trophy-silver)',
          bronze: 'var(--trophy-bronze)',
        },
      },
      borderRadius: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '18px',
      },
      boxShadow: {
        awCard: '0 10px 26px rgba(0, 0, 0, 0.28)',
        awDialog: '0 24px 64px rgba(0, 0, 0, 0.48)',
      },
    },
  },
  plugins: [],
};

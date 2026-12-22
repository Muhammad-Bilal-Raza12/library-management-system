import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        'bg-deep': 'var(--bg-deep)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        ink: 'var(--ink)',
        'ink-muted': 'var(--ink-muted)',
        line: 'var(--line)',
        'line-strong': 'var(--line-strong)',
        primary: 'var(--primary)',
        'primary-hover': 'var(--primary-hover)',
        'primary-soft': 'var(--primary-soft)',
        'primary-ink': 'var(--primary-ink)',
        accent: 'var(--accent)',
        'accent-ink': 'var(--accent-ink)',
        'accent-soft': 'var(--accent-soft)',
        coral: 'var(--coral)',
        'coral-ink': 'var(--coral-ink)',
        ok: 'var(--ok)',
        'ok-bg': 'var(--ok-bg)',
        'ok-line': 'var(--ok-line)',
        warn: 'var(--warn)',
        'warn-bg': 'var(--warn-bg)',
        'warn-line': 'var(--warn-line)',
        danger: 'var(--danger)',
        'danger-hover': 'var(--danger-hover)',
        'danger-bg': 'var(--danger-bg)',
        'danger-line': 'var(--danger-line)',
        'danger-ink': 'var(--danger-ink)',
        shelf: 'var(--shelf)',
        'shelf-edge': 'var(--shelf-edge)',
        'book-1': 'var(--book-1)',
        'book-2': 'var(--book-2)',
        'book-3': 'var(--book-3)',
        'book-4': 'var(--book-4)',
      },
      fontFamily: {
        display: ['var(--font-bricolage)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-source-sans)', 'system-ui', 'sans-serif'],
      },
      maxWidth: {
        page: '1360px',
      },
      boxShadow: {
        shelf: '0 14px 36px -12px var(--shadow-color)',
        pop: '0 22px 48px -16px var(--shadow-color)',
        lamp: '0 0 80px -10px rgba(245, 184, 65, 0.25)',
      },
    },
  },
  plugins: [],
};

export default config;

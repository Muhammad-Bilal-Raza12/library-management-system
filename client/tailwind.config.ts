import type { Config } from 'tailwindcss';
import tokens from '../docs/design-tokens.json';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      bg: tokens.colors.bg,
      ink: tokens.colors.ink,
      border: tokens.colors.border,
      brand: tokens.colors.brand,
      status: {
        available: tokens.colors.status.available,
        dueSoon: tokens.colors.status.dueSoon,
        overdue: tokens.colors.status.overdue,
        neutral: tokens.colors.status.neutral,
      },
    },
    fontFamily: {
      serif: ['var(--font-newsreader)', 'Georgia', 'Times New Roman', 'serif'],
      sans: ['var(--font-ibm-plex-sans)', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
    },
    fontSize: {
      xs: [tokens.typography.scale.xs, { lineHeight: '1.4' }],
      sm: [tokens.typography.scale.sm, { lineHeight: '1.5' }],
      base: [tokens.typography.scale.base, { lineHeight: '1.55' }],
      lg: [tokens.typography.scale.lg, { lineHeight: '1.35' }],
      xl: [tokens.typography.scale.xl, { lineHeight: '1.25' }],
      '2xl': [tokens.typography.scale['2xl'], { lineHeight: '1.15' }],
    },
    spacing: {
      0: '0px',
      px: '1px',
      ...tokens.spacing,
    },
    borderRadius: tokens.radius,
    boxShadow: tokens.shadow,
    transitionDuration: {
      fast: tokens.motion.fast,
      normal: tokens.motion.normal,
    },
    extend: {},
  },
  plugins: [],
};

export default config;

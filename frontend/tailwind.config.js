/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          950: '#05070d',
          900: '#080b14',
          850: '#0b1020',
          800: '#0f1526',
          700: '#161f36',
          600: '#1f2b49',
          500: '#2b3a61',
        },
        volt: {
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
        },
        neon: {
          400: '#22d3ee',
          500: '#06b6d4',
          600: '#0891b2',
        },
        ember: {
          400: '#fb923c',
          500: '#f97316',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 40px -12px rgba(139, 92, 246, 0.55)',
        'glow-cyan': '0 0 40px -12px rgba(34, 211, 238, 0.45)',
      },
      backgroundImage: {
        'hero-radial':
          'radial-gradient(60% 60% at 50% 0%, rgba(124, 58, 237, 0.28) 0%, rgba(5, 7, 13, 0) 70%)',
        'card-sheen':
          'linear-gradient(135deg, rgba(139, 92, 246, 0.12), rgba(34, 211, 238, 0.05) 45%, rgba(255,255,255,0) 70%)',
      },
      keyframes: {
        'pulse-live': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'pulse-live': 'pulse-live 1.6s ease-in-out infinite',
        'fade-up': 'fade-up 0.35s ease-out both',
      },
    },
  },
  plugins: [],
};

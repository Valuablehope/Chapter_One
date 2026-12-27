/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: {
      'xs': '475px',
      'sm': '640px',
      'md': '768px',
      'lg': '1024px',
      'xl': '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        // Primary - Warm parchment (for backgrounds)
        primary: {
          DEFAULT: '#F5F1EB',
          bg: '#F5F1EB',
        },
        // Action - buttons and switches. Follows the picked theme (themes.ts).
        // CSS variables, so opacity modifiers such as bg-action/50 do not work.
        action: {
          DEFAULT: 'var(--color-action)',
          hover:   'var(--color-action-hover)',
          active:  'var(--color-action-active)',
          on:      'var(--color-action-on)',
          soft:    'var(--color-secondary-50)',
          tint:    'var(--color-secondary-100)',
          border:  'var(--color-secondary-300)',
        },
        // Secondary - Brand Blue
        secondary: {
          50:  '#e8f1fc',
          100: '#d1e3f9',
          200: '#a3c7f3',
          300: '#75abed',
          400: '#4790e7',
          500: '#3582e2', // Base brand color
          600: '#2a68b5',
          700: '#1f4e88',
          800: '#15345b',
          900: '#0a1a2e',
          DEFAULT: '#3582e2',
        },
        // Accent - Blue tint (lighter shade for highlights)
        accent: {
          50:  '#e8f1fc',
          100: '#d1e3f9',
          200: '#a3c7f3',
          300: '#75abed',
          400: '#4790e7',
          500: '#3582e2',
          600: '#2a68b5',
          700: '#1f4e88',
          800: '#15345b',
          900: '#0a1a2e',
          DEFAULT: '#3582e2',
        },
        // Success - Emerald
        success: {
          50:  '#ECFDF5',
          100: '#D1FAE5',
          200: '#A7F3D0',
          300: '#6EE7B7',
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
          700: '#047857',
          800: '#065F46',
          900: '#064E3B',
          DEFAULT: '#10B981',
        },
        // Error - Red
        error: {
          50:  '#FEF2F2',
          100: '#FEE2E2',
          200: '#FECACA',
          300: '#FCA5A5',
          400: '#F87171',
          500: '#EF4444',
          600: '#DC2626',
          700: '#B91C1C',
          800: '#991B1B',
          900: '#7F1D1D',
          DEFAULT: '#EF4444',
        },
        // Warning - Amber
        warning: {
          50:  '#FFFBEB',
          100: '#FEF3C7',
          200: '#FDE68A',
          300: '#FCD34D',
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706',
          700: '#B45309',
          800: '#92400E',
          900: '#78350F',
          DEFAULT: '#F59E0B',
        },
        // Info - Cyan
        info: {
          50:  '#ECFEFF',
          100: '#CFFAFE',
          200: '#A5F3FC',
          300: '#67E8F9',
          400: '#22D3EE',
          500: '#06B6D4',
          600: '#0891B2',
          700: '#0E7490',
          800: '#155E75',
          900: '#164E63',
          DEFAULT: '#06B6D4',
        },
        // Sidebar specific — defaults for Classic (dark navy) theme.
        // Per-theme overrides are injected at runtime via useTheme.ts.
        sidebar: {
          bg:     '#0f1c2e',
          hover:  'rgba(255,255,255,0.08)', // subtle white tint — works on both light and dark shells
          active: '#1a2f4a',
          border: '#1c2d42',
          text:   '#a8bbd4',
          muted:  '#5d7898',
        },
      },
      fontFamily: {
        sans:    ['DM Sans', 'system-ui', 'sans-serif'],
        serif:   ['Playfair Display', 'Georgia', 'serif'],
        mono:    ['JetBrains Mono', 'Fira Code', 'monospace'],
        display: ['Playfair Display', 'Georgia', 'serif'],
      },
      spacing: {
        '18':  '4.5rem',
        '88':  '22rem',
        '128': '32rem',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        'soft':   '0 2px 15px -3px rgba(0,0,0,0.07), 0 10px 20px -2px rgba(0,0,0,0.04)',
        'medium': '0 4px 20px -2px rgba(0,0,0,0.10), 0 2px 8px -2px rgba(0,0,0,0.06)',
        'large':  '0 10px 40px -10px rgba(0,0,0,0.15), 0 4px 12px -4px rgba(0,0,0,0.10)',
        'brand':  '0 4px 14px 0 rgba(53,130,226,0.30)',
        'gold':   '0 4px 14px 0 rgba(53,130,226,0.20)',
      },
      animation: {
        'fade-in':    'fadeIn 0.2s ease-in-out',
        'fade-out':   'fadeOut 0.2s ease-in-out',
        'slide-up':   'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
        'scale-in':   'scaleIn 0.2s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'blob':       'blob 7s infinite',
        'float':      'float 3s ease-in-out infinite',
        'shimmer':    'shimmer 2s infinite',
        'spin-slow':  'spin-slow 8s linear infinite',
      },
      keyframes: {
        fadeIn:    { '0%': { opacity: '0' },                              '100%': { opacity: '1' } },
        fadeOut:   { '0%': { opacity: '1' },                              '100%': { opacity: '0' } },
        slideUp:   { '0%': { transform: 'translateY(10px)', opacity: '0' },'100%': { transform: 'translateY(0)', opacity: '1' } },
        slideDown: { '0%': { transform: 'translateY(-10px)', opacity: '0' },'100%': { transform: 'translateY(0)', opacity: '1' } },
        scaleIn:   { '0%': { transform: 'scale(0.95)', opacity: '0' },    '100%': { transform: 'scale(1)', opacity: '1' } },
        blob:      { '0%,100%': { transform: 'translate(0,0) scale(1)' }, '33%': { transform: 'translate(30px,-50px) scale(1.1)' }, '66%': { transform: 'translate(-20px,20px) scale(0.9)' } },
        float:     { '0%,100%': { transform: 'translateY(0px)' },          '50%': { transform: 'translateY(-10px)' } },
        shimmer:   { '0%': { transform: 'translateX(-100%)' },             '100%': { transform: 'translateX(100%)' } },
        'spin-slow': { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } },
      },
      transitionDuration: {
        '150': '150ms',
        '200': '200ms',
        '300': '300ms',
      },
    },
  },
  plugins: [],
}

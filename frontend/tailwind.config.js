/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent: '#F59E0B',
        'on-accent': '#1F2937',
        charcoal: '#1F2937',
        'charcoal-deep': '#18202C',
        'surface-light': '#F9FAFB',
        cream: '#FEF3C7',
        success: '#059669',
        'text-dark': '#D1D5DB',
        'accent-strong': '#B45309',
      },
      fontFamily: {
        sans: ['Vazirmatn', 'sans-serif'],
      },
      keyframes: {
        'drawer-in': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
      },
      animation: {
        'drawer-in': 'drawer-in 220ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}

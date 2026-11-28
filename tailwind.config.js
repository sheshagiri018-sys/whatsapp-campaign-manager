/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#effcf4',
          100: '#d6f7e3',
          200: '#aeeec9',
          300: '#76e0a6',
          400: '#25d366',
          500: '#1fb85a',
          600: '#128c7e',
          700: '#0d7366',
          800: '#075e54',
          900: '#054a42',
        },
        navy: {
          700: '#1b2a47',
          800: '#121e36',
          900: '#0b1426',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 2px 8px rgba(15, 23, 42, 0.04)',
        pop: '0 10px 30px rgba(15, 23, 42, 0.18)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out',
      },
    },
  },
  plugins: [],
};

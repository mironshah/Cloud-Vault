/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f1f5ee',
          100: '#e2ebdd',
          200: '#c7d9be',
          300: '#a6c29b',
          400: '#83a977',
          500: '#648759',
          600: '#4e6f47',
          700: '#405c3b',
          800: '#334a32',
          900: '#293d2d',
          950: '#17251f',
        }
      }
    },
  },
  plugins: [],
}


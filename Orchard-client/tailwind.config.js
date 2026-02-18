/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        orchard: {
          forest: 'var(--orchard-forest)',
          sage: 'var(--orchard-sage)',
          moss: 'var(--orchard-moss)',
          cream: 'var(--orchard-cream)',
          bark: 'var(--orchard-bark)',
          parchment: 'var(--orchard-parchment)',
          gold: 'var(--orchard-gold)',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-serif)', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};






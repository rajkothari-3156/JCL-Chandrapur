/** @type {import('tailwindcss').Config} */
// JCL 2026 design tokens — dark navy base with JCL teal (primary) and gold (accent).
// Generated with the ui-ux-pro-max design-system workflow (Vibrant & Block-based,
// Bebas Neue + Source Sans 3), adapted to the existing JCL brand colours.
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#0B1220',        // page background
        surface: {
          DEFAULT: '#111A2E',  // cards
          2: '#16223A',        // raised / table header / inputs
          3: '#1D2B47',        // hover
        },
        line: '#26344F',       // borders
        fg: '#F8FAFC',         // primary text
        muted: '#A7B4C8',      // secondary text (≥4.5:1 on surface)
        brand: {
          DEFAULT: '#14B8A6',
          strong: '#0D9488',
          soft: '#5EEAD4',
        },
        gold: {
          DEFAULT: '#FBBF24',
          strong: '#F59E0B',
          soft: '#FDE68A',
        },
        // legacy aliases so older class names keep working with the new palette
        cricket: {
          green: '#0D9488',
          lightgreen: '#14B8A6',
          gold: '#FBBF24',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Impact', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      letterSpacing: {
        display: '0.02em',
      },
    },
  },
  plugins: [],
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        newsprint: "rgb(var(--color-newsprint) / <alpha-value>)",
        newsprintWarm: "rgb(var(--color-newsprint-warm) / <alpha-value>)",
        newsprintDeep: "rgb(var(--color-newsprint-deep) / <alpha-value>)",
        ink: "rgb(var(--color-ink) / <alpha-value>)",
        inkMuted: "rgb(var(--color-ink-muted) / <alpha-value>)",
        ruleLine: "rgb(var(--color-rule-line) / <alpha-value>)",
        rust: "rgb(var(--color-rust) / <alpha-value>)",
        rustHover: "rgb(var(--color-rust-hover) / <alpha-value>)"
      },
      fontFamily: {
        serif: ['"Playfair Display"', '"Cormorant Garamond"', "Georgia", "serif"],
        crest: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ['"Inter"', "-apple-system", "BlinkMacSystemFont", "sans-serif"]
      }
    }
  },
  plugins: []
};

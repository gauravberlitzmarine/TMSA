/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./tanker-operator/index.html", "./tanker-operator/src/**/*.js", "./all-elements/index.html", "./all-elements/src/**/*.js"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        display: ["Space Grotesk", "system-ui", "sans-serif"],
        body: ["Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "monospace"],
      },
    },
  },
  plugins: [],
};

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Manrope", "system-ui", "sans-serif"] },
      colors: { ink: "#1b2330", paper: "#f5f6f8", teal: { 600: "#0f766e", 700: "#0b5f58" } },
    },
  },
  plugins: [],
};

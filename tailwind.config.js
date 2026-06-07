/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  // 核心：添加重要性前缀或使用 strategy 避免与 MUI 冲突
  important: '#root', 
  theme: {
    extend: {},
  },
  plugins: [],
}
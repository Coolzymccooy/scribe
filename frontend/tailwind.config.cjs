/** @type {import('tailwindcss').Config} */
const teal = {50:'#eaf4f2',100:'#d8efec',200:'#b7e1df',300:'#82d3d8',400:'#47b4bd',500:'#1295a1',600:'#087c85',700:'#056973',800:'#17535a',900:'#203d3e',950:'#162728'};
const neutral = {50:'#f7f7f3',100:'#f1f2ee',200:'#e1e5df',300:'#cbd1ca',400:'#a5afaa',500:'#626a67',600:'#505955',700:'#39413e',800:'#2a2f2e',900:'#222626',950:'#191c1c'};
module.exports = {
  darkMode: 'class',
  content: ['./index.html','./src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: {
    fontFamily: { sans: ['Inter','system-ui','sans-serif'] },
    colors: { slate: neutral, violet: teal, purple: teal, indigo: teal, fuchsia: teal, surface: { DEFAULT:'#222626',deep:'#191c1c' } },
  } },
  plugins: [],
};

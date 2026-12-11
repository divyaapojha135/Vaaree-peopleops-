import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: {
      sage: { 50:'#fdf7f3',100:'#f6e9e1',200:'#ead3c6',300:'#d3b4a4',400:'#ac8f82',500:'#85695d',600:'#8a1126',700:'#6b1020',800:'#4d0c18',900:'#241013' },
      brand: { 50:'#fff9e0',100:'#fff0b3',200:'#ffe580',300:'#ffd84d',400:'#fdc83f',500:'#e6ac0a',600:'#b88600' },
      ivory: { 50:'#fffcfa', 100:'#fff4ec', 200:'#fbe3d3', 300:'#f4cdb6' },
    },
    fontFamily: { sans: ['Inter','ui-sans-serif','system-ui','sans-serif'], serif: ['Lora','Georgia','serif'] },
  }},
  plugins: [],
} satisfies Config;

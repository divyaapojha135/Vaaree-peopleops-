import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: {
      sage: { 50:'#f4f7f2',100:'#e6ede2',200:'#cddbc6',300:'#adc4a3',400:'#8aa97e',500:'#6b8e5f',600:'#55744b',700:'#445c3d',800:'#384a33',900:'#2f3d2b' },
      ivory: { 50:'#fffef9', 100:'#fbf8ee', 200:'#f5f0e0', 300:'#ebe3cb' },
    },
    fontFamily: { sans: ['Inter','ui-sans-serif','system-ui','sans-serif'] },
  }},
  plugins: [],
} satisfies Config;

import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/{src,portal}/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'midnight-navy': '#081620',
        'deep-navy': '#0D2533',
        'qrio-teal': '#00C2B8',
        'aqua-teal': '#49E0D2',
        'deep-teal': '#008F8A',
        'warm-gold': '#D4AF37',
        champagne: '#E7C873',
        'brand-white': '#F8FAFA',
        success: '#38C98A',
        warning: '#F2B84B',
        error: '#F16B6B',
      },
      fontFamily: {
        heading: ['Poppins', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;

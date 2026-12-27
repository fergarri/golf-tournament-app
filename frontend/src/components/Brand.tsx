import '@fontsource-variable/overpass';

/** Marca Golfero para las pantallas públicas de inicio y login (sobre fondo verde). */
const Brand = () => (
  <span className="inline-flex items-center gap-2 text-white">
    <svg viewBox="8 4 20 25" className="h-7 w-6" aria-hidden="true">
      <path fill="var(--color-tee)" d="M12 7h13l-4.2 5.2L25 17.4H12z" />
      <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 6.5v19" />
      <circle cx="12" cy="26" r="1.5" fill="currentColor" />
    </svg>
    <span className="text-xl font-bold leading-none">Golfero</span>
  </span>
);

export default Brand;

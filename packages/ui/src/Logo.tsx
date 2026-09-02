/** Transparent 3D Q+D mark — path must exist in each app's `public/` folder */
export const LOGO_MARK_SRC = '/images/brand/qriodine-mark.png?v=3';

export function Logo({
  className = '',
  src = LOGO_MARK_SRC,
}: {
  className?: string;
  src?: string;
}) {
  return (
    <span className={`logo-mark relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <span className="logo-mark__splash" aria-hidden />
      <img
        src={src}
        alt=""
        className="logo-mark__img relative z-[1] h-full w-auto max-w-none object-contain object-left"
        decoding="async"
        aria-hidden
      />
    </span>
  );
}

export function LogoWordmark({
  className = '',
  markSrc = LOGO_MARK_SRC,
}: {
  className?: string;
  markSrc?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 sm:gap-3 ${className}`}>
      <Logo src={markSrc} className="h-9 sm:h-10" />
      <span className="flex flex-col justify-center leading-none">
        <span className="font-heading text-[1.125rem] font-bold tracking-tight sm:text-xl">
          <span className="text-[var(--color-white)]">Qrio</span>
          <span className="text-[var(--color-qrio-teal)]">Dine</span>
        </span>
        <span
          className="mt-1.5 text-[0.5rem] font-medium uppercase tracking-[0.28em] text-[var(--color-medium-gray)] sm:text-[0.5625rem]"
        >
          Digital Dining Solutions
        </span>
      </span>
    </span>
  );
}

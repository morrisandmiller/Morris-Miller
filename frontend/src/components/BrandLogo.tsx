interface BrandLogoProps {
  variant?: "header" | "auth" | "footer";
}

export function BrandLogo({ variant = "header" }: BrandLogoProps) {
  const wordClass = variant === "header"
    ? "text-[19px] min-[380px]:text-[20px] sm:text-[26px] tracking-[0.12em] min-[380px]:tracking-[0.16em] sm:tracking-[0.18em]"
    : variant === "footer"
      ? "text-[18px] sm:text-[20px] tracking-[0.16em]"
      : "text-[19px] sm:text-[23px] tracking-[0.16em]";
  const mountainClass = variant === "header"
    ? "h-5 w-8 min-[380px]:h-[22px] min-[380px]:w-9 sm:h-7 sm:w-11"
    : variant === "footer"
      ? "h-5 w-8 sm:h-6 sm:w-9"
      : "h-5 w-8 sm:h-6 sm:w-10";

  return (
    <span className="brand-logo inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-ink">
      <span className={`font-crest font-medium leading-none ${wordClass}`}>
        MORRIS
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 48 28"
        className={`${mountainClass} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M1 26 16 8l6 7L29 2l18 24M10 26l10-12 5 6 5-7 11 13M26 8l3 4" />
      </svg>
      <span className={`font-crest font-medium leading-none ${wordClass}`}>
        MILLER
      </span>
    </span>
  );
}

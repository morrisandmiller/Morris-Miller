interface StarRatingProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: "sm" | "md";
  label?: string;
}

export function StarRating({
  value,
  onChange,
  size = "sm",
  label = "Rating"
}: StarRatingProps) {
  const starSize = size === "md" ? "w-5 h-5" : "w-3.5 h-3.5";

  if (!onChange) {
    return (
      <div className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= Math.round(value);
          return (
            <svg
              key={star}
              className={`${starSize} ${filled ? "text-rust" : "text-ruleLine"}`}
              viewBox="0 0 24 24"
              fill={filled ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path
                strokeLinejoin="round"
                d="M12 3.5l2.6 5.3 5.9.8-4.2 4.1 1 5.8L12 16.8l-5.3 2.7 1-5.8-4.2-4.1 5.9-.8L12 3.5z"
              />
            </svg>
          );
        })}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= value;
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={star === value}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
            onClick={() => onChange(star)}
            className={`p-0.5 transition-colors cursor-pointer ${
              active ? "text-rust" : "text-ruleLine hover:text-rust/70"
            }`}
          >
            <svg
              className={starSize}
              viewBox="0 0 24 24"
              fill={active ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path
                strokeLinejoin="round"
                d="M12 3.5l2.6 5.3 5.9.8-4.2 4.1 1 5.8L12 16.8l-5.3 2.7 1-5.8-4.2-4.1 5.9-.8L12 3.5z"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

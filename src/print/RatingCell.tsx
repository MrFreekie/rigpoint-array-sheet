// The rating cell of the rigging summary. A rating the report's total array weight is over starts with a warning sign (OVER_RATING_SIGN),
// drawn here as a red triangle with an exclamation mark that reads without colour, on the screen and in the print view. The PDF draws the same sign by hand.

import { splitRatingSign } from '../engine/sheet';

export function RatingCell({ text }: { text: string }) {
  const { over, text: rating } = splitRatingSign(text);
  if (!over) return <>{rating}</>;
  return (
    <span className="rating-over" role="img" aria-label={`Warning, ${rating}`}>
      <svg className="rating-sign" viewBox="0 0 12 11" aria-hidden="true">
        <path d="M6 1.2 L11 10 H1 Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M6 4.3 V6.9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="6" cy="8.5" r="0.75" fill="currentColor" />
      </svg>{' '}
      {rating}
    </span>
  );
}

import React from 'react';

interface TennisLogoProps {
  /** Size of the drawing, e.g. "w-[22px]" */
  className?: string;
}

/** Tennis racket and ball. Draws in the current text color. */
const TennisLogo: React.FC<TennisLogoProps> = ({ className = 'w-[22px]' }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    data-testid="tennis-logo"
  >
    <g transform="rotate(-45 9 9)">
      <ellipse cx="9" cy="9" rx="5" ry="6.5" />
      <path d="M9 2.5v13M4 9h10" strokeWidth="1" />
    </g>
    <path d="M13.6 13.6L20.5 20.5" strokeWidth="2.2" />
    <circle cx="18" cy="6" r="3.2" />
    <path d="M15.1 5.2c1.6 1.6 4.2 1.6 5.8 0" strokeWidth="1.2" />
  </svg>
);

export default TennisLogo;
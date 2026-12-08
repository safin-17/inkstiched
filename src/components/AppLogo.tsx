import React from 'react';

export const AppLogo: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="n3Grad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3b82f6" />
        <stop offset="100%" stopColor="#4f46e5" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#n3Grad)" />
    {/* Flowing ink stroke */}
    <path
      d="M16 46C22 46 25 40 31 40C37 40 39 45 48 45"
      stroke="#38bdf8"
      strokeWidth="4"
      strokeLinecap="round"
    />
    {/* Stylus nib */}
    <path
      d="M21 41L24.5 31.5L43 13C44.5 11.5 47 11.5 48.5 13L50 14.5C51.5 16 51.5 18.5 50 20L31.5 38.5L21 41Z"
      fill="#ffffff"
    />
    <path d="M24.5 31.5L31.5 38.5" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
    {/* Subtle '3' badge */}
    <text
      x="15"
      y="25"
      fill="#ffffff"
      fillOpacity="0.92"
      fontFamily="Segoe UI, sans-serif"
      fontWeight="700"
      fontSize="16"
    >
      3
    </text>
  </svg>
);

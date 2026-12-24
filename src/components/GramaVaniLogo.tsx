import React, { useState } from 'react';

export const GramaVaniLogo: React.FC = () => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <svg
        viewBox="0 0 40 40"
        role="img"
        aria-label="GramaVani (Oor-Kural) Emblem"
        className="w-9 h-9 rounded-full shrink-0 drop-shadow-[0_2px_6px_rgba(16,185,129,0.28)] transition-transform duration-200 hover:scale-105"
      >
        <defs>
          <linearGradient id="gvCrestBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#065f46" />
            <stop offset="55%" stopColor="#047857" />
            <stop offset="100%" stopColor="#022c22" />
          </linearGradient>
          <linearGradient id="gvGoldRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="48%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#fef08a" />
          </linearGradient>
          <linearGradient id="gvLeaf" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#6ee7b7" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="19" fill="url(#gvCrestBg)" stroke="url(#gvGoldRing)" strokeWidth="2" />
        <circle cx="20" cy="20" r="15.5" fill="none" stroke="#fde68a" strokeOpacity="0.35" strokeWidth="0.75" />
        {/* Stylized leaf accent curving beneath the microphone */}
        <path
          d="M11 26.5C13.2 21.8 18.4 20.5 23.8 22.8C20.2 26.4 15.2 28.4 11 26.5Z"
          fill="url(#gvLeaf)"
          opacity="0.92"
        />
        <path
          d="M29 25.5C27.2 22.2 23.6 21.4 20.4 23.2C22.8 26 26.2 27.1 29 25.5Z"
          fill="url(#gvGoldRing)"
          opacity="0.88"
        />
        {/* Metallic gold microphone capsule and cradle */}
        <rect x="16.75" y="9.5" width="6.5" height="11" rx="3.25" fill="url(#gvGoldRing)" />
        <path
          d="M13.5 17.5C13.5 21.1 16.4 24 20 24C23.6 24 26.5 21.1 26.5 17.5"
          fill="none"
          stroke="url(#gvGoldRing)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line x1="20" y1="24" x2="20" y2="29" stroke="url(#gvGoldRing)" strokeWidth="2" strokeLinecap="round" />
        <line x1="16.25" y1="29.5" x2="23.75" y2="29.5" stroke="url(#gvGoldRing)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <img
      src="/gramavani-logo.png"
      alt="GramaVani (Oor-Kural) Emblem"
      onError={() => setImgError(true)}
      className="w-9 h-9 rounded-full object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(16,185,129,0.28)] transition-transform duration-200 hover:scale-105"
    />
  );
};

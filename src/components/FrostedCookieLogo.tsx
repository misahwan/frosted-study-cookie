interface FrostedCookieLogoProps {
  size?: number;
}

export function FrostedCookieLogo({ size = 44 }: FrostedCookieLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="cookie-logo-svg"
    >
      <defs>
        <radialGradient id="fscCookieBase" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#eec48f" />
          <stop offset="100%" stopColor="#c98d4e" />
        </radialGradient>
        <linearGradient id="fscFrosting" x1="14" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f4faff" />
          <stop offset="55%" stopColor="#cde9fb" />
          <stop offset="100%" stopColor="#a4d5f5" />
        </linearGradient>
      </defs>
      {/* Scalloped baked sugar cookie */}
      <path
        d="M32 3.5c2.7 0 4.8 1.9 7.2 2.6 2.5.7 5.2-.1 7.2 1.4 2.1 1.5 2.7 4.3 4.5 6.1 1.8 1.8 4.6 2.4 6.1 4.5 1.5 2 1.2 4.7 1.9 7.2.7 2.4 2.6 4.5 2.6 7.2s-1.9 4.8-2.6 7.2c-.7 2.5-.4 5.2-1.9 7.2-1.5 2.1-4.3 2.7-6.1 4.5-1.8 1.8-2.4 4.6-4.5 6.1-2 1.5-4.7.7-7.2 1.4-2.4.7-4.5 2.6-7.2 2.6s-4.8-1.9-7.2-2.6c-2.5-.7-5.2.1-7.2-1.4-2.1-1.5-2.7-4.3-4.5-6.1-1.8-1.8-4.6-2.4-6.1-4.5-1.5-2-.7-4.7-1.4-7.2C5.4 36.8 3.5 34.7 3.5 32s1.9-4.8 2.6-7.2c.7-2.5-.1-5.2 1.4-7.2 1.5-2.1 4.3-2.7 6.1-4.5 1.8-1.8 2.4-4.6 4.5-6.1 2-1.5 4.7-.7 7.2-1.4C27.2 5.4 29.3 3.5 32 3.5Z"
        fill="url(#fscCookieBase)"
        stroke="#b6793b"
        strokeWidth="1.8"
      />
      {/* Baby blue frosted icing */}
      <path
        d="M32 9.5c2.2 0 4 1.5 5.9 2.1 2 .6 4.3-.1 5.9 1.1 1.7 1.2 2.2 3.5 3.7 5 1.5 1.5 3.8 2 5 3.7 1.2 1.6.9 3.9 1.5 5.9.6 1.9 2.1 3.7 2.1 5.9s-1.5 4-2.1 5.9c-.6 2-.3 4.3-1.5 5.9-1.2 1.7-3.5 2.2-5 3.7-1.5 1.5-2 3.8-3.7 5-1.6 1.2-3.9.5-5.9 1.1-1.9.6-3.7 2.1-5.9 2.1s-4-1.5-5.9-2.1c-2-.6-4.3.1-5.9-1.1-1.7-1.2-2.2-3.5-3.7-5-1.5-1.5-3.8-2-5-3.7-1.2-1.6-.5-3.9-1.1-5.9-.6-1.9-2.1-3.7-2.1-5.9s1.5-4 2.1-5.9c.6-2-.1-4.3 1.1-5.9 1.2-1.7 3.5-2.2 5-3.7 1.5-1.5 2-3.8 3.7-5 1.6-1.2 3.9-.5 5.9-1.1 1.9-.6 3.7-2.1 5.9-2.1Z"
        fill="url(#fscFrosting)"
        stroke="#ffffff"
        strokeWidth="1.5"
      />
      {/* Glossy icing highlight */}
      <path
        d="M19 18.5c3.5-3 8-4.5 13-4.5 3.2 0 6.2.6 8.8 1.8"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Piped snowflake */}
      <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <line x1="32" y1="18" x2="32" y2="46" />
        <line x1="19.9" y1="25" x2="44.1" y2="39" />
        <line x1="44.1" y1="25" x2="19.9" y2="39" />
        <path d="M29 21.5 32 24.5 35 21.5" />
        <path d="M29 42.5 32 39.5 35 42.5" />
        <path d="M21.5 28.5 25.5 27.8 24.5 23.8" />
        <path d="M42.5 35.5 38.5 36.2 39.5 40.2" />
        <path d="M39.5 23.8 38.5 27.8 42.5 28.5" />
        <path d="M24.5 40.2 25.5 36.2 21.5 35.5" />
      </g>
      <circle cx="32" cy="32" r="2.6" fill="#6fb9eb" stroke="#ffffff" strokeWidth="1.4" />
      <circle cx="20.5" cy="18.5" r="1.4" fill="#ffffff" />
      <circle cx="44" cy="19" r="1.3" fill="#6fb9eb" />
      <circle cx="45.5" cy="44" r="1.4" fill="#ffffff" />
      <circle cx="19" cy="44.5" r="1.3" fill="#6fb9eb" />
    </svg>
  );
}

import React from 'react';
import type { UpgradeId } from '../game/types';

export function TitleEmblemSvg() {
  return (
    <svg
      viewBox="0 0 380 124"
      className="w-full max-w-[360px] h-auto"
      role="img"
      aria-label="Frost and Plow — Alpine Snow-Plowing Tycoon"
    >
      {/* Alpine mountain crest & snowplow silhouette badge */}
      <g transform="translate(8, 10)">
        <path
          d="M10 46 L34 10 L52 34 L66 16 L88 46 Z"
          fill="#26384d"
          stroke="#131c28"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M25 24 L34 10 L42 22 L37 25 L34 21 L30 26 Z"
          fill="#f4f8fe"
        />
        <path
          d="M59 25 L66 16 L73 25 L69 27 L66 23 L62 27 Z"
          fill="#f4f8fe"
        />
        {/* Stylized crimson plow truck emblem */}
        <rect
          x="22"
          y="42"
          width="36"
          height="16"
          rx="3"
          fill="#c83e31"
          stroke="#131c28"
          strokeWidth="2.5"
        />
        <rect x="40" y="45" width="12" height="7" rx="1.5" fill="#9bc2e6" />
        {/* Golden curved plow blade */}
        <path
          d="M60 44 Q74 49 66 61 L57 61 Q64 51 58 46 Z"
          fill="#f2b729"
          stroke="#131c28"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Wheels */}
        <circle cx="31" cy="60" r="6" fill="#1d232b" stroke="#e6dcc8" strokeWidth="2" />
        <circle cx="49" cy="60" r="6" fill="#1d232b" stroke="#e6dcc8" strokeWidth="2" />
        {/* Brass underline rule */}
        <line x1="8" y1="74" x2="86" y2="74" stroke="#e8b85c" strokeWidth="2.5" strokeLinecap="round" />
      </g>

      {/* Bespoke serif display title lockup */}
      <g transform="translate(110, 48)">
        <text
          x="0"
          y="0"
          fill="#fbf6ec"
          stroke="#141e2c"
          strokeWidth="5"
          paintOrder="stroke fill"
          style={{
            fontFamily: 'Fraunces, Georgia, serif',
            fontSize: '42px',
            fontWeight: 700,
            letterSpacing: '-0.02em',
          }}
        >
          FROST
        </text>
        <text
          x="0"
          y="40"
          fill="#f5c258"
          stroke="#141e2c"
          strokeWidth="5"
          paintOrder="stroke fill"
          style={{
            fontFamily: 'Fraunces, Georgia, serif',
            fontSize: '36px',
            fontWeight: 700,
            letterSpacing: '0.01em',
          }}
        >
          &amp; PLOW
        </text>
        <text
          x="2"
          y="62"
          fill="#d7e3f0"
          stroke="#141e2c"
          strokeWidth="3"
          paintOrder="stroke fill"
          style={{
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: '12px',
            fontWeight: 600,
            letterSpacing: '0.16em',
          }}
        >
          ALPINE SNOW TYCOON
        </text>
      </g>
    </svg>
  );
}

export function CoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#e5a934" stroke="#182230" strokeWidth="2" />
      <circle cx="12" cy="12" r="6.8" fill="#f7cf6a" stroke="#a66f14" strokeWidth="1.2" />
      <path
        d="M12 7.5V16.5M14.3 9.7C14.3 8.8 13.3 8.3 12 8.3C10.7 8.3 9.8 8.9 9.8 9.8C9.8 10.8 10.8 11.2 12 11.6C13.3 12 14.3 12.5 14.3 13.7C14.3 14.8 13.3 15.5 12 15.5C10.6 15.5 9.7 14.9 9.6 14"
        fill="none"
        stroke="#6b4408"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SnowflakeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function UpgradeIcon({
  id,
  className = 'w-5 h-5',
}: {
  id: UpgradeId;
  className?: string;
}) {
  switch (id) {
    case 'blade':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M3 15L7 7h10l4 8v3H3v-3z"
            fill="#f2b729"
            stroke="#16202e"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M6 12h12M8 15h8" stroke="#16202e" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'engine':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"
            fill="#f07b3f"
            stroke="#16202e"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'salt':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 3l6 6-6 12-6-12 6-6z"
            fill="#f5d57a"
            stroke="#16202e"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="10" r="1.8" fill="#8b5a14" />
        </svg>
      );
    case 'combo':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2c2 4 6 5.5 6 11a6 6 0 11-12 0c0-3 1.8-5.5 3.2-7.2.4 1.8 1.5 2.7 2.8 2.7C12 6 11.4 4.2 12 2z"
            fill="#ff9838"
            stroke="#16202e"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'helpers':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect
            x="4"
            y="8"
            width="13"
            height="9"
            rx="2"
            fill="#43b0ab"
            stroke="#16202e"
            strokeWidth="1.8"
          />
          <path
            d="M18 10l3 2v5h-3v-7z"
            fill="#f2b729"
            stroke="#16202e"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="18" r="2.2" fill="#16202e" />
          <circle cx="14" cy="18" r="2.2" fill="#16202e" />
        </svg>
      );
  }
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M4 9v6h4l5 4V5L8 9H4z"
        fill="currentColor"
      />
      {muted ? (
        <path
          d="M16 9l5 6M21 9l-5 6"
          stroke="#f58a7a"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

export function ZoomIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <circle
        cx="11"
        cy="11"
        r="6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

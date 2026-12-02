'use client';

import React from 'react';

interface VeliFactsLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  showBadge?: boolean;
  className?: string;
}

export function VeliFactsLogo({
  size = 'md',
  showWordmark = true,
  showBadge = true,
  className = ''
}: VeliFactsLogoProps) {
  // Dimensions for emblem
  const dimMap = {
    xs: { box: 'w-6 h-6', px: 24, font: 'text-xs', badge: 'text-[9px]' },
    sm: { box: 'w-7 h-7', px: 28, font: 'text-sm', badge: 'text-[9px]' },
    md: { box: 'w-8 h-8', px: 32, font: 'text-[15px]', badge: 'text-[10px]' },
    lg: { box: 'w-10 h-10', px: 40, font: 'text-lg', badge: 'text-[11px]' },
    xl: { box: 'w-12 h-12', px: 48, font: 'text-xl', badge: 'text-xs' }
  };

  const { box, px, font, badge } = dimMap[size];

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Precision Faceted Shield Emblem */}
      <div
        className={`${box} relative flex items-center justify-center rounded-xl overflow-hidden transition-transform duration-300 group-hover:scale-105 shadow-sm`}
        style={{
          background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 55%, #4f46e5 100%)',
          boxShadow: '0 2px 10px -2px rgba(14, 165, 233, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.35)'
        }}
      >
        <svg
          width={px}
          height={px}
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full p-1.5"
        >
          <defs>
            {/* Ambient inner glow */}
            <radialGradient id="vf-ambient-glow" cx="50%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            
            {/* Luminous check stroke gradient */}
            <linearGradient id="vf-check-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>

            {/* Facet gradients */}
            <linearGradient id="vf-facet-l" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="vf-facet-r" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          {/* Ambient Lighting Overlay */}
          <rect width="36" height="36" fill="url(#vf-ambient-glow)" />

          {/* 3D Faceted Shield - Left Half */}
          <path
            d="M18 5.5 L8.5 9.8 C8.5 19.5 12.5 26.5 18 30.5 V5.5 Z"
            fill="url(#vf-facet-l)"
          />

          {/* 3D Faceted Shield - Right Half */}
          <path
            d="M18 5.5 L27.5 9.8 C27.5 19.5 23.5 26.5 18 30.5 V5.5 Z"
            fill="url(#vf-facet-r)"
          />

          {/* Shield Outer Precision Bevel Stroke */}
          <path
            d="M18 5.5 L27.5 9.8 C27.5 19.5 23.5 26.5 18 30.5 C12.5 26.5 8.5 19.5 8.5 9.8 L18 5.5 Z"
            stroke="white"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.75"
          />

          {/* Inner Geometric Safety Arc (Speed / Verification ring accent) */}
          <path
            d="M12.5 11.5 C14 10.8 16 10.3 18 10.3 C20 10.3 22 10.8 23.5 11.5"
            stroke="white"
            strokeWidth="1"
            strokeLinecap="round"
            strokeOpacity="0.4"
          />

          {/* Dynamic Velocity "V" & Fact Checkmark (Aerodynamic & Crisp) */}
          <path
            d="M12.8 17.6 L16.8 21.6 L23.6 13.8"
            stroke="url(#vf-check-grad)"
            strokeWidth="2.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Precision Hard-Evidence Core Node (RFC / Deterministic focal point) */}
          <circle cx="16.8" cy="21.6" r="1.3" fill="white" />
        </svg>
      </div>

      {/* Modern Wordmark */}
      {showWordmark && (
        <div className="flex items-center gap-2">
          <span className={`font-bold tracking-tight ${font} text-zinc-950 dark:text-white flex items-center`}>
            <span>Veli</span>
            <span className="bg-gradient-to-r from-sky-500 to-indigo-500 bg-clip-text text-transparent font-black">
              Facts
            </span>
          </span>

          {showBadge && (
            <span
              className={`hidden sm:inline-flex items-center font-mono uppercase tracking-widest px-1.5 py-0.5 rounded border border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400 ${badge}`}
            >
              v6.0
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default VeliFactsLogo;

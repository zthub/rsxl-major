import React from 'react';

// --- Bomb Game Assets ---
export const BombIcon: React.FC<{ number: number; isTarget: boolean; onClick?: () => void; className?: string }> = ({ number, isTarget, onClick, className }) => (
  <div 
    onClick={onClick}
    className={`relative cursor-pointer group transition-transform active:scale-95 ${className}`}
  >
    <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-lg">
      {/* Fuse */}
      <path d="M50 15 Q60 5 70 10" stroke="#F59E0B" strokeWidth="4" fill="none" />
      <circle cx="70" cy="10" r="3" fill="#EF4444" className="animate-pulse" />
      
      {/* Bomb Body */}
      <circle cx="50" cy="55" r="40" fill="#374151" />
      <circle cx="35" cy="40" r="8" fill="white" opacity="0.2" />
      
      {/* Digital Screen */}
      <rect x="25" y="40" width="50" height="30" rx="4" fill="#1F2937" stroke="#4B5563" strokeWidth="2" />
    </svg>
    {/* Number Overlay */}
    <div className="absolute inset-0 flex items-center justify-center pt-3 pointer-events-none">
      <span className="text-green-500 font-mono font-bold text-base sm:text-lg md:text-2xl lg:text-3xl tracking-widest drop-shadow-md">
        {number}
      </span>
    </div>
  </div>
);

// --- Chicks Game Assets ---
export const ChickIcon: React.FC<{ onClick?: () => void; className?: string }> = ({ onClick, className }) => (
  <div onClick={onClick} className={`cursor-pointer transition-transform hover:scale-105 ${className}`}>
    <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md">
      {/* Body - Brownish Orange */}
      <path d="M20 80 Q10 50 30 30 Q50 10 70 30 Q90 50 80 80 Z" fill="#D97706" />
      {/* Wing */}
      <path d="M70 50 Q80 60 70 70" fill="none" stroke="#92400E" strokeWidth="3" />
      {/* Eyes - Cute and wide */}
      <circle cx="40" cy="45" r="4" fill="white" />
      <circle cx="40" cy="45" r="2" fill="black" />
      <circle cx="65" cy="45" r="4" fill="white" />
      <circle cx="65" cy="45" r="2" fill="black" />
      
      {/* Beak - Small Triangle (The subtle difference) */}
      <path d="M48 52 L52 52 L50 58 Z" fill="#FDBA74" stroke="#C2410C" strokeWidth="1" />
      
      {/* Feet */}
      <path d="M35 80 L35 90 M40 80 L40 90" stroke="#92400E" strokeWidth="3" />
      <path d="M60 80 L60 90 M65 80 L65 90" stroke="#92400E" strokeWidth="3" />
    </svg>
  </div>
);

export const EagleIcon: React.FC<{ onClick?: () => void; className?: string }> = ({ onClick, className }) => (
  <div onClick={onClick} className={`cursor-pointer transition-transform hover:scale-105 ${className}`}>
    <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md">
      {/* Body - Same as chick */}
      <path d="M20 80 Q10 50 30 30 Q50 10 70 30 Q90 50 80 80 Z" fill="#D97706" />
      {/* Wing - Same as chick */}
      <path d="M70 50 Q80 60 70 70" fill="none" stroke="#92400E" strokeWidth="3" />
      {/* Eyes - Same as chick */}
      <circle cx="40" cy="45" r="4" fill="white" />
      <circle cx="40" cy="45" r="2" fill="black" />
      <circle cx="65" cy="45" r="4" fill="white" />
      <circle cx="65" cy="45" r="2" fill="black" />
      
      {/* Beak - Hooked but small and muted (the only difference from chick) */}
      <path d="M48.4 52.3 Q52.2 46.8 56.6 52.3 Q59.4 57.8 52 63.3 Q48.4 57.8 48.4 52.3" fill="#B45309" stroke="#92400E" strokeWidth="1" />
      
      {/* Feet - Same as chick */}
      <path d="M35 80 L35 90 M40 80 L40 90" stroke="#92400E" strokeWidth="3" />
      <path d="M60 80 L60 90 M65 80 L65 90" stroke="#92400E" strokeWidth="3" />
    </svg>
  </div>
);

export const Arrow: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 60" className={className}>
    <line x1="12" y1="60" x2="12" y2="10" stroke="#5D4037" strokeWidth="4" />
    <path d="M12 0 L4 15 L12 12 L20 15 Z" fill="#9CA3AF" />
    <path d="M4 55 L20 55" stroke="#8B4513" strokeWidth="2" />
    <path d="M4 50 L20 50" stroke="#8B4513" strokeWidth="2" />
  </svg>
);

// --- Beans Game Assets ---
export const DateIcon: React.FC<{ onClick?: () => void; className?: string; faintMark?: boolean }> = ({ onClick, className, faintMark }) => (
    <div onClick={onClick} className={`cursor-pointer ${className}`}>
        <svg viewBox="0 0 100 60" className="w-full h-full drop-shadow-sm transition-transform hover:scale-105">
            {/* Simple Red Oval for Red Date (Jujube) */}
            <ellipse cx="50" cy="30" rx="45" ry="25" fill="#991B1B" />
            <path d="M20 20 Q50 5 80 20" stroke="rgba(255,255,255,0.1)" strokeWidth="3" fill="none" />
            {/* 弱种脐干扰：形似目标种脐但更小、更暗，避免目标豆独一无二 */}
            {faintMark && <ellipse cx="50" cy="20" rx="6" ry="2" fill="#A85A52" opacity="0.5" />}
        </svg>
    </div>
);

export const RedBeanIcon: React.FC<{ onClick?: () => void; className?: string }> = ({ onClick, className }) => (
    <div onClick={onClick} className={`cursor-pointer ${className}`}>
         <svg viewBox="0 0 100 60" className="w-full h-full drop-shadow-sm transition-transform hover:scale-105">
            {/* Red Bean - Slightly curved shape, subtle difference from DateIcon */}
            <path d="M10 30 Q10 5 50 5 Q90 5 90 30 Q90 55 50 50 Q10 55 10 30" fill="#991B1B" />
            {/* 目标种脐：只比豆体略亮一档，需要稍加辨认才能看清 */}
            <ellipse cx="50" cy="19" rx="8" ry="2.6" fill="#B5645C" opacity="0.7" />
        </svg>
    </div>
);


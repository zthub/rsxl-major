import React from 'react';

interface IconProps {
  className?: string;
}

export const SteerLeftIcon: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <path
      d="M27 9L11 24L27 39H18.5L3 24L18.5 9H27Z"
      fill="currentColor"
      stroke="#090F1D"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path
      d="M42 12L29 24L42 36H34.5L22 24L34.5 12H42Z"
      fill="currentColor"
      fillOpacity="0.82"
      stroke="#090F1D"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

export const SteerRightIcon: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <path
      d="M21 9L37 24L21 39H29.5L45 24L29.5 9H21Z"
      fill="currentColor"
      stroke="#090F1D"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path
      d="M6 12L19 24L6 36H13.5L26 24L13.5 12H6Z"
      fill="currentColor"
      fillOpacity="0.82"
      stroke="#090F1D"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

export const BrakePedalIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    {/* Racing brake pad plate */}
    <rect
      x="9"
      y="7"
      width="30"
      height="21"
      rx="5"
      fill="currentColor"
      stroke="#090F1D"
      strokeWidth="2.4"
    />
    {/* Grip grooves */}
    <line x1="15" y1="13" x2="33" y2="13" stroke="#090F1D" strokeWidth="2.4" strokeLinecap="round" />
    <line x1="15" y1="18" x2="33" y2="18" stroke="#090F1D" strokeWidth="2.4" strokeLinecap="round" />
    <line x1="15" y1="23" x2="33" y2="23" stroke="#090F1D" strokeWidth="2.4" strokeLinecap="round" />
    {/* Downward deceleration chevrons */}
    <path
      d="M15 32L24 39L33 32"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M18 39L24 44L30 39"
      stroke="currentColor"
      strokeOpacity="0.85"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const AccelTurboIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    {/* Dual upward speed chevrons */}
    <path
      d="M11 22L24 9L37 22"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Central turbo lightning bolt */}
    <path
      d="M27 16L17 29H24.5L21.5 41L32.5 26.5H25L27 16Z"
      fill="currentColor"
      stroke="#090F1D"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

export const GoldCoinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#FACC15" stroke="#854D0E" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="6.5" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1.2" />
    <path d="M12 7.5L13.6 10.6L16.8 12L13.6 13.4L12 16.5L10.4 13.4L7.2 12L10.4 10.6L12 7.5Z" fill="#CA8A04" />
  </svg>
);

export const StarBadgeIcon: React.FC<IconProps & { filled?: boolean }> = ({
  className = 'w-4 h-4',
  filled = true,
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.6L14.9 8.5L21.4 9.4L16.7 14L17.8 20.5L12 17.4L6.2 20.5L7.3 14L2.6 9.4L9.1 8.5L12 2.6Z"
      fill={filled ? '#FACC15' : '#334155'}
      stroke={filled ? '#A16207' : '#475569'}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

export const GarageIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M3 10L12 4L21 10V20H18V12H6V20H3V10Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M7.5 16.5L9 13.5H15L16.5 16.5H7.5Z" fill="currentColor" />
    <circle cx="9.5" cy="18.2" r="1.3" fill="currentColor" />
    <circle cx="14.5" cy="18.2" r="1.3" fill="currentColor" />
  </svg>
);

export const MapTrackIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 19L9.5 5H14.5L19 19H5Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <line x1="12" y1="7" x2="12" y2="10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="12" y1="13" x2="12" y2="17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const TrophyIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M7 6H4V9C4 10.7 5.3 12 7 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M17 6H20V9C20 10.7 18.7 12 17 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 15V19M8.5 20H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const MissionIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="3.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
    <path d="M8.5 12L11 14.5L16 9.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FlagIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 4V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M5 5H18L15.5 9L18 13H5V5Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

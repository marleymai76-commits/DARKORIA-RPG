import React from 'react';
import {
  EVENT_MARKER_CATEGORY_LABEL,
  getMarkerCategoryForEvent,
  type SeasonalEventMarkerCategory,
} from '../data/globalEventLocations';

interface SeasonalEventIconProps {
  eventId: string;
  category?: SeasonalEventMarkerCategory;
  size?: number;
  className?: string;
}

export const SeasonalEventIcon: React.FC<SeasonalEventIconProps> = ({
  eventId,
  category,
  size = 18,
  className = '',
}) => {
  const cat = category ?? getMarkerCategoryForEvent(eventId);
  const label = EVENT_MARKER_CATEGORY_LABEL[cat];

  switch (cat) {
    case 'fire':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path
            d="M12.5 2.5C12.5 6 16 7.5 16 12C16 14.5 14.4 16.5 12 16.5C10 16.5 8.8 15 8.8 13.1C8.8 11.7 9.6 10.6 10.3 9.7C7.6 10.7 6 13.2 6 15.8C6 19.3 8.8 21.5 12.2 21.5C16.2 21.5 19 18.6 19 14.2C19 9.2 15.2 5 12.5 2.5Z"
            fill="#F97316"
            stroke="#FED7AA"
            strokeWidth="1.2"
          />
          <path d="M12 19C10.5 19 9.5 17.9 9.5 16.5C9.5 15.3 10.6 14.2 12 13.3C13.4 14.2 14.5 15.3 14.5 16.5C14.5 17.9 13.5 19 12 19Z" fill="#FEF08A" />
        </svg>
      );
    case 'ice':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path
            d="M12 2V22M3.5 7L20.5 17M20.5 7L3.5 17M9.5 4.5L12 7L14.5 4.5M9.5 19.5L12 17L14.5 19.5M4.5 10.5L7.5 9.5L6.5 6.5M19.5 13.5L16.5 14.5L17.5 17.5M17.5 6.5L16.5 9.5L19.5 10.5M6.5 17.5L7.5 14.5L4.5 13.5"
            stroke="#38BDF8"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="#E0F2FE" />
        </svg>
      );
    case 'roots':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path
            d="M12 3V13M12 13C12 16 9 18 5 20.5M12 13C12 16 15 18 19 20.5M12 9C9.5 9 8 7 7 5M12 10.5C14.5 10.5 16 8.5 17 6.5M9 17.5L8 21M15 17.5L16 21"
            stroke="#22C55E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="4.5" r="2" fill="#86EFAC" />
        </svg>
      );
    case 'shadow_portal':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <ellipse cx="12" cy="12" rx="7.5" ry="9.5" fill="#2E1065" stroke="#A855F7" strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="4" ry="6" fill="#090414" stroke="#E9D5FF" strokeWidth="1.2" strokeDasharray="2 2" />
          <path d="M12 7.5V16.5" stroke="#C084FC" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'celestial':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path
            d="M12 2.5L14.3 9.2L21.5 12L14.3 14.8L12 21.5L9.7 14.8L2.5 12L9.7 9.2L12 2.5Z"
            fill="#FDE047"
            stroke="#FEF9C3"
            strokeWidth="1.2"
          />
          <circle cx="12" cy="12" r="2.2" fill="#FFFBEB" />
        </svg>
      );
    case 'dragon':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path
            d="M5 17L7.5 10L4 6L9.5 8L12 3.5L14.5 8L20 6L16.5 10L19 17L12 20.5L5 17Z"
            fill="#FB923C"
            stroke="#FFEDD5"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M9.5 12.5L12 14.5L14.5 12.5" stroke="#431407" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'boss':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path d="M4.5 9L7 4.5L12 8L17 4.5L19.5 9L17.5 14H6.5L4.5 9Z" fill="#EF4444" stroke="#FECACA" strokeWidth="1.2" />
          <path d="M7.5 14V18.5H10V16.5H14V18.5H16.5V14" fill="#B91C1C" stroke="#FECACA" strokeWidth="1.2" />
          <circle cx="9.5" cy="11.5" r="1.1" fill="#FEF08A" />
          <circle cx="14.5" cy="11.5" r="1.1" fill="#FEF08A" />
        </svg>
      );
    case 'treasure':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <rect x="4" y="8" width="16" height="11" rx="2" fill="#92400E" stroke="#FBBF24" strokeWidth="1.5" />
          <path d="M4 11.5H20M9 8V19M15 8V19" stroke="#FDE68A" strokeWidth="1.3" />
          <circle cx="12" cy="11.5" r="1.7" fill="#FEF08A" />
        </svg>
      );
    case 'undead':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path
            d="M12 3.5C8 3.5 5.5 6.5 5.5 10.2C5.5 12.6 6.8 14.2 8 15.2V18.5H16V15.2C17.2 14.2 18.5 12.6 18.5 10.2C18.5 6.5 16 3.5 12 3.5Z"
            fill="#4C1D95"
            stroke="#C4B5FD"
            strokeWidth="1.4"
          />
          <circle cx="9.5" cy="10.5" r="1.4" fill="#F43F5E" />
          <circle cx="14.5" cy="10.5" r="1.4" fill="#F43F5E" />
          <path d="M10.5 16.5V18.5M13.5 16.5V18.5" stroke="#DDD6FE" strokeWidth="1.3" />
        </svg>
      );
    case 'arena':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path d="M5 19L17.5 6.5M15 5H19V9M5 15L9 19" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19 19L6.5 6.5M9 5H5V9M19 15L15 19" stroke="#A7F3D0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'portal':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <circle cx="12" cy="12" r="8" stroke="#06B6D4" strokeWidth="2" strokeDasharray="4 2" />
          <circle cx="12" cy="12" r="4.5" fill="#164E63" stroke="#67E8F9" strokeWidth="1.4" />
          <circle cx="12" cy="12" r="1.8" fill="#ECFEFF" />
        </svg>
      );
    case 'celebration':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label={label}>
          <path d="M6 4V20M6 5H18L15.5 9L18 13H6" fill="#EAB308" fillOpacity="0.28" stroke="#FDE047" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="11.5" cy="9" r="1.5" fill="#FEF08A" />
        </svg>
      );
  }
};

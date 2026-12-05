import type { BuildPieceType, ConsumableType, WeaponCategory } from '../game/types';

export function FortdayLogo({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <svg
        viewBox="0 0 180 40"
        className="h-8 w-auto shrink-0"
        role="img"
        aria-label="FORTDAY"
      >
        <polygon points="4,4 176,4 168,36 0,36" fill="#0b1526" stroke="#f5b800" strokeWidth="2.2" />
        <polygon points="8,7 22,7 16,33 4,33" fill="#f5b800" />
        <text
          x="30"
          y="29"
          fill="#ffffff"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontStyle="italic"
          fontSize="27"
          letterSpacing="2"
        >
          FORT<tspan fill="#f5b800">DAY</tspan>
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 420 120"
      className="w-[270px] sm:w-[370px] h-auto drop-shadow-[0_10px_24px_rgba(6,12,26,0.58)]"
      role="img"
      aria-label="FORTDAY Battle Royale"
    >
      {/* Dynamic slanted emblem crest */}
      <polygon points="18,10 406,6 390,104 6,110" fill="#091526" fillOpacity="0.92" stroke="#f5b800" strokeWidth="3.5" />
      <polygon points="24,16 52,15 38,103 14,104" fill="#f5b800" />
      <polygon points="56,15 66,15 52,103 42,103" fill="#38bdf8" />
      {/* Bold extruded letters */}
      <text
        x="82"
        y="74"
        fill="#040a14"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize="72"
        letterSpacing="3"
        transform="translate(3,4)"
      >
        FORTDAY
      </text>
      <text
        x="82"
        y="74"
        fill="#ffffff"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize="72"
        letterSpacing="3"
      >
        FORT<tspan fill="#f5b800">DAY</tspan>
      </text>
      <text
        x="84"
        y="94"
        fill="#bae6fd"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="700"
        fontSize="11"
        letterSpacing="4.8"
      >
        ILHA AURORA · TEMPORADA 1
      </text>
    </svg>
  );
}

export function WeaponIconSvg({
  kind,
  color = '#f8fafc',
  className = 'w-8 h-8',
}: {
  kind: WeaponCategory | 'pickaxe' | ConsumableType;
  color?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 36 24" className={className} fill="none" aria-hidden="true">
      {kind === 'pickaxe' && (
        <>
          <path d="M7 20L24 5" stroke="#0b1526" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M7 20L24 5" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M18 3C24 2 29 5 32 10L26 11C24 8 21 6 17 6Z" fill="#f5b800" stroke="#0b1526" strokeWidth="1.2" />
        </>
      )}
      {kind === 'ar' && (
        <path
          d="M3 10H28L33 11V13H26V15H20L19 20H15L16 15H11L9 19H6L7 14H3V10ZM13 7H22V10H13V7Z"
          fill={color}
          stroke="#07101f"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'shotgun' && (
        <path
          d="M2 13L7 11H33V14H23L22 16H14L10 15L6 19H2V13Z"
          fill={color}
          stroke="#07101f"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'smg' && (
        <path
          d="M6 9H25L30 10V13H24V15H20L18 21H15L16 15H12L10 19H7L8 14H6V9Z"
          fill={color}
          stroke="#07101f"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'sniper' && (
        <>
          <path
            d="M2 12H35V14H24V16H15L12 15L7 19H2V12Z"
            fill={color}
            stroke="#07101f"
            strokeWidth="1.2"
          />
          <rect x="11" y="7" width="11" height="3.2" rx="1" fill="#f5b800" stroke="#07101f" strokeWidth="1" />
        </>
      )}
      {kind === 'pistol' && (
        <path
          d="M9 8H27V13H19L16 20H11L13 13H9V8Z"
          fill={color}
          stroke="#07101f"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'explosive' && (
        <>
          <rect x="4" y="7" width="23" height="8" rx="1.5" fill={color} stroke="#07101f" strokeWidth="1.3" />
          <path d="M27 7L34 11L27 15Z" fill="#f97316" stroke="#07101f" strokeWidth="1.2" />
          <path d="M12 15H16V20H12Z" fill={color} stroke="#07101f" strokeWidth="1.1" />
        </>
      )}
      {kind === 'special' && (
        <>
          <path
            d="M4 9H26L33 10.5V14.5L26 16H12L9 20H5L7 15H4V9Z"
            fill={color}
            stroke="#07101f"
            strokeWidth="1.3"
          />
          <rect x="13" y="11" width="12" height="3" rx="1" fill="#2dd4bf" />
        </>
      )}
      {kind === 'medkit' && (
        <>
          <rect x="7" y="5" width="22" height="15" rx="2.5" fill="#f8fafc" stroke="#07101f" strokeWidth="1.4" />
          <rect x="14" y="3" width="8" height="3" rx="1" fill="#22c55e" />
          <path d="M18 8V17M13.5 12.5H22.5" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {kind === 'shield_big' && (
        <>
          <rect x="14" y="3" width="8" height="3" rx="1" fill="#cbd5e1" stroke="#07101f" strokeWidth="1.1" />
          <path d="M14 6L9 12V19C9 20.5 10.5 21 12 21H24C25.5 21 27 20.5 27 19V12L22 6H14Z" fill="#38bdf8" stroke="#07101f" strokeWidth="1.4" />
          <path d="M12 14H24V18H12Z" fill="#bae6fd" fillOpacity="0.6" />
        </>
      )}
      {kind === 'burst_ar' && (
        <>
          <path
            d="M2 10H29L34 11V13H26V15H19L18 20H14L15 15H10L8 19H5L6 14H2V10Z"
            fill={color}
            stroke="#07101f"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect x="11" y="7" width="12" height="2.8" rx="0.8" fill="#38bdf8" stroke="#07101f" strokeWidth="0.9" />
          <circle cx="29" cy="8" r="1.2" fill="#f5b800" />
        </>
      )}
      {kind === 'grenade' && (
        <>
          <rect x="4" y="8" width="22" height="7" rx="2" fill={color} stroke="#07101f" strokeWidth="1.3" />
          <circle cx="15" cy="12" r="4.2" fill="#f59e0b" stroke="#07101f" strokeWidth="1.2" />
          <rect x="26" y="9" width="6" height="5" rx="1" fill="#475569" stroke="#07101f" strokeWidth="1.1" />
        </>
      )}
      {kind === 'seasonal' && (
        <>
          <path
            d="M3 10H27L33 12L27 15H11L8 19H4L6 14H3V10Z"
            fill="#bae6fd"
            stroke="#07101f"
            strokeWidth="1.3"
          />
          <path d="M16 6V17M12 9L20 14M20 9L12 14" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === 'bandage' && (
        <>
          <rect x="6" y="7" width="24" height="10" rx="5" fill="#f8fafc" stroke="#07101f" strokeWidth="1.4" />
          <rect x="14" y="7" width="8" height="10" fill="#e2e8f0" stroke="#07101f" strokeWidth="1" />
          <circle cx="18" cy="12" r="1.6" fill="#22c55e" />
        </>
      )}
      {kind === 'surge_flask' && (
        <>
          <rect x="14" y="3" width="8" height="3" rx="1" fill="#f5b800" stroke="#07101f" strokeWidth="1" />
          <path d="M14 6L8 13V19C8 20.5 9.8 21 12 21H24C26.2 21 28 20.5 28 19V13L22 6H14Z" fill="#a855f7" stroke="#07101f" strokeWidth="1.4" />
          <path d="M19 9L15 14H18L17 18L22 13H19L19 9Z" fill="#fde047" />
        </>
      )}
      {kind === 'keycard' && (
        <>
          <rect x="6" y="6" width="24" height="13" rx="2" fill="#f5b800" stroke="#07101f" strokeWidth="1.4" />
          <rect x="6" y="9" width="24" height="3" fill="#091426" />
          <rect x="10" y="14" width="6" height="3" rx="0.6" fill="#fef08a" />
        </>
      )}
      {kind === 'recon_drone' && (
        <>
          <ellipse cx="18" cy="12" rx="7" ry="3.5" fill="#38bdf8" stroke="#07101f" strokeWidth="1.3" />
          <path d="M6 9H13M23 9H30M9.5 9V12M26.5 9V12" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
          <circle cx="18" cy="12" r="1.7" fill="#fef08a" />
        </>
      )}
      {kind === 'shield_mini' && (
        <>
          <rect x="15" y="6" width="6" height="3" rx="0.8" fill="#cbd5e1" stroke="#07101f" strokeWidth="1.1" />
          <rect x="11" y="9" width="14" height="11" rx="3" fill="#22d3ee" stroke="#07101f" strokeWidth="1.4" />
          <rect x="13.5" y="12" width="3" height="6" rx="1" fill="#ecfeff" fillOpacity="0.7" />
        </>
      )}
    </svg>
  );
}

export function BuildPieceIcon({ piece, className = 'w-5 h-5' }: { piece: BuildPieceType; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {piece === 'wall' && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="1" />
          <path d="M4 10H20M4 15H20M12 4V10M8 10V15M16 10V15M12 15V20" />
        </>
      )}
      {piece === 'floor' && (
        <polygon points="3,15 12,9 21,15 12,21" fill="currentColor" fillOpacity="0.22" />
      )}
      {piece === 'ramp' && (
        <>
          <path d="M4 19L19 5V19H4Z" fill="currentColor" fillOpacity="0.22" />
          <path d="M8 15H12M12 11H16" />
        </>
      )}
      {piece === 'roof' && (
        <path d="M3 18L12 5L21 18H3ZM12 5V18" fill="currentColor" fillOpacity="0.2" />
      )}
    </svg>
  );
}

import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { AppColors } from '@/theme/colors';

/**
 * Uygulamanın ortak çizgi ikonları (alt menüdeki ikonlarla aynı stil: 24'lük ızgara, yuvarlak uçlar).
 * Emoji yerine bunlar kullanılır: her cihazda aynı görünür, renk ve boyut temaya uyar.
 */
export type IconProps = {
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Dolu çizim (yıldız, taç, oynat vb. için) */
  filled?: boolean;
};

const line = (color: string, strokeWidth: number) => ({
  stroke: color,
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const TrophyIcon: React.FC<IconProps> = ({ size = 22, color = AppColors.ink, strokeWidth = 2, filled }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z" {...line(color, strokeWidth)} fill={filled ? color : 'none'} fillOpacity={filled ? 0.2 : 0} />
    <Path d="M7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3" {...line(color, strokeWidth)} />
  </Svg>
);

export const CrownIcon: React.FC<IconProps> = ({ size = 22, color = '#E9B93C', strokeWidth = 1.8, filled = true }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8z" {...line(color, strokeWidth)} fill={filled ? color : 'none'} />
    <Path d="M5 21h14" {...line(color, strokeWidth)} />
  </Svg>
);

export const ClockIcon: React.FC<IconProps> = ({ size = 16, color = AppColors.inkSoft, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" {...line(color, strokeWidth)} />
    <Path d="M12 7v5l3 2" {...line(color, strokeWidth)} />
  </Svg>
);

export const StarIcon: React.FC<IconProps> = ({ size = 16, color = AppColors.ink, strokeWidth = 1.8, filled = true }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.1l-5.7 3.2 1.2-6.4-4.7-4.4 6.4-.8L12 2.8z"
      {...line(color, strokeWidth)}
      fill={filled ? color : 'none'}
    />
  </Svg>
);

export const TrendingUpIcon: React.FC<IconProps> = ({ size = 18, color = AppColors.ink, strokeWidth = 2.2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 17l6-6 4 4 8-8" {...line(color, strokeWidth)} />
    <Path d="M14 7h7v7" {...line(color, strokeWidth)} />
  </Svg>
);

export const FlagIcon: React.FC<IconProps> = ({ size = 22, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 21V4" {...line(color, strokeWidth)} />
    <Path d="M5 4h12l-2.5 4L17 12H5" {...line(color, strokeWidth)} />
  </Svg>
);

export const LockIcon: React.FC<IconProps> = ({ size = 14, color = AppColors.textMuted, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="5" y="11" width="14" height="10" rx="2" {...line(color, strokeWidth)} />
    <Path d="M8 11V7a4 4 0 018 0v4" {...line(color, strokeWidth)} />
  </Svg>
);

export const BookmarkIcon: React.FC<IconProps> = ({ size = 22, color = AppColors.ink, strokeWidth = 2, filled }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 3h12v18l-6-4-6 4V3z" {...line(color, strokeWidth)} fill={filled ? color : 'none'} />
  </Svg>
);

export const CameraIcon: React.FC<IconProps> = ({ size = 22, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" {...line(color, strokeWidth)} />
    <Circle cx="12" cy="13.5" r="3.5" {...line(color, strokeWidth)} />
  </Svg>
);

export const VolumeIcon: React.FC<IconProps & { muted?: boolean }> = ({ size = 14, color = '#FFFFFF', strokeWidth = 2.2, muted }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M11 5L6 9H3v6h3l5 4V5z" {...line(color, strokeWidth)} fill={color} />
    {muted ? (
      <Path d="M16 9l5 6M21 9l-5 6" {...line(color, strokeWidth)} />
    ) : (
      <Path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" {...line(color, strokeWidth)} />
    )}
  </Svg>
);

export const PlayIcon: React.FC<IconProps> = ({ size = 12, color = '#FFFFFF' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M7 4.5v15l12.5-7.5L7 4.5z" fill={color} />
  </Svg>
);

export const PencilIcon: React.FC<IconProps> = ({ size = 14, color = AppColors.ink, strokeWidth = 2.2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 20h4L19 9l-4-4L4 16v4z" {...line(color, strokeWidth)} />
    <Path d="M13.5 6.5l4 4" {...line(color, strokeWidth)} />
  </Svg>
);

export const CheckIcon: React.FC<IconProps> = ({ size = 16, color = AppColors.primary, strokeWidth = 2.6 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 12.5l4.5 4.5L19 7" {...line(color, strokeWidth)} />
  </Svg>
);

/** Haftalık tema rozeti: kurdeleli madalya. */
export const MedalIcon: React.FC<IconProps> = ({ size = 18, color = '#E9B93C', strokeWidth = 1.8, filled = true }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 2.5l2.5 6M16 2.5l-2.5 6" {...line(color, strokeWidth)} />
    <Circle cx="12" cy="15" r="6" {...line(color, strokeWidth)} fill={filled ? color : 'none'} />
    <Path d="M12 12.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3.9-1.8z" fill={filled ? '#FFFFFF' : color} />
  </Svg>
);

export const ChevronRightIcon: React.FC<IconProps> = ({ size = 18, color = AppColors.inkSoft, strokeWidth = 2.2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 5l7 7-7 7" {...line(color, strokeWidth)} />
  </Svg>
);

export const HashIcon: React.FC<IconProps> = ({ size = 16, color = AppColors.ink, strokeWidth = 2.2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16" {...line(color, strokeWidth)} />
  </Svg>
);

export const ChevronLeftIcon: React.FC<IconProps> = ({ size = 24, color = AppColors.ink, strokeWidth = 2.2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M15 5l-7 7 7 7" {...line(color, strokeWidth)} />
  </Svg>
);

export const TrashIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 6h18" {...line(color, strokeWidth)} />
    <Path d="M8 6V4h8v2" {...line(color, strokeWidth)} />
    <Path d="M6 6l1 14h10l1-14" {...line(color, strokeWidth)} />
    <Path d="M10 11v5M14 11v5" {...line(color, strokeWidth)} />
  </Svg>
);

export const LinkIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" {...line(color, strokeWidth)} />
    <Path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" {...line(color, strokeWidth)} />
  </Svg>
);

export const SendIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" {...line(color, strokeWidth)} />
  </Svg>
);

/** Geri: belirgin ok (gövde + uç); başlıklardaki geri düğmesinde kullanılır */
export const ArrowLeftIcon: React.FC<IconProps> = ({ size = 22, color = AppColors.ink, strokeWidth = 2.4 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M20 12H4.5M10.5 5.5L4 12l6.5 6.5" {...line(color, strokeWidth)} />
  </Svg>
);

export const UserIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" {...line(color, strokeWidth)} />
    <Path d="M4 20.5c1.4-3.6 4.4-5.5 8-5.5s6.6 1.9 8 5.5" {...line(color, strokeWidth)} />
  </Svg>
);

export const GlobeIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" {...line(color, strokeWidth)} />
    <Path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" {...line(color, strokeWidth)} />
  </Svg>
);

export const InfoIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" {...line(color, strokeWidth)} />
    <Path d="M12 11v5.5M12 7.6v.1" {...line(color, strokeWidth)} />
  </Svg>
);

export const LogOutIcon: React.FC<IconProps> = ({ size = 20, color = AppColors.ink, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4" {...line(color, strokeWidth)} />
    <Path d="M10 8l-4 4 4 4M6 12h10" {...line(color, strokeWidth)} />
  </Svg>
);

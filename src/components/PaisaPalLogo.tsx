import React from 'react';
import Svg, { Defs, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

interface PaisaPalLogoProps {
  size?: number;
}

/**
 * Vector emblem mirroring the PaisaPal app icon:
 * Himalayan emerald-teal vault enclosing mint and brushed-gold twin peaks.
 */
export function PaisaPalLogo({ size = 36 }: PaisaPalLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="paisaPalBg" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#064E3B" />
          <Stop offset="1" stopColor="#0F766E" />
        </LinearGradient>
        <LinearGradient id="goldPeak" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FCD34D" />
          <Stop offset="0.55" stopColor="#F59E0B" />
          <Stop offset="1" stopColor="#B45309" />
        </LinearGradient>
        <LinearGradient id="mintPeak" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#A7F3D0" />
          <Stop offset="1" stopColor="#34D399" />
        </LinearGradient>
      </Defs>

      <Rect x="0" y="0" width="100" height="100" rx="24" fill="url(#paisaPalBg)" />

      {/* Outer crisp hexagonal vault outline */}
      <Path
        d="M50 16 L79 33 L79 67 L50 84 L21 67 L21 33 Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinejoin="round"
      />

      {/* Mint minor peak */}
      <Polygon points="30,61 42,42 52,58 38,67" fill="url(#mintPeak)" />

      {/* Warm gold primary Himalayan peak */}
      <Polygon points="38,67 57,33 70,61 50,74" fill="url(#goldPeak)" />
      {/* Subtle facet highlight */}
      <Polygon points="57,33 50,74 38,67" fill="#FDE68A" opacity={0.28} />
    </Svg>
  );
}

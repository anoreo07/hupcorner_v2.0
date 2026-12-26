'use client';

import React from 'react';
import { getSpriteSrc, isVectorSprite } from '@/lib/seasonal/sprites';

interface PixelSpriteProps {
  name: string;
  /** Integer scale multiplier for 10px base sprites: 2=20px, 3=30px, 4=40px */
  scale?: 2 | 3 | 4;
  /** Optional override height for crisp vector flag-vn (exact 3:2 ratio maintained) */
  vectorHeight?: number;
  className?: string;
  flipX?: boolean;
  style?: React.CSSProperties;
}

/**
 * Renders a local sprite from /event-sprites/ following strict pixel-art rules:
 * - Pixel PNGs & custom pixel SVGs: integer heights (20px / 30px / 40px), width: auto, image-rendering: pixelated.
 * - Vector flag-vn.svg: exact 3:2 aspect ratio, NEVER pixelated, NEVER flipped, NEVER distorted.
 */
export function PixelSprite({
  name,
  scale = 3,
  vectorHeight,
  className = '',
  flipX = false,
  style,
}: PixelSpriteProps) {
  const src = getSpriteSrc(name);
  const vector = isVectorSprite(name);

  if (vector) {
    const h = vectorHeight ?? (scale === 2 ? 16 : scale === 4 ? 32 : 20);
    const w = Math.round((h * 3) / 2); // Strict 3:2 aspect ratio
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={w}
        height={h}
        style={{ width: `${w}px`, height: `${h}px`, ...style }}
        className={`block select-none shrink-0 ${className}`}
      />
    );
  }

  const pxHeight = scale * 10;

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{
        height: `${pxHeight}px`,
        width: 'auto',
        imageRendering: 'pixelated',
        transform: flipX ? 'scaleX(-1)' : undefined,
        ...style,
      }}
      className={`block select-none shrink-0 ${className}`}
    />
  );
}

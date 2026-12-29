'use client';

import React from 'react';

export interface ChatbotAvatarIconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function ChatbotAvatarIcon({ size = 20, className = '' }: ChatbotAvatarIconProps) {
  return (
    <img
      src="/chatbotai.png"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover shrink-0 inline-block select-none ${className}`.trim()}
    />
  );
}

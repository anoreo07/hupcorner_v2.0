'use client';

import { useSeasonal } from './seasonal-context';
import { PixelSprite } from './pixel-sprite';

/**
 * Minimal pixel accent in the footer corner (100% data-driven from active.resolvedScene).
 * Never overlaps links or alters footer height.
 */
export function SeasonalFooterDecor() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.footerDecor) return null;

  const sprite = active.resolvedScene?.cardCorner ?? active.resolvedScene?.emptyMascot;
  if (!sprite) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none select-none flex items-end justify-end">
      <PixelSprite name={sprite} scale={3} />
    </div>
  );
}

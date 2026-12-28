import React from 'react';
import { REWARD_ART, type RewardArtKind } from '../data/rewardArt';

/**
 * Arte pintada de recompensa/moeda no lugar de ícone/emoji
 * (pacote 1 de arte visual aprovado pelo dono em 2026-12-28).
 */
export function RewardArt({
  kind,
  className = 'w-5 h-5',
  alt = '',
}: {
  kind: RewardArtKind;
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src={REWARD_ART[kind]}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      className={`${className} object-contain shrink-0 select-none brightness-[1.2] saturate-[1.1] drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]`}
    />
  );
}

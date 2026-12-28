import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Palette,
  Sparkles,
} from 'lucide-react';
import { HERO_MAP, HEROES } from '../data/heroes';
import { DRAGON_EGGS } from '../data/dragons';
import {
  BATTLE_PASS_EMOTES,
  DRAGON_SKINS,
  HERO_SKINS,
  equipDragonSkin,
  equipEmote,
  equipHeroSkin,
  skinCollectionOf,
} from '../data/skins';
import { audioEngine } from '../services/audio';
import type { DragonId, HeroId, PlayerProfile } from '../types/game';
import { skinArtFor } from '../data/skinArt';
import { SkinArtwork } from './SkinArtwork';

interface SkinsScreenProps {
  profile: PlayerProfile;
  onUpdateProfile: (profile: PlayerProfile) => void;
  onOpenBattlePass: () => void;
  onBack: () => void;
}

/**
 * Coleção de skins: ver, equipar e saber como ganhar.
 * Skin é só visual — cor/brilho/detalhe. Nunca poder.
 */
export function SkinsScreen({
  profile,
  onUpdateProfile,
  onOpenBattlePass,
  onBack,
}: SkinsScreenProps) {
  const collection = useMemo(() => skinCollectionOf(profile), [profile]);
  const [heroFilter, setHeroFilter] = useState<HeroId | 'all'>(
    profile.selectedHeroId
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const ownedHeroCount = collection.ownedHeroSkinIds.length;
  const ownedDragonCount = collection.ownedDragonSkinIds.length;

  const apply = (next: PlayerProfile, message: string) => {
    if (next === profile) return;
    audioEngine.playUiClick();
    onUpdateProfile(next);
    setFeedback(message);
  };

  const visibleHeroSkins = HERO_SKINS.filter(
    (s) => heroFilter === 'all' || s.heroId === heroFilter
  );

  return (
    <div className="min-h-dvh w-full bg-[#09070F] text-slate-100 flex flex-col">
      <header className="border-b border-purple-500/30 bg-gradient-to-b from-[#1A1128] to-[#0D0A16] px-4 sm:px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onBack();
            }}
            className="min-w-[42px] min-h-[42px] rounded-xl bg-[#19132B] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
            aria-label="Voltar ao menu"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-purple-300 font-bold">
              <Palette className="w-3.5 h-3.5" />
              <span>Coleção cosmética · só visual, nunca poder</span>
            </div>
            <h1 className="font-display text-lg sm:text-2xl font-extrabold text-amber-100 leading-tight">
              Skins dos Heróis e Dragões
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {ownedHeroCount} de {HERO_SKINS.length} skins de herói ·{' '}
              {ownedDragonCount} de {DRAGON_SKINS.length} de dragão ·{' '}
              {collection.contractPointsLifetime} pontos de contratos acumulados
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onOpenBattlePass();
            }}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-[#0B0812] font-display font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-4 h-4" />
            Passe de Batalha
          </button>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 space-y-6">
        {feedback && (
          <div
            role="status"
            className="rounded-xl px-4 py-3 border bg-emerald-950/60 border-emerald-500/40 text-emerald-100 text-sm flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback}
          </div>
        )}

        <section className="rounded-2xl border border-purple-500/25 bg-[#120D1F] p-4 text-xs sm:text-sm text-slate-300 leading-relaxed space-y-1.5">
          <p>
            <strong className="text-amber-200">Como ganhar jogando:</strong>{' '}
            some <strong>100 pontos</strong> nos contratos do Objetivo do dia
            (Missões) e libere 1 skin de cada herói — Kael Magma, Lunara Gelo
            e os outros temas. As demais vêm do Passe de Batalha, incluindo
            skins de dragão que combinam (Ignar Magma, Glacius Gelo).
          </p>
          <p>
            Equipar muda a cor e o brilho no lobby, no perfil e na batalha
            (mundo aberto também). Corpo, rosto e força ficam iguais — skin
            nunca dá poder, e não há caixa de sorte.
          </p>
        </section>

        {/* Filtro por herói */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar por herói">
          <button
            type="button"
            onClick={() => setHeroFilter('all')}
            className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer ${
              heroFilter === 'all'
                ? 'bg-amber-500/20 border-amber-400/70 text-amber-100'
                : 'bg-[#161124] border-purple-500/30 text-slate-300'
            }`}
          >
            Todos
          </button>
          {HEROES.map((hero) => (
            <button
              key={hero.id}
              type="button"
              onClick={() => setHeroFilter(hero.id)}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer ${
                heroFilter === hero.id
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-100'
                  : 'bg-[#161124] border-purple-500/30 text-slate-300'
              }`}
            >
              {hero.name}
            </button>
          ))}
        </div>

        {/* Skins de herói */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleHeroSkins.map((skin) => {
            const owned = collection.ownedHeroSkinIds.includes(skin.id);
            const equipped =
              collection.equippedHeroSkins[skin.heroId] === skin.id;
            return (
              <article
                key={skin.id}
                className={`rounded-2xl border p-4 space-y-3 ${
                  equipped
                    ? 'border-amber-400/80 bg-gradient-to-br from-amber-500/15 to-[#120D1F]'
                    : 'border-purple-500/25 bg-[#120D1F]'
                } ${owned ? '' : 'opacity-90'}`}
              >
                {skinArtFor(skin.id) && (
                  <div className="relative">
                    <SkinArtwork
                      art={skinArtFor(skin.id)!}
                      name={skin.name}
                      className="h-44 w-full"
                      dimmed={!owned}
                    />
                    <span
                      className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border bg-black/75"
                      style={{
                        color: skin.accentColor,
                        borderColor: `${skin.accentColor}66`,
                      }}
                    >
                      {skin.rarity}
                    </span>
                    {equipped && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-400 text-[#0B0812]">
                        Equipada
                      </span>
                    )}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-sm font-extrabold text-slate-50 leading-snug">
                    {skin.name}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/30"
                      style={{ backgroundColor: skin.primaryColor }}
                      aria-hidden="true"
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/30"
                      style={{ backgroundColor: skin.accentColor }}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] text-slate-400">
                      {skin.collection ? `${skin.collection} · ` : ''}Tema {skin.theme}
                      {skin.seasonExclusive ? ' · rara da temporada' : ''}
                      {' · só visual, nunca poder'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    {owned ? 'Na sua coleção.' : skin.howToEarn}
                  </p>
                </div>
                {owned ? (
                  <button
                    type="button"
                    onClick={() =>
                      apply(
                        equipHeroSkin(
                          profile,
                          skin.heroId,
                          equipped ? null : skin.id
                        ),
                        equipped
                          ? `${skin.name} retirada. ${skin.heroName} voltou ao visual original.`
                          : `${skin.name} equipada! Veja no lobby e na batalha.`
                      )
                    }
                    className={`w-full min-h-[42px] rounded-xl font-display font-extrabold text-xs cursor-pointer ${
                      equipped
                        ? 'bg-[#241C3D] border border-amber-400/60 text-amber-100'
                        : 'bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white'
                    }`}
                  >
                    {equipped ? 'Equipada · tocar para tirar' : 'Equipar'}
                  </button>
                ) : (
                  <div className="w-full min-h-[42px] rounded-xl bg-black/35 border border-purple-500/20 text-slate-400 text-xs font-bold flex items-center justify-center gap-1.5 px-3 text-center">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    Ainda não ganhou
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* Skins de dragão */}
        <section className="space-y-3">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-amber-100 flex items-center gap-2">
            <Flame className="w-5 h-5 text-orange-400" />
            Skins de Dragão
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {DRAGON_SKINS.map((skin) => {
              const owned = collection.ownedDragonSkinIds.includes(skin.id);
              const equipped =
                collection.equippedDragonSkins[skin.dragonId] === skin.id;
              const dragonName =
                DRAGON_EGGS.find((d) => d.id === skin.dragonId)?.dragonName ??
                skin.dragonName;
              return (
                <article
                  key={skin.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    equipped
                      ? 'border-amber-400/80 bg-gradient-to-br from-amber-500/15 to-[#120D1F]'
                      : 'border-purple-500/25 bg-[#120D1F]'
                  }`}
                >
                  {skinArtFor(skin.id) ? (
                    <div className="relative">
                      <SkinArtwork
                        art={skinArtFor(skin.id)!}
                        name={skin.name}
                        className="h-44 w-full"
                        dimmed={!owned}
                      />
                      <span
                        className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border bg-black/75"
                        style={{
                          color: skin.accentColor,
                          borderColor: `${skin.accentColor}66`,
                        }}
                      >
                        {skin.rarity}
                      </span>
                      {equipped && (
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-400 text-[#0B0812]">
                          Equipada
                        </span>
                      )}
                    </div>
                  ) : null}
                  <div className="space-y-1">
                    <h3 className="font-display text-sm font-extrabold text-slate-50 leading-snug">
                      {skin.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      {owned
                        ? 'Na sua coleção. Aparece no dragão companheiro na batalha e no mundo aberto.'
                        : skin.howToEarn}
                    </p>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      onClick={() =>
                        apply(
                          equipDragonSkin(
                            profile,
                            skin.dragonId as DragonId,
                            equipped ? null : skin.id
                          ),
                          equipped
                            ? `${skin.name} retirada.`
                            : `${skin.name} equipada! Leve ${dragonName} para a batalha.`
                        )
                      }
                      className={`w-full min-h-[42px] rounded-xl font-display font-extrabold text-xs cursor-pointer ${
                        equipped
                          ? 'bg-[#241C3D] border border-amber-400/60 text-amber-100'
                          : 'bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white'
                      }`}
                    >
                      {equipped ? 'Equipada · tocar para tirar' : 'Equipar'}
                    </button>
                  ) : (
                    <div className="w-full min-h-[42px] rounded-xl bg-black/35 border border-purple-500/20 text-slate-400 text-xs font-bold flex items-center justify-center gap-1.5 px-3 text-center">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Ainda não ganhou
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Emotes */}
        <section className="space-y-3 pb-4">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-amber-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-fuchsia-300" />
            Emotes do Passe
          </h2>
          {BATTLE_PASS_EMOTES.map((emote) => {
            const owned = collection.ownedEmoteIds.includes(emote.id);
            const equipped = collection.equippedEmoteId === emote.id;
            return (
              <div
                key={emote.id}
                className="rounded-2xl border border-purple-500/25 bg-[#120D1F] p-4 flex flex-wrap items-center gap-3"
              >
                <span className="text-3xl" aria-hidden="true">
                  {emote.symbol}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-extrabold text-slate-50">
                    {emote.name}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {owned
                      ? 'Aparece ao lado do seu nome no lobby quando equipado.'
                      : emote.howToEarn}
                  </p>
                </div>
                {owned && (
                  <button
                    type="button"
                    onClick={() =>
                      apply(
                        equipEmote(profile, equipped ? null : emote.id),
                        equipped
                          ? 'Emote retirado.'
                          : `Emote ${emote.name} equipado! Veja no lobby.`
                      )
                    }
                    className={`min-h-[42px] px-4 rounded-xl font-display font-extrabold text-xs cursor-pointer ${
                      equipped
                        ? 'bg-[#241C3D] border border-amber-400/60 text-amber-100'
                        : 'bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white'
                    }`}
                  >
                    {equipped ? 'Equipado · tirar' : 'Equipar'}
                  </button>
                )}
              </div>
            );
          })}
          <p className="text-[11px] text-slate-500">
            Herói selecionado agora: {HERO_MAP[profile.selectedHeroId]?.name}.
            A skin equipada dele é a que aparece no lobby.
          </p>
        </section>
      </main>
    </div>
  );
}

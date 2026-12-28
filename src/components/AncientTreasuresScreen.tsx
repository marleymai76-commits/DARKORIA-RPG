import { RewardArt } from './RewardArt';
import { PaintedMenuBanner } from './PaintedMenuBanner';
import { ArrowLeft } from 'lucide-react';
import { DRAGON_EGGS } from '../data/dragons';
import { audioEngine } from '../services/audio';
import { CampaignRegionId, DragonId, PlayerProfile, ScreenId } from '../types/game';
import { EggIncubationSanctuary } from './EggIncubationSanctuary';

interface AncientTreasuresScreenProps {
  profile: PlayerProfile;
  onStartIncubation: (eggId: DragonId) => Promise<boolean | void> | void;
  onInfuseIncubation: (
    eggId: DragonId,
    mode: 'fragments' | 'essence' | 'coins'
  ) => Promise<boolean | void> | void;
  onClaimIncubationMission: (eggId: DragonId, missionId: string) => Promise<boolean | void> | void;
  onHatchEgg: (eggId: DragonId) => Promise<boolean | void> | void;
  onStartDragonRitual?: (eggId: DragonId) => Promise<boolean | void> | void;
  onAccelerateIncubation?: (
    eggId: DragonId,
    method: 'hourglass' | 'crystals'
  ) => Promise<boolean | void> | void;
  onCompleteBindingDuel?: (eggId: DragonId) => Promise<boolean | void> | void;
  onCareEggDaily?: (eggId: DragonId) => Promise<boolean | void> | void;
  onEquipDragon?: (dragonId: DragonId) => void;
  onExploreRegion: (regionId: CampaignRegionId) => void;
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}

export function AncientTreasuresScreen({
  profile,
  onStartIncubation,
  onInfuseIncubation,
  onClaimIncubationMission,
  onHatchEgg,
  onStartDragonRitual,
  onAccelerateIncubation,
  onCompleteBindingDuel,
  onCareEggDaily,
  onEquipDragon,
  onExploreRegion,
  onNavigate,
  onBack,
}: AncientTreasuresScreenProps) {
  const foundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;
  const hatchedCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status === 'hatched'
  ).length;
  const fragments = profile.campaign.ancestralFragments ?? 0;

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      <header className="border-b border-amber-500/25 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/60 cursor-pointer shrink-0"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-bold text-amber-200 truncate">
                Santuário dos Dragões &amp; Incubação
              </h1>
              <p className="text-xs text-slate-400 truncate">
                {foundCount}/5 Ovos Ancestrais · {hatchedCount}/5 Dragões Despertos · Pedestais elementais
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs sm:text-sm shrink-0">
            <span
              className="flex items-center gap-1.5 font-mono-num font-bold text-amber-200"
              title="Fragmentos Ancestrais coletados em batalhas"
            >
              <RewardArt kind="cristal" className="w-6 h-6" />
              {fragments.toLocaleString('pt-BR')}
            </span>
            <span
              className="flex items-center gap-1.5 font-mono-num font-bold text-purple-200"
              title="Essência Elemental ganha em combates"
            >
              <RewardArt kind="pergaminho" className="w-6 h-6" />
              {profile.campaign.elementalEssence.toLocaleString('pt-BR')}
            </span>
            <span className="hidden sm:flex items-center gap-1.5 font-mono-num font-bold text-amber-200">
              <RewardArt kind="ouro" className="w-6 h-6" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        <PaintedMenuBanner image="/assets/images/dragon_aetherion_portrait_1795603071622.webp" title="Santuário dos Dragões" subtitle="Ovos ancestrais, incubação e o despertar dos cinco" accentColor="#FDE047" className="mb-6" />
        <EggIncubationSanctuary
          profile={profile}
          onStartIncubation={onStartIncubation}
          onInfuseIncubation={onInfuseIncubation}
          onClaimIncubationMission={onClaimIncubationMission}
          onHatchEgg={onHatchEgg}
          onStartDragonRitual={onStartDragonRitual}
          onAccelerateIncubation={onAccelerateIncubation}
          onCompleteBindingDuel={onCompleteBindingDuel}
          onCareEggDaily={onCareEggDaily}
          onEquipDragon={onEquipDragon}
          onExploreRegion={onExploreRegion}
          onNavigate={onNavigate}
        />
      </main>
    </div>
  );
}

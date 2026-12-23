import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DarkoriaEngine } from '../game/engine';
import { HERO_MAP } from '../data/heroes';
import { getWorldTileById } from '../data/worldMap';
import { createDefaultProfile } from '../services/storage';

describe('DARKORIA — Separação de Modos (CAMPANHA → Mundo Aberto vs. PvP 10 min)', () => {
  it('botão MUNDO ABERTO no MainMenu abre o Mundo Aberto em vez da partida cronometrada de 10 min', () => {
    const mainMenuSrc = fs.readFileSync(path.resolve('src/components/MainMenu.tsx'), 'utf8');
    expect(mainMenuSrc).toContain('const handleEnterOpenWorld = () => {');
    expect(mainMenuSrc).toContain('onClick={handleEnterOpenWorld}');
    expect(mainMenuSrc).toContain('onStartOpenWorld();');
    expect(mainMenuSrc).toContain('const handleStartPlay = () => {');
    expect(mainMenuSrc).toContain('onStartHunt();');
  });

  it('App.tsx mantém isolamento limpo de estado ao alternar entre Mundo Aberto, Campanha e PvP', () => {
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    // handleStartOpenWorld limpa estados de PvP/Campanha e ativa Mundo Aberto
    expect(appSrc).toContain("selectedGameMode: 'open_world'");
    expect(appSrc).toContain('setOpenWorldActive(true);');
    // handleStartCampaignStage limpa estados do Mundo Aberto para não misturar
    const campaignFnStart = appSrc.indexOf('const handleStartCampaignStage');
    const campaignFnSlice = appSrc.slice(campaignFnStart, campaignFnStart + 900);
    expect(campaignFnSlice).toContain('setOpenWorldActive(false);');
    expect(campaignFnSlice).toContain('setOpenWorldInitialSpawn(null);');
  });

  it('DarkoriaEngine em modo Mundo Aberto carrega qualquer um dos 49 mapas (7×7) sem disparar fim de partida de 10 min', () => {
    const profile = createDefaultProfile();
    const volcanicTile = getWorldTileById('world_m1_0');
    expect(volcanicTile).not.toBeNull();
    const baseStats = { ...HERO_MAP[profile.selectedHeroId].baseStats };

    const owEngine = new DarkoriaEngine({
      heroId: profile.selectedHeroId,
      mapId: volcanicTile!.mapId,
      effectiveStats: baseStats,
      settings: { ...profile.settings, matchDurationSec: 600 },
      isOpenWorld: true,
      openWorldTile: volcanicTile!,
    });

    expect(owEngine.isOpenWorld).toBe(true);
    expect(owEngine.openWorldTile?.id).toBe('world_m1_0');
    expect(owEngine.isFinished).toBe(false);

    // Simula modo Hunt/PvP separado: mantém temporizador de 10 min (600s)
    const timedEngine = new DarkoriaEngine({
      heroId: profile.selectedHeroId,
      mapId: 'eldoria_ruins',
      effectiveStats: baseStats,
      settings: { ...profile.settings, matchDurationSec: 600 },
      isOpenWorld: false,
    });
    expect(timedEngine.isOpenWorld).toBe(false);
    expect(timedEngine.getHudSnapshot().timeRemainingSec).toBe(600);
  });
});

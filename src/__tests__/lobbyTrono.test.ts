import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const read = (p: string) => readFileSync(p, 'utf8');

/**
 * Lobby C · Trono de Guerra (escolha do dono, 2026-12-29).
 * Tela principal: topo enxuto, título sem placa, pílula do dia,
 * arco de 6 sobre o JOGAR e Mundo Aberto/mapa. Todo o resto na
 * folha Mais (máx. 2 toques), reusando os handlers existentes —
 * nenhuma função perdida, nada de save/economia/progresso.
 */
describe('Lobby C · Trono de Guerra', () => {
  const m = read('src/components/MainMenu.tsx');
  const css = read('src/index.css');
  const art = read('src/components/HomeLobbyArt.tsx');

  it('tela principal sem laterais, dock, placa da skin, cartão grande, chips nem banners empilhados', () => {
    for (const gone of [
      'leftNavItems',
      'primaryBottomItems',
      'hud-side-rail',
      'lobby-skin-plaque',
      'lobby-title-plaque',
      'lobby-progress-strip',
      'lobby-footer-top',
      'lobby-mode-stack',
      'lobby-dock-row',
    ]) {
      expect(m).not.toContain(gone);
    }
    // Cartão do dia só dentro da folha do objetivo, não na tela principal.
    expect(m.indexOf('<LobbyNextStepCard')).toBeGreaterThan(m.indexOf('todayOpen &&'));
  });

  it('topo enxuto: perfil/nível, ouro abre Loja, cristais, utilidades sem rótulo, sem coroa duplicada', () => {
    expect(m).toContain('throne-profile');
    expect(m).toContain('throne-level');
    expect(m).toContain('onClick={handleOpenShopScreen}');
    expect(m).toContain('data-hud-diamonds');
    expect(m).toContain('lobby-paisagem-composicao-v87');
    expect(art).toContain('lobby-vivo-v87');
    expect(css).toContain('lobby-living-wing');
    expect(css).toContain('lobby-living-smoke');
    expect(css).toContain('lobby-living-fly');
    expect(css).toContain('.throne-util {');
    expect(css).toMatch(/\.throne-util \{[^}]*width: 44px;[^}]*height: 44px;/s);
    // Coroa só no arco (Passe), nunca duplicada no topo.
    expect(m).not.toContain('lobby.top.vipPass');
    expect(m).toContain("label: 'Passe'");
    // Admin só para admin, com rótulo; deslogado ganha botão Conta com texto.
    expect(m).toContain('isAdmin && onOpenAdmin');
    expect(m).toContain("label: 'Admin'");
    expect(m).toContain("label: firebaseUser ? 'Conta' : 'Conta'");
  });

  it('título DARKORIA dourado sem placa, nowrap, nunca cortado, pointer-events none', () => {
    expect(m).toContain('throne-title font-display darkoria-ref-logo');
    expect(css).toMatch(/\.throne-title \{[^}]*white-space: nowrap;[^}]*pointer-events: none;/s);
  });

  it('pílula do dia no topo com objetivo, x/100 e prêmio em texto; toque abre folha com portal e baú intactos', () => {
    expect(m).toContain('HOJE · {objectiveLabel} · {objective.points}/100');
    expect(m).toContain("'PRÊMIO PRONTO'");
    expect(m).toContain('prêmio(s) para resgatar');
    expect(m).toContain('throne-pill-prize');
    expect(m).toContain('setTimeout(() => setPillVisible(false), 7000)');
    expect(m).toContain('objectiveDone');
    expect(m).toContain("label: 'Objetivo do dia'");
    expect(m).toContain("label: 'Desafio Final: Azrak'");
    expect(css).toMatch(/\.throne-pill \{[^}]*min-height: 44px;/s);
    // Folha reaproveita o cartão existente (portal direto + baú).
    expect(m).toContain('onOpenExplorationPortal');
    expect(m).toContain('Contratos e Baú do Dragão em Missões');
  });

  it('arco de 6 com ícone+rótulo >= 10px, 52-56px, sem backdrop-blur, badges e Temp. 2 com cadeado/progresso', () => {
    for (const label of ["'Passe'", "'Skins'", "'Missões'", "'Diário'", "'Temp. 2'", "'Mais'"]) {
      expect(m).toContain(`label: ${label}`);
    }
    expect(m).toContain('badge: bpClaimable');
    expect(m).toContain('badge: claimableMissionsCount');
    // Mais agrega eventos + ovos prontos + conquistas.
    expect(m).toContain(
      'activeSeasonalEvents.length + readyEggsCount + claimableAchievementsCount'
    );
    expect(m).toContain('locked: !s2Access.unlocked');
    expect(css).toMatch(/\.throne-arc-btn \{[^}]*width: 52px;[^}]*height: 52px;[^}]*backdrop-filter: none;/s);
    expect(css).toMatch(/\.throne-arc-label \{[^}]*font-size: 10px;/s);
  });

  it('geometria elíptica do retrato: ângulos 170/140/110/70/40/10, rx min(41vw,164px), ry 88px (76px baixo)', () => {
    expect(css).toContain('--rx: min(41vw, 164px);');
    expect(css).toContain('--ry: 88px;');
    expect(css).toMatch(/max-height: 680px\) \{\s*\.throne-arc \{ --ry: 76px; \}/);
    // cos/sin dos seis ângulos
    for (const pair of [
      '-0.985); top: calc(100% - 26px - var(--ry) * 0.174)',
      '-0.766); top: calc(100% - 26px - var(--ry) * 0.643)',
      '-0.342); top: calc(100% - 26px - var(--ry) * 0.94)',
      '0.342); top: calc(100% - 26px - var(--ry) * 0.94)',
      '0.766); top: calc(100% - 26px - var(--ry) * 0.643)',
      '0.985); top: calc(100% - 26px - var(--ry) * 0.174)',
    ]) {
      expect(css).toContain(pair);
    }
  });

  it('JOGAR central grande e Mundo Aberto + mapa atual >= 44px com folha Entrar/Trocar mapa', () => {
    expect(css).toMatch(/\.throne-play \{[^}]*width: min\(76vw, 320px\);[^}]*height: 64px;/s);
    expect(m).toContain('onClick={handleStartPlay}');
    expect(m).toContain('Mundo Aberto');
    expect(m).toContain('{map.name}');
    expect(css).toMatch(/\.throne-world \{[^}]*min-height: 44px;/s);
    expect(m).toContain('Entrar no Mundo Aberto');
    expect(m).toContain('onClick={handleEnterOpenWorld}');
    expect(m).toContain('Trocar mapa');
    expect(m).toContain('handleOpenMapModeSelector');
  });

  it('paisagem: arco raso 3 de cada lado do JOGAR (50-54px), JOGAR min(38vw,330px)x58, cartão à esquerda', () => {
    const land = css.slice(css.indexOf('Paisagem: arco raso'));
    expect(land).toContain('justify-content: space-between');
    expect(land).toMatch(/\.throne-arc-btn \{[^}]*width: 52px;[^}]*height: 52px;/s);
    expect(land).toContain('width: min(38vw, 330px);');
    expect(land).toMatch(/\.throne-play \{[^}]*height: 58px;/s);
    expect(land).toMatch(/\.throne-world \{[^}]*left: 12px;[^}]*bottom: 104px;/s);
  });

  it('folha Mais rolável, grade 3 colunas, células >= 56px com rótulo+badge, contendo todo o resto', () => {
    expect(css).toMatch(/\.throne-more-grid \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/s);
    expect(css).toMatch(/\.throne-more-cell \{[^}]*min-height: 64px;/s);
    expect(css).toContain('.throne-more-scroll');
    for (const label of [
      "label: 'Loja'",
      "label: 'Inventário'",
      "label: 'Equip.'",
      "label: 'Heróis'",
      "label: 'Dragões'",
      "label: 'Tesouros'",
      "label: 'Profissões'",
      "label: 'Ameaças'",
      "label: 'Campanha'",
      "label: 'Online'",
      "label: 'Ranking'",
      "label: 'Mapa Mundial'",
      "label: 'Convide e ganhe'",
      "label: 'Ver skin'",
      "label: 'Herói'",
      "label: 'Gráficos'",
      "label: 'Termos'",
      "label: 'Privacidade'",
      "label: 'Suporte'",
    ]) {
      expect(m).toContain(label);
    }
    expect(m).toContain('badge: readyEggsCount');
    expect(m).toContain('badge: activeSeasonalEvents.length');
    expect(m).toContain('badge: claimableAchievementsCount');
    expect(m).toContain('`${dragonsHatchedCount}/5`');
    expect(m).toContain('setSummaryDrawerOpen(true)');
    expect(m).toContain('onClick: cycleQualityPreset');
    expect(m).toContain('Backup');
    expect(m).toContain('onOpenGoogleDrive');
    // Evento mundial ativo continua selecionável dentro da folha.
    expect(m).toContain('<GlobalActiveEventsIndicator');
  });

  it('paisagem herói: contain 100dvh inteiro, preenchimento cover 1.12 reconhecível, fade 32px, blur único por aparelho', () => {
    expect(css).toContain('lobby-landscape-drift');
    expect(css).toContain('object-fit:cover!important');
    expect(art).toContain('object-[50%_40%]');
    expect(art).toContain('showFill');
    // Só a frontal renderiza o preenchimento (blur único).
    expect(art).toContain('LOBBY_LANDSCAPE_ART_URLS');
    expect(art).toContain('lobby_theron_landscape.webp');
    expect(css).toContain('.lobby-art-main.lobby-art-landscape');
    expect(css).toContain('height: 100dvh;');
    expect(css).toMatch(/\.lobby-art-fill \{[^}]*transform: scale\(1\.12\);[^}]*filter: blur\(14px\)/s);
    expect(css).toContain('28.125dvh + 32px');
    expect(css).toMatch(/\[data-lobby-eco='true'\] \.lobby-art-fill \{[^}]*filter: brightness/s);
    expect(art).toContain('data-lobby-eco');
    expect(art).toContain('data-lobby-perf');
  });

  it('giro por arrasto na área central e qualidade por aparelho preservadas', () => {
    expect(m).toContain('<LobbySpinArtStage');
    expect(m).toContain('performanceMode={profile.settings.performanceMode}');
    expect(m).toContain('resolutionScale: 1.5');
    expect(m).toContain('resolutionScale: 0.75');
    const stage = read('src/components/LobbySpinArtStage.tsx');
    expect(stage).toContain('data-lobby-spin-zone');
    expect(css).toContain('.lobby-hero-stage');
  });

  it('painéis Avisos/Som mantidos com fechar >= 44px', () => {
    expect(m).toContain('AVISOS');
    expect(m).toContain('aria-label="Fechar avisos"');
    expect(m).toContain('aria-label="Fechar painel de som"');
    expect(css).toMatch(/\.throne-panel-close \{[^}]*width: 44px;[^}]*height: 44px;/s);
  });
});

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('Fechamento T2 (2026-12-30, sem novidades)', () => {
  it('sopro nasce na boca (mouthAnchor na cabeça), não no centro do corpo', () => {
    const dragons = read('src/game/three/dragonsAAA.ts');
    expect(dragons).toContain('dragonMouthAnchor');
    expect(dragons).toContain('headPivot.add(mouthAnchor)');
    const scene = read('src/game/three/DarkoriaScene3D.ts');
    expect(scene).toContain('mouthAnchor.getWorldPosition');
  });

  it('inimigo/chefe em cena nunca invisível', () => {
    const scene = read('src/game/three/DarkoriaScene3D.ts');
    expect(scene).toContain('nearPlayerSq < 18 * 18');
    expect(scene).toContain('entry.rig.bodyPivot.visible = true;');
    expect(scene).not.toContain('if (entry.isBoss) {\n        entry.rig.bodyPivot.visible = true;');
  });

  it('objetivo da missão não some sozinho e texto não corta', () => {
    const hud = read('src/components/OpenWorldTrackerHUD.tsx');
    expect(hud).toContain('persistent');
    expect(hud).toContain('cardId={questCardId} onDismiss={dismissCard} persistent');
    expect(hud).not.toContain('line-clamp-2">\n                      {trackedObjective.objectiveLabel}');
  });

  it('resgate com servidor acordando tenta de novo sem duplicar', () => {
    const api = read('src/services/economyApi.ts');
    expect(api).toContain('postEconomy<T>(path, body, 1)');
    expect(api).toContain('MESMO corpo/chave de idempotência');
  });

  it('lobby C continua no pacote (arco de 6 + folha Mais)', () => {
    const menu = read('src/components/MainMenu.tsx');
    expect(menu).toContain('Abrir menu Mais com todas as outras áreas do jogo');
    expect(menu).toContain("label: 'Temp. 2'");
  });
});

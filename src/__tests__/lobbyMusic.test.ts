import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LOBBY_MUSIC } from '../services/audio';

describe('música do lobby', () => {
  it('é composição original do DARKORIA com coro, cordas e tambores', () => {
    expect(LOBBY_MUSIC.original).toBe(true);
    expect(LOBBY_MUSIC.title).toContain('Cinco Dragões');
    expect(LOBBY_MUSIC.layers).toEqual(
      expect.arrayContaining(['coro sombrio', 'cordas tensas', 'tambores de guerra'])
    );
    expect(LOBBY_MUSIC.bars).toBe(8);
  });

  it('obedece ao botão de som e ao volume da música', () => {
    const audio = readFileSync(new URL('../services/audio.ts', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
    // Lobby toca a faixa 'menu' fora da batalha
    expect(app).toContain("audioEngine.setBgmTrack('menu')");
    // Configuração liga/desliga e volume chegam ao motor
    expect(app).toContain('profile.settings.bgmEnabled');
    expect(app).toContain('profile.settings.bgmVolume');
    // Desligado ou volume zero: o agendador pausa
    expect(audio).toContain('!this.bgmEnabled || this.bgmVolume <= 0.01');
    expect(audio).toContain('this.pauseBgmScheduler()');
  });
});

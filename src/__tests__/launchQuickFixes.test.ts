import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (p: string) => readFileSync(path.resolve(p), 'utf8');

describe('Consertos rápidos de lançamento', () => {
  it('login sem texto técnico e convidado sempre disponível', () => {
    const firebase = read('src/services/firebase.ts');
    const login = read('src/components/LoginModal.tsx');
    expect(firebase).not.toContain('ative no Firebase Console');
    expect(firebase).toContain('Login com e-mail e senha em breve');
    expect(login).toContain('Jogar como Convidado');
    expect(login).toContain('withTimeout(signInWithGoogle())');
    expect(login).toContain('site-darkoria.vercel.app/termos');
  });

  it('jogador novo tem CTA único e campanha abre a campanha', () => {
    const menu = read('src/components/MainMenu.tsx');
    // CTA único do jogador novo é o cartão guia (Primeiros passos), sem banner duplicado.
    expect(menu).toContain('LobbyNextStepCard');
    expect(menu).not.toContain('Começar a aventura — Capítulo 1');
  });

  it('tutorial de controles e objetivo explícito', () => {
    const hud = read('src/components/GameplayHudPanels.tsx');
    expect(hud).toContain('Como jogar:');
    expect(hud).toContain('Objetivo: sobreviva e derrote o chefe');
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  appendDictation,
  buildBugReportText,
  dictationSupported,
  readAloudSupported,
} from '../services/freeVoice';

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

describe('ferramentas gratuitas do aparelho', () => {
  it('ditado junta ao rascunho e respeita o limite do chat', () => {
    expect(appendDictation('', '  olá   guilda ')).toBe('olá guilda');
    expect(appendDictation('oi', 'tudo bem')).toBe('oi tudo bem');
    expect(appendDictation('x'.repeat(179), 'abc')).toHaveLength(180);
    expect(appendDictation('oi', '   ')).toBe('oi');
  });

  it('sem navegador, suporte é falso e nada quebra', () => {
    expect(dictationSupported()).toBe(false);
    expect(readAloudSupported()).toBe(false);
  });

  it('relato de erro é texto pronto, sem envio escondido', () => {
    const text = buildBugReportText({
      description: 'Travei ao montar',
      screenLabel: 'Configurações',
      now: new Date('2026-12-29T00:50:00-03:00'),
      viewport: '360x800',
    });
    expect(text).toContain('Relato de erro — DARKORIA');
    expect(text).toContain('Travei ao montar');
    expect(text).toContain('gravador do celular');
  });

  it('botão Ouvir só nas Missões e microfone só dentro do chat', () => {
    const missions = read('../components/MissionsScreen.tsx');
    expect(missions).toContain('Ouvir');
    expect(missions).toContain('canReadAloud');
    const chat = read('../components/FloatingWorldChat.tsx');
    expect(chat).toContain('canDictate');
    expect(chat).toContain('confira o texto antes de enviar');
  });

  it('documento guarda as 9 trocas e a ressalva de custo por uso', () => {
    const doc = read('../../docs/FERRAMENTAS-GRATUITAS.md');
    for (const name of [
      'Open Higgsfield',
      'VoiceStudio',
      'OpenSEO',
      'AppFlowy',
      'OpenWhispr',
      'OpenProject',
      'Cal.diy',
      'Chatwoot',
      'Cap',
    ]) {
      expect(doc).toContain(name);
    }
    expect(doc).toContain('pagos por uso');
  });
});

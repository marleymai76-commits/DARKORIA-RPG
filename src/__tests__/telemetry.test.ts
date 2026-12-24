import { beforeEach, describe, expect, it } from 'vitest';
import {
  isTelemetryEnabled,
  isTelemetryOptedOut,
  isValidTelemetryEndpoint,
  resetTelemetrySessionForTests,
  sanitizeTelemetryProps,
  scrubTelemetryText,
  setTelemetryOptOut,
  TELEMETRY_OPT_OUT_KEY,
  trackTelemetryError,
  trackTelemetryEvent,
  type TelemetryStorageLike,
} from '../services/telemetry';

function memoryStorage(): TelemetryStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const ENDPOINT = 'https://telemetry.example.com/collect';

beforeEach(() => {
  resetTelemetrySessionForTests();
});

describe('telemetria leve e privada', () => {
  it('fica desligada sem configuração: nenhum evento é enviado', () => {
    const sent: string[] = [];
    const send = (_url: string, payload: string) => void sent.push(payload);
    expect(isTelemetryEnabled({ endpoint: '', storage: memoryStorage() })).toBe(false);
    expect(trackTelemetryEvent('app_open', {}, { endpoint: '', send })).toBe(false);
    expect(trackTelemetryError(new Error('boom'), 'teste', { endpoint: '', send })).toBe(false);
    expect(sent).toEqual([]);
  });

  it('só aceita endpoint https (http apenas em localhost)', () => {
    expect(isValidTelemetryEndpoint('')).toBe(false);
    expect(isValidTelemetryEndpoint('nao-e-url')).toBe(false);
    expect(isValidTelemetryEndpoint('http://telemetry.example.com/collect')).toBe(false);
    expect(isValidTelemetryEndpoint('https://telemetry.example.com/collect')).toBe(true);
    expect(isValidTelemetryEndpoint('http://localhost:8787/collect')).toBe(true);
  });

  it('respeita opt-out do jogador e Do Not Track', () => {
    const storage = memoryStorage();
    const sent: string[] = [];
    const send = (_url: string, payload: string) => void sent.push(payload);

    setTelemetryOptOut(true, storage);
    expect(storage.map.get(TELEMETRY_OPT_OUT_KEY)).toBe('1');
    expect(isTelemetryOptedOut(storage)).toBe(true);
    expect(trackTelemetryEvent('app_open', {}, { endpoint: ENDPOINT, storage, send })).toBe(false);

    setTelemetryOptOut(false, storage);
    expect(isTelemetryOptedOut(storage)).toBe(false);
    expect(
      trackTelemetryEvent('app_open', {}, { endpoint: ENDPOINT, storage, doNotTrack: '1', send })
    ).toBe(false);
    expect(sent).toEqual([]);

    expect(trackTelemetryEvent('app_open', { source: 'web' }, { endpoint: ENDPOINT, storage, send })).toBe(true);
    expect(sent.length).toBe(1);
    const payload = JSON.parse(sent[0]) as { event: string; props: Record<string, string> };
    expect(payload.event).toBe('app_open');
    expect(payload.props).toEqual({ source: 'web' });
  });

  it('descarta dados pessoais e chaves fora da lista fechada', () => {
    const clean = sanitizeTelemetryProps({
      screen: 'lobby',
      email: 'jogador@example.com',
      playerId: 'uid_123',
      uid: 'abc',
      error_message: 'falha para jogador@example.com em https://x.com/a?token=segredo123456789012345678901234',
    });
    expect(clean.screen).toBe('lobby');
    expect(clean).not.toHaveProperty('email');
    expect(clean).not.toHaveProperty('playerId');
    expect(clean).not.toHaveProperty('uid');
    expect(clean.error_message).not.toContain('@');
    expect(clean.error_message).not.toContain('segredo');
    expect(scrubTelemetryText('a'.repeat(40))).toBe('[id]');
  });

  it('crash reporting envia só nome/mensagem limpos, sem stack nem identidade', () => {
    const sent: string[] = [];
    const send = (_url: string, payload: string) => void sent.push(payload);
    const err = new TypeError('quebrou para maria@example.com');
    expect(
      trackTelemetryError(err, 'error_boundary', {
        endpoint: ENDPOINT,
        storage: memoryStorage(),
        send,
      })
    ).toBe(true);
    const payload = JSON.parse(sent[0]) as { event: string; props: Record<string, string> };
    expect(payload.event).toBe('error');
    expect(payload.props.error_name).toBe('TypeError');
    expect(payload.props.error_message).not.toContain('@');
    expect(JSON.stringify(payload)).not.toContain('stack');
  });
});

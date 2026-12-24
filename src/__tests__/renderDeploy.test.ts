import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { apiUrl, getWebSocketUrl, isBackendConfigured } from '../config/apiConfig';

const read = (p: string) => readFileSync(path.resolve(p), 'utf8');

describe('Servidor no Render (plano grátis)', () => {
  it('render.yaml define Web Service free com healthcheck e simulação desligada', () => {
    const yaml = read('render.yaml');
    expect(yaml).toContain('type: web');
    expect(yaml).toContain('plan: free');
    expect(yaml).toContain('healthCheckPath: /healthz');
    expect(yaml).toContain('ALLOW_PAYMENT_SIMULATION');
    expect(yaml).toContain('value: "false"');
    expect(yaml).toContain('generateValue: true');
    expect(yaml).not.toMatch(/DATABASE_URL\s*\n\s*value:/);
  });

  it('server respeita PORT do host, escuta 0.0.0.0 e libera origens oficiais', () => {
    const server = read('server.ts');
    expect(server).toContain('Number(process.env.PORT) || 3000');
    expect(server).toContain("httpServer.listen(PORT, '0.0.0.0'");
    expect(server).toContain("configuredOrigins.add('https://darkoria-rpg.vercel.app')");
    expect(server).toContain("configuredOrigins.add('https://site-darkoria.vercel.app')");
    expect(server).toContain("app.get('/healthz'");
  });

  it('simulação de pagamento é bloqueada em produção', () => {
    const monetization = read('src/server/monetizationRoutes.ts');
    expect(monetization).toContain("process.env.NODE_ENV !== 'production'");
  });

  it('front sem backend configurado mantém fallback same-origin', () => {
    expect(isBackendConfigured()).toBe(false);
    expect(apiUrl('/api/economy/buy')).toBe('/api/economy/buy');
    expect(getWebSocketUrl()).toContain('/ws/multiplayer');
    const apiConfig = read('src/config/apiConfig.ts');
    expect(apiConfig).toContain("readEnv('VITE_API_URL')");
  });

  it('guia do Render documenta passo a passo e limites do grátis', () => {
    const doc = read('docs/SERVIDOR-RENDER.md');
    expect(doc).toContain('Blueprint');
    expect(doc).toContain('VITE_API_BASE_URL');
    expect(doc).toContain('efêmero');
    expect(doc).toContain('/healthz');
  });
});

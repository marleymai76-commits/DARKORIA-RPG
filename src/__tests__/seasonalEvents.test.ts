import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  SEASONAL_EVENTS_CATALOG,
  activateSeasonalEvent,
  assertNoSeasonalEggOrDragonDrop,
  createInitialSeasonalEventsState,
  deactivateSeasonalEvent,
  renewSeasonalEvent,
  scheduleSeasonalEvent,
  tickSeasonalEvents,
  updateSeasonalEventConfig,
} from '../data/seasonalEventsCatalog.ts';

describe('DARKORIA 12 Seasonal Events Manager', () => {
  it('registers all 12 permanent unique seasonal events with zero eggs/dragons in drops', () => {
    expect(SEASONAL_EVENTS_CATALOG.length).toBe(12);
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const def of SEASONAL_EVENTS_CATALOG) {
      expect(ids.has(def.id)).toBe(false);
      expect(names.has(def.name)).toBe(false);
      ids.add(def.id);
      names.add(def.name);
      expect(assertNoSeasonalEggOrDragonDrop(def)).toBe(true);
    }
  });

  it('activates manually for 30 days, supports multiple simultaneous active events, and allows all inactive', () => {
    let state = createInitialSeasonalEventsState(1000);
    expect(Object.values(state.events).every((e) => e.status === 'inactive')).toBe(true);

    const a1 = activateSeasonalEvent(state, 'invasao_das_chamas', 'admin-teste@darkoria.example', 1000);
    expect(a1.ok).toBe(true);
    state = a1.state;
    expect(state.events.invasao_das_chamas.endsAtMs).toBe(1000 + 30 * DAY_MS);

    const a2 = activateSeasonalEvent(state, 'a_grande_nevasca', 'admin-teste@darkoria.example', 2000);
    expect(a2.ok).toBe(true);
    state = a2.state;
    expect(state.events.invasao_das_chamas.status).toBe('active');
    expect(state.events.a_grande_nevasca.status).toBe('active');
  });

  it('auto-expires after 30 days with EXPIRAÇÃO AUTOMÁTICA and preserves history', () => {
    let state = createInitialSeasonalEventsState(1000);
    state = activateSeasonalEvent(state, 'chuva_de_estrelas', 'admin-teste@darkoria.example', 1000).state;

    const expired = tickSeasonalEvents(state, 1000 + 30 * DAY_MS + 5000);
    expect(expired.events.chuva_de_estrelas.status).toBe('inactive');
    expect(expired.history.length).toBe(1);
    expect(expired.history[0].closureReason).toBe('EXPIRAÇÃO AUTOMÁTICA');
  });

  it('renews active events by +30 days and allows manual deactivation with audit reason', () => {
    let state = createInitialSeasonalEventsState(1000);
    state = activateSeasonalEvent(state, 'tesouros_perdidos', 'admin-teste@darkoria.example', 1000).state;

    const renewed = renewSeasonalEvent(state, 'tesouros_perdidos', 'admin-teste@darkoria.example', 2000, 30);
    expect(renewed.ok).toBe(true);
    state = renewed.state;
    expect(state.events.tesouros_perdidos.endsAtMs).toBe(1000 + 60 * DAY_MS);

    const off = deactivateSeasonalEvent(state, 'tesouros_perdidos', 'admin-teste@darkoria.example', 3000, 'Manutenção');
    expect(off.ok).toBe(true);
    state = off.state;
    expect(state.events.tesouros_perdidos.status).toBe('inactive');
    expect(state.history[0].closureReason).toBe('DESATIVAÇÃO MANUAL');
    expect(state.history[0].manualReason).toBe('Manutenção');
  });

  it('supports optional future scheduling without auto-activating unscheduled events', () => {
    let state = createInitialSeasonalEventsState(1000);
    const future = 1000 + 10 * DAY_MS;
    state = scheduleSeasonalEvent(state, 'festival_dos_reinos', 'admin-teste@darkoria.example', future, 30, 1000).state;
    expect(state.events.festival_dos_reinos.status).toBe('scheduled');

    const before = tickSeasonalEvents(state, future - 1000);
    expect(before.events.festival_dos_reinos.status).toBe('scheduled');

    const after = tickSeasonalEvents(before, future + 1000);
    expect(after.events.festival_dos_reinos.status).toBe('active');
    expect(after.events.invasao_das_chamas.status).toBe('inactive');
  });

  it('updates config with audit trail', () => {
    let state = createInitialSeasonalEventsState(1000);
    state = updateSeasonalEventConfig(
      state,
      'torneio_dos_campeoes',
      'admin-teste@darkoria.example',
      { customDescription: 'Nova edição especial', durationDays: 15 },
      2000
    ).state;
    expect(state.events.torneio_dos_campeoes.durationDays).toBe(15);
    expect(state.auditLogs[0].action).toBe('CONFIG_UPDATE');
  });
});

export const DEFAULT_EVENT_DURATION_DAYS = 30;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_CONCURRENT_SEASONAL_EVENTS = 4;

export type SeasonalEventStatus = 'inactive' | 'scheduled' | 'active';
export type SeasonalClosureReason =
  | 'EXPIRAÇÃO AUTOMÁTICA'
  | 'DESATIVAÇÃO MANUAL'
  | 'ENCERRAMENTO PROGRAMADO';

export interface SeasonalEventDef {
  id: string;
  name: string;
  category: 'invasao' | 'clima' | 'chefes' | 'exploracao' | 'competitivo' | 'festival';
  description: string;
  accentColor: string;
  regions: string[];
  compatibleCoords: string[];
  activities: string[];
  rewardsSummary: string[];
  containsEggOrDragon: false;
}

export interface SeasonalEventOccurrence {
  occurrenceId: string;
  eventId: string;
  eventName: string;
  startedAtMs: number;
  endsAtMs: number;
  closedAtMs: number;
  closureReason: SeasonalClosureReason;
  activatedBy: string;
  closedBy: string;
  manualReason?: string;
}

export interface SeasonalEventAuditLog {
  id: string;
  timestampMs: number;
  adminEmail: string;
  action: 'ACTIVATE' | 'DEACTIVATE' | 'RENEW' | 'SCHEDULE' | 'CONFIG_UPDATE' | 'AUTO_EXPIRE' | 'AUTO_ACTIVATE';
  eventId: string;
  eventName: string;
  previousStatus: SeasonalEventStatus;
  newStatus: SeasonalEventStatus;
  reason?: string;
  details: string;
}

export interface SeasonalEventRuntime {
  eventId: string;
  status: SeasonalEventStatus;
  customDescription: string;
  durationDays: number;
  startedAtMs: number | null;
  endsAtMs: number | null;
  scheduledStartAtMs: number | null;
  scheduledEndAtMs: number | null;
  currentOccurrenceId: string | null;
  activatedBy: string | null;
  activationCount: number;
}

export interface SeasonalEventsServerState {
  schemaVersion: number;
  events: Record<string, SeasonalEventRuntime>;
  history: SeasonalEventOccurrence[];
  auditLogs: SeasonalEventAuditLog[];
  updatedAtMs: number;
}

export const SEASONAL_EVENTS_CATALOG: SeasonalEventDef[] = [
  {
    id: 'invasao_das_chamas',
    name: 'Invasão das Chamas',
    category: 'invasao',
    description: 'Ondas de criaturas vulcânicas e elites irrompem nos setores de Ignar com bônus de materiais ígneos.',
    accentColor: '#F97316',
    regions: ['Terras Vulcânicas de Ignar'],
    compatibleCoords: ['-1,0', '-2,-1', '-2,-2', '2,-3', '3,-2', '3,-3', '3,-1', '1,-3', '3,0'],
    activities: ['Invasões vulcânicas', 'Elites de magma', 'Defesa de fendas'],
    rewardsSummary: ['Ouro', 'XP', 'Obsidiana Ígnea', 'Fragmentos'],
    containsEggOrDragon: false,
  },
  {
    id: 'a_grande_nevasca',
    name: 'A Grande Nevasca',
    category: 'clima',
    description: 'Tempestades árticas cobrem os Picos de Glacius com monstros glaciais e desafios de sobrevivência.',
    accentColor: '#38BDF8',
    regions: ['Picos de Glacius'],
    compatibleCoords: ['-2,0', '-2,1', '-1,2', '-2,2', '-3,-2', '-3,-3', '-3,-1', '-2,-3', '-1,-3', '-3,0'],
    activities: ['Monstros glaciais', 'Sobrevivência na nevasca', 'Relíquias do norte'],
    rewardsSummary: ['Ouro', 'XP', 'Cristal Glacial', 'Materiais raros'],
    containsEggOrDragon: false,
  },
  {
    id: 'corrupcao_floresta_ancestral',
    name: 'Corrupção da Floresta Ancestral',
    category: 'invasao',
    description: 'Raízes hostis e entidades sombrias despertam na Floresta Ancestral exigindo purificação regional.',
    accentColor: '#22C55E',
    regions: ['Floresta Amaldiçoada', 'Ruínas Antigas'],
    compatibleCoords: ['0,1', '0,2', '1,3', '2,3', '3,3', '3,2', '3,1'],
    activities: ['Criaturas corrompidas', 'Purificação de pontos', 'Guardiões da mata'],
    rewardsSummary: ['Ouro', 'XP', 'Seiva Viva', 'Fragmentos silvestres'],
    containsEggOrDragon: false,
  },
  {
    id: 'ruptura_do_abismo',
    name: 'A Ruptura do Abismo',
    category: 'invasao',
    description: 'Fendas dimensionais abrem-se no Pântano de Noxar liberando espectros e assassinos das sombras.',
    accentColor: '#A855F7',
    regions: ['Pântano de Noxar'],
    compatibleCoords: ['1,0', '2,0', '2,2', '-3,1', '-3,2', '-3,3', '-2,3'],
    activities: ['Fechar fendas arcanas', 'Hordas abissais', 'Elites sombrios'],
    rewardsSummary: ['Ouro', 'XP', 'Fragmento Abissal', 'Equipamentos raros'],
    containsEggOrDragon: false,
  },
  {
    id: 'chuva_de_estrelas',
    name: 'Chuva de Estrelas',
    category: 'clima',
    description: 'Fragmentos celestiais caem sobre o Santuário de Aetherion despertando guardiões astrais.',
    accentColor: '#FDE047',
    regions: ['Santuário de Aetherion'],
    compatibleCoords: ['0,-2', '2,-2', '1,-2', '-1,-2', '0,-3', '0,3'],
    activities: ['Coleta de fragmentos celestiais', 'Guardiões estelares', 'Anomalias solares'],
    rewardsSummary: ['Ouro', 'XP', 'Essência Estelar', 'Pó de Estrela'],
    containsEggOrDragon: false,
  },
  {
    id: 'despertar_dos_dragoes',
    name: 'O Despertar dos Dragões',
    category: 'festival',
    description: 'Bônus de vínculo, evolução e desafios para os 5 dragões já conquistados. Não distribui ovos nem dragões.',
    accentColor: '#FB923C',
    regions: ['Bastilha de Darkoria', 'Todos os Biomas'],
    compatibleCoords: ['0,0', '3,-3', '-3,-3', '3,3', '-3,3', '0,-3'],
    activities: ['Evolução de vínculo', 'Desafios dracônicos', 'Essência elemental bônus'],
    rewardsSummary: ['Ouro', 'XP', 'Essência Elemental', 'Aceleradores'],
    containsEggOrDragon: false,
  },
  {
    id: 'cacada_dos_dez_chefes',
    name: 'Caçada dos Dez Chefes',
    category: 'chefes',
    description: 'Ciclos especiais de despertar e caça dos 10 chefes regionais espalhados pela grade 7×7.',
    accentColor: '#EF4444',
    regions: ['Todas as 5 Regiões'],
    compatibleCoords: ['3,-3', '3,-2', '-3,-3', '-3,-2', '3,3', '2,3', '-3,3', '-3,2', '0,-3', '2,-2'],
    activities: ['Ciclo acelerado de despertar', 'Caçada lendária', 'Títulos cosméticos'],
    rewardsSummary: ['Ouro', 'XP', 'Materiais de chefe', 'Fragmentos'],
    containsEggOrDragon: false,
  },
  {
    id: 'tesouros_perdidos',
    name: 'Tesouros Perdidos',
    category: 'exploracao',
    description: 'Relíquias e baús ocultos surgem nos setores remotos dos 49 mapas incentivando a exploração.',
    accentColor: '#F59E0B',
    regions: ['Ruínas Antigas', 'Anel Externo 7×7'],
    compatibleCoords: ['0,-1', '1,-1', '-1,-1', '3,1', '-3,1'],
    activities: ['Exploração de setores', 'Coleta de relíquias', 'Baús antigos'],
    rewardsSummary: ['Ouro', 'XP', 'Minérios raros', 'Itens de fabricação'],
    containsEggOrDragon: false,
  },
  {
    id: 'noite_dos_condenados',
    name: 'Noite dos Condenados',
    category: 'invasao',
    description: 'Legiões de mortos-vivos marcham pelas encruzilhadas e catacumbas sob o eclipse de Noxar.',
    accentColor: '#9333EA',
    regions: ['Pântano de Noxar', 'Floresta Amaldiçoada'],
    compatibleCoords: ['1,2', '2,2', '2,-1', '-3,2'],
    activities: ['Invasões de mortos-vivos', 'Defesa de lanternas', 'Caça ao Rei dos Condenados'],
    rewardsSummary: ['Ouro', 'XP', 'Aço Espectral', 'Brasões sombrios'],
    containsEggOrDragon: false,
  },
  {
    id: 'torneio_dos_campeoes',
    name: 'Torneio dos Campeões',
    category: 'competitivo',
    description: 'Desafios de maestria e classificação sazonal com recompensas cosméticas e materiais de forja.',
    accentColor: '#10B981',
    regions: ['Bastilha de Darkoria'],
    compatibleCoords: ['0,0'],
    activities: ['Desafios de combate', 'Classificação sazonal', 'Provas cronometradas'],
    rewardsSummary: ['Ouro', 'XP', 'Títulos cosméticos', 'Materiais de forja'],
    containsEggOrDragon: false,
  },
  {
    id: 'portais_dimensionais',
    name: 'Portais Dimensionais',
    category: 'exploracao',
    description: 'Anomalias de teletransporte conectam encontros raros em fronteiras extremas do mapa 7×7.',
    accentColor: '#06B6D4',
    regions: ['Fronteiras do Anel Externo'],
    compatibleCoords: ['-3,0', '3,0', '-1,-3', '1,-3', '-1,3'],
    activities: ['Fendas instáveis', 'Desafios especiais', 'Encontros raros'],
    rewardsSummary: ['Ouro', 'XP', 'Pergaminhos de Rastreio', 'Cristais raros'],
    containsEggOrDragon: false,
  },
  {
    id: 'festival_dos_reinos',
    name: 'Festival dos Reinos',
    category: 'festival',
    description: 'Celebração comunitária na Bastilha de Darkoria com missões cooperativas e bônus de progressão.',
    accentColor: '#EAB308',
    regions: ['Bastilha de Darkoria'],
    compatibleCoords: ['0,0', '0,1', '1,0', '0,-1', '-1,0'],
    activities: ['Missões comunitárias', 'Bônus de XP e ouro', 'Atividades comemorativas'],
    rewardsSummary: ['Ouro', 'XP', 'Cosméticos festivos', 'Itens de fabricação'],
    containsEggOrDragon: false,
  },
];

export const SEASONAL_EVENT_MAP: Record<string, SeasonalEventDef> = Object.fromEntries(
  SEASONAL_EVENTS_CATALOG.map((e) => [e.id, e])
);

export function normalizeSeasonalEventsState(
  raw?: Partial<SeasonalEventsServerState> | null
): SeasonalEventsServerState {
  const base = createInitialSeasonalEventsState(
    typeof raw?.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs) ? raw.updatedAtMs : Date.now()
  );
  if (!raw || typeof raw !== 'object') return base;
  const mergedEvents: Record<string, SeasonalEventRuntime> = { ...base.events };
  if (raw.events && typeof raw.events === 'object') {
    for (const def of SEASONAL_EVENTS_CATALOG) {
      const incoming = raw.events[def.id];
      if (!incoming || typeof incoming !== 'object') continue;
      mergedEvents[def.id] = {
        ...base.events[def.id],
        ...incoming,
        eventId: def.id,
        status:
          incoming.status === 'active' || incoming.status === 'scheduled' || incoming.status === 'inactive'
            ? incoming.status
            : 'inactive',
        customDescription:
          typeof incoming.customDescription === 'string' && incoming.customDescription.trim().length > 0
            ? incoming.customDescription.trim().slice(0, 400)
            : def.description,
        durationDays:
          typeof incoming.durationDays === 'number' && Number.isFinite(incoming.durationDays)
            ? Math.max(1, Math.min(90, Math.round(incoming.durationDays)))
            : DEFAULT_EVENT_DURATION_DAYS,
        startedAtMs: typeof incoming.startedAtMs === 'number' ? incoming.startedAtMs : null,
        endsAtMs: typeof incoming.endsAtMs === 'number' ? incoming.endsAtMs : null,
        scheduledStartAtMs:
          typeof incoming.scheduledStartAtMs === 'number' ? incoming.scheduledStartAtMs : null,
        scheduledEndAtMs: typeof incoming.scheduledEndAtMs === 'number' ? incoming.scheduledEndAtMs : null,
        currentOccurrenceId:
          typeof incoming.currentOccurrenceId === 'string' ? incoming.currentOccurrenceId : null,
        activatedBy: typeof incoming.activatedBy === 'string' ? incoming.activatedBy : null,
        activationCount:
          typeof incoming.activationCount === 'number' && Number.isFinite(incoming.activationCount)
            ? Math.max(0, Math.round(incoming.activationCount))
            : 0,
      };
    }
  }
  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    events: mergedEvents,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 200) : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs.slice(0, 250) : [],
    updatedAtMs:
      typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
        ? raw.updatedAtMs
        : base.updatedAtMs,
  };
}

export function assertNoSeasonalEggOrDragonDrop(def: SeasonalEventDef): boolean {
  if (def.containsEggOrDragon) return false;
  const hay = def.rewardsSummary.join(' ').toLowerCase();
  return !/\b(ovo|egg|ignar|glacius|noxar|sylvara|aetherion)\b/.test(hay);
}

export function createInitialSeasonalEventsState(nowMs = Date.now()): SeasonalEventsServerState {
  const events: Record<string, SeasonalEventRuntime> = {};
  for (const def of SEASONAL_EVENTS_CATALOG) {
    events[def.id] = {
      eventId: def.id,
      status: 'inactive',
      customDescription: def.description,
      durationDays: DEFAULT_EVENT_DURATION_DAYS,
      startedAtMs: null,
      endsAtMs: null,
      scheduledStartAtMs: null,
      scheduledEndAtMs: null,
      currentOccurrenceId: null,
      activatedBy: null,
      activationCount: 0,
    };
  }
  return {
    schemaVersion: 1,
    events,
    history: [],
    auditLogs: [],
    updatedAtMs: nowMs,
  };
}

function makeAudit(
  adminEmail: string,
  action: SeasonalEventAuditLog['action'],
  def: SeasonalEventDef,
  previousStatus: SeasonalEventStatus,
  newStatus: SeasonalEventStatus,
  nowMs: number,
  details: string,
  reason?: string
): SeasonalEventAuditLog {
  return {
    id: `aud_${def.id}_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    timestampMs: nowMs,
    adminEmail,
    action,
    eventId: def.id,
    eventName: def.name,
    previousStatus,
    newStatus,
    reason,
    details,
  };
}

export function activateSeasonalEvent(
  state: SeasonalEventsServerState,
  eventId: string,
  adminEmail: string,
  nowMs = Date.now(),
  durationDays?: number
): { ok: boolean; state: SeasonalEventsServerState; error?: string } {
  const def = SEASONAL_EVENT_MAP[eventId];
  const curr = state.events[eventId];
  if (!def || !curr) return { ok: false, state, error: 'Evento não encontrado.' };
  if (curr.status === 'active') {
    return { ok: false, state, error: 'Este evento já está ativo.' };
  }
  const activeCount = Object.values(state.events).filter((e) => e.status === 'active').length;
  if (activeCount >= MAX_CONCURRENT_SEASONAL_EVENTS) {
    return {
      ok: false,
      state,
      error: `Limite administrativo de ${MAX_CONCURRENT_SEASONAL_EVENTS} eventos simultâneos atingido. Desative um evento ativo antes de iniciar outro.`,
    };
  }
  const days = Math.max(1, Math.min(90, Math.round(durationDays ?? curr.durationDays ?? DEFAULT_EVENT_DURATION_DAYS)));
  const endsAtMs = nowMs + days * DAY_MS;
  const occurrenceId = `occ_${eventId}_${nowMs}`;

  const updated: SeasonalEventRuntime = {
    ...curr,
    status: 'active',
    durationDays: days,
    startedAtMs: nowMs,
    endsAtMs,
    scheduledStartAtMs: null,
    scheduledEndAtMs: null,
    currentOccurrenceId: occurrenceId,
    activatedBy: adminEmail,
    activationCount: curr.activationCount + 1,
  };

  return {
    ok: true,
    state: {
      ...state,
      events: { ...state.events, [eventId]: updated },
      auditLogs: [
        makeAudit(adminEmail, 'ACTIVATE', def, curr.status, 'active', nowMs, `Ativado por ${days} dias (encerra em ${new Date(endsAtMs).toISOString()})`),
        ...state.auditLogs,
      ].slice(0, 250),
      updatedAtMs: nowMs,
    },
  };
}

export function deactivateSeasonalEvent(
  state: SeasonalEventsServerState,
  eventId: string,
  adminEmail: string,
  nowMs = Date.now(),
  reason?: string
): { ok: boolean; state: SeasonalEventsServerState; error?: string } {
  const def = SEASONAL_EVENT_MAP[eventId];
  const curr = state.events[eventId];
  if (!def || !curr) return { ok: false, state, error: 'Evento não encontrado.' };
  if (curr.status === 'inactive') {
    return { ok: false, state, error: 'Evento já está inativo.' };
  }

  const nextHistory = [...state.history];
  if (curr.status === 'active' && curr.startedAtMs && curr.currentOccurrenceId) {
    nextHistory.unshift({
      occurrenceId: curr.currentOccurrenceId,
      eventId,
      eventName: def.name,
      startedAtMs: curr.startedAtMs,
      endsAtMs: curr.endsAtMs ?? nowMs,
      closedAtMs: nowMs,
      closureReason: 'DESATIVAÇÃO MANUAL',
      activatedBy: curr.activatedBy ?? adminEmail,
      closedBy: adminEmail,
      manualReason: reason?.trim() || undefined,
    });
  }

  const updated: SeasonalEventRuntime = {
    ...curr,
    status: 'inactive',
    startedAtMs: null,
    endsAtMs: null,
    scheduledStartAtMs: null,
    scheduledEndAtMs: null,
    currentOccurrenceId: null,
  };

  return {
    ok: true,
    state: {
      ...state,
      events: { ...state.events, [eventId]: updated },
      history: nextHistory.slice(0, 200),
      auditLogs: [
        makeAudit(adminEmail, 'DEACTIVATE', def, curr.status, 'inactive', nowMs, 'Desativação manual pelo administrador', reason?.trim()),
        ...state.auditLogs,
      ].slice(0, 250),
      updatedAtMs: nowMs,
    },
  };
}

export function renewSeasonalEvent(
  state: SeasonalEventsServerState,
  eventId: string,
  adminEmail: string,
  nowMs = Date.now(),
  extraDays = DEFAULT_EVENT_DURATION_DAYS
): { ok: boolean; state: SeasonalEventsServerState; error?: string } {
  const def = SEASONAL_EVENT_MAP[eventId];
  const curr = state.events[eventId];
  if (!def || !curr) return { ok: false, state, error: 'Evento não encontrado.' };
  if (curr.status !== 'active' || !curr.endsAtMs) {
    return { ok: false, state, error: 'Apenas eventos ativos podem ser renovados.' };
  }
  const days = Math.max(1, Math.min(90, Math.round(extraDays)));
  const newEndsAtMs = Math.max(curr.endsAtMs, nowMs) + days * DAY_MS;

  return {
    ok: true,
    state: {
      ...state,
      events: {
        ...state.events,
        [eventId]: { ...curr, endsAtMs: newEndsAtMs, durationDays: curr.durationDays + days },
      },
      auditLogs: [
        makeAudit(adminEmail, 'RENEW', def, 'active', 'active', nowMs, `Renovado por +${days} dias (novo encerramento: ${new Date(newEndsAtMs).toISOString()})`),
        ...state.auditLogs,
      ].slice(0, 250),
      updatedAtMs: nowMs,
    },
  };
}

export function scheduleSeasonalEvent(
  state: SeasonalEventsServerState,
  eventId: string,
  adminEmail: string,
  startAtMs: number,
  durationDays = DEFAULT_EVENT_DURATION_DAYS,
  nowMs = Date.now()
): { ok: boolean; state: SeasonalEventsServerState; error?: string } {
  const def = SEASONAL_EVENT_MAP[eventId];
  const curr = state.events[eventId];
  if (!def || !curr) return { ok: false, state, error: 'Evento não encontrado.' };
  if (!Number.isFinite(startAtMs) || startAtMs <= nowMs) {
    return { ok: false, state, error: 'A data programada deve estar no futuro.' };
  }
  const days = Math.max(1, Math.min(90, Math.round(durationDays)));
  const scheduledEndAtMs = startAtMs + days * DAY_MS;

  return {
    ok: true,
    state: {
      ...state,
      events: {
        ...state.events,
        [eventId]: {
          ...curr,
          status: curr.status === 'active' ? 'active' : 'scheduled',
          scheduledStartAtMs: startAtMs,
          scheduledEndAtMs,
          durationDays: days,
        },
      },
      auditLogs: [
        makeAudit(adminEmail, 'SCHEDULE', def, curr.status, curr.status === 'active' ? 'active' : 'scheduled', nowMs, `Programado para ${new Date(startAtMs).toISOString()} por ${days} dias`),
        ...state.auditLogs,
      ].slice(0, 250),
      updatedAtMs: nowMs,
    },
  };
}

export function updateSeasonalEventConfig(
  state: SeasonalEventsServerState,
  eventId: string,
  adminEmail: string,
  patch: { customDescription?: string; durationDays?: number },
  nowMs = Date.now()
): { ok: boolean; state: SeasonalEventsServerState; error?: string } {
  const def = SEASONAL_EVENT_MAP[eventId];
  const curr = state.events[eventId];
  if (!def || !curr) return { ok: false, state, error: 'Evento não encontrado.' };

  const customDescription =
    typeof patch.customDescription === 'string' && patch.customDescription.trim().length > 0
      ? patch.customDescription.trim().slice(0, 400)
      : curr.customDescription;
  const durationDays =
    typeof patch.durationDays === 'number' && Number.isFinite(patch.durationDays)
      ? Math.max(1, Math.min(90, Math.round(patch.durationDays)))
      : curr.durationDays;

  return {
    ok: true,
    state: {
      ...state,
      events: {
        ...state.events,
        [eventId]: { ...curr, customDescription, durationDays },
      },
      auditLogs: [
        makeAudit(adminEmail, 'CONFIG_UPDATE', def, curr.status, curr.status, nowMs, `Configuração atualizada (duração padrão: ${durationDays}d)`),
        ...state.auditLogs,
      ].slice(0, 250),
      updatedAtMs: nowMs,
    },
  };
}

/**
 * Server-authoritative ticker: auto-activates scheduled events and auto-expires active events after 30 days (or custom duration).
 * Never auto-activates unscheduled events at month boundaries.
 */
export function tickSeasonalEvents(
  state: SeasonalEventsServerState,
  nowMs = Date.now()
): SeasonalEventsServerState {
  let changed = false;
  const nextEvents = { ...state.events };
  const nextHistory = [...state.history];
  const nextLogs = [...state.auditLogs];

  for (const def of SEASONAL_EVENTS_CATALOG) {
    const curr = nextEvents[def.id];
    if (!curr) continue;

    if (curr.status === 'active' && curr.endsAtMs !== null && nowMs >= curr.endsAtMs) {
      changed = true;
      if (curr.startedAtMs && curr.currentOccurrenceId) {
        nextHistory.unshift({
          occurrenceId: curr.currentOccurrenceId,
          eventId: def.id,
          eventName: def.name,
          startedAtMs: curr.startedAtMs,
          endsAtMs: curr.endsAtMs,
          closedAtMs: nowMs,
          closureReason: 'EXPIRAÇÃO AUTOMÁTICA',
          activatedBy: curr.activatedBy ?? 'sistema',
          closedBy: 'SERVIDOR',
        });
      }
      nextEvents[def.id] = {
        ...curr,
        status: 'inactive',
        startedAtMs: null,
        endsAtMs: null,
        currentOccurrenceId: null,
      };
      nextLogs.unshift(
        makeAudit('SERVIDOR', 'AUTO_EXPIRE', def, 'active', 'inactive', nowMs, 'EXPIRAÇÃO AUTOMÁTICA após término da duração configurada')
      );
    } else if (
      curr.status === 'scheduled' &&
      curr.scheduledStartAtMs !== null &&
      nowMs >= curr.scheduledStartAtMs
    ) {
      const currentActiveCount = Object.values(nextEvents).filter((e) => e.status === 'active').length;
      if (currentActiveCount >= MAX_CONCURRENT_SEASONAL_EVENTS) {
        continue;
      }
      changed = true;
      const days = curr.durationDays || DEFAULT_EVENT_DURATION_DAYS;
      const endsAtMs = curr.scheduledEndAtMs ?? nowMs + days * DAY_MS;
      nextEvents[def.id] = {
        ...curr,
        status: 'active',
        startedAtMs: nowMs,
        endsAtMs,
        scheduledStartAtMs: null,
        scheduledEndAtMs: null,
        currentOccurrenceId: `occ_${def.id}_${nowMs}`,
        activatedBy: 'PROGRAMAÇÃO MENSAL',
        activationCount: curr.activationCount + 1,
      };
      nextLogs.unshift(
        makeAudit('SERVIDOR', 'AUTO_ACTIVATE', def, 'scheduled', 'active', nowMs, `Ativado conforme programação mensal (${days} dias)`)
      );
    }
  }

  if (!changed) return state;
  return {
    ...state,
    events: nextEvents,
    history: nextHistory.slice(0, 200),
    auditLogs: nextLogs.slice(0, 250),
    updatedAtMs: nowMs,
  };
}

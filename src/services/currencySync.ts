export function normalizeDiamondBalance(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.round(num));
}

export function formatDiamondsPtBr(value: unknown): string {
  return normalizeDiamondBalance(value).toLocaleString('pt-BR');
}

/**
 * Sincronização reativa de todos os contadores de diamantes/cristais na HUD
 * marcados com [data-hud-diamonds].
 */
export function syncDiamondsUI(newDiamonds: unknown): number {
  const safeValue = normalizeDiamondBalance(newDiamonds);
  if (typeof document !== 'undefined') {
    const formatted = safeValue.toLocaleString('pt-BR');
    document.querySelectorAll('[data-hud-diamonds]').forEach((el) => {
      if (el.textContent !== formatted) {
        el.textContent = formatted;
      }
    });
  }
  return safeValue;
}

function toFiniteNonNegativeInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.round(num));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Resolve o saldo de diamantes/cristais a partir de um documento Firestore `users/{uid}`,
 * suportando `profileData.crystals`, `profileData.diamonds`, `profileData.gems`,
 * `profileData.economy.crystals` e campos de nível superior.
 */
export function extractRemoteDiamondBalance(
  rawDoc: Record<string, unknown> | null | undefined
): number | null {
  const root = asRecord(rawDoc);
  if (!root) return null;

  const profileData = asRecord(root.profileData);
  const profileEco = asRecord(profileData?.economy);
  const rootEco = asRecord(root.economy);

  const candidates: unknown[] = [
    profileData?.crystals,
    profileData?.diamonds,
    profileData?.gems,
    profileEco?.crystals,
    profileEco?.diamonds,
    profileEco?.gems,
    root.crystals,
    root.diamonds,
    root.gems,
    rootEco?.crystals,
    rootEco?.diamonds,
  ];

  for (const candidate of candidates) {
    const parsed = toFiniteNonNegativeInt(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }

  return null;
}

export function extractRemoteCoinBalance(
  rawDoc: Record<string, unknown> | null | undefined
): number | null {
  const root = asRecord(rawDoc);
  if (!root) return null;

  const profileData = asRecord(root.profileData);
  const profileEco = asRecord(profileData?.economy);
  const rootEco = asRecord(root.economy);

  const candidates: unknown[] = [
    profileData?.coins,
    profileEco?.coins,
    root.coins,
    rootEco?.coins,
  ];

  for (const candidate of candidates) {
    const parsed = toFiniteNonNegativeInt(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }

  return null;
}

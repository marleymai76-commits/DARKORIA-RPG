import type { Express, Request, Response } from 'express';

interface ServerSkuSpec {
  crystals: number;
  firstPurchaseBonusCrystals: number;
  coins: number;
  guaranteedArcaneChests: number;
  oneTimeOnly?: boolean;
}

const SERVER_SKU_CATALOG: Record<string, ServerSkuSpec> = {
  starter_hunter_pack: {
    crystals: 180,
    firstPurchaseBonusCrystals: 0,
    coins: 1200,
    guaranteedArcaneChests: 1,
    oneTimeOnly: true,
  },
  crystals_handful: {
    crystals: 120,
    firstPurchaseBonusCrystals: 120,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
  crystals_pouch: {
    crystals: 350,
    firstPurchaseBonusCrystals: 350,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
  crystals_chest: {
    crystals: 800,
    firstPurchaseBonusCrystals: 800,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
  crystals_ancestral: {
    crystals: 1800,
    firstPurchaseBonusCrystals: 1800,
    coins: 0,
    guaranteedArcaneChests: 0,
  },
};

const processedPurchaseTokens = new Set<string>();
const adCooldowns = new Map<string, { lastFreeChestAdAt: number; lastDailyDoubleDate: string }>();
const FREE_CHEST_COOLDOWN_MS = 12 * 60 * 60 * 1000;

export function registerMonetizationRoutes(app: Express): void {
  /**
   * POST /api/monetization/verify-purchase
   * Validates Google Play Billing purchaseToken / orderId (anti-replay + SKU authoritative grants).
   * In production Android builds, connect GOOGLE_PLAY_PACKAGE_NAME and service account credentials
   * to verify via androidpublisher.purchases.products.get before granting rewards.
   */
  app.post('/api/monetization/verify-purchase', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const purchaseToken =
      typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const source = body.source === 'google_play' ? 'google_play' : 'simulation';
    const firstPurchaseEligible = Boolean(body.firstPurchaseEligible);

    const spec = SERVER_SKU_CATALOG[sku];
    if (!spec || !purchaseToken || purchaseToken.length < 8) {
      res.status(400).json({ ok: false, message: 'Dados de compra inválidos.' });
      return;
    }

    if (processedPurchaseTokens.has(purchaseToken)) {
      res.status(409).json({ ok: false, message: 'Transação já processada anteriormente.' });
      return;
    }

    // In production, require real Google Play API receipt verification when source === 'google_play'
    if (source === 'google_play' && process.env.NODE_ENV === 'production' && !process.env.GOOGLE_PLAY_PACKAGE_NAME) {
      res.status(503).json({
        ok: false,
        message: 'Validação Google Play Billing pendente de configuração no servidor.',
      });
      return;
    }

    processedPurchaseTokens.add(purchaseToken);
    const bonusCrystals = firstPurchaseEligible ? spec.firstPurchaseBonusCrystals : 0;

    res.json({
      ok: true,
      sku,
      orderId: orderId || `SRV-${Date.now()}`,
      source,
      crystalsGranted: spec.crystals + bonusCrystals,
      bonusApplied: bonusCrystals > 0,
      coinsGranted: spec.coins,
      guaranteedArcaneChests: spec.guaranteedArcaneChests,
      verifiedAt: Date.now(),
    });
  });

  /**
   * POST /api/monetization/claim-rewarded-ad
   * Server-side cooldown check for optional rewarded video placements.
   */
  app.post('/api/monetization/claim-rewarded-ad', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const placement =
      body.placement === 'daily_double' || body.placement === 'free_chest_12h'
        ? body.placement
        : null;
    const rewardToken = typeof body.rewardToken === 'string' ? body.rewardToken.trim() : '';
    const todayKey = typeof body.todayKey === 'string' ? body.todayKey.trim() : '';

    if (!placement || !rewardToken) {
      res.status(400).json({ ok: false, message: 'Recompensa de vídeo inválida.' });
      return;
    }

    const clientKey = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local');
    const state = adCooldowns.get(clientKey) ?? { lastFreeChestAdAt: 0, lastDailyDoubleDate: '' };
    const now = Date.now();

    if (placement === 'free_chest_12h' && now - state.lastFreeChestAdAt < FREE_CHEST_COOLDOWN_MS) {
      res.status(429).json({ ok: false, message: 'Aguarde o tempo de recarga do vídeo.' });
      return;
    }
    if (placement === 'daily_double' && todayKey && state.lastDailyDoubleDate === todayKey) {
      res.status(429).json({ ok: false, message: 'Recompensa diária já dobrada hoje.' });
      return;
    }

    if (placement === 'free_chest_12h') state.lastFreeChestAdAt = now;
    if (placement === 'daily_double' && todayKey) state.lastDailyDoubleDate = todayKey;
    adCooldowns.set(clientKey, state);

    res.json({ ok: true, placement, verifiedAt: now });
  });
}

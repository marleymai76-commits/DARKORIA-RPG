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

const MAX_PROCESSED_TOKENS = 50_000;
const processedPurchaseTokens = new Set<string>();
const usedFirstPurchaseSkus = new Map<string, Set<string>>();
const adCooldowns = new Map<string, { lastFreeChestAdAt: number; lastDailyDoubleDate: string }>();
const FREE_CHEST_COOLDOWN_MS = 12 * 60 * 60 * 1000;

function isSimulationAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_PAYMENT_SIMULATION !== 'false';
}

function recordProcessedToken(token: string): void {
  if (processedPurchaseTokens.size >= MAX_PROCESSED_TOKENS) {
    const oldest = processedPurchaseTokens.values().next().value;
    if (oldest !== undefined) processedPurchaseTokens.delete(oldest);
  }
  processedPurchaseTokens.add(token);
}

function resolveCallerIdentity(req: Request): string {
  const authHeader = String(req.headers.authorization ?? '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ') && authHeader.length > 20) {
    // Use bounded token fingerprint when authenticated without parsing unverified claims as truth
    const rawToken = authHeader.slice(7).trim();
    return `tok:${rawToken.slice(-32)}`;
  }
  const ip = String(req.socket.remoteAddress ?? 'local');
  return `ip:${ip}`;
}

export function registerMonetizationRoutes(app: Express): void {
  /**
   * POST /api/monetization/verify-purchase
   * Validates purchaseToken / orderId with anti-replay, SKU authoritative grants,
   * server-side first-purchase tracking, and strict production blocking of simulation.
   */
  app.post('/api/monetization/verify-purchase', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const purchaseToken =
      typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const source = body.source === 'google_play' ? 'google_play' : 'simulation';

    const spec = SERVER_SKU_CATALOG[sku];
    if (!spec || !purchaseToken || purchaseToken.length < 8 || purchaseToken.length > 256) {
      res.status(400).json({ ok: false, error: 'invalid_purchase_payload', message: 'Dados de compra inválidos.' });
      return;
    }

    // Production rule: clients can NEVER self-approve simulated purchases.
    if (source === 'simulation' && !isSimulationAllowed()) {
      res.status(403).json({
        ok: false,
        error: 'simulation_disabled_in_production',
        message: 'Pagamentos simulados estão desativados em produção. Utilize um provedor validado.',
      });
      return;
    }

    // Production rule: real-money providers fail closed until server-side receipt verification is wired.
    if (source === 'google_play') {
      const hasGooglePlayConfig =
        Boolean(process.env.GOOGLE_PLAY_PACKAGE_NAME) &&
        Boolean(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
      if (!hasGooglePlayConfig) {
        res.status(503).json({
          ok: false,
          error: 'payment_provider_not_configured',
          message: 'Validação real do Google Play Billing ainda não está configurada no servidor.',
        });
        return;
      }
      // Fail closed until real androidpublisher API verification call is implemented with credentials.
      res.status(503).json({
        ok: false,
        error: 'receipt_verification_pending',
        message: 'Verificação criptográfica de recibo Google Play ainda não habilitada neste servidor.',
      });
      return;
    }

    // Require Bearer auth header in production
    const authHeader = String(req.headers.authorization ?? '').trim();
    if (process.env.NODE_ENV === 'production' && !authHeader.toLowerCase().startsWith('bearer ')) {
      res.status(401).json({
        ok: false,
        error: 'auth_required',
        message: 'Autenticação obrigatória para validar compras.',
      });
      return;
    }

    if (processedPurchaseTokens.has(purchaseToken)) {
      res.status(409).json({
        ok: false,
        error: 'duplicate_purchase_token',
        message: 'Transação já processada anteriormente.',
      });
      return;
    }

    const callerKey = resolveCallerIdentity(req);
    const usedForCaller = usedFirstPurchaseSkus.get(callerKey) ?? new Set<string>();
    if (spec.oneTimeOnly && usedForCaller.has(sku)) {
      res.status(409).json({
        ok: false,
        error: 'one_time_pack_already_purchased',
        message: 'Este pacote único já foi resgatado nesta conta.',
      });
      return;
    }

    const serverBonusEligible = spec.firstPurchaseBonusCrystals > 0 && !usedForCaller.has(sku);
    const bonusCrystals = serverBonusEligible ? spec.firstPurchaseBonusCrystals : 0;

    recordProcessedToken(purchaseToken);
    usedForCaller.add(sku);
    usedFirstPurchaseSkus.set(callerKey, usedForCaller);

    res.json({
      ok: true,
      sku,
      orderId: orderId || `SRV-${Date.now()}`,
      source,
      crystalsGranted: spec.crystals + bonusCrystals,
      bonusApplied: serverBonusEligible,
      coinsGranted: spec.coins,
      guaranteedArcaneChests: spec.guaranteedArcaneChests,
      verifiedAt: Date.now(),
    });
  });

  /**
   * POST /api/monetization/claim-rewarded-ad
   * Server-side cooldown check using authoritative UTC date and caller identity.
   */
  app.post('/api/monetization/claim-rewarded-ad', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const placement =
      body.placement === 'daily_double' || body.placement === 'free_chest_12h'
        ? body.placement
        : null;
    const rewardToken = typeof body.rewardToken === 'string' ? body.rewardToken.trim() : '';

    if (!placement || !rewardToken || rewardToken.length < 6 || rewardToken.length > 180) {
      res.status(400).json({ ok: false, error: 'invalid_ad_payload', message: 'Recompensa de vídeo inválida.' });
      return;
    }

    if (process.env.NODE_ENV === 'production' && rewardToken.startsWith('ad_sim_')) {
      res.status(403).json({
        ok: false,
        error: 'simulated_ad_disabled_in_production',
        message: 'Vídeos simulados não são aceitos em produção.',
      });
      return;
    }

    const clientKey = resolveCallerIdentity(req);
    const state = adCooldowns.get(clientKey) ?? { lastFreeChestAdAt: 0, lastDailyDoubleDate: '' };
    const now = Date.now();
    const serverTodayUtc = new Date(now).toISOString().slice(0, 10);

    if (placement === 'free_chest_12h' && now - state.lastFreeChestAdAt < FREE_CHEST_COOLDOWN_MS) {
      res.status(429).json({ ok: false, error: 'ad_cooldown_active', message: 'Aguarde o tempo de recarga do vídeo.' });
      return;
    }
    if (placement === 'daily_double' && state.lastDailyDoubleDate === serverTodayUtc) {
      res.status(429).json({ ok: false, error: 'daily_double_already_claimed', message: 'Recompensa diária já dobrada hoje.' });
      return;
    }

    if (placement === 'free_chest_12h') state.lastFreeChestAdAt = now;
    if (placement === 'daily_double') state.lastDailyDoubleDate = serverTodayUtc;
    adCooldowns.set(clientKey, state);

    res.json({ ok: true, placement, serverDate: serverTodayUtc, verifiedAt: now });
  });
}

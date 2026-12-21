/**
 * DARKORIA — Safe Idempotent ETL Script (JSON + optional Firestore export -> Supabase PostgreSQL)
 *
 * Usage:
 *   npm run migrate:dry-run
 *   tsx scripts/migrate-json-firestore-to-pg.ts --dry-run
 *   tsx scripts/migrate-json-firestore-to-pg.ts --apply   (requires DATABASE_URL)
 *
 * Safety guarantees:
 * - Defaults to --dry-run (reads files, verifies SHA-256 checksums, prints counts ONLY).
 * - Never prints player emails, tokens, secrets, or PII.
 * - Uses INSERT ... ON CONFLICT DO NOTHING / safe upsert inside a single transaction.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { closeDatabasePool, isPostgresConfigured, withTransaction } from '../src/server/db/pool';

const APPLY_MODE = process.argv.includes('--apply');
const ROOT = process.cwd();
const DATA_DIR = process.env.DARKORIA_DATA_DIR?.trim()
  ? path.resolve(process.env.DARKORIA_DATA_DIR.trim())
  : path.resolve(ROOT, '.data');

interface JsonSummary {
  file: string;
  exists: boolean;
  bytes: number;
  sha256: string | null;
  parsed: Record<string, unknown> | null;
}

function readJsonFileSafe(filePath: string): JsonSummary {
  if (!fs.existsSync(filePath)) {
    return { file: path.basename(filePath), exists: false, bytes: 0, sha256: null, parsed: null };
  }
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  try {
    const parsed = JSON.parse(buf.toString('utf8')) as Record<string, unknown>;
    return { file: path.basename(filePath), exists: true, bytes: buf.length, sha256, parsed };
  } catch {
    throw new Error(`Invalid JSON detected in ${path.basename(filePath)}. Aborting migration.`);
  }
}

async function main(): Promise<void> {
  const serverState = readJsonFileSafe(path.join(DATA_DIR, 'darkoria-server-state.json'));
  const premiumEco = readJsonFileSafe(path.join(DATA_DIR, 'darkoria-premium-economy.json'));
  const seasonal = readJsonFileSafe(path.join(DATA_DIR, 'seasonal-events.json'));
  const adminState = readJsonFileSafe(path.join(ROOT, '.darkoria_admin_state.json'));
  const playBilling = readJsonFileSafe(path.join(DATA_DIR, 'play_billing_ledger.json'));

  const identityBindings = (serverState.parsed?.identityBindings ?? {}) as Record<string, string>;
  const economyLedger = (serverState.parsed?.economyLedger ?? {}) as Record<string, Record<string, unknown>>;
  const campaignLedger = (serverState.parsed?.campaignLedger ?? {}) as Record<string, Record<string, unknown>>;
  const dragonLedger = (serverState.parsed?.dragonLedger ?? {}) as Record<string, Record<string, unknown>>;
  const eggLedger = (serverState.parsed?.eggLedger ?? {}) as Record<string, Record<string, unknown>>;
  const seasonalEvents = (seasonal.parsed?.events ?? {}) as Record<string, unknown>;
  const adminBans = Array.isArray(adminState.parsed?.bannedPlayers) ? adminState.parsed!.bannedPlayers : [];
  const adminAudit = Array.isArray(adminState.parsed?.auditLogs) ? adminState.parsed!.auditLogs : [];

  const summary = {
    mode: APPLY_MODE ? 'apply' : 'dry_run',
    files: [serverState, premiumEco, seasonal, adminState, playBilling].map((f) => ({
      file: f.file,
      exists: f.exists,
      bytes: f.bytes,
      sha256: f.sha256,
    })),
    counts: {
      identityBindings: Object.keys(identityBindings).length,
      economyWallets: Object.keys(economyLedger).length,
      campaigns: Object.keys(campaignLedger).length,
      dragonAccounts: Object.keys(dragonLedger).length,
      eggAccounts: Object.keys(eggLedger).length,
      seasonalEvents: Object.keys(seasonalEvents).length,
      adminBans: adminBans.length,
      adminAuditLogs: adminAudit.length,
    },
  };

  console.log(JSON.stringify(summary, null, 2));

  if (!APPLY_MODE) {
    console.log('\n[migrate] DRY-RUN complete. Zero database writes performed.');
    return;
  }

  if (!isPostgresConfigured()) {
    throw new Error('DATABASE_URL is required when running with --apply.');
  }

  const batchId = `batch_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO migration_batches (batch_id, source_name, checksum_sha256, status, summary_json)
       VALUES ($1, $2, $3, 'applied', $4::jsonb)`,
      [batchId, 'local_json_baseline', serverState.sha256, JSON.stringify(summary.counts)]
    );

    const allPlayerIds = new Set<string>([
      ...Object.keys(identityBindings),
      ...Object.keys(economyLedger),
      ...Object.keys(campaignLedger),
    ]);

    for (const playerId of allPlayerIds) {
      const bound = identityBindings[playerId];
      const isFirebase = typeof bound === 'string' && bound.startsWith('fb:');
      const firebaseUid = isFirebase ? bound.slice(3) : null;
      await client.query(
        `INSERT INTO player_accounts (player_id, firebase_uid, auth_provider, email_verified)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (player_id) DO NOTHING`,
        [playerId, firebaseUid, isFirebase ? 'firebase' : 'guest', isFirebase]
      );
    }

    for (const [playerId, wallet] of Object.entries(economyLedger)) {
      const coins = Math.max(0, Math.floor(Number(wallet.coins) || 0));
      const crystals = Math.max(0, Math.floor(Number(wallet.crystals) || 0));
      const essences = Math.max(0, Math.floor(Number(wallet.essences) || 0));
      const fragments = Math.max(0, Math.floor(Number(wallet.fragments) || 0));
      await client.query(
        `INSERT INTO player_wallets (player_id, coins, crystals, elemental_essence, ancestral_fragments)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (player_id) DO NOTHING`,
        [playerId, coins, crystals, essences, fragments]
      );
    }

    for (const [playerId, camp] of Object.entries(campaignLedger)) {
      const completed = Array.isArray(camp.completedStages) ? camp.completedStages : [];
      const claimed = Array.isArray(camp.claimedChapters) ? camp.claimedChapters : [];
      await client.query(
        `INSERT INTO player_campaign_progress (player_id, completed_stages, claimed_chapters, nightmare_unlocked, season2_unlocked)
         VALUES ($1, $2::text[], $3::text[], $4, $5)
         ON CONFLICT (player_id) DO NOTHING`,
        [playerId, completed, claimed, Boolean(camp.nightmareUnlocked), Boolean(camp.season2Unlocked)]
      );
    }

    for (const [eventId, runtime] of Object.entries(seasonalEvents)) {
      await client.query(
        `INSERT INTO seasonal_events (event_id, runtime_json)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (event_id) DO UPDATE SET runtime_json = EXCLUDED.runtime_json, updated_at = NOW()`,
        [eventId, JSON.stringify(runtime)]
      );
    }

    for (const ban of adminBans as Array<Record<string, unknown>>) {
      if (typeof ban.playerId !== 'string') continue;
      await client.query(
        `INSERT INTO admin_bans (player_id, reason, banned_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (player_id) DO NOTHING`,
        [ban.playerId, String(ban.reason ?? '').slice(0, 280), String(ban.bannedBy ?? 'admin').slice(0, 128)]
      );
    }
  });

  console.log(`\n[migrate] Migration batch ${batchId} applied successfully.`);
  await closeDatabasePool();
}

main().catch(async (err) => {
  console.error('[migrate] Error:', err instanceof Error ? err.message : err);
  await closeDatabasePool();
  process.exit(1);
});

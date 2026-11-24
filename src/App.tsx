import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdventureJournalScreen } from './components/AdventureJournalScreen';
import { AncientTreasuresScreen } from './components/AncientTreasuresScreen';
import { BattlePassScreen } from './components/BattlePassScreen';
import { CampaignScreen } from './components/CampaignScreen';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { GameplayScreen } from './components/GameplayScreen';
import { InventoryScreen } from './components/InventoryScreen';
import { LoginModal } from './components/LoginModal';
import { MainMenu } from './components/MainMenu';
import { MapSelectScreen } from './components/MapSelectScreen';
import { MatchResultScreen } from './components/MatchResultScreen';
import { MissionsScreen } from './components/MissionsScreen';
import { MultiplayerScreen } from './components/MultiplayerScreen';
import { MyDragonsScreen, TrainDragonResult } from './components/MyDragonsScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { SettingsModal } from './components/SettingsModal';
import { ShopScreen, MarketActionFeedback } from './components/ShopScreen';
import { SplashScreen } from './components/SplashScreen';
import { WorldMapScreen } from './components/WorldMapScreen';
import {
  BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
  BATTLE_PASS_MAX_LEVEL,
  BATTLE_PASS_PREMIUM_COST_CRYSTALS,
  BATTLE_PASS_SOVEREIGN_TITLE_ID,
  BATTLE_PASS_TIERS,
  BattlePassReward,
  normalizeBattlePassState,
} from './data/battlePass';
import {
  DRAGON_EGG_MAP,
  getDragonEvolutionStage,
  getDragonTrainingCost,
  MAX_DRAGON_LEVEL,
  MAX_DRAGON_TRAINING_RANK,
  normalizeDragonTraining,
} from './data/dragons';
import {
  ascendEquipmentRarity,
  EQUIPMENT_TEMPLATE_MAP,
  getEquipmentAscendCost,
  getEquipmentDismantleValue,
  getEquipmentSellValue,
  getEquipmentUpgradeCost,
  instantiateEquipment,
  rollChestEquipment,
} from './data/equipment';
import { getHeroUpgradeCost, HERO_MAP } from './data/heroes';
import {
  BLACKSMITH_RECIPE_MAP,
  DAILY_REWARD_SCHEDULE,
  ENCHANTMENT_MAP,
  MARKET_CATALOG_MAP,
  MATERIAL_COMBINATIONS,
} from './data/market';
import {
  ACHIEVEMENTS,
  getAchievementProgress,
  getHeroAvailableSkillPoints,
  getUnlockedTitleIds,
  HERO_SKILL_TREES,
} from './data/progression';
import { BOSS_CATEGORY_BY_ID } from './data/villains';
import { VALID_DRAGON_IDS } from './multiplayer/colyseusProtocol';
import { audioEngine } from './services/audio';
import { dragonPersistenceService } from './services/dragonPersistence';
import { economyApiService } from './services/economyApi';
import { multiplayerService } from './services/multiplayer';
import {
  auth,
  fetchPublicGuilds,
  loadCloudProfile,
  signOutUser,
  subscribeAuthState,
  syncCloudProfile,
} from './services/firebase';
import {
  appendJournalEntryUnique,
  applyMatchResultToProfile,
  grantAccountXp,
  grantDragonXp,
  grantProfileBattlePassXp,
  normalizeEconomyState,
  normalizeProfile,
  playerRepository,
  recordEggDiscoveryInProfile,
  unlockDragonFromBattlePass,
} from './services/storage';
import {
  BuybackEntry,
  CampaignRegionId,
  DragonId,
  DragonTrainingAttribute,
  EnchantmentElement,
  EquipmentItem,
  EquipmentSlot,
  GameSettings,
  HeroId,
  MapId,
  MarketTransaction,
  MatchResult,
  PlayableArenaMode,
  PlayerProfile,
  ScreenId,
} from './types/game';
import { ActiveMultiplayerMatch } from './types/multiplayer';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() =>
    playerRepository.loadProfile()
  );
  const [screen, setScreen] = useState<ScreenId>('splash');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [matchKey, setMatchKey] = useState(1);
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [, setAuthReloadTick] = useState(0);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [activeGuildId, setActiveGuildId] = useState<string>('');
  const [activeGuildTag, setActiveGuildTag] = useState<string>('');
  const [activeMultiplayerMatch, setActiveMultiplayerMatch] =
    useState<ActiveMultiplayerMatch | null>(null);

  const latestProfileRef = useRef<PlayerProfile>(profile);
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  const activeGuildIdRef = useRef<string>(activeGuildId);
  const activeGuildTagRef = useRef<string>(activeGuildTag);
  const hasPendingCloudSyncRef = useRef<boolean>(false);
  const explicitLoginInProgressRef = useRef<boolean>(false);

  useEffect(() => {
    latestProfileRef.current = profile;
    playerRepository.saveProfile(profile);
    audioEngine.configure(
      profile.settings.sfxEnabled,
      profile.settings.sfxVolume,
      profile.settings.bgmEnabled,
      profile.settings.bgmVolume
    );
  }, [profile]);

  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
    activeGuildIdRef.current = activeGuildId;
    activeGuildTagRef.current = activeGuildTag;
  }, [firebaseUser, activeGuildId, activeGuildTag]);

  // Continuous cloud auto-save with 4-second debounce whenever profile changes
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    hasPendingCloudSyncRef.current = true;
    const timerId = window.setTimeout(() => {
      hasPendingCloudSyncRef.current = false;
      void syncCloudProfile(firebaseUser, profile, {
        guildId: activeGuildId,
        guildTag: activeGuildTag,
      }).catch(() => {
        // Non-fatal background cloud sync
      });
    }, 4000);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [profile, firebaseUser, activeGuildId, activeGuildTag]);

  // Zero-data-loss lifecycle auto-save flush on tab backgrounding, page hide, or unload
  useEffect(() => {
    const flushAutoSave = () => {
      const currentProfile = latestProfileRef.current;
      playerRepository.saveProfile(currentProfile);

      const user = firebaseUserRef.current;
      if (hasPendingCloudSyncRef.current && user && user.emailVerified) {
        hasPendingCloudSyncRef.current = false;
        void syncCloudProfile(user, currentProfile, {
          guildId: activeGuildIdRef.current,
          guildTag: activeGuildTagRef.current,
        }).catch(() => {
          // Non-fatal background cloud sync flush
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAutoSave();
      }
    };

    window.addEventListener('pagehide', flushAutoSave);
    window.addEventListener('beforeunload', flushAutoSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Periodic 30-second local heartbeat auto-save for long active sessions
    const heartbeatId = window.setInterval(() => {
      playerRepository.saveProfile(latestProfileRef.current);
    }, 30000);

    return () => {
      window.removeEventListener('pagehide', flushAutoSave);
      window.removeEventListener('beforeunload', flushAutoSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(heartbeatId);
    };
  }, []);

  // Android / browser hardware back button ('popstate') support for sub-screens
  useEffect(() => {
    if (screen !== 'menu' && screen !== 'splash') {
      window.history.pushState({ screen }, '');
    }
  }, [screen]);

  useEffect(() => {
    const handlePopState = () => {
      setScreen((curr) => (curr !== 'menu' && curr !== 'splash' ? 'menu' : curr));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Hydrate server-side authoritative economy ledger once when entering the Market
  useEffect(() => {
    if (screen !== 'shop') return;
    const eco = normalizeEconomyState(profile.economy);
    void economyApiService.hydrateWallet({
      playerId: profile.playerId,
      coins: profile.coins,
      crystals: profile.crystals,
      essences: profile.campaign.elementalEssence,
      fragments: profile.campaign.ancestralFragments ?? 0,
      bag: eco.bag,
      unlockedRecipes: eco.unlockedRecipes,
      equipmentCount: profile.inventory.length,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, profile.playerId]);

  useEffect(() => {
    const unlock = () => {
      audioEngine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (screen !== 'gameplay' && screen !== 'splash') {
      audioEngine.setBgmTrack('menu');
    }
  }, [screen]);

  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setActiveGuildId('');
        setActiveGuildTag('');
        return;
      }
      if (!user.emailVerified || explicitLoginInProgressRef.current) {
        return;
      }
      void (async () => {
        try {
          const cloud = await loadCloudProfile(user.uid);
          if (cloud?.guildId) {
            setActiveGuildId(cloud.guildId);
            const guilds = await fetchPublicGuilds(40);
            const found = guilds.find((g) => g.guildId === cloud.guildId);
            setActiveGuildTag(found?.tag ?? '');
          }
          // Auto-restore from Cloud Save if local profile is fresh (level 1, 0 matches) and cloud has saved progress
          if (cloud?.profileData) {
            const localCurr = latestProfileRef.current;
            const localIsFresh =
              localCurr.accountLevel <= 1 &&
              localCurr.stats.matchesPlayed === 0 &&
              localCurr.coins === 300;
            const cloudLevel = Number(cloud.profileData.accountLevel ?? 1);
            const cloudMatches = Number(cloud.profileData.stats?.matchesPlayed ?? 0);
            if (localIsFresh && (cloudLevel > 1 || cloudMatches > 0)) {
              handleApplyCloudProfile(cloud.profileData);
            }
          }
        } catch {
          // Non-fatal; user can still play locally
        }
      })();
    });
    return () => unsub();
  }, []);

  const startNewHunt = () => {
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    setActiveMultiplayerMatch(null);
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleStartRegionExpedition = (regionId: CampaignRegionId) => {
    if (activeMultiplayerMatch) {
      multiplayerService.leaveRoom();
    }
    setActiveMultiplayerMatch(null);
    setProfile((prev) => ({ ...prev, selectedMapId: regionId }));
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleLaunchMultiplayerMatch = (match: ActiveMultiplayerMatch) => {
    setActiveMultiplayerMatch(match);
    setProfile((prev) => ({ ...prev, selectedMapId: match.mapId }));
    setLastResult(null);
    setMatchKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleApplyCloudProfile = (cloudData: Partial<PlayerProfile>) => {
    setProfile((prev) => {
      const mergedRaw: Partial<PlayerProfile> = {
        ...prev,
        ...cloudData,
        settings: { ...prev.settings, ...(cloudData.settings ?? {}) },
        stats: { ...prev.stats, ...(cloudData.stats ?? {}) },
        heroLevels: { ...prev.heroLevels, ...(cloudData.heroLevels ?? {}) },
        heroXp: { ...prev.heroXp, ...(cloudData.heroXp ?? {}) },
        skillTrees: { ...prev.skillTrees, ...(cloudData.skillTrees ?? {}) },
        equipped: { ...prev.equipped, ...(cloudData.equipped ?? {}) },
        campaign: {
          ...prev.campaign,
          ...(cloudData.campaign ?? {}),
          eggs: { ...prev.campaign.eggs, ...(cloudData.campaign?.eggs ?? {}) },
          dragons: { ...prev.campaign.dragons, ...(cloudData.campaign?.dragons ?? {}) },
        },
        economy: normalizeEconomyState({
          ...(prev.economy ?? {}),
          ...(cloudData.economy ?? {}),
          bag: { ...(prev.economy?.bag ?? {}), ...(cloudData.economy?.bag ?? {}) },
        }),
        battlePass: cloudData.battlePass ?? prev.battlePass,
      };
      return normalizeProfile(mergedRaw);
    });
  };

  const handleMatchFinished = (result: MatchResult) => {
    if (activeMultiplayerMatch) {
      multiplayerService.returnToRoomLobby();
    }
    const playerIdSnapshot = profile.playerId;
    setLastResult(result);
    setProfile((prev) => {
      const updated = applyMatchResultToProfile(prev, result);
      if (firebaseUser && firebaseUser.emailVerified) {
        void syncCloudProfile(firebaseUser, updated, {
          guildId: activeGuildId,
          guildTag: activeGuildTag,
        }).catch(() => {
          // Non-fatal background sync
        });
      }
      return updated;
    });
    setScreen('result');

    // Authoritative server-side Boss / Mini-Boss / Egg Guardian loot validation (Zero Firebase)
    const guardianDefeated = Boolean(result.expeditionSummary?.guardianDefeated);
    const hasHighTierKill =
      result.bossDefeated || guardianDefeated || (result.miniBossesDefeated ?? 0) > 0;

    if (hasHighTierKill) {
      const enemyCategory = result.bossDefeated
        ? BOSS_CATEGORY_BY_ID[result.bossId] ?? 'chefe_masmorra'
        : guardianDefeated
          ? 'chefe_lendario'
          : 'mini_chefe';
      const bossId = guardianDefeated
        ? `guardian_${result.expeditionSummary?.eggId ?? result.mapId}`
        : result.bossDefeated
          ? result.bossId
          : `miniboss_${result.mapId}`;

      void economyApiService
        .validateBossLoot({
          playerId: playerIdSnapshot,
          bossId,
          enemyCategory,
          matchDurationSec: Math.round(result.durationPlayedSec),
          lootDropsCount: result.lootDrops?.length ?? 0,
          eggId: result.expeditionSummary?.eggId,
        })
        .then((res) => {
          if (res.ok && res.verified && res.persistenceStatus === 'server_synced') {
            setLastResult((curr) =>
              curr === result
                ? {
                    ...curr,
                    bossLootVerified: true,
                    bossLootSignature: res.signature,
                  }
                : curr
            );
          }
        })
        .catch(() => {
          // Non-fatal offline fallback
        });
    }
  };

  const handleEggDiscoveredImmediate = (payload: {
    eggId: DragonId;
    regionId: CampaignRegionId;
    cluesFoundIndices: number[];
    serverVerified: boolean;
    verificationSignature?: string;
  }) => {
    setProfile((prev) => recordEggDiscoveryInProfile(prev, payload));
  };

  const handleStartIncubation = (eggId: DragonId) => {
    const currentProgress = profile.campaign.eggs[eggId]?.incubationProgress ?? 0;
    const playerId = profile.playerId;

    setProfile((prev) => {
      const target = prev.campaign.eggs[eggId];
      if (!target || target.status !== 'found') return prev;
      const nextEggs = { ...prev.campaign.eggs };
      for (const id of VALID_DRAGON_IDS) {
        nextEggs[id] = {
          ...nextEggs[id],
          isIncubating: id === eggId,
        };
      }
      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          eggs: nextEggs,
        },
      };
    });

    void dragonPersistenceService
      .startIncubation(playerId, eggId, currentProgress)
      .then((res) => {
        setProfile((prev) => {
          const target = prev.campaign.eggs[eggId];
          if (!target) return prev;
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              eggs: {
                ...prev.campaign.eggs,
                [eggId]: {
                  ...target,
                  persistenceStatus: res.status,
                  verificationSignature: res.signature ?? target.verificationSignature,
                },
              },
            },
          };
        });
      });
  };

  const handleInfuseIncubation = (
    eggId: DragonId,
    mode: 'fragments' | 'essence' | 'coins'
  ) => {
    const currentEgg = profile.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return;
    if (currentEgg.incubationProgress >= currentEgg.incubationRequired) return;
    if (mode === 'fragments' && (profile.campaign.ancestralFragments ?? 0) < 1) return;
    if (mode === 'essence' && profile.campaign.elementalEssence < 15) return;
    if (mode === 'coins' && profile.coins < 120) return;

    const delta = mode === 'fragments' ? 30 : mode === 'essence' ? 25 : 20;
    const currentProgress = currentEgg.incubationProgress;
    const playerId = profile.playerId;

    setProfile((prev) => {
      const target = prev.campaign.eggs[eggId];
      if (!target || target.status !== 'found') return prev;
      if (target.incubationProgress >= target.incubationRequired) return prev;

      if (mode === 'fragments') {
        const fragments = prev.campaign.ancestralFragments ?? 0;
        if (fragments < 1) return prev;
        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            ancestralFragments: fragments - 1,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                isIncubating: true,
                incubationProgress: Math.min(
                  target.incubationRequired,
                  target.incubationProgress + 30
                ),
              },
            },
          },
        };
      } else if (mode === 'essence') {
        if (prev.campaign.elementalEssence < 15) return prev;
        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            elementalEssence: prev.campaign.elementalEssence - 15,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                isIncubating: true,
                incubationProgress: Math.min(
                  target.incubationRequired,
                  target.incubationProgress + 25
                ),
              },
            },
          },
        };
      } else {
        if (prev.coins < 120) return prev;
        return {
          ...prev,
          coins: prev.coins - 120,
          campaign: {
            ...prev.campaign,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                isIncubating: true,
                incubationProgress: Math.min(
                  target.incubationRequired,
                  target.incubationProgress + 20
                ),
              },
            },
          },
        };
      }
    });

    void dragonPersistenceService
      .advanceIncubation({
        playerId,
        eggId,
        source: mode,
        delta,
        currentProgress,
      })
      .then((res) => {
        setProfile((prev) => {
          const target = prev.campaign.eggs[eggId];
          if (!target) return prev;
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              eggs: {
                ...prev.campaign.eggs,
                [eggId]: {
                  ...target,
                  persistenceStatus: res.status,
                  verificationSignature: res.signature ?? target.verificationSignature,
                },
              },
            },
          };
        });
      });
  };

  const handleClaimIncubationMission = (eggId: DragonId, missionId: string) => {
    const currentEgg = profile.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return;
    const mission = (currentEgg.incubationMissions ?? []).find((m) => m.id === missionId);
    if (!mission || mission.claimed || mission.progress < mission.target) return;

    const currentProgress = currentEgg.incubationProgress;
    const playerId = profile.playerId;

    setProfile((prev) => {
      const target = prev.campaign.eggs[eggId];
      if (!target || target.status !== 'found') return prev;
      const list = target.incubationMissions ?? [];
      const found = list.find((m) => m.id === missionId);
      if (!found || found.claimed || found.progress < found.target) return prev;

      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          eggs: {
            ...prev.campaign.eggs,
            [eggId]: {
              ...target,
              isIncubating: true,
              incubationProgress: Math.min(
                target.incubationRequired,
                target.incubationProgress + found.energyReward
              ),
              incubationMissions: list.map((m) =>
                m.id === missionId ? { ...m, claimed: true } : m
              ),
            },
          },
        },
      };
    });

    void dragonPersistenceService
      .advanceIncubation({
        playerId,
        eggId,
        source: 'mission',
        delta: mission.energyReward,
        currentProgress,
        missionId,
      })
      .then((res) => {
        setProfile((prev) => {
          const target = prev.campaign.eggs[eggId];
          if (!target) return prev;
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              eggs: {
                ...prev.campaign.eggs,
                [eggId]: {
                  ...target,
                  persistenceStatus: res.status,
                  verificationSignature: res.signature ?? target.verificationSignature,
                },
              },
            },
          };
        });
      });
  };

  const handleHatchEgg = (eggId: DragonId) => {
    const currentEgg = profile.campaign.eggs[eggId];
    if (!currentEgg || currentEgg.status !== 'found') return;
    if (currentEgg.incubationProgress < currentEgg.incubationRequired) return;

    const playerId = profile.playerId;

    setProfile((prev) => {
      const target = prev.campaign.eggs[eggId];
      if (!target || target.status !== 'found') return prev;
      if (target.incubationProgress < target.incubationRequired) return prev;

      const def = DRAGON_EGG_MAP[eggId];
      const now = Date.now();
      const nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
        id: `dragon_hatched_${eggId}`,
        timestamp: now,
        category: 'dragao',
        title: `Dragão Desperto: ${def.dragonName}`,
        text: `${def.dragonName} (${def.title}) nasceu do seu ovo ancestral e agora pode voar e lutar ao seu lado com ${def.signatureAbilityName}.`,
        regionId: def.regionId,
        eggId,
      });

      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          activeDragonId: prev.campaign.activeDragonId ?? eggId,
          eggs: {
            ...prev.campaign.eggs,
            [eggId]: {
              ...target,
              status: 'hatched',
              hatchedAt: now,
              isIncubating: false,
              incubationProgress: target.incubationRequired,
            },
          },
          dragons: {
            ...prev.campaign.dragons,
            [eggId]: {
              ...prev.campaign.dragons[eggId],
              unlocked: true,
              hatchedAt: now,
            },
          },
          journal: nextJournal,
        },
      };
    });

    void dragonPersistenceService.hatchEgg(playerId, eggId).then((res) => {
      setProfile((prev) => {
        const target = prev.campaign.eggs[eggId];
        if (!target) return prev;
        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            eggs: {
              ...prev.campaign.eggs,
              [eggId]: {
                ...target,
                persistenceStatus: res.status,
                verificationSignature: res.signature ?? target.verificationSignature,
              },
            },
          },
        };
      });
    });
  };

  const handleSelectActiveDragon = (dragonId: DragonId | null) => {
    setProfile((prev) => {
      if (dragonId && !prev.campaign.dragons[dragonId]?.unlocked) return prev;
      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          activeDragonId: dragonId,
        },
      };
    });
  };

  const handleTrainDragon = (dragonId: DragonId): TrainDragonResult | null => {
    const currentDragon = profile.campaign.dragons[dragonId];
    if (!currentDragon || !currentDragon.unlocked || currentDragon.level >= MAX_DRAGON_LEVEL) {
      return null;
    }
    if (profile.campaign.elementalEssence < 20) {
      return null;
    }

    const xpGain = 95 + Math.floor(currentDragon.level * 22);
    const { dragon: previewUpdated } = grantDragonXp(currentDragon, xpGain);
    const fromEvo = getDragonEvolutionStage(currentDragon.level);
    const toEvo = getDragonEvolutionStage(previewUpdated.level);
    const evolved = fromEvo.stage !== toEvo.stage;
    const playerId = profile.playerId;

    setProfile((prev) => {
      const dragon = prev.campaign.dragons[dragonId];
      if (!dragon || !dragon.unlocked || dragon.level >= MAX_DRAGON_LEVEL) return prev;
      if (prev.campaign.elementalEssence < 20) return prev;
      const actualGain = 95 + Math.floor(dragon.level * 22);
      const { dragon: updated } = grantDragonXp(dragon, actualGain);
      const prevEvo = getDragonEvolutionStage(dragon.level);
      const nextEvo = getDragonEvolutionStage(updated.level);

      let nextJournal = prev.campaign.journal;
      if (prevEvo.stage !== nextEvo.stage) {
        const def = DRAGON_EGG_MAP[dragonId];
        nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
          id: `dragon_evolved_${dragonId}_${nextEvo.stage}`,
          timestamp: Date.now(),
          category: 'dragao',
          title: `Evolução: ${def.dragonName} (${nextEvo.label})`,
          text: `${def.dragonName} alcançou o nível ${updated.level} e evoluiu para o estágio ${nextEvo.label} (${nextEvo.auraLabel}), ampliando sua envergadura, aura elemental e poder em combate.`,
          regionId: def.regionId,
          eggId: dragonId,
        });
      }

      return {
        ...prev,
        campaign: {
          ...prev.campaign,
          elementalEssence: prev.campaign.elementalEssence - 20,
          dragons: {
            ...prev.campaign.dragons,
            [dragonId]: updated,
          },
          journal: nextJournal,
        },
      };
    });

    void dragonPersistenceService.syncDragonEvolution(
      playerId,
      dragonId,
      previewUpdated.level,
      previewUpdated.xp
    );

    return {
      oldLevel: currentDragon.level,
      newLevel: previewUpdated.level,
      fromStage: fromEvo.stage,
      toStage: toEvo.stage,
      evolved,
    };
  };

  const handleTrainDragonAttribute = (
    dragonId: DragonId,
    attribute: DragonTrainingAttribute
  ): TrainDragonResult | null => {
    const currentDragon = profile.campaign.dragons[dragonId];
    if (!currentDragon || !currentDragon.unlocked) return null;
    const currentTraining = normalizeDragonTraining(currentDragon.training);
    const currentRank = currentTraining[attribute];
    if (currentRank >= MAX_DRAGON_TRAINING_RANK) return null;

    const cost = getDragonTrainingCost(currentRank);
    if (
      profile.campaign.elementalEssence < cost.essenceCost ||
      profile.coins < cost.coinsCost
    ) {
      return null;
    }

    const { dragon: previewUpdated } = grantDragonXp(currentDragon, cost.xpGain);
    const fromEvo = getDragonEvolutionStage(currentDragon.level);
    const toEvo = getDragonEvolutionStage(previewUpdated.level);
    const evolved = fromEvo.stage !== toEvo.stage;
    const nextRank = Math.min(MAX_DRAGON_TRAINING_RANK, currentRank + 1);
    const playerId = profile.playerId;

    setProfile((prev) => {
      const dragon = prev.campaign.dragons[dragonId];
      if (!dragon || !dragon.unlocked) return prev;
      const tr = normalizeDragonTraining(dragon.training);
      const rk = tr[attribute];
      if (rk >= MAX_DRAGON_TRAINING_RANK) return prev;
      const actualCost = getDragonTrainingCost(rk);
      if (
        prev.campaign.elementalEssence < actualCost.essenceCost ||
        prev.coins < actualCost.coinsCost
      ) {
        return prev;
      }

      const { dragon: xpUpdated } = grantDragonXp(dragon, actualCost.xpGain);
      const updatedDragon = {
        ...xpUpdated,
        training: {
          ...tr,
          [attribute]: Math.min(MAX_DRAGON_TRAINING_RANK, rk + 1),
        },
      };

      const prevEvo = getDragonEvolutionStage(dragon.level);
      const nextEvo = getDragonEvolutionStage(updatedDragon.level);
      let nextJournal = prev.campaign.journal;
      if (prevEvo.stage !== nextEvo.stage) {
        const def = DRAGON_EGG_MAP[dragonId];
        nextJournal = appendJournalEntryUnique(prev.campaign.journal, {
          id: `dragon_evolved_${dragonId}_${nextEvo.stage}`,
          timestamp: Date.now(),
          category: 'dragao',
          title: `Evolução: ${def.dragonName} (${nextEvo.label})`,
          text: `${def.dragonName} alcançou o nível ${updatedDragon.level} através do treinamento e evoluiu para o estágio ${nextEvo.label} (${nextEvo.auraLabel}).`,
          regionId: def.regionId,
          eggId: dragonId,
        });
      }

      return {
        ...prev,
        coins: prev.coins - actualCost.coinsCost,
        campaign: {
          ...prev.campaign,
          elementalEssence: prev.campaign.elementalEssence - actualCost.essenceCost,
          dragons: {
            ...prev.campaign.dragons,
            [dragonId]: updatedDragon,
          },
          journal: nextJournal,
        },
      };
    });

    void dragonPersistenceService.syncDragonTraining({
      playerId,
      dragonId,
      attribute,
      rank: nextRank,
      level: previewUpdated.level,
      xp: previewUpdated.xp,
    });

    return {
      oldLevel: currentDragon.level,
      newLevel: previewUpdated.level,
      fromStage: fromEvo.stage,
      toStage: toEvo.stage,
      evolved,
    };
  };

  const handleSelectHero = (heroId: HeroId) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      return { ...prev, selectedHeroId: heroId };
    });
  };

  const handleUnlockHero = (heroId: HeroId, currency: 'coins' | 'crystals') => {
    const hero = HERO_MAP[heroId];
    setProfile((prev) => {
      if (prev.unlockedHeroes.includes(heroId)) return prev;
      if (currency === 'coins') {
        if (prev.coins < hero.unlockCostCoins) return prev;
        return {
          ...prev,
          coins: prev.coins - hero.unlockCostCoins,
          unlockedHeroes: [...prev.unlockedHeroes, heroId],
          selectedHeroId: heroId,
        };
      } else {
        if (prev.crystals < hero.unlockCostCrystals) return prev;
        return {
          ...prev,
          crystals: prev.crystals - hero.unlockCostCrystals,
          unlockedHeroes: [...prev.unlockedHeroes, heroId],
          selectedHeroId: heroId,
        };
      }
    });
  };

  const handleUpgradeHero = (heroId: HeroId) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      const currLevel = prev.heroLevels[heroId] ?? 1;
      const cost = getHeroUpgradeCost(currLevel);
      if (prev.coins < cost) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        heroLevels: {
          ...prev.heroLevels,
          [heroId]: currLevel + 1,
        },
      };
    });
  };

  const handleAllocateSkillNode = (heroId: HeroId, nodeId: string) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      const node = HERO_SKILL_TREES[heroId].find((n) => n.id === nodeId);
      if (!node) return prev;
      const currentTree = prev.skillTrees?.[heroId] ?? {};
      const currRank = currentTree[nodeId] ?? 0;
      if (currRank >= node.maxRank) return prev;
      if (getHeroAvailableSkillPoints(prev, heroId) <= 0) return prev;
      return {
        ...prev,
        skillTrees: {
          ...prev.skillTrees,
          [heroId]: {
            ...currentTree,
            [nodeId]: currRank + 1,
          },
        },
      };
    });
  };

  const handleResetSkillTree = (heroId: HeroId) => {
    setProfile((prev) => {
      if (!prev.unlockedHeroes.includes(heroId)) return prev;
      return {
        ...prev,
        skillTrees: {
          ...prev.skillTrees,
          [heroId]: {},
        },
      };
    });
  };

  const handleSelectMap = (mapId: MapId) => {
    setProfile((prev) => ({ ...prev, selectedMapId: mapId }));
  };

  const handleSelectGameMode = (mode: PlayableArenaMode) => {
    setProfile((prev) => ({ ...prev, selectedGameMode: mode }));
  };

  const handleClaimFiveDragonsMastery = () => {
    setProfile((prev) => {
      if (prev.campaign.fiveDragonsMasteryClaimed) return prev;
      const allFiveUnlocked = VALID_DRAGON_IDS.every(
        (id) => prev.campaign.eggs[id]?.status === 'hatched'
      );
      if (!allFiveUnlocked) return prev;
      return {
        ...prev,
        equippedTitleId: 'senhor_cinco_dragoes',
        campaign: {
          ...prev.campaign,
          fiveDragonsMasteryClaimed: true,
        },
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setProfile((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleEquipItem = (item: EquipmentItem) => {
    setProfile((prev) => ({
      ...prev,
      equipped: {
        ...prev.equipped,
        [item.slot]: item.instanceId,
      },
    }));
  };

  const handleUnequipSlot = (slot: EquipmentSlot) => {
    setProfile((prev) => ({
      ...prev,
      equipped: {
        ...prev.equipped,
        [slot]: null,
      },
    }));
  };

  const appendMarketTx = (
    prevEco: ReturnType<typeof normalizeEconomyState>,
    tx: MarketTransaction
  ) => [tx, ...prevEco.marketHistory].slice(0, 40);

  const handleUpgradeItem = async (instanceId: string): Promise<MarketActionFeedback> => {
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return { ok: false, message: 'Equipamento não encontrado.' };
    const cost = getEquipmentUpgradeCost(target);
    if (profile.coins < cost) return { ok: false, message: 'Ouro insuficiente para aprimorar.' };

    const apiRes = await economyApiService.upgradeEquipment({
      playerId: profile.playerId,
      instanceId: target.instanceId,
      itemName: target.name,
      rarity: target.rarity,
      currentLevel: target.level,
    });
    const serverVerified = apiRes.persistenceStatus === 'server_synced' && apiRes.ok;

    setProfile((prev) => {
      const current = prev.inventory.find((i) => i.instanceId === instanceId);
      if (!current) return prev;
      const c = getEquipmentUpgradeCost(current);
      if (prev.coins < c) return prev;
      const eco = normalizeEconomyState(prev.economy);
      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'upgrade',
        itemId: current.instanceId,
        itemName: `${current.name} (Nv.${current.level + 1})`,
        rarity: current.rarity,
        quantity: 1,
        currency: 'coins',
        totalAmount: c,
        serverVerified,
      };
      return {
        ...prev,
        coins: Math.max(0, prev.coins - c),
        inventory: prev.inventory.map((item) =>
          item.instanceId === instanceId
            ? { ...item, level: item.level + 1 }
            : item
        ),
        economy: {
          ...eco,
          marketHistory: appendMarketTx(eco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `${target.name} aprimorado para o Nível ${target.level + 1}!`,
      serverVerified,
    };
  };

  const handleAscendItem = (instanceId: string) => {
    setProfile((prev) => {
      const target = prev.inventory.find((i) => i.instanceId === instanceId);
      if (!target) return prev;
      const cost = getEquipmentAscendCost(target);
      if (!cost) return prev;
      if (target.level < cost.requiredLevel) return prev;
      const frags = prev.campaign.ancestralFragments ?? 0;
      if (prev.coins < cost.coins || prev.crystals < cost.crystals || frags < cost.fragments) {
        return prev;
      }
      const ascended = ascendEquipmentRarity(target);
      return {
        ...prev,
        coins: Math.max(0, prev.coins - cost.coins),
        crystals: Math.max(0, prev.crystals - cost.crystals),
        forgedAscensionsCount: (prev.forgedAscensionsCount ?? 0) + 1,
        campaign: {
          ...prev.campaign,
          ancestralFragments: Math.max(0, frags - cost.fragments),
        },
        inventory: prev.inventory.map((item) =>
          item.instanceId === instanceId ? ascended : item
        ),
      };
    });
  };

  const handleDismantleItem = (instanceId: string) => {
    setProfile((prev) => {
      const isEquipped =
        prev.equipped.weapon === instanceId ||
        prev.equipped.armor === instanceId ||
        prev.equipped.relic === instanceId;
      if (isEquipped) return prev;

      const target = prev.inventory.find((i) => i.instanceId === instanceId);
      if (!target || target.isQuestUnique) return prev;
      const refund = getEquipmentDismantleValue(target);

      return {
        ...prev,
        coins: prev.coins + refund,
        inventory: prev.inventory.filter((i) => i.instanceId !== instanceId),
      };
    });
  };

  const handleBuyMarketItem = async (
    marketItemId: string,
    quantity: number
  ): Promise<MarketActionFeedback> => {
    const item = MARKET_CATALOG_MAP[marketItemId];
    if (!item) return { ok: false, message: 'Item não encontrado no catálogo.' };
    const eco = normalizeEconomyState(profile.economy);
    if (item.unlocksRecipeId && eco.unlockedRecipes.includes(item.unlocksRecipeId)) {
      return { ok: false, message: 'Esta receita já está desbloqueada no Ferreiro Torin.' };
    }
    const qty = item.unlocksRecipeId ? 1 : Math.max(1, Math.floor(quantity));
    const boughtToday = eco.stockPurchasesToday[marketItemId] ?? 0;
    if (boughtToday + qty > item.dailyStock) {
      return { ok: false, message: 'Estoque diário insuficiente para este item.' };
    }
    if (item.kind === 'equipment' && profile.inventory.length + qty > eco.maxEquipmentSlots) {
      return { ok: false, message: 'Espaço insuficiente no inventário de equipamentos.' };
    }
    const totalCost = item.price * qty;
    if (item.currency === 'coins' && profile.coins < totalCost) {
      return { ok: false, message: 'Ouro insuficiente para concluir a compra.' };
    }
    if (item.currency === 'crystals' && profile.crystals < totalCost) {
      return { ok: false, message: 'Cristais insuficientes para concluir a compra.' };
    }

    const apiRes = await economyApiService.buyItem({
      playerId: profile.playerId,
      marketItemId,
      quantity: qty,
      currentEquipmentCount: profile.inventory.length,
      maxEquipmentSlots: eco.maxEquipmentSlots,
    });
    if (apiRes.persistenceStatus === 'server_synced' && !apiRes.ok) {
      return {
        ok: false,
        message:
          apiRes.error === 'insufficient_funds'
            ? 'Saldo insuficiente validado pelo servidor.'
            : apiRes.error === 'duplicate_transaction'
              ? 'Transação duplicada bloqueada.'
              : 'Não foi possível concluir a compra no servidor.',
        serverVerified: true,
      };
    }

    const serverVerified = apiRes.persistenceStatus === 'server_synced';
    let createdEquipment: EquipmentItem | undefined;

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      if (item.currency === 'coins' && prev.coins < totalCost) return prev;
      if (item.currency === 'crystals' && prev.crystals < totalCost) return prev;

      const nextInventory = [...prev.inventory];
      const nextBag = { ...prevEco.bag };
      const nextUnlocked = [...prevEco.unlockedRecipes];
      let nextEssence = prev.campaign.elementalEssence;
      let nextFragments = prev.campaign.ancestralFragments ?? 0;

      if (item.kind === 'equipment' && item.equipmentTemplateId) {
        const tpl = EQUIPMENT_TEMPLATE_MAP[item.equipmentTemplateId];
        if (tpl) {
          for (let i = 0; i < qty; i++) {
            const inst = instantiateEquipment(tpl, 1);
            if (!createdEquipment) createdEquipment = inst;
            nextInventory.unshift(inst);
          }
        }
      } else if (item.essenceGrant) {
        nextEssence += item.essenceGrant * qty;
      } else if (item.fragmentGrant) {
        nextFragments += item.fragmentGrant * qty;
      } else if (item.unlocksRecipeId) {
        if (!nextUnlocked.includes(item.unlocksRecipeId)) {
          nextUnlocked.push(item.unlocksRecipeId);
        }
      } else {
        nextBag[item.id] = Math.min(999, (nextBag[item.id] ?? 0) + qty);
      }

      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'buy',
        itemId: item.id,
        itemName: item.name,
        rarity: item.rarity,
        quantity: qty,
        currency: item.currency,
        totalAmount: totalCost,
        serverVerified,
      };

      return {
        ...prev,
        coins: item.currency === 'coins' ? Math.max(0, prev.coins - totalCost) : prev.coins,
        crystals:
          item.currency === 'crystals' ? Math.max(0, prev.crystals - totalCost) : prev.crystals,
        inventory: nextInventory,
        campaign: {
          ...prev.campaign,
          elementalEssence: nextEssence,
          ancestralFragments: nextFragments,
        },
        economy: {
          ...prevEco,
          bag: nextBag,
          unlockedRecipes: nextUnlocked,
          stockPurchasesToday: {
            ...prevEco.stockPurchasesToday,
            [marketItemId]: (prevEco.stockPurchasesToday[marketItemId] ?? 0) + qty,
          },
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: item.unlocksRecipeId
        ? `Receita desbloqueada no Ferreiro Torin: ${item.name}!`
        : `Compra concluída: ${qty}× ${item.name}!`,
      serverVerified,
      grantedEquipment: createdEquipment,
    };
  };

  const handleSellEquipment = async (instanceId: string): Promise<MarketActionFeedback> => {
    const isEquipped =
      profile.equipped.weapon === instanceId ||
      profile.equipped.armor === instanceId ||
      profile.equipped.relic === instanceId;
    if (isEquipped) {
      return { ok: false, message: 'Desequipe este item antes de vendê-lo.' };
    }
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return { ok: false, message: 'Equipamento não encontrado.' };
    if (target.isQuestUnique) {
      return { ok: false, message: 'Itens únicos de missão não podem ser vendidos.' };
    }

    const sellCoins = getEquipmentSellValue(target);
    const apiRes = await economyApiService.sellItem({
      playerId: profile.playerId,
      kind: 'equipment',
      itemId: target.instanceId,
      itemName: target.name,
      rarity: target.rarity,
      level: target.level,
      enchantTier: target.enchantment?.tier ?? 0,
      quantity: 1,
      isEquipped: false,
      isQuestUnique: Boolean(target.isQuestUnique),
    });
    if (apiRes.persistenceStatus === 'server_synced' && !apiRes.ok) {
      return { ok: false, message: 'Venda bloqueada pelo servidor.', serverVerified: true };
    }

    const serverVerified = apiRes.persistenceStatus === 'server_synced';
    const buybackId = apiRes.buybackId ?? `bb_${Date.now()}`;

    setProfile((prev) => {
      const stillEq =
        prev.equipped.weapon === instanceId ||
        prev.equipped.armor === instanceId ||
        prev.equipped.relic === instanceId;
      if (stillEq) return prev;
      const found = prev.inventory.find((i) => i.instanceId === instanceId);
      if (!found || found.isQuestUnique) return prev;

      const prevEco = normalizeEconomyState(prev.economy);
      const entry: BuybackEntry = {
        id: buybackId,
        soldAt: Date.now(),
        kind: 'equipment',
        itemName: found.name,
        rarity: found.rarity,
        quantity: 1,
        buybackPriceCoins: sellCoins,
        equipmentSnapshot: found,
      };
      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'sell',
        itemId: found.instanceId,
        itemName: found.name,
        rarity: found.rarity,
        quantity: 1,
        currency: 'coins',
        totalAmount: sellCoins,
        serverVerified,
      };
      return {
        ...prev,
        coins: prev.coins + sellCoins,
        inventory: prev.inventory.filter((i) => i.instanceId !== instanceId),
        economy: {
          ...prevEco,
          buybackBuffer: [entry, ...prevEco.buybackBuffer].slice(0, 12),
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `Vendido: ${target.name} por +${sellCoins.toLocaleString('pt-BR')} Ouro!`,
      serverVerified,
    };
  };

  const handleSellBagItem = async (
    bagItemId: string,
    quantity: number
  ): Promise<MarketActionFeedback> => {
    const def = MARKET_CATALOG_MAP[bagItemId];
    if (!def || def.cannotSell) {
      return { ok: false, message: 'Este item não pode ser vendido.' };
    }
    const eco = normalizeEconomyState(profile.economy);
    const owned = eco.bag[bagItemId] ?? 0;
    const qty = Math.max(1, Math.min(owned, Math.floor(quantity)));
    if (owned < qty) {
      return { ok: false, message: 'Quantidade insuficiente na mochila.' };
    }

    const totalEarned = def.sellPriceCoins * qty;
    const apiRes = await economyApiService.sellItem({
      playerId: profile.playerId,
      kind: 'bag',
      itemId: bagItemId,
      itemName: def.name,
      rarity: def.rarity,
      quantity: qty,
      isQuestUnique: Boolean(def.cannotSell),
    });
    if (apiRes.persistenceStatus === 'server_synced' && !apiRes.ok) {
      return { ok: false, message: 'Venda bloqueada pelo servidor.', serverVerified: true };
    }

    const serverVerified = apiRes.persistenceStatus === 'server_synced';
    const buybackId = apiRes.buybackId ?? `bb_${Date.now()}`;

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      const curr = prevEco.bag[bagItemId] ?? 0;
      if (curr < qty) return prev;
      const nextBag = { ...prevEco.bag };
      const rem = curr - qty;
      if (rem > 0) nextBag[bagItemId] = rem;
      else delete nextBag[bagItemId];

      const entry: BuybackEntry = {
        id: buybackId,
        soldAt: Date.now(),
        kind: 'bag',
        itemName: def.name,
        rarity: def.rarity,
        quantity: qty,
        buybackPriceCoins: totalEarned,
        bagItemId,
      };
      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'sell',
        itemId: bagItemId,
        itemName: def.name,
        rarity: def.rarity,
        quantity: qty,
        currency: 'coins',
        totalAmount: totalEarned,
        serverVerified,
      };
      return {
        ...prev,
        coins: prev.coins + totalEarned,
        economy: {
          ...prevEco,
          bag: nextBag,
          buybackBuffer: [entry, ...prevEco.buybackBuffer].slice(0, 12),
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `Vendido: ${qty}× ${def.name} por +${totalEarned.toLocaleString('pt-BR')} Ouro!`,
      serverVerified,
    };
  };

  const handleBuybackItem = async (buybackId: string): Promise<MarketActionFeedback> => {
    const eco = normalizeEconomyState(profile.economy);
    const entry = eco.buybackBuffer.find((b) => b.id === buybackId);
    if (!entry) return { ok: false, message: 'Item de recompra não encontrado.' };
    if (profile.coins < entry.buybackPriceCoins) {
      return { ok: false, message: 'Ouro insuficiente para recomprar este item.' };
    }
    if (entry.kind === 'equipment' && profile.inventory.length >= eco.maxEquipmentSlots) {
      return { ok: false, message: 'Inventário cheio para recomprar este equipamento.' };
    }

    const apiRes = await economyApiService.buybackItem({
      playerId: profile.playerId,
      buybackId: entry.id,
      buybackPriceCoins: entry.buybackPriceCoins,
      itemName: entry.itemName,
      rarity: entry.rarity,
      quantity: entry.quantity,
    });
    const serverVerified = apiRes.persistenceStatus === 'server_synced' && apiRes.ok;

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      const found = prevEco.buybackBuffer.find((b) => b.id === buybackId);
      if (!found || prev.coins < found.buybackPriceCoins) return prev;

      const nextInventory = [...prev.inventory];
      const nextBag = { ...prevEco.bag };
      if (found.kind === 'equipment' && found.equipmentSnapshot) {
        nextInventory.unshift(found.equipmentSnapshot);
      } else if (found.kind === 'bag' && found.bagItemId) {
        nextBag[found.bagItemId] = Math.min(
          999,
          (nextBag[found.bagItemId] ?? 0) + found.quantity
        );
      }

      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'buyback',
        itemId: found.id,
        itemName: found.itemName,
        rarity: found.rarity,
        quantity: found.quantity,
        currency: 'coins',
        totalAmount: found.buybackPriceCoins,
        serverVerified,
      };

      return {
        ...prev,
        coins: Math.max(0, prev.coins - found.buybackPriceCoins),
        inventory: nextInventory,
        economy: {
          ...prevEco,
          bag: nextBag,
          buybackBuffer: prevEco.buybackBuffer.filter((b) => b.id !== buybackId),
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `Recompra concluída: ${entry.itemName} devolvido ao seu inventário!`,
      serverVerified,
    };
  };

  const handleCraftRecipe = async (recipeId: string): Promise<MarketActionFeedback> => {
    const recipe = BLACKSMITH_RECIPE_MAP[recipeId];
    if (!recipe) return { ok: false, message: 'Receita não encontrada.' };
    const tpl = EQUIPMENT_TEMPLATE_MAP[recipe.outputTemplateId];
    if (!tpl) return { ok: false, message: 'Equipamento da receita não encontrado.' };

    const eco = normalizeEconomyState(profile.economy);
    if (recipe.requiresUnlock && !eco.unlockedRecipes.includes(recipeId)) {
      return { ok: false, message: 'Receita bloqueada. Obtenha o Pergaminho em Itens Especiais.' };
    }
    if (profile.inventory.length >= eco.maxEquipmentSlots) {
      return { ok: false, message: 'Inventário de equipamentos cheio.' };
    }
    if (
      profile.coins < recipe.goldCost ||
      profile.campaign.elementalEssence < recipe.essenceCost ||
      (profile.campaign.ancestralFragments ?? 0) < recipe.fragmentCost ||
      !recipe.materials.every((m) => (eco.bag[m.itemId] ?? 0) >= m.qty)
    ) {
      return { ok: false, message: 'Recursos ou materiais insuficientes para esta forja.' };
    }

    const apiRes = await economyApiService.craftRecipe({
      playerId: profile.playerId,
      recipeId,
      unlockedRecipes: eco.unlockedRecipes,
    });
    const serverVerified = apiRes.persistenceStatus === 'server_synced' && apiRes.ok;
    const crafted = instantiateEquipment(tpl, 1);

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      if (
        prev.coins < recipe.goldCost ||
        prev.campaign.elementalEssence < recipe.essenceCost ||
        (prev.campaign.ancestralFragments ?? 0) < recipe.fragmentCost ||
        !recipe.materials.every((m) => (prevEco.bag[m.itemId] ?? 0) >= m.qty)
      ) {
        return prev;
      }
      const nextBag = { ...prevEco.bag };
      for (const m of recipe.materials) {
        const rem = (nextBag[m.itemId] ?? 0) - m.qty;
        if (rem > 0) nextBag[m.itemId] = rem;
        else delete nextBag[m.itemId];
      }
      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'craft',
        itemId: recipe.id,
        itemName: crafted.name,
        rarity: crafted.rarity,
        quantity: 1,
        currency: 'coins',
        totalAmount: recipe.goldCost,
        serverVerified,
      };
      return {
        ...prev,
        coins: Math.max(0, prev.coins - recipe.goldCost),
        inventory: [crafted, ...prev.inventory],
        campaign: {
          ...prev.campaign,
          elementalEssence: Math.max(0, prev.campaign.elementalEssence - recipe.essenceCost),
          ancestralFragments: Math.max(
            0,
            (prev.campaign.ancestralFragments ?? 0) - recipe.fragmentCost
          ),
        },
        economy: {
          ...prevEco,
          bag: nextBag,
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `Forja concluída! ${crafted.name} adicionado ao seu inventário.`,
      serverVerified,
      grantedEquipment: crafted,
    };
  };

  const handleCombineMaterials = async (combinationId: string): Promise<MarketActionFeedback> => {
    const comb = MATERIAL_COMBINATIONS.find((c) => c.id === combinationId);
    if (!comb) return { ok: false, message: 'Combinação não encontrada.' };
    const eco = normalizeEconomyState(profile.economy);
    if (
      profile.coins < comb.goldCost ||
      !comb.inputs.every((i) => (eco.bag[i.itemId] ?? 0) >= i.qty)
    ) {
      return { ok: false, message: 'Materiais ou ouro insuficientes para combinar.' };
    }

    const apiRes = await economyApiService.combineMaterials({
      playerId: profile.playerId,
      combinationId,
    });
    const serverVerified = apiRes.persistenceStatus === 'server_synced' && apiRes.ok;

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      if (
        prev.coins < comb.goldCost ||
        !comb.inputs.every((i) => (prevEco.bag[i.itemId] ?? 0) >= i.qty)
      ) {
        return prev;
      }
      const nextBag = { ...prevEco.bag };
      for (const inp of comb.inputs) {
        const rem = (nextBag[inp.itemId] ?? 0) - inp.qty;
        if (rem > 0) nextBag[inp.itemId] = rem;
        else delete nextBag[inp.itemId];
      }
      if (comb.outputBagItemId) {
        nextBag[comb.outputBagItemId] = Math.min(
          999,
          (nextBag[comb.outputBagItemId] ?? 0) + comb.outputQty
        );
      }
      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'combine',
        itemId: comb.id,
        itemName: comb.name,
        rarity: 'epico',
        quantity: comb.outputQty,
        currency: 'coins',
        totalAmount: comb.goldCost,
        serverVerified,
      };
      return {
        ...prev,
        coins: Math.max(0, prev.coins - comb.goldCost),
        campaign: {
          ...prev.campaign,
          ancestralFragments:
            (prev.campaign.ancestralFragments ?? 0) + (comb.outputFragmentGrant ?? 0),
          elementalEssence:
            prev.campaign.elementalEssence + (comb.outputEssenceGrant ?? 0),
        },
        economy: {
          ...prevEco,
          bag: nextBag,
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `${comb.name} concluída com sucesso na Forja de Torin!`,
      serverVerified,
    };
  };

  const handleEnchantEquipment = async (
    instanceId: string,
    element: EnchantmentElement
  ): Promise<MarketActionFeedback> => {
    const target = profile.inventory.find((i) => i.instanceId === instanceId);
    if (!target) return { ok: false, message: 'Equipamento não encontrado.' };
    const opt = ENCHANTMENT_MAP[element];
    const sameEl = target.enchantment?.element === element;
    const currTier = sameEl ? target.enchantment!.tier : 0;
    if (currTier >= 5) {
      return { ok: false, message: 'Este equipamento já atingiu o grau máximo (+5).' };
    }
    const nextTier = currTier + 1;
    const goldCost = Math.round(opt.baseGoldCost * (1 + currTier * 0.45));
    const essenceCost = Math.round(opt.essenceCost * (1 + currTier * 0.35));
    const eco = normalizeEconomyState(profile.economy);
    if (
      profile.coins < goldCost ||
      profile.campaign.elementalEssence < essenceCost ||
      (eco.bag['spc_enchant_stone'] ?? 0) < opt.stoneCost
    ) {
      return {
        ok: false,
        message: 'Recursos insuficientes (Ouro, Essência ou Pedra de Encantamento).',
      };
    }

    const apiRes = await economyApiService.enchantEquipment({
      playerId: profile.playerId,
      instanceId: target.instanceId,
      itemName: target.name,
      rarity: target.rarity,
      element,
      currentTier: currTier,
    });
    const serverVerified = apiRes.persistenceStatus === 'server_synced' && apiRes.ok;

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      const stones = prevEco.bag['spc_enchant_stone'] ?? 0;
      if (
        prev.coins < goldCost ||
        prev.campaign.elementalEssence < essenceCost ||
        stones < opt.stoneCost
      ) {
        return prev;
      }
      const nextBag = { ...prevEco.bag };
      const rem = stones - opt.stoneCost;
      if (rem > 0) nextBag['spc_enchant_stone'] = rem;
      else delete nextBag['spc_enchant_stone'];

      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'enchant',
        itemId: target.instanceId,
        itemName: `${target.name} · ${opt.label} +${nextTier}`,
        rarity: target.rarity,
        quantity: 1,
        currency: 'coins',
        totalAmount: goldCost,
        serverVerified,
      };
      return {
        ...prev,
        coins: Math.max(0, prev.coins - goldCost),
        campaign: {
          ...prev.campaign,
          elementalEssence: Math.max(0, prev.campaign.elementalEssence - essenceCost),
        },
        inventory: prev.inventory.map((item) =>
          item.instanceId === instanceId
            ? {
                ...item,
                enchantment: {
                  element,
                  tier: nextTier,
                  label: opt.label,
                  bonusPct: +(opt.bonusPerTierPct * nextTier).toFixed(3),
                },
              }
            : item
        ),
        economy: {
          ...prevEco,
          bag: nextBag,
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `${target.name} encantado com ${opt.label} +${nextTier}!`,
      serverVerified,
    };
  };

  const handleClaimDailyReward = async (): Promise<MarketActionFeedback> => {
    const eco = normalizeEconomyState(profile.economy);
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (eco.lastDailyRewardDate === today) {
      return { ok: false, message: 'A recompensa diária de hoje já foi resgatada.' };
    }

    const apiRes = await economyApiService.claimDailyReward({ playerId: profile.playerId });
    if (apiRes.persistenceStatus === 'server_synced' && !apiRes.ok) {
      return {
        ok: false,
        message: 'Recompensa diária já resgatada hoje no servidor.',
        serverVerified: true,
      };
    }

    const serverVerified = apiRes.persistenceStatus === 'server_synced';
    const nextDay = apiRes.day ?? (eco.dailyRewardStreak % DAILY_REWARD_SCHEDULE.length) + 1;
    const reward = DAILY_REWARD_SCHEDULE[nextDay - 1] ?? DAILY_REWARD_SCHEDULE[0];

    setProfile((prev) => {
      const prevEco = normalizeEconomyState(prev.economy);
      if (prevEco.lastDailyRewardDate === today) return prev;
      const nextBag = { ...prevEco.bag };
      if (reward.bonusBagItemId && reward.bonusBagQty) {
        nextBag[reward.bonusBagItemId] = Math.min(
          999,
          (nextBag[reward.bonusBagItemId] ?? 0) + reward.bonusBagQty
        );
      }
      const tx: MarketTransaction = {
        id: apiRes.txId ?? `tx_${Date.now()}`,
        timestamp: Date.now(),
        kind: 'daily',
        itemId: `daily_day_${nextDay}`,
        itemName: reward.label,
        rarity: nextDay === 7 ? 'lendario' : 'raro',
        quantity: 1,
        currency: 'coins',
        totalAmount: reward.coins,
        serverVerified,
      };
      return {
        ...prev,
        coins: prev.coins + reward.coins,
        crystals: prev.crystals + reward.crystals,
        campaign: {
          ...prev.campaign,
          elementalEssence: prev.campaign.elementalEssence + reward.essences,
          ancestralFragments: (prev.campaign.ancestralFragments ?? 0) + reward.fragments,
        },
        economy: {
          ...prevEco,
          bag: nextBag,
          lastDailyRewardDate: today,
          dailyRewardStreak: nextDay,
          marketHistory: appendMarketTx(prevEco, tx),
        },
      };
    });

    return {
      ok: true,
      message: `${reward.label} resgatada! +${reward.coins} Ouro, +${reward.crystals} Cristais e +${reward.essences} Essências.`,
      serverVerified,
    };
  };

  const handleUseBagItem = (bagItemId: string): { ok: boolean; message: string } => {
    const def = MARKET_CATALOG_MAP[bagItemId];
    if (!def) return { ok: false, message: 'Item não encontrado.' };
    const eco = normalizeEconomyState(profile.economy);
    const owned = eco.bag[bagItemId] ?? 0;
    if (owned <= 0) return { ok: false, message: 'Você não possui este item na mochila.' };

    if (def.kind === 'recipe' && def.unlocksRecipeId) {
      if (eco.unlockedRecipes.includes(def.unlocksRecipeId)) {
        return { ok: false, message: 'Esta receita já está desbloqueada no Ferreiro.' };
      }
      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const nextBag = { ...prevEco.bag };
        const rem = (nextBag[bagItemId] ?? 0) - 1;
        if (rem > 0) nextBag[bagItemId] = rem;
        else delete nextBag[bagItemId];
        return {
          ...prev,
          economy: {
            ...prevEco,
            bag: nextBag,
            unlockedRecipes: [...prevEco.unlockedRecipes, def.unlocksRecipeId!],
          },
        };
      });
      return { ok: true, message: `Receita aprendida: ${def.name}! Visite o Ferreiro Torin.` };
    }

    if (def.kind === 'potion') {
      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const nextBag = { ...prevEco.bag };
        const rem = (nextBag[bagItemId] ?? 0) - 1;
        if (rem > 0) nextBag[bagItemId] = rem;
        else delete nextBag[bagItemId];

        const nextBuffs = { ...prevEco.activePotionBuffs };
        if (bagItemId === 'pot_legendary_phoenix') {
          nextBuffs.strength = (nextBuffs.strength ?? 0) + 2;
          nextBuffs.speed = (nextBuffs.speed ?? 0) + 2;
          nextBuffs.resistance = (nextBuffs.resistance ?? 0) + 2;
          nextBuffs.mana = (nextBuffs.mana ?? 0) + 2;
        } else if (bagItemId === 'pot_rare_crimson_elixir') {
          nextBuffs.strength = (nextBuffs.strength ?? 0) + 1;
          nextBuffs.resistance = (nextBuffs.resistance ?? 0) + 1;
        } else if (def.potionBuff) {
          nextBuffs[def.potionBuff] = (nextBuffs[def.potionBuff] ?? 0) + 1;
        }

        return {
          ...prev,
          economy: {
            ...prevEco,
            bag: nextBag,
            activePotionBuffs: nextBuffs,
          },
        };
      });
      return {
        ok: true,
        message: `${def.name} ativada! Bônus aplicado aos atributos do herói para a próxima batalha.`,
      };
    }

    if (def.incubationEnergyGain || def.dragonXpGain) {
      const incubatingEggId = VALID_DRAGON_IDS.find(
        (id) => profile.campaign.eggs[id].status === 'found' && profile.campaign.eggs[id].isIncubating
      );
      const activeDragonId = profile.campaign.activeDragonId;

      if (def.incubationEnergyGain && incubatingEggId) {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          const nextBag = { ...prevEco.bag };
          const rem = (nextBag[bagItemId] ?? 0) - 1;
          if (rem > 0) nextBag[bagItemId] = rem;
          else delete nextBag[bagItemId];
          const egg = prev.campaign.eggs[incubatingEggId];
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              eggs: {
                ...prev.campaign.eggs,
                [incubatingEggId]: {
                  ...egg,
                  incubationProgress: Math.min(
                    egg.incubationRequired,
                    egg.incubationProgress + def.incubationEnergyGain!
                  ),
                },
              },
            },
            economy: { ...prevEco, bag: nextBag },
          };
        });
        return {
          ok: true,
          message: `+${def.incubationEnergyGain} Energia Elemental infundida no ovo em incubação!`,
        };
      }

      if (def.dragonXpGain && activeDragonId && profile.campaign.dragons[activeDragonId]?.unlocked) {
        setProfile((prev) => {
          const prevEco = normalizeEconomyState(prev.economy);
          const nextBag = { ...prevEco.bag };
          const rem = (nextBag[bagItemId] ?? 0) - 1;
          if (rem > 0) nextBag[bagItemId] = rem;
          else delete nextBag[bagItemId];
          const prevDragon = prev.campaign.dragons[activeDragonId];
          const { dragon } = grantDragonXp(prevDragon, def.dragonXpGain!);
          return {
            ...prev,
            campaign: {
              ...prev.campaign,
              dragons: {
                ...prev.campaign.dragons,
                [activeDragonId]: dragon,
              },
            },
            economy: { ...prevEco, bag: nextBag },
          };
        });
        return {
          ok: true,
          message: `${DRAGON_EGG_MAP[activeDragonId].dragonName} recebeu +${def.dragonXpGain} XP!`,
        };
      }

      return {
        ok: false,
        message: 'Ative um Dragão Companheiro ou inicie uma Incubação antes de usar este item.',
      };
    }

    if (def.essenceGrant || def.fragmentGrant) {
      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const nextBag = { ...prevEco.bag };
        const rem = (nextBag[bagItemId] ?? 0) - 1;
        if (rem > 0) nextBag[bagItemId] = rem;
        else delete nextBag[bagItemId];
        return {
          ...prev,
          campaign: {
            ...prev.campaign,
            elementalEssence: prev.campaign.elementalEssence + (def.essenceGrant ?? 0),
            ancestralFragments: (prev.campaign.ancestralFragments ?? 0) + (def.fragmentGrant ?? 0),
          },
          economy: { ...prevEco, bag: nextBag },
        };
      });
      return { ok: true, message: `${def.name} absorvido ao seu estoque global!` };
    }

    if (bagItemId === 'spc_dungeon_key') {
      const hasSpace = profile.inventory.length < eco.maxEquipmentSlots;
      const bonusItem = hasSpace ? rollChestEquipment('hunter') : null;
      setProfile((prev) => {
        const prevEco = normalizeEconomyState(prev.economy);
        const nextBag = { ...prevEco.bag };
        const rem = (nextBag[bagItemId] ?? 0) - 1;
        if (rem > 0) nextBag[bagItemId] = rem;
        else delete nextBag[bagItemId];
        return {
          ...prev,
          coins: prev.coins + 160,
          inventory: bonusItem ? [bonusItem, ...prev.inventory] : prev.inventory,
          campaign: {
            ...prev.campaign,
            elementalEssence: prev.campaign.elementalEssence + 20,
            ancestralFragments:
              (prev.campaign.ancestralFragments ?? 0) + (bonusItem ? 0 : 2),
          },
          economy: { ...prevEco, bag: nextBag },
        };
      });
      return {
        ok: true,
        message: bonusItem
          ? `Cofre Sombrio aberto! +160 Ouro, +20 Essências e ${bonusItem.name}!`
          : 'Cofre Sombrio aberto! +160 Ouro, +20 Essências e +2 Fragmentos Ancestrais!',
      };
    }

    return { ok: false, message: 'Use este material diretamente na Forja do Ferreiro Torin.' };
  };

  const handleBuyChest = (tier: 'hunter' | 'arcane'): EquipmentItem | null => {
    if (tier === 'hunter' && profile.coins < 220) return null;
    if (tier === 'arcane' && profile.crystals < 30) return null;

    const newItem = rollChestEquipment(tier);
    setProfile((prev) => {
      if (tier === 'hunter' && prev.coins < 220) return prev;
      if (tier === 'arcane' && prev.crystals < 30) return prev;
      return {
        ...prev,
        coins: tier === 'hunter' ? prev.coins - 220 : prev.coins,
        crystals: tier === 'arcane' ? prev.crystals - 30 : prev.crystals,
        inventory: [newItem, ...prev.inventory],
      };
    });
    return newItem;
  };

  const handleExchangeCrystalsForCoins = (
    crystalsCost: number,
    coinsGain: number
  ): boolean => {
    if (profile.crystals < crystalsCost) return false;
    setProfile((prev) => {
      if (prev.crystals < crystalsCost) return prev;
      return {
        ...prev,
        crystals: prev.crystals - crystalsCost,
        coins: prev.coins + coinsGain,
      };
    });
    return true;
  };

  const handleClaimMission = (missionId: string) => {
    setProfile((prev) => {
      const m = prev.missions.find((entry) => entry.id === missionId);
      if (!m || m.claimed || m.progress < m.target) return prev;
      const xpRes = grantAccountXp(prev, m.rewardAccountXp);
      const updated = {
        ...prev,
        accountLevel: xpRes.accountLevel,
        accountXp: xpRes.accountXp,
        coins: prev.coins + m.rewardCoins,
        crystals: prev.crystals + m.rewardCrystals,
        missions: prev.missions.map((entry) =>
          entry.id === missionId ? { ...entry, claimed: true } : entry
        ),
      };
      return grantProfileBattlePassXp(updated, 65);
    });
  };

  const handleClaimWeeklyMission = (missionId: string) => {
    setProfile((prev) => {
      const list = prev.weeklyMissions ?? [];
      const m = list.find((entry) => entry.id === missionId);
      if (!m || m.claimed || m.progress < m.target) return prev;
      const xpRes = grantAccountXp(prev, m.rewardAccountXp);
      const updated = {
        ...prev,
        accountLevel: xpRes.accountLevel,
        accountXp: xpRes.accountXp,
        coins: prev.coins + m.rewardCoins,
        crystals: prev.crystals + m.rewardCrystals,
        weeklyMissions: list.map((entry) =>
          entry.id === missionId ? { ...entry, claimed: true } : entry
        ),
      };
      return grantProfileBattlePassXp(updated, 140);
    });
  };

  const applySingleBattlePassReward = (
    prev: PlayerProfile,
    reward: BattlePassReward
  ): PlayerProfile => {
    const prevEco = normalizeEconomyState(prev.economy);
    let nextProfile = prev;

    if (reward.kind === 'coins') {
      nextProfile = { ...nextProfile, coins: nextProfile.coins + (reward.amount ?? 0) };
    } else if (reward.kind === 'crystals') {
      nextProfile = { ...nextProfile, crystals: nextProfile.crystals + (reward.amount ?? 0) };
    } else if (reward.kind === 'essence') {
      nextProfile = {
        ...nextProfile,
        campaign: {
          ...nextProfile.campaign,
          elementalEssence: nextProfile.campaign.elementalEssence + (reward.amount ?? 0),
        },
      };
    } else if (reward.kind === 'fragments') {
      nextProfile = {
        ...nextProfile,
        campaign: {
          ...nextProfile.campaign,
          ancestralFragments: (nextProfile.campaign.ancestralFragments ?? 0) + (reward.amount ?? 0),
        },
      };
    } else if (reward.kind === 'bag_item' && reward.bagItemId) {
      const nextBag = { ...prevEco.bag };
      nextBag[reward.bagItemId] = Math.min(
        999,
        (nextBag[reward.bagItemId] ?? 0) + (reward.amount ?? 1)
      );
      nextProfile = {
        ...nextProfile,
        economy: {
          ...prevEco,
          bag: nextBag,
        },
      };
    } else if (reward.kind === 'chest') {
      if (nextProfile.inventory.length < prevEco.maxEquipmentSlots) {
        const item = rollChestEquipment(reward.chestTier ?? 'hunter');
        nextProfile = { ...nextProfile, inventory: [item, ...nextProfile.inventory] };
      } else {
        nextProfile = { ...nextProfile, coins: nextProfile.coins + 250 };
      }
    } else if (reward.kind === 'equipment' && reward.equipmentTemplateId) {
      const tpl = EQUIPMENT_TEMPLATE_MAP[reward.equipmentTemplateId];
      if (tpl && nextProfile.inventory.length < prevEco.maxEquipmentSlots) {
        const item = instantiateEquipment(tpl, 1);
        nextProfile = { ...nextProfile, inventory: [item, ...nextProfile.inventory] };
      } else {
        nextProfile = { ...nextProfile, coins: nextProfile.coins + 450 };
      }
    } else if (reward.kind === 'dragon_unlock' && reward.dragonId) {
      nextProfile = unlockDragonFromBattlePass(nextProfile, reward.dragonId);
      if (reward.unlockTitleId === BATTLE_PASS_SOVEREIGN_TITLE_ID) {
        nextProfile = { ...nextProfile, equippedTitleId: BATTLE_PASS_SOVEREIGN_TITLE_ID };
      }
    }
    return nextProfile;
  };

  const handleActivateBattlePassPremium = (): { ok: boolean; message: string } => {
    const bp = normalizeBattlePassState(profile.battlePass);
    if (bp.isPremium) {
      return { ok: false, message: 'O Passe Dracônico já está ativo nesta temporada.' };
    }
    if (profile.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS) {
      return {
        ok: false,
        message: `Você precisa de ${BATTLE_PASS_PREMIUM_COST_CRYSTALS} Cristais para ativar o Passe Dracônico.`,
      };
    }
    setProfile((prev) => {
      const currBp = normalizeBattlePassState(prev.battlePass);
      if (currBp.isPremium || prev.crystals < BATTLE_PASS_PREMIUM_COST_CRYSTALS) return prev;
      return {
        ...prev,
        crystals: prev.crystals - BATTLE_PASS_PREMIUM_COST_CRYSTALS,
        battlePass: {
          ...currBp,
          isPremium: true,
        },
      };
    });
    return {
      ok: true,
      message: 'Passe Dracônico desbloqueado! +25% XP ativo e trilha Premium liberada.',
    };
  };

  const handleBuyBattlePassLevel = (): { ok: boolean; message: string } => {
    const bp = normalizeBattlePassState(profile.battlePass);
    if (bp.level >= BATTLE_PASS_MAX_LEVEL) {
      return { ok: false, message: 'Você já atingiu o nível máximo do Passe de Batalha!' };
    }
    if (profile.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS) {
      return {
        ok: false,
        message: `Você precisa de ${BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS} Cristais para avançar +1 nível.`,
      };
    }
    setProfile((prev) => {
      const currBp = normalizeBattlePassState(prev.battlePass);
      if (
        currBp.level >= BATTLE_PASS_MAX_LEVEL ||
        prev.crystals < BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS
      ) {
        return prev;
      }
      const nextLevel = Math.min(BATTLE_PASS_MAX_LEVEL, currBp.level + 1);
      return {
        ...prev,
        crystals: prev.crystals - BATTLE_PASS_BUY_LEVEL_COST_CRYSTALS,
        battlePass: {
          ...currBp,
          level: nextLevel,
          xp: nextLevel >= BATTLE_PASS_MAX_LEVEL ? 0 : currBp.xp,
        },
      };
    });
    return { ok: true, message: `Passe de Batalha avançado para o Nível ${bp.level + 1}!` };
  };

  const handleClaimBattlePassReward = (
    level: number,
    track: 'free' | 'premium'
  ): { ok: boolean; message: string } => {
    const tier = BATTLE_PASS_TIERS.find((t) => t.level === level);
    if (!tier) return { ok: false, message: 'Nível de Passe inválido.' };
    const bp = normalizeBattlePassState(profile.battlePass);
    if (bp.level < level) return { ok: false, message: 'Nível ainda não alcançado.' };
    if (track === 'premium' && !bp.isPremium) {
      return { ok: false, message: 'Desbloqueie o Passe Dracônico para resgatar esta trilha.' };
    }
    const claimedArr = track === 'free' ? bp.claimedFreeLevels : bp.claimedPremiumLevels;
    if (claimedArr.includes(level)) {
      return { ok: false, message: 'Recompensa já resgatada.' };
    }
    const reward = track === 'free' ? tier.free : tier.premium;
    setProfile((prev) => {
      const currBp = normalizeBattlePassState(prev.battlePass);
      if (currBp.level < level) return prev;
      if (track === 'premium' && !currBp.isPremium) return prev;
      const arr = track === 'free' ? currBp.claimedFreeLevels : currBp.claimedPremiumLevels;
      if (arr.includes(level)) return prev;
      const nextProfile = applySingleBattlePassReward(prev, reward);
      return {
        ...nextProfile,
        battlePass: {
          ...currBp,
          claimedFreeLevels:
            track === 'free' ? [...currBp.claimedFreeLevels, level] : currBp.claimedFreeLevels,
          claimedPremiumLevels:
            track === 'premium'
              ? [...currBp.claimedPremiumLevels, level]
              : currBp.claimedPremiumLevels,
        },
      };
    });
    return {
      ok: true,
      message:
        reward.kind === 'dragon_unlock'
          ? `${reward.label} resgatado! Visite Meus Dragões para incubar o ovo.`
          : `Recompensa resgatada: ${reward.label}!`,
    };
  };

  const handleClaimAllBattlePassRewards = (): { ok: boolean; message: string } => {
    const bp = normalizeBattlePassState(profile.battlePass);
    const freeSet = new Set(bp.claimedFreeLevels);
    const premSet = new Set(bp.claimedPremiumLevels);
    let claimedCount = 0;

    setProfile((prev) => {
      let curr = prev;
      const currBp = normalizeBattlePassState(curr.battlePass);
      const nextFree = new Set(currBp.claimedFreeLevels);
      const nextPrem = new Set(currBp.claimedPremiumLevels);

      for (const tier of BATTLE_PASS_TIERS) {
        if (tier.level > currBp.level) break;
        if (!nextFree.has(tier.level)) {
          curr = applySingleBattlePassReward(curr, tier.free);
          nextFree.add(tier.level);
        }
        if (currBp.isPremium && !nextPrem.has(tier.level)) {
          curr = applySingleBattlePassReward(curr, tier.premium);
          nextPrem.add(tier.level);
        }
      }

      return {
        ...curr,
        battlePass: {
          ...currBp,
          claimedFreeLevels: Array.from(nextFree).sort((a, b) => a - b),
          claimedPremiumLevels: Array.from(nextPrem).sort((a, b) => a - b),
        },
      };
    });

    for (const tier of BATTLE_PASS_TIERS) {
      if (tier.level > bp.level) break;
      if (!freeSet.has(tier.level)) claimedCount += 1;
      if (bp.isPremium && !premSet.has(tier.level)) claimedCount += 1;
    }

    if (claimedCount === 0) {
      return { ok: false, message: 'Nenhuma recompensa pendente para resgatar.' };
    }
    return {
      ok: true,
      message: `${claimedCount} recompensa(s) do Passe de Batalha resgatadas!`,
    };
  };

  const handleClaimAchievement = (achievementId: string) => {
    setProfile((prev) => {
      const ach = ACHIEVEMENTS.find((entry) => entry.id === achievementId);
      if (!ach) return prev;
      if (prev.claimedAchievements.includes(achievementId)) return prev;
      if (getAchievementProgress(prev, ach) < ach.target) return prev;
      return {
        ...prev,
        coins: prev.coins + ach.rewardCoins,
        crystals: prev.crystals + ach.rewardCrystals,
        claimedAchievements: [...prev.claimedAchievements, achievementId],
      };
    });
  };

  const handleEquipTitle = (titleId: string) => {
    setProfile((prev) => {
      const unlocked = getUnlockedTitleIds(prev);
      if (!unlocked.includes(titleId)) return prev;
      return {
        ...prev,
        equippedTitleId: titleId,
      };
    });
  };

  const handleCompleteAuth = async (
    user: User,
    heroName?: string,
    enterLobby = true
  ): Promise<void> => {
    explicitLoginInProgressRef.current = true;
    try {
      setFirebaseUser(user);
      const preferredName =
        heroName && heroName.trim().length >= 2
          ? heroName.trim().slice(0, 24)
          : latestProfileRef.current.playerName === 'Caçador' && user.displayName
            ? user.displayName.trim().slice(0, 24)
            : null;

      if (user.emailVerified) {
        let resolvedGuildId = activeGuildIdRef.current;
        let resolvedGuildTag = activeGuildTagRef.current;

        const cloud = await loadCloudProfile(user.uid);
        if (cloud?.guildId) {
          resolvedGuildId = cloud.guildId;
          setActiveGuildId(cloud.guildId);
          try {
            const guilds = await fetchPublicGuilds(40);
            const found = guilds.find((g) => g.guildId === cloud.guildId);
            resolvedGuildTag = found?.tag ?? '';
            setActiveGuildTag(resolvedGuildTag);
          } catch {
            // Non-fatal guild tag lookup
          }
        }

        if (cloud?.profileData) {
          handleApplyCloudProfile(cloud.profileData);
        } else {
          const base = latestProfileRef.current;
          const nextProfile =
            preferredName && preferredName !== base.playerName
              ? { ...base, playerName: preferredName }
              : base;
          if (nextProfile !== base) {
            setProfile(nextProfile);
          }
          try {
            await syncCloudProfile(user, nextProfile, {
              guildId: resolvedGuildId,
              guildTag: resolvedGuildTag,
            });
          } catch {
            // Non-fatal cloud upload fallback; 4s auto-save will retry
          }
        }
      } else if (preferredName) {
        setProfile((prev) => ({ ...prev, playerName: preferredName }));
      }

      setLoginModalOpen(false);
      if (enterLobby) {
        setScreen('menu');
      }
    } finally {
      explicitLoginInProgressRef.current = false;
    }
  };

  const handleSignOutAccount = async (): Promise<void> => {
    await signOutUser();
    setFirebaseUser(null);
    setActiveGuildId('');
    setActiveGuildTag('');
  };

  const handleRefreshEmailVerification = async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    setAuthReloadTick((t) => t + 1);
    setFirebaseUser(auth.currentUser);
    if (auth.currentUser?.emailVerified) {
      await handleCompleteAuth(auth.currentUser, undefined, false);
      return true;
    }
    return false;
  };

  const handleResetSave = () => {
    const fresh = playerRepository.resetProfile();
    setProfile(fresh);
    setScreen('menu');
  };

  return (
    <>
      {screen === 'splash' && (
        <SplashScreen
          profile={profile}
          firebaseUser={firebaseUser}
          authReady={authReady}
          onEnter={() => setScreen('menu')}
          onAuthenticated={(user, heroName) => handleCompleteAuth(user, heroName, true)}
          onSignOut={handleSignOutAccount}
          onRefreshVerification={handleRefreshEmailVerification}
        />
      )}

      {screen === 'menu' && (
        <MainMenu
          profile={profile}
          firebaseUser={firebaseUser}
          onNavigate={setScreen}
          onStartHunt={startNewHunt}
          onOpenSettings={() => setSettingsOpen(true)}
          onUpdateSettings={handleUpdateSettings}
          onOpenLogin={() => setLoginModalOpen(true)}
        />
      )}

      {screen === 'campaign' && (
        <CampaignScreen
          profile={profile}
          onStartRegionExpedition={handleStartRegionExpedition}
          onClaimFiveDragonsMastery={handleClaimFiveDragonsMastery}
          onNavigate={setScreen}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'world_map' && (
        <WorldMapScreen
          profile={profile}
          onStartRegionExpedition={handleStartRegionExpedition}
          onNavigate={setScreen}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'treasures' && (
        <AncientTreasuresScreen
          profile={profile}
          onStartIncubation={handleStartIncubation}
          onInfuseIncubation={handleInfuseIncubation}
          onClaimIncubationMission={handleClaimIncubationMission}
          onHatchEgg={handleHatchEgg}
          onEquipDragon={(id) => handleSelectActiveDragon(id)}
          onExploreRegion={handleStartRegionExpedition}
          onNavigate={setScreen}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'dragons' && (
        <MyDragonsScreen
          profile={profile}
          onSelectActiveDragon={handleSelectActiveDragon}
          onTrainDragon={handleTrainDragon}
          onTrainDragonAttribute={handleTrainDragonAttribute}
          onStartIncubation={handleStartIncubation}
          onInfuseIncubation={handleInfuseIncubation}
          onClaimIncubationMission={handleClaimIncubationMission}
          onHatchEgg={handleHatchEgg}
          onClaimAchievement={handleClaimAchievement}
          onClaimFiveDragonsMastery={handleClaimFiveDragonsMastery}
          onExploreRegion={handleStartRegionExpedition}
          onNavigate={setScreen}
          onStartHunt={startNewHunt}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'battle_pass' && (
        <BattlePassScreen
          profile={profile}
          onActivatePremium={handleActivateBattlePassPremium}
          onBuyLevel={handleBuyBattlePassLevel}
          onClaimReward={handleClaimBattlePassReward}
          onClaimAll={handleClaimAllBattlePassRewards}
          onGoToDragons={() => setScreen('dragons')}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'journal' && (
        <AdventureJournalScreen
          profile={profile}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'characters' && (
        <CharacterSelectScreen
          profile={profile}
          onSelectHero={handleSelectHero}
          onUnlockHero={handleUnlockHero}
          onUpgradeHero={handleUpgradeHero}
          onAllocateSkillNode={handleAllocateSkillNode}
          onResetSkillTree={handleResetSkillTree}
          onBack={() => setScreen('menu')}
          onPlayNow={startNewHunt}
        />
      )}

      {screen === 'maps' && (
        <MapSelectScreen
          profile={profile}
          onSelectMap={handleSelectMap}
          onSelectGameMode={handleSelectGameMode}
          onSelectDuration={(seconds) =>
            handleUpdateSettings({ matchDurationSec: seconds })
          }
          onNavigate={setScreen}
          onStartHunt={startNewHunt}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'multiplayer' && (
        <MultiplayerScreen
          profile={profile}
          firebaseUser={firebaseUser}
          activeGuildId={activeGuildId}
          activeGuildTag={activeGuildTag}
          onGuildChanged={(gid, gtag) => {
            setActiveGuildId(gid);
            setActiveGuildTag(gtag);
          }}
          onApplyCloudProfile={handleApplyCloudProfile}
          onLaunchMultiplayerMatch={handleLaunchMultiplayerMatch}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'gameplay' && (
        <GameplayScreen
          profile={profile}
          matchKey={matchKey}
          activeMultiplayerMatch={activeMultiplayerMatch}
          onMatchFinished={handleMatchFinished}
          onEggDiscoveredImmediate={handleEggDiscoveredImmediate}
          onExitToMenu={() => {
            if (activeMultiplayerMatch) {
              multiplayerService.leaveRoom();
            }
            setActiveMultiplayerMatch(null);
            setScreen('menu');
          }}
          onExitToMultiplayer={() => {
            setActiveMultiplayerMatch(null);
            setScreen('multiplayer');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onUpdateSettings={handleUpdateSettings}
          onRestartMatch={() => {
            setLastResult(null);
            setMatchKey((k) => k + 1);
            setScreen('gameplay');
          }}
        />
      )}

      {screen === 'result' && lastResult && (
        <MatchResultScreen
          result={lastResult}
          onPlayAgain={startNewHunt}
          onGoToTreasures={() => {
            if (activeMultiplayerMatch) {
              multiplayerService.leaveRoom();
              setActiveMultiplayerMatch(null);
            }
            setScreen('treasures');
          }}
          onBackToMenu={() => {
            if (activeMultiplayerMatch) {
              setActiveMultiplayerMatch(null);
              setScreen('multiplayer');
            } else {
              setScreen('menu');
            }
          }}
        />
      )}

      {screen === 'inventory' && (
        <InventoryScreen
          profile={profile}
          onEquipItem={handleEquipItem}
          onUnequipSlot={handleUnequipSlot}
          onUpgradeItem={(id) => {
            void handleUpgradeItem(id);
          }}
          onAscendItem={handleAscendItem}
          onDismantleItem={handleDismantleItem}
          onUseBagItem={handleUseBagItem}
          onGoToShop={() => setScreen('shop')}
          onGoToTreasures={() => setScreen('treasures')}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'shop' && (
        <ShopScreen
          profile={profile}
          onBuyMarketItem={handleBuyMarketItem}
          onSellEquipment={handleSellEquipment}
          onSellBagItem={handleSellBagItem}
          onBuybackItem={handleBuybackItem}
          onCraftRecipe={handleCraftRecipe}
          onCombineMaterials={handleCombineMaterials}
          onUpgradeItem={handleUpgradeItem}
          onEnchantEquipment={handleEnchantEquipment}
          onClaimDailyReward={handleClaimDailyReward}
          onBuyChest={handleBuyChest}
          onExchangeCrystalsForCoins={handleExchangeCrystalsForCoins}
          onUseBagItem={handleUseBagItem}
          onOpenBattlePass={() => setScreen('battle_pass')}
          onGoToInventory={() => setScreen('inventory')}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'missions' && (
        <MissionsScreen
          profile={profile}
          onClaimMission={handleClaimMission}
          onClaimWeeklyMission={handleClaimWeeklyMission}
          onBack={() => setScreen('menu')}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          profile={profile}
          firebaseUser={firebaseUser}
          onUpdateName={(name) =>
            setProfile((prev) => ({ ...prev, playerName: name }))
          }
          onClaimAchievement={handleClaimAchievement}
          onEquipTitle={handleEquipTitle}
          onOpenLogin={() => setLoginModalOpen(true)}
          onSignOut={handleSignOutAccount}
          onRefreshVerification={handleRefreshEmailVerification}
          onBack={() => setScreen('menu')}
        />
      )}

      <LoginModal
        open={loginModalOpen}
        onAuthenticated={(user, heroName) => handleCompleteAuth(user, heroName, false)}
        onClose={() => setLoginModalOpen(false)}
      />

      {settingsOpen && (
        <SettingsModal
          settings={profile.settings}
          onUpdateSettings={handleUpdateSettings}
          onResetSave={handleResetSave}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  );
}

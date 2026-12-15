import type {
  CampaignChapterId,
  DragonId,
  HeroId,
  JournalEntry,
  PlayerProfile,
  WorldCoords,
} from '../types/game';

export interface ChapterDialogueDef {
  chapterId: CampaignChapterId;
  introSpeaker: string;
  introText: string;
  preBossLine: string;
  aftermathTitle: string;
  aftermathText: string;
}

export const CHAPTER_NARRATIVES: Record<CampaignChapterId, ChapterDialogueDef> = {
  cap_1: {
    chapterId: 'cap_1',
    introSpeaker: 'Vigía da Floresta',
    introText:
      'As raízes sangram cinzas desde que o céu se partiu sobre a Cidadela. Siga o pulso âmbar antes que os lacaios de Azrak apaguem o último rastro.',
    preBossLine: 'O Guardião da Mata Corrompida sente o calor do seu selo. Firme a lâmina!',
    aftermathTitle: 'A Primeira Chama Preservada',
    aftermathText:
      'Quando a criatura tombou, as folhas suspiraram aliviadas pela primeira vez em anos. O primeiro eco dos Cinco Dragões ainda respira.',
  },
  cap_2: {
    chapterId: 'cap_2',
    introSpeaker: 'Torin, Mestre Forjador',
    introText:
      'O magma não queima por ódio — queima por luto. Ignar escondeu seu ovo onde nem o aço mais frio sobrevive.',
    preBossLine: 'O colosso de basalto desperta! Não deixe a brasa se apagar.',
    aftermathTitle: 'Coração de Ignar',
    aftermathText:
      'As fissuras se acalmaram em um rugido grave. O fogo ancestral reconhece quem luta sem se render às trevas.',
  },
  cap_3: {
    chapterId: 'cap_3',
    introSpeaker: 'Sentinela Boreal',
    introText:
      'O gelo eterno preserva segredos e traições. Sob a nevasca, Glacius aguarda alguém digno de carregar seu silêncio.',
    preBossLine: 'O frio corta os ossos — prepare sua guarda para o Senhor do Gelo.',
    aftermathTitle: 'Cristal Intacto',
    aftermathText:
      'A tempestade abriu uma fresta de luz azulada. O ovo de Glacius jamais será troféu de Azrak.',
  },
  cap_4: {
    chapterId: 'cap_4',
    introSpeaker: 'Oráculo do Véu',
    introText:
      'Nem toda sombra é inimiga. Noxar vigia a fronteira entre os mundos para que os mortos não respondam ao chamado da Cidadela.',
    preBossLine: 'As lanternas tremem. O espectro soberano saiu do espelho sombrio!',
    aftermathTitle: 'Pacto da Penumbra',
    aftermathText:
      'O véu cedeu em respeito. A escuridão que antes ameaçava agora esconde o caminho dos verdadeiros guardiões.',
  },
  cap_5: {
    chapterId: 'cap_5',
    introSpeaker: 'Guardiã da Seiva',
    introText:
      'Sylvara entrelaçou suas raízes no pântano para purificar o veneno derramado na Guerra Antiga. Cada passo aqui exige paciência e coragem.',
    preBossLine: 'A hidra venenosa ergue as cabeças — corte o mal pela raiz!',
    aftermathTitle: 'Renascimento Verde',
    aftermathText:
      'Onde havia lodo podre brotou musgo dourado. A seiva ancestral flui mais forte em direção à torre celeste.',
  },
  cap_6: {
    chapterId: 'cap_6',
    introSpeaker: 'Cronista de Aetherion',
    introText:
      'As colunas suspensas cantam o nome dos antigos reis. Aetherion ocultou o quinto ovo no lugar mais próximo das estrelas.',
    preBossLine: 'Os relâmpagos celestes convergem. Prove que sua vontade ultrapassa o céu!',
    aftermathTitle: 'O Quinto Juramento',
    aftermathText:
      'Os cinco ecos elementais ressoaram juntos pela primeira vez desde a queda. O portão da Cidadela Sombria não pode mais se esconder.',
  },
  cap_7: {
    chapterId: 'cap_7',
    introSpeaker: 'AZRAK, o Devorador de Almas',
    introText:
      'Você reuniu ecos de dragões mortos e migalhas de esperança. Venha até o trono e descubra por que os próprios céus se ajoelharam diante de mim.',
    preBossLine: 'Que o eclipse devore sua chama — aqui termina sua lenda!',
    aftermathTitle: 'Alvorada sobre Darkoria',
    aftermathText:
      'Com a queda de Azrak, o selo dos cinco dragões se iluminou sobre todo o continente. A escuridão recuou — mas novas fendas ainda ecoam no horizonte.',
  },
};

export type RegionalQuestObjectiveType = 'hordes' | 'rifts' | 'relics' | 'ambush';

export interface RegionalSideQuestDef {
  id: string;
  dragonId: DragonId;
  regionLabel: string;
  title: string;
  dialogueIntro: string;
  objectiveType: RegionalQuestObjectiveType;
  objectiveLabel: string;
  targetCount: number;
  targetCoords: WorldCoords;
  accentColor: string;
  rewards: {
    coins: number;
    crystals: number;
    xp: number;
    itemLabel?: string;
  };
}

export const REGIONAL_SIDE_QUESTS: RegionalSideQuestDef[] = [
  // IGNAR (Vulcão Perdido)
  {
    id: 'ignar_q1_brasas',
    dragonId: 'ignar',
    regionLabel: 'Vulcão Perdido',
    title: 'Brasas Rebeldes',
    dialogueIntro: '“Os golens de cinza invadiram a trilha da forja. Abra caminho.” — Torin',
    objectiveType: 'hordes',
    objectiveLabel: 'Derrote 2 Hordas Rúnicas em (2, -1)',
    targetCount: 2,
    targetCoords: { x: 2, y: -1 },
    accentColor: '#F97316',
    rewards: { coins: 450, crystals: 15, xp: 320 },
  },
  {
    id: 'ignar_q2_fenda',
    dragonId: 'ignar',
    regionLabel: 'Vulcão Perdido',
    title: 'Fenda da Caldeira',
    dialogueIntro: '“O calor está rasgando o véu. Sele a fenda antes da erupção!” — Torin',
    objectiveType: 'rifts',
    objectiveLabel: 'Feche a Fenda Arcana em (3, -2)',
    targetCount: 1,
    targetCoords: { x: 3, y: -2 },
    accentColor: '#F97316',
    rewards: { coins: 600, crystals: 25, xp: 460, itemLabel: 'Escama Ígnea Menor' },
  },
  {
    id: 'ignar_q3_reliquia',
    dragonId: 'ignar',
    regionLabel: 'Vulcão Perdido',
    title: 'O Martelo Partido',
    dialogueIntro: '“Meu avô deixou uma relíquia sob o pico de obsidiana. Traga-a de volta.” — Torin',
    objectiveType: 'relics',
    objectiveLabel: 'Colete a Relíquia em (3, -3)',
    targetCount: 1,
    targetCoords: { x: 3, y: -3 },
    accentColor: '#F97316',
    rewards: { coins: 850, crystals: 40, xp: 620, itemLabel: 'Selo da Bigorna' },
  },

  // GLACIUS (Vale Congelado)
  {
    id: 'glacius_q1_emboscada',
    dragonId: 'glacius',
    regionLabel: 'Vale Congelado',
    title: 'Emboscada na Nevasca',
    dialogueIntro: '“Sobreviva ao ataque dos lobos glaciais na ponte norte.” — Sentinela',
    objectiveType: 'ambush',
    objectiveLabel: 'Sobreviva à emboscada em (-2, -1)',
    targetCount: 1,
    targetCoords: { x: -2, y: -1 },
    accentColor: '#38BDF8',
    rewards: { coins: 450, crystals: 15, xp: 320 },
  },
  {
    id: 'glacius_q2_reliquia',
    dragonId: 'glacius',
    regionLabel: 'Vale Congelado',
    title: 'Fragmento Boreal',
    dialogueIntro: '“Os espelhos antigos guardam memórias congeladas de Glacius.” — Sentinela',
    objectiveType: 'relics',
    objectiveLabel: 'Colete 2 Fragmentos em (-3, -2)',
    targetCount: 2,
    targetCoords: { x: -3, y: -2 },
    accentColor: '#38BDF8',
    rewards: { coins: 620, crystals: 25, xp: 470, itemLabel: 'Amuleto da Geada' },
  },
  {
    id: 'glacius_q3_fenda',
    dragonId: 'glacius',
    regionLabel: 'Vale Congelado',
    title: 'Fenda do Permafrost',
    dialogueIntro: '“Algo antigo força passagem por baixo do glaciar.” — Sentinela',
    objectiveType: 'rifts',
    objectiveLabel: 'Feche a Fenda Arcana em (-3, -3)',
    targetCount: 1,
    targetCoords: { x: -3, y: -3 },
    accentColor: '#38BDF8',
    rewards: { coins: 850, crystals: 40, xp: 620, itemLabel: 'Cristal Eterno' },
  },

  // SYLVARA (Pântano Ancestral)
  {
    id: 'sylvara_q1_hordas',
    dragonId: 'sylvara',
    regionLabel: 'Pântano Ancestral',
    title: 'Praga do Lodo',
    dialogueIntro: '“As criaturas do lodo estão sufocando as raízes sagradas.” — Guardiã',
    objectiveType: 'hordes',
    objectiveLabel: 'Derrote 2 Hordas Rúnicas em (1, 2)',
    targetCount: 2,
    targetCoords: { x: 1, y: 2 },
    accentColor: '#10B981',
    rewards: { coins: 460, crystals: 15, xp: 340 },
  },
  {
    id: 'sylvara_q2_reliquia',
    dragonId: 'sylvara',
    regionLabel: 'Pântano Ancestral',
    title: 'Seiva Dourada',
    dialogueIntro: '“Apenas três frascos de seiva pura restam intactos.” — Guardiã',
    objectiveType: 'relics',
    objectiveLabel: 'Colete a Relíquia em (2, 2)',
    targetCount: 1,
    targetCoords: { x: 2, y: 2 },
    accentColor: '#10B981',
    rewards: { coins: 640, crystals: 25, xp: 480, itemLabel: 'Frasco de Seiva' },
  },
  {
    id: 'sylvara_q3_emboscada',
    dragonId: 'sylvara',
    regionLabel: 'Pântano Ancestral',
    title: 'Círculo Venenoso',
    dialogueIntro: '“Uma emboscada espreita no coração do pântano. Não recue.” — Guardiã',
    objectiveType: 'ambush',
    objectiveLabel: 'Sobreviva à emboscada em (3, 3)',
    targetCount: 1,
    targetCoords: { x: 3, y: 3 },
    accentColor: '#10B981',
    rewards: { coins: 880, crystals: 40, xp: 640, itemLabel: 'Folha de Sylvara' },
  },

  // NOXAR (Floresta Sombria)
  {
    id: 'noxar_q1_hordas',
    dragonId: 'noxar',
    regionLabel: 'Floresta Sombria',
    title: 'Ronda dos Espectros',
    dialogueIntro: '“As sombras se multiplicam longe das lanternas.” — Oráculo',
    objectiveType: 'hordes',
    objectiveLabel: 'Derrote 2 Hordas Rúnicas em (-2, 1)',
    targetCount: 2,
    targetCoords: { x: -2, y: 1 },
    accentColor: '#A855F7',
    rewards: { coins: 480, crystals: 15, xp: 350 },
  },
  {
    id: 'noxar_q2_fenda',
    dragonId: 'noxar',
    regionLabel: 'Floresta Sombria',
    title: 'Espelho da Penumbra',
    dialogueIntro: '“O espelho rúnico abriu uma fenda para o abismo.” — Oráculo',
    objectiveType: 'rifts',
    objectiveLabel: 'Feche a Fenda Arcana em (-3, 2)',
    targetCount: 1,
    targetCoords: { x: -3, y: 2 },
    accentColor: '#A855F7',
    rewards: { coins: 650, crystals: 30, xp: 500, itemLabel: 'Véu Sombrio' },
  },
  {
    id: 'noxar_q3_reliquia',
    dragonId: 'noxar',
    regionLabel: 'Floresta Sombria',
    title: 'Lanterna do Abismo',
    dialogueIntro: '“Recupere a lanterna perdida antes que Azrak a corrompa.” — Oráculo',
    objectiveType: 'relics',
    objectiveLabel: 'Colete a Relíquia em (-3, 3)',
    targetCount: 1,
    targetCoords: { x: -3, y: 3 },
    accentColor: '#A855F7',
    rewards: { coins: 900, crystals: 45, xp: 660, itemLabel: 'Selo Noturno' },
  },

  // AETHERION (Ruínas Celestes)
  {
    id: 'aetherion_q1_emboscada',
    dragonId: 'aetherion',
    regionLabel: 'Ruínas Celestes',
    title: 'Vigília dos Relâmpagos',
    dialogueIntro: '“Os sentinelas de pedra não reconhecem aliados. Sobreviva!” — Cronista',
    objectiveType: 'ambush',
    objectiveLabel: 'Sobreviva à emboscada em (0, -2)',
    targetCount: 1,
    targetCoords: { x: 0, y: -2 },
    accentColor: '#FDE047',
    rewards: { coins: 520, crystals: 20, xp: 380 },
  },
  {
    id: 'aetherion_q2_reliquia',
    dragonId: 'aetherion',
    regionLabel: 'Ruínas Celestes',
    title: 'Tabuleta Estelar',
    dialogueIntro: '“As estrelas gravaram o nome dos cinco ovos nesta tabuleta.” — Cronista',
    objectiveType: 'relics',
    objectiveLabel: 'Colete a Relíquia em (1, -3)',
    targetCount: 1,
    targetCoords: { x: 1, y: -3 },
    accentColor: '#FDE047',
    rewards: { coins: 700, crystals: 30, xp: 520, itemLabel: 'Runa Estelar' },
  },
  {
    id: 'aetherion_q3_fenda',
    dragonId: 'aetherion',
    regionLabel: 'Ruínas Celestes',
    title: 'Ruptura do Firmamento',
    dialogueIntro: '“Uma fenda celeste ameaça desabar as torres antigas.” — Cronista',
    objectiveType: 'rifts',
    objectiveLabel: 'Feche a Fenda Arcana em (0, -3)',
    targetCount: 1,
    targetCoords: { x: 0, y: -3 },
    accentColor: '#FDE047',
    rewards: { coins: 950, crystals: 50, xp: 720, itemLabel: 'Essência Solar' },
  },
];

export interface HeroOriginStageDef {
  stageIndex: 0 | 1 | 2;
  title: string;
  dialogue: string;
  objectiveLabel: string;
  coins: number;
  crystals: number;
  xp: number;
}

export interface HeroOriginArcDef {
  heroId: HeroId;
  heroName: string;
  linkedDragonId: DragonId;
  accentColor: string;
  arcTitle: string;
  masteryTitle: string;
  stages: [HeroOriginStageDef, HeroOriginStageDef, HeroOriginStageDef];
}

export const HERO_ORIGIN_ARCS: HeroOriginArcDef[] = [
  {
    heroId: 'kael',
    heroName: 'Kael',
    linkedDragonId: 'ignar',
    accentColor: '#F59E0B',
    arcTitle: 'A Lâmina da Vigília',
    masteryTitle: 'Herdeiro da Chama',
    stages: [
      {
        stageIndex: 0,
        title: 'Juramento da Cinza',
        dialogue:
          '“Quando a muralha caiu, Ignar deixou uma brasa no cabo da minha espada. Prometi que não descansaria até devolver a luz.”',
        objectiveLabel: 'Explore as Terras Centrais ou vença uma batalha com Kael.',
        coins: 300,
        crystals: 15,
        xp: 250,
      },
      {
        stageIndex: 1,
        title: 'Ecos da Antiga Guarda',
        dialogue:
          '“Os meus companheiros partiram para proteger os ovos. Cada runa que recolho traz um nome que não pode ser esquecido.”',
        objectiveLabel: 'Conclua 1 missão regional ou enfrente o Vulcão Perdido.',
        coins: 450,
        crystals: 25,
        xp: 380,
      },
      {
        stageIndex: 2,
        title: 'Coração de Dragão',
        dialogue:
          '“A espada não pesa mais. Ignar não era apenas um guardião — ele era a prova de que nossa vigília valeu a pena.”',
        objectiveLabel: 'Reivindique a Maestria de Origem de Kael.',
        coins: 800,
        crystals: 45,
        xp: 600,
      },
    ],
  },
  {
    heroId: 'lunara',
    heroName: 'Lunara',
    linkedDragonId: 'glacius',
    accentColor: '#38BDF8',
    arcTitle: 'Flechas do Eclipse',
    masteryTitle: 'Sentinela Boreal',
    stages: [
      {
        stageIndex: 0,
        title: 'Rastro na Neve',
        dialogue:
          '“Aprendi a ouvir o gelo antes de ver o inimigo. Glacius salvou minha vila na noite em que o céu congelou.”',
        objectiveLabel: 'Inicie sua vigília com Lunara.',
        coins: 300,
        crystals: 15,
        xp: 250,
      },
      {
        stageIndex: 1,
        title: 'O Arco Silencioso',
        dialogue:
          '“Cada flecha que disparo carrega o silêncio da montanha. Azrak não ouve o golpe até cair.”',
        objectiveLabel: 'Avance pelos segredos do Vale Congelado.',
        coins: 450,
        crystals: 25,
        xp: 380,
      },
      {
        stageIndex: 2,
        title: 'Luz sob a Aurora',
        dialogue:
          '“Quando o eclipse passar, meu povo saberá que Glacius nunca nos abandonou.”',
        objectiveLabel: 'Reivindique a Maestria de Origem de Lunara.',
        coins: 800,
        crystals: 45,
        xp: 600,
      },
    ],
  },
  {
    heroId: 'morvan',
    heroName: 'Morvan',
    linkedDragonId: 'noxar',
    accentColor: '#A855F7',
    arcTitle: 'O Grimório Proibido',
    masteryTitle: 'Guardião do Véu',
    stages: [
      {
        stageIndex: 0,
        title: 'Páginas Rasgadas',
        dialogue:
          '“Todos temiam o poder de Noxar. Eu li suas runas e compreendi: a sombra protege o que a luz cega.”',
        objectiveLabel: 'Decifre o primeiro selo arcano com Morvan.',
        coins: 300,
        crystals: 15,
        xp: 250,
      },
      {
        stageIndex: 1,
        title: 'A Fronteira do Abismo',
        dialogue:
          '“Azrak distorceu a magia antiga para devorar almas. Minha missão é selar as fendas que ele deixou abertas.”',
        objectiveLabel: 'Feche ameaças rúnicas na Floresta Sombria.',
        coins: 450,
        crystals: 25,
        xp: 380,
      },
      {
        stageIndex: 2,
        title: 'Equilíbrio Eterno',
        dialogue:
          '“Entre a chama e a treva existe o equilíbrio. E agora eu o carrego no pulso.”',
        objectiveLabel: 'Reivindique a Maestria de Origem de Morvan.',
        coins: 800,
        crystals: 45,
        xp: 600,
      },
    ],
  },
  {
    heroId: 'ryker',
    heroName: 'Ryker',
    linkedDragonId: 'aetherion',
    accentColor: '#FDE047',
    arcTitle: 'Passos de Relâmpago',
    masteryTitle: 'Lâmina Celeste',
    stages: [
      {
        stageIndex: 0,
        title: 'Rápido Como o Trovão',
        dialogue:
          '“Nas ruínas suspensas, aprendi que hesitar é morrer. Aetherion me ensinou a ler o vento antes do golpe.”',
        objectiveLabel: 'Assuma o caminho do trovão com Ryker.',
        coins: 300,
        crystals: 15,
        xp: 250,
      },
      {
        stageIndex: 1,
        title: 'Juramento Quebrado',
        dialogue:
          '“Um dia fui mercenário sem bandeira. Mas quando vi o selo celeste se romper, soube que havia algo maior.”',
        objectiveLabel: 'Explore as Ruínas Celestes e enfrente seus ecos.',
        coins: 450,
        crystals: 25,
        xp: 380,
      },
      {
        stageIndex: 2,
        title: 'O Último Relâmpago',
        dialogue:
          '“Minhas adagas agora cortam o ar em nome de Darkoria — e nenhum tirano alcança minha velocidade.”',
        objectiveLabel: 'Reivindique a Maestria de Origem de Ryker.',
        coins: 800,
        crystals: 45,
        xp: 600,
      },
    ],
  },
  {
    heroId: 'theron',
    heroName: 'Theron',
    linkedDragonId: 'sylvara',
    accentColor: '#10B981',
    arcTitle: 'Bastião da Seiva',
    masteryTitle: 'Escudo de Sylvara',
    stages: [
      {
        stageIndex: 0,
        title: 'O Peso do Martelo',
        dialogue:
          '“Forjei meu escudo para aguentar o impossível. Quando Sylvara abençoou o pântano, fiz meu juramento de proteger a vida.”',
        objectiveLabel: 'Erga o escudo ancestral com Theron.',
        coins: 300,
        crystals: 15,
        xp: 250,
      },
      {
        stageIndex: 1,
        title: 'Raízes Inquebráveis',
        dialogue:
          '“A tempestade derruba muralhas, mas não arranca o que está fincado fundo na terra.”',
        objectiveLabel: 'Proteja os aliados no Pântano Ancestral.',
        coins: 450,
        crystals: 25,
        xp: 380,
      },
      {
        stageIndex: 2,
        title: 'Muralha Viva',
        dialogue:
          '“Enquanto eu estiver de pé, ninguém atravessa esta linha.”',
        objectiveLabel: 'Reivindique a Maestria de Origem de Theron.',
        coins: 800,
        crystals: 45,
        xp: 600,
      },
    ],
  },
];

export interface CodexLoreFragmentDef {
  id: string;
  title: string;
  regionLabel: string;
  category: 'queda' | 'dragoes' | 'herois' | 'azrak';
  coords?: WorldCoords;
  hint: string;
  text: string;
  accentColor: string;
}

export const CODEX_LORE_FRAGMENTS: CodexLoreFragmentDef[] = [
  {
    id: 'lore_zaap_central',
    title: 'O Selo da Praça Central',
    regionLabel: 'Terras Centrais',
    category: 'queda',
    coords: { x: 0, y: 0 },
    hint: 'Visite o Zaap Central em (0, 0)',
    text: 'No centro de Darkoria, a pedra do Zaap ainda irradia o calor dos cinco dragões. Dizem que enquanto esta praça resistir, o continente não será engolido.',
    accentColor: '#F59E0B',
  },
  {
    id: 'lore_ignar_crater',
    title: 'Crônica da Primeira Brasa',
    regionLabel: 'Vulcão Perdido',
    category: 'dragoes',
    coords: { x: 2, y: -1 },
    hint: 'Explore o setor (2, -1) no Vulcão Perdido',
    text: 'Ignar forjou o coração do mundo com um único sopro. Seus ovos não chocam em ninhos, mas em bigornas banhadas em coragem.',
    accentColor: '#F97316',
  },
  {
    id: 'lore_ignar_core',
    title: 'A Queda da Forja',
    regionLabel: 'Vulcão Perdido',
    category: 'queda',
    coords: { x: 3, y: -2 },
    hint: 'Explore o setor (3, -2) no Vulcão Perdido',
    text: 'Quando os exércitos de Azrak cercaram a montanha, Torin selou a passagem com magma líquido para proteger o segredo do dragão.',
    accentColor: '#F97316',
  },
  {
    id: 'lore_ignar_peak',
    title: 'Juramento de Obsidiana',
    regionLabel: 'Vulcão Perdido',
    category: 'herois',
    coords: { x: 3, y: -3 },
    hint: 'Alcance o pico extremo em (3, -3)',
    text: 'Uma lâmina rachada encontrada no topo traz a assinatura de Kael: “Nem que o céu caia em cinzas”.',
    accentColor: '#F59E0B',
  },
  {
    id: 'lore_glacius_bridge',
    title: 'Sussurro do Gelo Eterno',
    regionLabel: 'Vale Congelado',
    category: 'dragoes',
    coords: { x: -2, y: -1 },
    hint: 'Explore o setor (-2, -1) no Vale Congelado',
    text: 'Glacius congelou as lágrimas da guerra antiga para impedir que o rancor envenenasse os rios do sul.',
    accentColor: '#38BDF8',
  },
  {
    id: 'lore_glacius_mirror',
    title: 'Os Três Espelhos Boreais',
    regionLabel: 'Vale Congelado',
    category: 'herois',
    coords: { x: -3, y: -2 },
    hint: 'Explore o setor (-3, -2) no Vale Congelado',
    text: 'Lunara costumava alinhar os espelhos para guiar viajantes perdidos na nevasca — um farol silencioso de esperança.',
    accentColor: '#38BDF8',
  },
  {
    id: 'lore_glacius_rift',
    title: 'A Prisão de Cristal',
    regionLabel: 'Vale Congelado',
    category: 'azrak',
    coords: { x: -3, y: -3 },
    hint: 'Alcance o extremo norte em (-3, -3)',
    text: 'Marcas negras no gelo mostram onde Azrak tentou quebrar o selo boreal pela força bruta — e falhou.',
    accentColor: '#38BDF8',
  },
  {
    id: 'lore_noxar_lantern',
    title: 'Lanternas que Não Se Apagam',
    regionLabel: 'Floresta Sombria',
    category: 'dragoes',
    coords: { x: -2, y: 1 },
    hint: 'Explore o setor (-2, 1) na Floresta Sombria',
    text: 'Noxar acendeu chamas violetas para lembrar os vivos de que até na noite mais densa existe um caminho de volta.',
    accentColor: '#A855F7',
  },
  {
    id: 'lore_noxar_grimoire',
    title: 'Nota de Morvan',
    regionLabel: 'Floresta Sombria',
    category: 'herois',
    coords: { x: -3, y: 2 },
    hint: 'Explore o setor (-3, 2) na Floresta Sombria',
    text: '“Não temas o nome do dragão sombrio. Ele é o único que ainda lembra a verdadeira voz de Azrak antes da queda.”',
    accentColor: '#A855F7',
  },
  {
    id: 'lore_noxar_obelisk',
    title: 'A Traição do Primeiro Trono',
    regionLabel: 'Floresta Sombria',
    category: 'azrak',
    coords: { x: -3, y: 3 },
    hint: 'Alcance o extremo sudoeste em (-3, 3)',
    text: 'Antes de se tornar o Devorador de Almas, Azrak jurou defender a Cidadela. A inveja dos cinco ovos transformou sua lealdade em maldição.',
    accentColor: '#E11D48',
  },
  {
    id: 'lore_sylvara_moss',
    title: 'A Canção da Seiva',
    regionLabel: 'Pântano Ancestral',
    category: 'dragoes',
    coords: { x: 1, y: 2 },
    hint: 'Explore o setor (1, 2) no Pântano Ancestral',
    text: 'Sylvara nunca rugiu em fúria. Sua força está na paciência das raízes que partem a pedra mais dura.',
    accentColor: '#10B981',
  },
  {
    id: 'lore_sylvara_shield',
    title: 'O Escudo de Theron',
    regionLabel: 'Pântano Ancestral',
    category: 'herois',
    coords: { x: 2, y: 2 },
    hint: 'Explore o setor (2, 2) no Pântano Ancestral',
    text: 'Um selo de musgo dourado marca o local onde Theron segurou uma horda inteira sozinho até a alvorada.',
    accentColor: '#10B981',
  },
  {
    id: 'lore_aetherion_steps',
    title: 'Degraus para as Estrelas',
    regionLabel: 'Ruínas Celestes',
    category: 'dragoes',
    coords: { x: 0, y: -2 },
    hint: 'Explore o setor (0, -2) nas Ruínas Celestes',
    text: 'Aetherion voava acima das nuvens para vigiar os ventos do destino. Seu rugido soa como o trovão que anuncia a chuva.',
    accentColor: '#FDE047',
  },
  {
    id: 'lore_aetherion_ryker',
    title: 'A Promessa de Ryker',
    regionLabel: 'Ruínas Celestes',
    category: 'herois',
    coords: { x: 1, y: -3 },
    hint: 'Explore o setor (1, -3) nas Ruínas Celestes',
    text: 'Gravado em uma coluna partida: “Se o relâmpago cair duas vezes, estarei pronto antes da terceira.”',
    accentColor: '#FDE047',
  },
  {
    id: 'lore_azrak_pact',
    title: 'O Pacto Quebrado',
    regionLabel: 'Cidadela Sombria',
    category: 'azrak',
    coords: { x: 0, y: -3 },
    hint: 'Alcance o santuário em (0, -3) ou derrote chefes',
    text: 'Os cronistas juram que cinco dragões unidos podem refazer o selo que aprisionou Azrak — mas nunca antes cinco heróis lutaram sob a mesma bandeira.',
    accentColor: '#E11D48',
  },
  {
    id: 'lore_runic_echo',
    title: 'Eco das Hordas Rúnicas',
    regionLabel: '49 Setores',
    category: 'queda',
    coords: { x: 2, y: 1 },
    hint: 'Explore o setor (2, 1) ou vença Hordas Rúnicas',
    text: 'Cada fenda arcana aberta nos 49 setores é uma cicatriz da batalha final. Fechá-las fortalece o selo do continente.',
    accentColor: '#C084FC',
  },
];

export function getLoreFragmentForCoords(coords: WorldCoords): CodexLoreFragmentDef | null {
  return (
    CODEX_LORE_FRAGMENTS.find(
      (f) => f.coords && f.coords.x === coords.x && f.coords.y === coords.y
    ) ?? null
  );
}

export function unlockLoreFragment(
  profile: PlayerProfile,
  fragmentId: string
): { profile: PlayerProfile; unlocked: boolean; fragment: CodexLoreFragmentDef | null } {
  const fragment = CODEX_LORE_FRAGMENTS.find((f) => f.id === fragmentId) ?? null;
  if (!fragment) return { profile, unlocked: false, fragment: null };

  const existingIds = profile.campaign.discoveredLoreIds ?? [];
  if (existingIds.includes(fragmentId)) {
    return { profile, unlocked: false, fragment };
  }

  const now = Date.now();
  const entry: JournalEntry = {
    id: `codex_${fragment.id}`,
    timestamp: now,
    title: `Códice: ${fragment.title}`,
    text: fragment.text,
    category: 'historia',
  };

  const nextJournal = [entry, ...profile.campaign.journal.filter((j) => j.id !== entry.id)].slice(0, 80);

  return {
    unlocked: true,
    fragment,
    profile: {
      ...profile,
      campaign: {
        ...profile.campaign,
        journal: nextJournal,
        discoveredLoreIds: [...existingIds, fragment.id],
        codexUnlockedAt: {
          ...(profile.campaign.codexUnlockedAt ?? {}),
          [fragment.id]: now,
        },
      },
    },
  };
}

export function claimRegionalQuest(
  profile: PlayerProfile,
  questId: string
): { profile: PlayerProfile; claimed: boolean; quest: RegionalSideQuestDef | null } {
  const quest = REGIONAL_SIDE_QUESTS.find((q) => q.id === questId) ?? null;
  if (!quest) return { profile, claimed: false, quest: null };

  const claimedIds = profile.campaign.regionalQuestsClaimed ?? [];
  if (claimedIds.includes(questId)) {
    return { profile, claimed: false, quest };
  }

  const now = Date.now();
  const entry: JournalEntry = {
    id: `rq_${quest.id}`,
    timestamp: now,
    eggId: quest.dragonId,
    title: `Contrato Concluído: ${quest.title}`,
    text: `${quest.dialogueIntro} Recompensa: +${quest.rewards.coins} ouro, +${quest.rewards.crystals} diamantes e +${quest.rewards.xp} XP.`,
    category: 'pista',
  };

  return {
    claimed: true,
    quest,
    profile: {
      ...profile,
      coins: profile.coins + quest.rewards.coins,
      crystals: profile.crystals + quest.rewards.crystals,
      accountXp: profile.accountXp + quest.rewards.xp,
      campaign: {
        ...profile.campaign,
        journal: [entry, ...profile.campaign.journal.filter((j) => j.id !== entry.id)].slice(0, 80),
        regionalQuestsClaimed: [...claimedIds, quest.id],
      },
    },
  };
}

export function claimHeroOriginStage(
  profile: PlayerProfile,
  heroId: HeroId,
  stageIndex: 0 | 1 | 2
): {
  profile: PlayerProfile;
  claimed: boolean;
  masteryUnlocked: boolean;
  arc: HeroOriginArcDef | null;
} {
  const arc = HERO_ORIGIN_ARCS.find((a) => a.heroId === heroId) ?? null;
  if (!arc) return { profile, claimed: false, masteryUnlocked: false, arc: null };

  const currentCount = profile.campaign.heroOriginStagesClaimed?.[heroId] ?? 0;
  if (stageIndex !== currentCount) {
    return { profile, claimed: false, masteryUnlocked: false, arc };
  }

  const stage = arc.stages[stageIndex];
  const nextCount = currentCount + 1;
  const masteryUnlocked = nextCount >= 3;

  const now = Date.now();
  const entry: JournalEntry = {
    id: `origin_${heroId}_${stageIndex}`,
    timestamp: now,
    eggId: arc.linkedDragonId,
    title: `${arc.heroName} — ${stage.title}`,
    text: `${stage.dialogue}${masteryUnlocked ? ` Maestria desbloqueada: ${arc.masteryTitle}.` : ''}`,
    category: 'historia',
  };

  return {
    claimed: true,
    masteryUnlocked,
    arc,
    profile: {
      ...profile,
      coins: profile.coins + stage.coins,
      crystals: profile.crystals + stage.crystals,
      accountXp: profile.accountXp + stage.xp,
      campaign: {
        ...profile.campaign,
        journal: [entry, ...profile.campaign.journal.filter((j) => j.id !== entry.id)].slice(0, 80),
        heroOriginStagesClaimed: {
          ...(profile.campaign.heroOriginStagesClaimed ?? {}),
          [heroId]: nextCount,
        },
      },
    },
  };
}

export type RuptureActId = 'ato_1' | 'ato_2' | 'ato_3' | 'ato_4' | 'ato_5';

export interface RuptureActStageDef {
  stageIndex: 0 | 1 | 2;
  title: string;
  objectiveLabel: string;
  coins: number;
  crystals: number;
  xp: number;
  storyFragments: number;
  isBoss?: boolean;
}

export interface RuptureActDef {
  id: RuptureActId;
  actNumber: string;
  title: string;
  regionLabel: string;
  dragonId: DragonId;
  accentColor: string;
  bossName: string;
  prologue: string;
  preBossDialogue: string;
  postBossDialogue: string;
  eggRewardLabel: string;
  loreFragmentId: string;
  stages: [RuptureActStageDef, RuptureActStageDef, RuptureActStageDef];
}

export const AZRAK_RUPTURE_ACTS: RuptureActDef[] = [
  {
    id: 'ato_1',
    actNumber: 'ATO I',
    title: 'O Eco nas Cinzas',
    regionLabel: 'Região de Ignar · Vulcão Perdido',
    dragonId: 'ignar',
    accentColor: '#F97316',
    bossName: 'Guardião Calcinado',
    prologue:
      'A primeira fissura de Azrak abriu-se no coração do Vulcão Perdido. Entre cinzas ainda quentes, o legado de Tor guarda o rastro do primeiro ovo.',
    preBossDialogue:
      '“O fogo de Ignar não pertence aos fracos. Mostre se sua chama sobrevive ao basalto vivo!”',
    postBossDialogue:
      '“As brasas recuaram em respeito. O selo do Ovo de Ignar volta a pulsar.”',
    eggRewardLabel: 'Progresso do Ovo de Ignar + Fragmento de História',
    loreFragmentId: 'lore_ignar_crater',
    stages: [
      {
        stageIndex: 0,
        title: '1. As Cinzas do Ferreiro Tor',
        objectiveLabel: 'Colete 3 pistas nas bordas do Vulcão Perdido',
        coins: 400,
        crystals: 15,
        xp: 300,
        storyFragments: 1,
      },
      {
        stageIndex: 1,
        title: '2. Fenda no Desfiladeiro',
        objectiveLabel: 'Feche a Fenda Arcana / vença a Horda Vulcânica',
        coins: 600,
        crystals: 25,
        xp: 450,
        storyFragments: 1,
      },
      {
        stageIndex: 2,
        title: '3. Chefe: Guardião Calcinado',
        objectiveLabel: 'Derrote o Guardião Calcinado para avançar o Ovo de Ignar',
        coins: 1000,
        crystals: 50,
        xp: 750,
        storyFragments: 2,
        isBoss: true,
      },
    ],
  },
  {
    id: 'ato_2',
    actNumber: 'ATO II',
    title: 'O Espelho Quebrado',
    regionLabel: 'Região de Glacius · Vale Congelado',
    dragonId: 'glacius',
    accentColor: '#38BDF8',
    bossName: 'Sentinela Congelado',
    prologue:
      'Sob uma nevasca implacável, os espelhos boreais de Glacius partiram-se em cacos que refletem memórias da traição de Azrak.',
    preBossDialogue:
      '“Ninguém atravessa este glaciar sem congelar a própria coragem.”',
    postBossDialogue:
      '“A nevasca silenciou. O eco cristalino do Ovo de Glacius aponta para o próximo reino.”',
    eggRewardLabel: 'Progresso do Ovo de Glacius + Fragmento de História',
    loreFragmentId: 'lore_glacius_bridge',
    stages: [
      {
        stageIndex: 0,
        title: '1. Ecos sob o Gelo',
        objectiveLabel: 'Explore setores congelados da grade 7×7',
        coins: 450,
        crystals: 15,
        xp: 330,
        storyFragments: 1,
      },
      {
        stageIndex: 1,
        title: '2. Cerco da Geada',
        objectiveLabel: 'Vença a Horda Rúnica Glacial',
        coins: 650,
        crystals: 25,
        xp: 480,
        storyFragments: 1,
      },
      {
        stageIndex: 2,
        title: '3. Chefe: Sentinela Congelado',
        objectiveLabel: 'Derrote o Sentinela Congelado para avançar o Ovo de Glacius',
        coins: 1100,
        crystals: 55,
        xp: 820,
        storyFragments: 2,
        isBoss: true,
      },
    ],
  },
  {
    id: 'ato_3',
    actNumber: 'ATO III',
    title: 'As Raízes Sussurrantes',
    regionLabel: 'Região de Sylvara · Pântano Ancestral',
    dragonId: 'sylvara',
    accentColor: '#10B981',
    bossName: 'Hidra de Espinhos',
    prologue:
      'O veneno de Azrak infiltrou-se nas raízes sagradas de Sylvara. Apenas purificando a seiva antiga o pântano voltará a respirar.',
    preBossDialogue:
      '“Corte uma cabeça e duas nascerão das sombras do lodo!”',
    postBossDialogue:
      '“As raízes se iluminaram em verde-dourado. O Ovo de Sylvara desperta em paz.”',
    eggRewardLabel: 'Progresso do Ovo de Sylvara + Fragmento de História',
    loreFragmentId: 'lore_sylvara_moss',
    stages: [
      {
        stageIndex: 0,
        title: '1. Sementes Profanadas',
        objectiveLabel: 'Purifique 3 pontos corrompidos no Pântano Ancestral',
        coins: 500,
        crystals: 20,
        xp: 360,
        storyFragments: 1,
      },
      {
        stageIndex: 1,
        title: '2. Guardiões da Mata',
        objectiveLabel: 'Derrote os inimigos corrompidos da mata',
        coins: 700,
        crystals: 30,
        xp: 520,
        storyFragments: 1,
      },
      {
        stageIndex: 2,
        title: '3. Chefe: Hidra de Espinhos',
        objectiveLabel: 'Derrote a Hidra de Espinhos para avançar o Ovo de Sylvara',
        coins: 1200,
        crystals: 60,
        xp: 880,
        storyFragments: 2,
        isBoss: true,
      },
    ],
  },
  {
    id: 'ato_4',
    actNumber: 'ATO IV',
    title: 'A Marcha dos Sem-Alma',
    regionLabel: 'Região de Noxar · Floresta Sombria',
    dragonId: 'noxar',
    accentColor: '#A855F7',
    bossName: 'Arconte do Vazio',
    prologue:
      'Na fronteira entre os mundos, pergaminhos proibidos revelam o pacto sombrio que deu origem ao exército dos Sem-Alma.',
    preBossDialogue:
      '“A própria luz se curva quando o Vazio pronuncia seu nome!”',
    postBossDialogue:
      '“As lanternas violetas reacenderam. Noxar confia seu ovo ao portador do selo.”',
    eggRewardLabel: 'Progresso do Ovo de Noxar + Fragmento de História',
    loreFragmentId: 'lore_noxar_lantern',
    stages: [
      {
        stageIndex: 0,
        title: '1. O Pacto das Sombras',
        objectiveLabel: 'Colete pergaminhos proibidos na Floresta Sombria',
        coins: 550,
        crystals: 20,
        xp: 400,
        storyFragments: 1,
      },
      {
        stageIndex: 1,
        title: '2. Ruptura Abissal',
        objectiveLabel: 'Feche as Fendas Arcanas abertas pelo vazio',
        coins: 760,
        crystals: 35,
        xp: 560,
        storyFragments: 1,
      },
      {
        stageIndex: 2,
        title: '3. Chefe: Arconte do Vazio',
        objectiveLabel: 'Derrote o Arconte do Vazio para avançar o Ovo de Noxar',
        coins: 1350,
        crystals: 65,
        xp: 960,
        storyFragments: 2,
        isBoss: true,
      },
    ],
  },
  {
    id: 'ato_5',
    actNumber: 'ATO V',
    title: 'O Trono Partido',
    regionLabel: 'Região de Aetherion · Ruínas Celestes',
    dragonId: 'aetherion',
    accentColor: '#FDE047',
    bossName: 'Azrak, o Devorador de Almas',
    prologue:
      'Acima das nuvens, o último relicário guarda o quinto ovo e o portão para o confronto final contra Azrak.',
    preBossDialogue:
      '“Cinco dragões, cinco ecos… nenhum deles impedirá o eclipse final!”',
    postBossDialogue:
      '“O trono partido caiu. A luz dos cinco dragões ilumina toda Darkoria novamente!”',
    eggRewardLabel: 'Ovo de Aetherion + Vitória da Ruptura de Azrak',
    loreFragmentId: 'lore_azrak_pact',
    stages: [
      {
        stageIndex: 0,
        title: '1. Ascensão às Estrelas',
        objectiveLabel: 'Vença as batalhas celestiais nas Ruínas Celestes',
        coins: 650,
        crystals: 25,
        xp: 460,
        storyFragments: 1,
      },
      {
        stageIndex: 1,
        title: '2. O Último Relicário',
        objectiveLabel: 'Desperte o Ovo de Aetherion no santuário superior',
        coins: 900,
        crystals: 40,
        xp: 650,
        storyFragments: 2,
      },
      {
        stageIndex: 2,
        title: '3. Chefe Final: Azrak',
        objectiveLabel: 'Derrote Azrak, o Devorador de Almas',
        coins: 2000,
        crystals: 120,
        xp: 1500,
        storyFragments: 3,
        isBoss: true,
      },
    ],
  },
];

export function claimRuptureActStage(
  profile: PlayerProfile,
  actId: RuptureActId,
  stageIndex: 0 | 1 | 2
): {
  profile: PlayerProfile;
  claimed: boolean;
  actCompleted: boolean;
  act: RuptureActDef | null;
} {
  const act = AZRAK_RUPTURE_ACTS.find((a) => a.id === actId) ?? null;
  if (!act) return { profile, claimed: false, actCompleted: false, act: null };

  const currentCount = profile.campaign.ruptureArcStagesClaimed?.[actId] ?? 0;
  if (stageIndex !== currentCount) {
    return { profile, claimed: false, actCompleted: currentCount >= 3, act };
  }

  const stage = act.stages[stageIndex];
  const nextCount = currentCount + 1;
  const actCompleted = nextCount >= 3;

  let nextProfile: PlayerProfile = {
    ...profile,
    coins: profile.coins + stage.coins,
    crystals: profile.crystals + stage.crystals,
    accountXp: profile.accountXp + stage.xp,
    campaign: {
      ...profile.campaign,
      ancestralFragments: (profile.campaign.ancestralFragments ?? 0) + stage.storyFragments,
      ruptureArcStagesClaimed: {
        ...(profile.campaign.ruptureArcStagesClaimed ?? {}),
        [actId]: nextCount,
      },
      journal: [
        {
          id: `rupture_${actId}_${stageIndex}`,
          timestamp: Date.now(),
          eggId: act.dragonId,
          title: `${act.actNumber} · ${stage.title}`,
          text: actCompleted ? `${act.postBossDialogue}` : `${act.prologue}`,
          category: (stage.isBoss ? 'guardiao' : 'historia') as JournalEntry['category'],
        },
        ...profile.campaign.journal.filter((j) => j.id !== `rupture_${actId}_${stageIndex}`),
      ].slice(0, 80),
    },
  };

  if (actCompleted) {
    const loreRes = unlockLoreFragment(nextProfile, act.loreFragmentId);
    if (loreRes.unlocked) {
      nextProfile = loreRes.profile;
    }
  }

  return { profile: nextProfile, claimed: true, actCompleted, act };
}


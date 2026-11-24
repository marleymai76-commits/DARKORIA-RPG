import { DragonId } from '../types/game';

export interface BirthCinematicStep {
  step: number; // 1..10
  startSec: number;
  endSec: number;
  chapterTitle: string;
  caption: string;
}

export interface DragonBirthScript {
  dragonId: DragonId;
  elementalBanner: string;
  awakeningQuote: string;
  roarSubtitle: string;
  palette: {
    bgCore: string;
    primary: string;
    glow: string;
    accent: string;
    eyeColor: string;
    shellDark: string;
  };
  steps: BirthCinematicStep[];
}

export const BIRTH_TOTAL_DURATION_SEC = 13.0;

function buildSteps(
  dragonName: string,
  custom: {
    step1: string;
    step2: string;
    step3: string;
    step4: string;
    step5: string;
    step6: string;
    step7: string;
    step8: string;
    step9: string;
    step10: string;
  }
): BirthCinematicStep[] {
  return [
    { step: 1, startSec: 0.0, endSec: 1.2, chapterTitle: 'I. Silêncio do Santuário', caption: custom.step1 },
    { step: 2, startSec: 1.2, endSec: 2.5, chapterTitle: 'II. Primeiro Pulso', caption: custom.step2 },
    { step: 3, startSec: 2.5, endSec: 3.9, chapterTitle: 'III. Fissuras Primordiais', caption: custom.step3 },
    { step: 4, startSec: 3.9, endSec: 5.3, chapterTitle: 'IV. Convergência Elemental', caption: custom.step4 },
    { step: 5, startSec: 5.3, endSec: 6.7, chapterTitle: 'V. Ruptura da Casca', caption: custom.step5 },
    { step: 6, startSec: 6.7, endSec: 8.1, chapterTitle: 'VI. Silhueta do Despertar', caption: custom.step6 },
    { step: 7, startSec: 8.1, endSec: 9.6, chapterTitle: 'VII. Primeiro Rugido', caption: custom.step7 },
    { step: 8, startSec: 9.6, endSec: 11.1, chapterTitle: 'VIII. Voo Ancestral', caption: custom.step8 },
    { step: 9, startSec: 11.1, endSec: 12.4, chapterTitle: 'IX. Vínculo do Caçador', caption: custom.step9 },
    {
      step: 10,
      startSec: 12.4,
      endSec: BIRTH_TOTAL_DURATION_SEC,
      chapterTitle: `X. ${dragonName} Desperto`,
      caption: custom.step10,
    },
  ];
}

export const DRAGON_BIRTH_SCRIPTS: Record<DragonId, DragonBirthScript> = {
  ignar: {
    dragonId: 'ignar',
    elementalBanner: 'NASCIMENTO DA CHAMA PRIMORDIAL',
    awakeningQuote: 'Das cinzas do Vulcão Perdido, a brasa eterna abre os olhos.',
    roarSubtitle: 'RUGIDO VULCÂNICO',
    palette: {
      bgCore: '#2A0A04',
      primary: '#EF4444',
      glow: '#FDBA74',
      accent: '#FEF08A',
      eyeColor: '#FEF08A',
      shellDark: '#3B0F08',
    },
    steps: buildSteps('IGNAR', {
      step1: 'O ar do santuário aquece subitamente; as runas de obsidiana brilham em brasa viva.',
      step2: 'Um batimento ígneo ecoa da casca vulcânica — a fornalha interna desperta.',
      step3: 'Veios de magma rasgam a superfície do ovo, liberando faíscas incandescentes.',
      step4: 'Um redemoinho de chamas carmesim envolve o pedestal em espiral ascendente.',
      step5: 'A casca se estilhaça em fragmentos incandescentes sob uma onda de fogo puro!',
      step6: 'Entre labaredas douradas, o filhote IGNAR ergue suas asas flamejantes.',
      step7: 'IGNAR solta seu primeiro rugido vulcânico, incendiando o céu do santuário!',
      step8: 'O pequeno senhor das chamas alça voo em círculo, deixando rastros de brasas.',
      step9: 'IGNAR pousa diante de você, curvando a cabeça em pacto eterno de fogo.',
      step10: 'IGNAR, o Dragão do Fogo, agora voará e queimará seus inimigos ao seu lado!',
    }),
  },
  glacius: {
    dragonId: 'glacius',
    elementalBanner: 'NASCIMENTO DO CRISTAL ETERNO',
    awakeningQuote: 'O vento polar silencia a arena enquanto o gelo ancestral ganha vida.',
    roarSubtitle: 'ECO GLACIAL',
    palette: {
      bgCore: '#041B2D',
      primary: '#38BDF8',
      glow: '#BAE6FD',
      accent: '#E0F2FE',
      eyeColor: '#E0F2FE',
      shellDark: '#0C2D48',
    },
    steps: buildSteps('GLACIUS', {
      step1: 'Geada cristalina recobre o altar; flocos de luz azul pairam imóveis no ar.',
      step2: 'Um pulso glacial ressoa como sinos de diamante vindos do núcleo do ovo.',
      step3: 'Fissuras de gelo safira se ramificam pela casca em geometria perfeita.',
      step4: 'Uma nevasca arcana gira ao redor do pedestal, condensando cristais celestes.',
      step5: 'A casca cristalina se rompe em centenas de prismas cintilantes!',
      step6: 'Da névoa gélida emerge GLACIUS, com asas translúcidas reluzindo como safira.',
      step7: 'GLACIUS entoa um rugido cristalino que congela o horizonte em luz azul!',
      step8: 'O guardião do inverno desliza pelo ar, traçando auroras sobre o santuário.',
      step9: 'GLACIUS inclina suas asas geladas diante do caçador, selando sua lealdade.',
      step10: 'GLACIUS, o Dragão do Gelo, agora protegerá seu caminho com tempestades polares!',
    }),
  },
  noxar: {
    dragonId: 'noxar',
    elementalBanner: 'NASCIMENTO DO ECLIPSE SOMBRIO',
    awakeningQuote: 'Quando as estrelas se apagam, o guardião do véu abre suas asas.',
    roarSubtitle: 'CLAMOR DO VAZIO',
    palette: {
      bgCore: '#140624',
      primary: '#A855F7',
      glow: '#E9D5FF',
      accent: '#F0ABFC',
      eyeColor: '#F0ABFC',
      shellDark: '#230A3D',
    },
    steps: buildSteps('NOXAR', {
      step1: 'Um eclipse violeta cobre o santuário; sombras antigas convergem ao pedestal.',
      step2: 'Um batimento abissal faz o espaço tremular ao redor do ovo sombrio.',
      step3: 'Fendas de luz púrpura rasgam a casca como relâmpagos do vazio.',
      step4: 'Espirais de névoa arcana e runas lunares orbitam o ovo em velocidade crescente.',
      step5: 'O selo sombrio implode e libera uma aurora violeta que corta a escuridão!',
      step6: 'Olhos ametista brilham no centro da névoa — a silhueta de NOXAR se revela.',
      step7: 'NOXAR libera um rugido etéreo que reverbera entre o mundo físico e as sombras!',
      step8: 'O dragão das trevas plana sem ruído, multiplicando rastros de luz lunar.',
      step9: 'NOXAR pousa silenciosamente ao seu lado, jurando guardar suas costas na caçada.',
      step10: 'NOXAR, o Dragão das Sombras, agora atacará das trevas em sua companhia!',
    }),
  },
  sylvara: {
    dragonId: 'sylvara',
    elementalBanner: 'NASCIMENTO DA SEIVA ANCESTRAL',
    awakeningQuote: 'Raízes adormecidas florescem quando o espírito da floresta desperta.',
    roarSubtitle: 'CANTO DA FLORESTA',
    palette: {
      bgCore: '#041E14',
      primary: '#10B981',
      glow: '#A7F3D0',
      accent: '#FDE68A',
      eyeColor: '#FEF08A',
      shellDark: '#0A3625',
    },
    steps: buildSteps('SYLVARA', {
      step1: 'Esporos esmeralda descem suavemente enquanto o pedestal desperta em vida.',
      step2: 'Um pulso orgânico e sereno faz brotar luz dourada sob a pedra ancestral.',
      step3: 'Fissuras luminosas se abrem como folhas desabrochando ao amanhecer.',
      step4: 'Vinhas de energia verde-dourada sobem em hélice abraçando o ovo.',
      step5: 'A casca se abre em uma explosão de pétalas luminosas e pólen sagrado!',
      step6: 'SYLVARA surge entre folhas brilhantes, estendendo suas asas esmeralda.',
      step7: 'SYLVARA entoa um rugido harmônico que renova toda a energia do santuário!',
      step8: 'O dragão da natureza dança pelo ar deixando uma chuva de esporos curativos.',
      step9: 'SYLVARA repousa sua aura serena sobre você, unindo sua vitalidade à sua.',
      step10: 'SYLVARA, o Dragão da Natureza, agora curará e fortalecerá suas batalhas!',
    }),
  },
  aetherion: {
    dragonId: 'aetherion',
    elementalBanner: 'NASCIMENTO DA ALVORADA CELESTIAL',
    awakeningQuote: 'Um raio dourado rompe as nuvens sombrias de Darkoria.',
    roarSubtitle: 'RESSONÂNCIA SOLAR',
    palette: {
      bgCore: '#241B04',
      primary: '#F59E0B',
      glow: '#FEF08A',
      accent: '#FFFFFF',
      eyeColor: '#FFFFFF',
      shellDark: '#3D2A07',
    },
    steps: buildSteps('AETHERION', {
      step1: 'Um feixe de luz pura desce dos céus e consagra o pedestal dourado.',
      step2: 'Batimentos radiantes ecoam como acordes solares no coração do santuário.',
      step3: 'Linhas de ouro líquido atravessam a casca com brilho ofuscante.',
      step4: 'Anéis celestiais giram em harmonia perfeita ao redor do ovo sagrado.',
      step5: 'Uma supernova dourada rompe a casca e banha o santuário em luz celestial!',
      step6: 'AETHERION emerge envolto em auréolas de luz, asas abertas em majestade.',
      step7: 'AETHERION profere seu rugido solar, dissipando todas as trevas ao redor!',
      step8: 'O dragão lendário da luz sobrevoa o altar deixando penas de ouro estelar.',
      step9: 'AETHERION desce em reverência, vinculando sua chama sagrada à sua lâmina.',
      step10: 'AETHERION, o Dragão da Luz, agora abençoará suas expedições com poder divino!',
    }),
  },
};

export function getBirthStepAtTime(
  script: DragonBirthScript,
  elapsedSec: number
): BirthCinematicStep {
  for (let i = script.steps.length - 1; i >= 0; i--) {
    if (elapsedSec >= script.steps[i].startSec) {
      return script.steps[i];
    }
  }
  return script.steps[0];
}

// Ferramentas gratuitas do aparelho (sem assinatura e sem custo por uso):
// leitura em voz alta e ditado usam só o que o navegador já oferece.
// Nada é gravado nem enviado por nós: o ditado só começa com o toque do
// jogador e o texto vai para a caixa de mensagem, para ele conferir antes
// de enviar. Se o navegador não suportar, a função some da tela.

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
};

function recognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === 'function'
    ? (ctor as new () => SpeechRecognitionLike)
    : null;
}

export function dictationSupported(): boolean {
  return recognitionCtor() !== null;
}

export function readAloudSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/** Junta o texto ditado ao rascunho, respeitando o limite do chat. */
export function appendDictation(
  draft: string,
  spoken: string,
  maxLength = 180
): string {
  const clean = spoken.replace(/\s+/g, ' ').trim();
  if (!clean) return draft;
  const joined = draft.trim() ? `${draft.trim()} ${clean}` : clean;
  return joined.slice(0, maxLength);
}

export interface DictationSession {
  stop: () => void;
}

/**
 * Começa o ditado em português. Só deve ser chamado após toque do jogador
 * (a permissão de microfone é pedida pelo navegador nesse momento).
 * Retorna null quando o navegador não suporta.
 */
export function startDictation(handlers: {
  onText: (text: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}): DictationSession | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = 'pt-BR';
  recognition.interimResults = false;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    handlers.onEnd();
  };
  recognition.onresult = (event) => {
    const parts: string[] = [];
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result?.isFinal && result[0]?.transcript) {
        parts.push(result[0].transcript);
      }
    }
    if (parts.length) handlers.onText(parts.join(' '));
  };
  recognition.onerror = (event) => {
    handlers.onError(
      event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microfone não permitido. Você pode digitar normalmente.'
        : 'Não consegui ouvir agora. Tente de novo ou digite.'
    );
    finish();
  };
  recognition.onend = finish;
  try {
    recognition.start();
  } catch {
    handlers.onError('Não consegui ouvir agora. Tente de novo ou digite.');
    finish();
    return null;
  }
  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        finish();
      }
    },
  };
}

/** Lê um texto em voz alta com a voz do aparelho. Sem custo, sem conta. */
export function readAloud(
  text: string,
  onEnd?: () => void
): boolean {
  if (!readAloudSupported()) return false;
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 900);
  if (!clean) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'pt-BR';
  utterance.rate = 1;
  const voices = window.speechSynthesis.getVoices();
  const ptVoice =
    voices.find((v) => v.lang?.toLowerCase().startsWith('pt-br')) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith('pt'));
  if (ptVoice) utterance.voice = ptVoice;
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopReadingAloud(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/** Texto pronto para relatar um erro, sem enviar nada sozinho. */
export function buildBugReportText(input: {
  description: string;
  screenLabel: string;
  now?: Date;
  userAgent?: string;
  viewport?: string;
}): string {
  const when = (input.now ?? new Date()).toLocaleString('pt-BR');
  const lines = [
    'Relato de erro — DARKORIA',
    `O que aconteceu: ${input.description.trim() || '(descreva aqui)'}`,
    `Tela: ${input.screenLabel}`,
    `Quando: ${when}`,
  ];
  if (input.viewport) lines.push(`Tela do aparelho: ${input.viewport}`);
  if (input.userAgent) lines.push(`Aparelho/navegador: ${input.userAgent}`);
  lines.push(
    'Dica: se der, grave a tela com o gravador do celular e envie o vídeo junto.'
  );
  return lines.join('\n');
}

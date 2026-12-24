// Filtro básico de chat do DARKORIA (pt-BR), compartilhado entre cliente
// e servidor. O servidor é a autoridade (realtimeServer aplica em todo
// chat global/sala/mundo); o cliente aplica antes de enviar para dar
// retorno imediato e não transmitir o texto original.
//
// O que faz:
// - Mascara palavrões comuns em pt-BR (com normalização de acentos,
//   maiúsculas, leetspeak simples e letras repetidas), sem bloquear
//   palavras inocentes que apenas contêm o termo (ex.: "computador",
//   "disputa") — a comparação é por palavra inteira.
// - Remove links (http/https, www. e domínios soltos) substituindo por
//   "[link removido]", para reduzir spam/phishing no chat público.
// - Reduz spam visual: colapsa sequências longas do mesmo caractere e
//   baixa mensagens inteiras em CAIXA ALTA.
// - Expõe isChatSpam para o servidor barrar repetição da mesma mensagem.
//
// Limite honesto: é um filtro básico por lista; não substitui moderação
// humana (mute/ban do painel admin continuam existindo).

const BLOCKED_WORDS: ReadonlySet<string> = new Set([
  'arrombada',
  'arrombado',
  'babaca',
  'bicha',
  'boceta',
  'buceta',
  'cacete',
  'caralho',
  'corno',
  'cu',
  'cuzao',
  'desgracado',
  'escroto',
  'fdp',
  'foda',
  'fodase',
  'foder',
  'idiota',
  'imbecil',
  'merda',
  'otario',
  'piroca',
  'porra',
  'puta',
  'putaria',
  'puto',
  'retardado',
  'trouxa',
  'vagabunda',
  'vagabundo',
  'viado',
  'xota',
]);

// Sequências (já normalizadas) mascaradas por inteiro.
const BLOCKED_PHRASES: readonly string[] = [
  'filho da puta',
  'filha da puta',
  'vai se foder',
  'vai tomar no cu',
  'toma no cu',
  'pau no cu',
];

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
};

/** Normaliza para comparação: minúsculas, sem acento, leet simples. */
export function normalizeChatToken(raw: string): string {
  const lowered = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  let out = '';
  for (const ch of lowered) out += LEET_MAP[ch] ?? ch;
  // Colapsa letras repetidas ("puuuta" -> "puta") só para comparar.
  return out.replace(/(.)\1+/g, '$1');
}

function isBlockedToken(token: string): boolean {
  const normalized = normalizeChatToken(token);
  if (!normalized) return false;
  if (BLOCKED_WORDS.has(normalized)) return true;
  // Plural simples ("putas", "merdas").
  if (normalized.endsWith('s') && BLOCKED_WORDS.has(normalized.slice(0, -1))) {
    return true;
  }
  return false;
}

const LINK_RE =
  /\b(?:https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(?:com|com\.br|net|org|io|gg|xyz|top|click|link|site|online|store|app|dev|me|tv|info|biz)(?:\/[^\s]*)?/gi;

export interface ChatFilterResult {
  text: string;
  /** True se algo foi mascarado/removido. */
  filtered: boolean;
  hadLink: boolean;
  hadProfanity: boolean;
}

export function filterChatText(raw: string): ChatFilterResult {
  let filtered = false;
  let hadLink = false;
  let hadProfanity = false;

  let text = typeof raw === 'string' ? raw : '';

  text = text.replace(LINK_RE, () => {
    filtered = true;
    hadLink = true;
    return '[link removido]';
  });

  // Frases primeiro (comparando a forma normalizada palavra a palavra).
  for (const phrase of BLOCKED_PHRASES) {
    const phraseWords = phrase.split(' ');
    const words = text.split(/(\s+)/);
    const wordIdx = words
      .map((w, i) => ({ w, i }))
      .filter(({ w }) => w.trim().length > 0);
    for (let start = 0; start + phraseWords.length <= wordIdx.length; start += 1) {
      const slice = wordIdx.slice(start, start + phraseWords.length);
      const matches = slice.every(
        ({ w }, k) =>
          normalizeChatToken(w.replace(/[^\p{L}\p{N}@$]/gu, '')) ===
          phraseWords[k]
      );
      if (matches) {
        for (const { i } of slice) words[i] = '***';
        filtered = true;
        hadProfanity = true;
      }
    }
    text = words.join('');
  }

  // Palavra a palavra, preservando pontuação ao redor.
  text = text.replace(/[\p{L}\p{N}@$]+/gu, (token) => {
    if (isBlockedToken(token)) {
      filtered = true;
      hadProfanity = true;
      return '***';
    }
    return token;
  });

  // Spam visual: "aaaaaaaaaa" -> "aaa", "!!!!!!" -> "!!!".
  const collapsed = text.replace(/(.)\1{3,}/g, '$1$1$1');
  if (collapsed !== text) {
    filtered = true;
    text = collapsed;
  }

  // CAIXA ALTA integral em mensagem longa vira caixa baixa.
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 12) {
    const upper = letters.replace(/[^\p{Lu}]/gu, '').length;
    if (upper / letters.length > 0.85) {
      text = text.toLowerCase();
      filtered = true;
    }
  }

  return { text: text.trim(), filtered, hadLink, hadProfanity };
}

/**
 * Spam por repetição: mesma mensagem normalizada enviada de novo dentro
 * da janela. O servidor guarda o último texto/tempo por conexão.
 */
export function isChatSpam(
  previous: { text: string; atMs: number } | null | undefined,
  nextText: string,
  nowMs: number,
  windowMs = 15_000
): boolean {
  if (!previous) return false;
  if (nowMs - previous.atMs > windowMs) return false;
  const a = normalizeChatToken(previous.text.replace(/\s+/g, ' '));
  const b = normalizeChatToken(nextText.replace(/\s+/g, ' '));
  return a.length > 0 && a === b;
}

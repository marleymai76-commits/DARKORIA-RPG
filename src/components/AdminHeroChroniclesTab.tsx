import { BookOpen, Lock } from 'lucide-react';
import {
  chaptersForHero,
  HERO_CHRONICLE_HEROES,
} from '../data/heroChronicles';

/**
 * Painel admin das Crônicas (somente leitura nesta fase).
 *
 * Só aparece dentro do Centro de Comando, que já é só do administrador.
 * As histórias ainda aguardam aprovação: nenhum capítulo tem texto, e
 * ativar um capítulo exige texto aprovado entrando pelo catálogo em
 * pacote revisado — nunca edição solta que publique cânone sem revisão.
 */
export function AdminHeroChroniclesTab() {
  return (
    <div className="rounded-xl border border-amber-500/35 bg-[#120b1f] p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2 text-amber-200">
        <BookOpen className="w-5 h-5 text-amber-400" />
        <h2 className="font-display text-sm font-bold">
          Crônicas dos Heróis — aprovação de capítulos
        </h2>
      </div>
      <p className="text-xs text-zinc-300">
        Kael, Morvan e Lunara têm 5 capítulos cada, com ponto Memória Antiga em
        região real do jogo. Todos estão aguardando sua aprovação: sem texto
        aprovado, o jogador vê só “Aguardando aprovação” e nada abre.
      </p>
      {HERO_CHRONICLE_HEROES.map(({ heroId, heroName }) => (
        <div key={heroId} className="space-y-1.5">
          <h3 className="text-xs font-bold text-amber-100">Crônicas de {heroName}</h3>
          {chaptersForHero(heroId).map((chapter) => (
            <div
              key={chapter.id}
              className="flex items-center justify-between gap-3 rounded-lg bg-black/35 border border-zinc-800 px-3 py-2"
            >
              <span className="text-xs text-zinc-200">
                {chapter.arcTitle} · {chapter.regionName}
              </span>
              <span className="shrink-0 text-[11px] font-bold text-amber-200 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                {chapter.status === 'aprovado' ? 'Aprovado' : 'Aguardando aprovação'}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

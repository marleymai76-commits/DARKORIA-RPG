// Autorização de administrador do DARKORIA (servidor).
//
// Fonte única da verdade: a variável de ambiente DARKORIA_ADMIN_EMAILS
// (lista separada por vírgulas, ex.: "admin@exemplo.com,outra@exemplo.com").
// Nenhum e-mail de administrador fica hardcoded no código.
//
// Comportamento seguro sem a variável: a lista é vazia e NINGUÉM é admin
// por e-mail (fail closed). As rotas que também aceitam o documento
// admins/{uid} do Firestore continuam aceitando esse caminho explícito,
// mas sem env e sem documento o acesso administrativo fica bloqueado —
// configure DARKORIA_ADMIN_EMAILS no host (Render) antes de usar o painel.

export function parseAdminEmails(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const email = part.trim().toLowerCase();
    // Aceita só formato mínimo de e-mail; lixo na env é ignorado.
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) seen.add(email);
  }
  return Array.from(seen);
}

export function getAdminEmails(
  env: NodeJS.ProcessEnv = process.env
): string[] {
  return parseAdminEmails(env.DARKORIA_ADMIN_EMAILS);
}

/**
 * True somente se o e-mail (já verificado pelo provedor de auth) estiver
 * na lista de DARKORIA_ADMIN_EMAILS. Sem variável configurada: sempre false.
 */
export function isAdminEmail(
  email: string | undefined | null,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getAdminEmails(env).includes(normalized);
}

export function hasAdminEmailsConfigured(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return getAdminEmails(env).length > 0;
}

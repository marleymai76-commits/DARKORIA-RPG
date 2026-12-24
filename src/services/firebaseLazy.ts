/**
 * Fachada lazy do Firebase (performance mobile).
 *
 * `services/firebase.ts` importa firebase/app + auth + firestore, que
 * somam a maior fatia do JS inicial. Importá-lo estaticamente em
 * App/splash/login/lobby obrigava o celular a baixar e parsear tudo
 * antes da primeira tela. Aqui o módulo só é buscado via import()
 * dinâmico (chunk separado, baixado em paralelo depois da splash
 * montar), e as funções abaixo têm a mesma assinatura das originais
 * — só viram async quando a original era síncrona de assinatura
 * (subscribe*), caso em que retornam Promise<unsubscribe>.
 *
 * O comportamento de login não muda: o App continua resolvendo o
 * redirect do Google e assinando onAuthStateChanged no primeiro
 * efeito, apenas um tick depois, com a splash já visível
 * (authReady continua segurando a tela até a resposta).
 */

type FirebaseModule = typeof import('./firebase');

let modulePromise: Promise<FirebaseModule> | null = null;
let loadedModule: FirebaseModule | null = null;

export function loadFirebase(): Promise<FirebaseModule> {
  if (!modulePromise) {
    modulePromise = import('./firebase').then((mod) => {
      loadedModule = mod;
      return mod;
    });
    // Se o chunk falhar (rede), permite tentar de novo na próxima chamada.
    modulePromise.catch(() => {
      modulePromise = null;
    });
  }
  return modulePromise;
}

/** Usuário atual sem forçar o download do chunk (null se ainda não carregou). */
export function currentAuthUser() {
  return loadedModule?.auth.currentUser ?? null;
}

export type CloudSyncStatus = import('./firebase').CloudSyncStatus;

async function call<K extends keyof FirebaseModule>(
  name: K,
  args: unknown[]
): Promise<Awaited<ReturnType<Extract<FirebaseModule[K], (...a: never[]) => unknown>>>> {
  const mod = await loadFirebase();
  const fn = mod[name] as (...a: unknown[]) => unknown;
  return (await fn(...args)) as Awaited<
    ReturnType<Extract<FirebaseModule[K], (...a: never[]) => unknown>>
  >;
}

export function subscribeAuthState(
  ...args: Parameters<FirebaseModule['subscribeAuthState']>
): Promise<ReturnType<FirebaseModule['subscribeAuthState']>> {
  return call('subscribeAuthState', args);
}

export function subscribeUserCloudProfile(
  ...args: Parameters<FirebaseModule['subscribeUserCloudProfile']>
): Promise<ReturnType<FirebaseModule['subscribeUserCloudProfile']>> {
  return call('subscribeUserCloudProfile', args);
}

export function subscribeSeasonalEventsFromFirestore(
  ...args: Parameters<FirebaseModule['subscribeSeasonalEventsFromFirestore']>
): Promise<ReturnType<FirebaseModule['subscribeSeasonalEventsFromFirestore']>> {
  return call('subscribeSeasonalEventsFromFirestore', args);
}

export function subscribeCloudSyncStatus(
  ...args: Parameters<FirebaseModule['subscribeCloudSyncStatus']>
): Promise<ReturnType<FirebaseModule['subscribeCloudSyncStatus']>> {
  return call('subscribeCloudSyncStatus', args);
}

export function resolveGoogleRedirectResult(
  ...args: Parameters<FirebaseModule['resolveGoogleRedirectResult']>
): ReturnType<FirebaseModule['resolveGoogleRedirectResult']> {
  return call('resolveGoogleRedirectResult', args);
}

export function loadCloudProfile(
  ...args: Parameters<FirebaseModule['loadCloudProfile']>
): ReturnType<FirebaseModule['loadCloudProfile']> {
  return call('loadCloudProfile', args);
}

export function fetchPublicGuilds(
  ...args: Parameters<FirebaseModule['fetchPublicGuilds']>
): ReturnType<FirebaseModule['fetchPublicGuilds']> {
  return call('fetchPublicGuilds', args);
}

export function syncCloudProfile(
  ...args: Parameters<FirebaseModule['syncCloudProfile']>
): ReturnType<FirebaseModule['syncCloudProfile']> {
  return call('syncCloudProfile', args);
}

export function signOutUser(
  ...args: Parameters<FirebaseModule['signOutUser']>
): ReturnType<FirebaseModule['signOutUser']> {
  return call('signOutUser', args);
}

export function checkIsAdminVerified(
  ...args: Parameters<FirebaseModule['checkIsAdminVerified']>
): ReturnType<FirebaseModule['checkIsAdminVerified']> {
  return call('checkIsAdminVerified', args);
}

export function isAdminUser(
  ...args: Parameters<FirebaseModule['isAdminUser']>
): Promise<ReturnType<FirebaseModule['isAdminUser']>> {
  return call('isAdminUser', args);
}

export function resendVerificationEmail(
  ...args: Parameters<FirebaseModule['resendVerificationEmail']>
): ReturnType<FirebaseModule['resendVerificationEmail']> {
  return call('resendVerificationEmail', args);
}

export function signInWithGoogle(
  ...args: Parameters<FirebaseModule['signInWithGoogle']>
): ReturnType<FirebaseModule['signInWithGoogle']> {
  return call('signInWithGoogle', args);
}

export function signInWithEmail(
  ...args: Parameters<FirebaseModule['signInWithEmail']>
): ReturnType<FirebaseModule['signInWithEmail']> {
  return call('signInWithEmail', args);
}

export function registerWithEmail(
  ...args: Parameters<FirebaseModule['registerWithEmail']>
): ReturnType<FirebaseModule['registerWithEmail']> {
  return call('registerWithEmail', args);
}

export function resetPasswordWithEmail(
  ...args: Parameters<FirebaseModule['resetPasswordWithEmail']>
): ReturnType<FirebaseModule['resetPasswordWithEmail']> {
  return call('resetPasswordWithEmail', args);
}

/**
 * Mensagem de erro amigável. Síncrona de propósito (usada em catch):
 * se o módulo já carregou, usa o mapeamento completo; se o erro foi
 * justamente o chunk não baixar, devolve uma mensagem genérica.
 */
export function getFirebaseAuthErrorMessage(err: unknown): string {
  if (loadedModule) return loadedModule.getFirebaseAuthErrorMessage(err);
  return 'Não foi possível conectar ao serviço de login. Verifique sua internet e tente de novo.';
}

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { checkIsAdminVerified } from '../services/firebaseLazy';

/**
 * Admin não é mais decidido por e-mail hardcoded no cliente: quem confirma
 * é o servidor (DARKORIA_ADMIN_EMAILS) ou o documento admins/{uid} no
 * Firestore. Este hook só reflete essa confirmação na interface; sem
 * servidor e sem documento, retorna false (fail closed).
 */
export function useIsAdminVerified(user: User | null): boolean {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) {
      setIsAdmin(false);
      return () => {
        active = false;
      };
    }
    void checkIsAdminVerified(user)
      .then((ok) => {
        if (active) setIsAdmin(ok);
      })
      .catch(() => {
        if (active) setIsAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  return isAdmin;
}

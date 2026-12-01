import { NextRequest } from 'next/server';
import { verifySessionToken } from '@/lib/serverAuth';
import { AuthUser } from '@/types';

/** Usuário logado a partir do cookie de sessão, ou null. Uso exclusivo em rotas de API. */
export function getSessionUser(req: NextRequest): AuthUser | null {
  const token = req.cookies.get('quest_session_token')?.value;
  if (!token) return null;
  try {
    return verifySessionToken(token);
  } catch {
    return null;
  }
}

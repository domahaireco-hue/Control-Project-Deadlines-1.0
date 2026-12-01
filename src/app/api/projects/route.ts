import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/requireSession';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { DbProjectRow, projectFromDb, projectToDb } from '@/services/projectService';
import { Project } from '@/types';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

/**
 * Acesso do navegador à tabela projects.
 * O navegador não fala mais direto com o Supabase: tudo passa por aqui, só com login válido,
 * e o servidor usa a chave service_role (que fica só na Vercel).
 */

function unauthorized() {
  return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
}

function dbError(message: string, status = 500) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return unauthorized();
  const admin = getSupabaseAdmin();
  if (!admin) return dbError('Banco de dados não configurado.');

  const { data, error } = await admin
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return dbError(error.message);

  return NextResponse.json({ projects: (data as DbProjectRow[]).map(projectFromDb) });
}

/** POST { projects: Project[] } → salva (upsert) */
export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return unauthorized();
  const admin = getSupabaseAdmin();
  if (!admin) return dbError('Banco de dados não configurado.');

  let projects: Project[] = [];
  try {
    const body = await req.json();
    if (Array.isArray(body?.projects)) projects = body.projects;
  } catch {
    return dbError('Corpo da requisição inválido.', 400);
  }
  if (projects.length === 0) return NextResponse.json({ success: true, count: 0 });
  if (projects.some((p) => !p || typeof p.id !== 'string' || !p.id)) {
    return dbError('Todo projeto precisa de id.', 400);
  }

  const rows = projects.map(projectToDb);
  const CHUNK_SIZE = 100;
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const { error } = await admin
      .from('projects')
      .upsert(rows.slice(i, i + CHUNK_SIZE), { onConflict: 'id' });
    if (error) return dbError(error.message);
  }
  return NextResponse.json({ success: true, count: rows.length });
}

/** DELETE ?id=<id> → exclui um projeto; DELETE ?all=1 → apaga todos (reimportação completa) */
export async function DELETE(req: NextRequest) {
  if (!getSessionUser(req)) return unauthorized();
  const admin = getSupabaseAdmin();
  if (!admin) return dbError('Banco de dados não configurado.');

  const id = req.nextUrl.searchParams.get('id');
  const all = req.nextUrl.searchParams.get('all') === '1';

  if (id) {
    const { error } = await admin.from('projects').delete().eq('id', id);
    if (error) return dbError(error.message);
    return NextResponse.json({ success: true });
  }
  if (all) {
    const { error } = await admin.from('projects').delete().neq('id', '___non_existent___');
    if (error) return dbError(error.message);
    return NextResponse.json({ success: true });
  }
  return dbError('Informe id ou all=1.', 400);
}

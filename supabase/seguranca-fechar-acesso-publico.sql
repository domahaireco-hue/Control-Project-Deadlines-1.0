-- ==============================================================================
-- SEGURANÇA • Fechar o acesso público (chave anon) às tabelas
-- Rodar no Supabase → SQL Editor SÓ DEPOIS que a versão nova do site estiver no ar
-- (a que usa /api/projects). O servidor usa a chave service_role, que não é afetada por RLS.
-- Para desfazer: rodar novamente as políticas da seção 5 de schema.sql.
-- ==============================================================================

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- Remove TODAS as políticas dessas duas tabelas (inclusive as "USING (true)" que liberavam tudo).
-- Sem política nenhuma, a chave pública não lê, não grava e não apaga nada.
DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('projects', 'notification_logs')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

-- Conferência: deve voltar vazio.
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('projects', 'notification_logs');

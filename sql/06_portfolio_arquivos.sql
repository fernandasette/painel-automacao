-- =====================================================================
-- 06_portfolio_arquivos.sql
-- Deixa o painel (só quem está logado) VER a lista de arquivos do balde
-- "portfolio". Precisa disso pra:
--   - mostrar o espaço usado em Portfólio > Meus vídeos
--   - apagar de verdade os arquivos dos vídeos excluídos
--   - "Limpar arquivos sem uso"
-- O público continua só abrindo os arquivos pelo link (como já era).
-- Pode rodar mais de uma vez.
-- =====================================================================
drop policy if exists "portfolio listar" on storage.objects;
create policy "portfolio listar" on storage.objects
  for select to authenticated using (bucket_id = 'portfolio');

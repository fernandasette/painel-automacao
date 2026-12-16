// =====================================================================
// ig-test-send: botão "Mandar teste" do editor.
// Envia a Mensagem 1 de uma automação SALVA pra conta de teste
// (o primeiro id de TEST_IG_ACCOUNTS), pela DM.
// Só funciona se a conta de teste mandou algo no direct nas últimas 24h.
// Só pra quem está logado no painel.
// =====================================================================
import { contasTeste, CORS, db, exigeAdmin, json, motivoPt } from "../_shared/ig.ts";
import { Automacao, enviarPasso, primeiroPasso } from "../_shared/motor.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ ok: false, erro: "não autorizado" }, 401);

  const destino = [...contasTeste()][0];
  if (!destino) return json({ ok: false, erro: "Configure o segredo TEST_IG_ACCOUNTS com o id da conta de teste." });

  const { automation_id } = await req.json().catch(() => ({}));
  const { data: auto } = await db.from("ig_automations").select("*").eq("id", automation_id).maybeSingle();
  if (!auto) return json({ ok: false, erro: "Salve a automação antes de mandar o teste." });

  const passo = primeiroPasso(auto as Automacao);
  if (!passo) return json({ ok: false, erro: "A automação ainda não tem mensagem." });

  const r = await enviarPasso({ id: destino }, auto as Automacao, passo, { userId: destino });
  return json(r.ok ? { ok: true } : { ok: false, erro: motivoPt(r.error) });
});

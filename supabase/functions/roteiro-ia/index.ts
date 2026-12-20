// =====================================================================
// roteiro-ia: o Claude dentro da página Roteiros.
//
// Exige o login do painel (exigeAdmin). POST { acao }:
//   status                                  -> { configurado }
//   briefing { arquivo?: {tipo, nome, base64}, texto? }
//                                           -> { resumo }  (o arquivo não fica guardado em lugar nenhum)
//   gerar    { roteiro, conversa, pedido, exemplos, marca }
//                                           -> { texto }   (roteiros vêm entre <roteiro> e </roteiro>)
//
// Segredo: ANTHROPIC_API_KEY (Supabase > Edge Functions > Secrets).
// =====================================================================
import Anthropic from "npm:@anthropic-ai/sdk";
import { CORS, env, exigeAdmin, json } from "../_shared/ig.ts";

const CHAVE = env("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
const cliente = CHAVE ? new Anthropic({ apiKey: CHAVE }) : null;

const TIPOS_IMAGEM = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const corta = (s: unknown, n: number) => String(s ?? "").slice(0, n);

const SISTEMA_BRIEFING = `Você recebe o briefing de uma marca para uma criadora de conteúdo (UGC/influenciadora).
Resuma em português, em tópicos curtos, só o que importa pra escrever o roteiro:
MARCA E PRODUTO, OBJETIVO, PÚBLICO, MENSAGENS-CHAVE, O QUE É OBRIGATÓRIO (falas, menções, hashtags, @, cupom, link), O QUE É PROIBIDO, FORMATO E DURAÇÃO, PRAZOS E ENTREGAS.
Pule as seções que o briefing não traz. Não invente nada. Sem introdução nem conclusão.`;

function sistemaRoteiro(marca: string, exemplos: string[]): string {
  const ex = exemplos.length
    ? `\n\nROTEIROS QUE ELA APROVOU (é assim que ela fala; copie o jeito, não o assunto):\n${exemplos.map((t, i) => `--- exemplo ${i + 1} ---\n${t}`).join("\n")}`
    : "";
  return `Você escreve roteiros de vídeo curto (Reels, TikTok, Stories) pra Fernanda Sette (@fehsette), criadora de conteúdo UGC em Belo Horizonte, e conversa com ela sobre as ideias.

COMO ESCREVER
- Português do Brasil, falado, do jeito dela: natural, próximo, sem cara de propaganda.
- Gancho forte nos 3 primeiros segundos. Roteiro completo num texto só (gancho, desenvolvimento e chamada final juntos, sem títulos de seção), com indicações curtas de cena entre colchetes quando ajudar, tipo [mostra o produto].
- Até uns 60 segundos de fala, a não ser que ela peça outra coisa.
- Se tiver briefing, cumpra tudo que é obrigatório e nada do que é proibido.

COMO RESPONDER
- Cada roteiro vai entre uma linha <roteiro> e uma linha </roteiro>, pra ela poder usar com um clique. Nada de markdown dentro do roteiro.
- Fora dos roteiros, fale pouco: uma frase curta, se precisar.
- Se ela descartou uma opção, não repita a ideia.
- Se ela mandar um roteiro dela pra reescrever, mantenha a ideia e ajuste pro tom dela.

SOBRE A MARCA DELA (use só o que for sobre quem ela é e como fala):
${marca || "(nada preenchido)"}${ex}`;
}

/** Junta os blocos de texto da resposta (ignora os de raciocínio). */
function textoDe(r: any): string {
  return (r.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n").trim();
}

async function perguntar(sistema: string, messages: any[], maxTokens: number) {
  const r: any = await (cliente as any).beta.messages.create({
    model: MODELO,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: sistema,
    messages,
  });
  if (r.stop_reason === "refusal") return { erro: "O Claude não quis responder esse pedido. Tente explicar de outro jeito." };
  const texto = textoDe(r);
  return texto ? { texto } : { erro: "Veio uma resposta vazia. Tente de novo." };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await exigeAdmin(req))) return json({ erro: "não autorizado" }, 401);

  let corpo: any = {};
  try { corpo = await req.json(); } catch (_) { /* sem corpo */ }
  const acao = String(corpo?.acao ?? "");

  if (acao === "status") return json({ configurado: !!cliente });
  if (!cliente) return json({ erro: "sem_chave" });

  try {
    if (acao === "briefing") {
      const conteudo: any[] = [];
      const a = corpo.arquivo;
      if (a?.base64) {
        if (String(a.base64).length > 14_000_000) return json({ erro: "Arquivo grande demais (máximo uns 10 MB)." });
        if (a.tipo === "application/pdf") conteudo.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 } });
        else if (TIPOS_IMAGEM.includes(a.tipo)) conteudo.push({ type: "image", source: { type: "base64", media_type: a.tipo, data: a.base64 } });
        else return json({ erro: "Esse tipo de arquivo não dá. Mande PDF, foto (PNG/JPG) ou cole o texto." });
      }
      const texto = corta(corpo.texto, 60_000).trim();
      if (texto) conteudo.push({ type: "text", text: `Briefing:\n${texto}` });
      if (!conteudo.length) return json({ erro: "Mande um arquivo ou cole o texto do briefing." });
      conteudo.push({ type: "text", text: "Resuma esse briefing." });
      const r = await perguntar(SISTEMA_BRIEFING, [{ role: "user", content: conteudo }], 3000);
      return json("erro" in r ? r : { resumo: r.texto });
    }

    if (acao === "gerar") {
      const rot = corpo.roteiro ?? {};
      const exemplos = (Array.isArray(corpo.exemplos) ? corpo.exemplos : []).slice(0, 8).map((t: unknown) => corta(t, 3000));
      const contexto = [
        `Título: ${corta(rot.titulo, 200) || "(sem nome)"}`,
        `Onde vai ser postado: ${corta(rot.rede, 40) || "Reels"}`,
        rot.briefing ? `Briefing da marca (resumo):\n${corta(rot.briefing, 8000)}` : "Sem briefing: é conteúdo dela.",
        rot.texto ? `O que está escrito no roteiro agora:\n${corta(rot.texto, 6000)}` : "O roteiro ainda está em branco.",
      ].join("\n\n");
      // conversa anterior: "eu" = ela, "ia" = Claude
      const historico = (Array.isArray(corpo.conversa) ? corpo.conversa : []).slice(-16)
        .map((m: any) => ({ role: m?.papel === "ia" ? "assistant" : "user", content: corta(m?.texto, 8000) }))
        .filter((m: any) => m.content.trim());
      const pedido = corta(corpo.pedido, 4000).trim() || "Me manda 2 opções de roteiro bem diferentes uma da outra.";
      const messages: any[] = [{ role: "user", content: `CONTEXTO DO ROTEIRO\n${contexto}` }, ...historico, { role: "user", content: pedido }];
      // a API pede alternância; junta mensagens seguidas do mesmo lado
      const juntas: any[] = [];
      for (const m of messages) {
        const ult = juntas[juntas.length - 1];
        if (ult && ult.role === m.role) ult.content += "\n\n" + m.content; else juntas.push({ ...m });
      }
      return json(await perguntar(sistemaRoteiro(corta(corpo.marca, 6000), exemplos), juntas, 8000));
    }

    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    const status = (e as any)?.status;
    if (status === 401) return json({ erro: "A chave do Claude (ANTHROPIC_API_KEY) não está valendo. Confira nos Secrets do Supabase." });
    if (status === 429) return json({ erro: "Muitos pedidos seguidos. Espera um minutinho e tenta de novo." });
    if (status === 400 && /credit|billing/i.test(String((e as any)?.message))) return json({ erro: "Acabaram os créditos da conta do Claude (console.anthropic.com)." });
    console.error("roteiro-ia", e);
    return json({ erro: "Não deu pra falar com o Claude agora. Tenta de novo." });
  }
});

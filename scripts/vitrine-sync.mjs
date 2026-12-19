// =====================================================================
// vitrine-sync.mjs: o "robô" da Vitrine de vídeos (roda no GitHub Actions).
//
// A cada rodada:
//   1. Lê a pasta do Drive (e subpastas) e guarda a lista de vídeos em
//      portfolio.id = "curadoria_drive". Ignora brutos, sem legenda e
//      cópias 16x9 / 1x1 (pelo nome). Vídeos novos aparecem na Vitrine.
//   2. Pros vídeos com 👍 (portfolio.id = "curadoria"): baixa do Drive,
//      faz cópia leve 720p (H.264, < 45 MB) + capa (JPG) e envia pro
//      Storage "portfolio" (videos/ e fotos/).
//   3. Acerta o portfólio (portfolio.id = "principal"): coloca os 👍 na
//      categoria do nicho, tira os que perderam o 👍. Vídeo que sumiu do
//      Drive mas já está no portfólio CONTINUA no portfólio.
//
// O Drive é acessado por uma conta de serviço SÓ LEITURA: os originais
// nunca são alterados nem apagados.
//
// Variáveis (segredos do GitHub):
//   GOOGLE_SA_JSON            JSON da conta de serviço do Google
//   DRIVE_FOLDER_ID           pasta "Portfólio" no Drive
//   SUPABASE_URL              https://xxxx.supabase.co
//   SUPABASE_SERVICE_KEY      chave secreta (service_role / sb_secret_...)
//
// O repositório é público: os logs só mostram contagens, nunca nomes.
// =====================================================================
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const { GOOGLE_SA_JSON, DRIVE_FOLDER_ID, SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
for (const [k, v] of Object.entries({ GOOGLE_SA_JSON, DRIVE_FOLDER_ID, SUPABASE_URL, SUPABASE_SERVICE_KEY })) {
  if (!v) { console.log(`A Vitrine ainda não foi configurada (falta o segredo ${k}). Nada a fazer.`); process.exit(0); }
}
const POR_RODADA = Number(process.env.POR_RODADA || 4); // vídeos preparados por rodada
const MAX_TENTATIVAS = 3;
const LIMITE_MB = 45;
const IGNORAR = /\b(bruto|brutos|raw|sem[\s_-]*legenda|s[\s_/-]*legenda|16\s*[x:]\s*9|1\s*[x:]\s*1|horizontal)\b/i;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vitrine-"));

// ------------------------------------------------------------------
// Google Drive (conta de serviço, só leitura)
// ------------------------------------------------------------------
async function tokenGoogle() {
  const sa = JSON.parse(GOOGLE_SA_JSON);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const agora = Math.floor(Date.now() / 1000);
  const corpo = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive.readonly", aud: "https://oauth2.googleapis.com/token", iat: agora, exp: agora + 3600 })}`;
  const assinatura = crypto.createSign("RSA-SHA256").update(corpo).sign(sa.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${assinatura}` }),
  });
  if (!r.ok) throw new Error("Google recusou a conta de serviço: " + r.status);
  return (await r.json()).access_token;
}

async function listar(token, pastaId) {
  const itens = [];
  let pagina = "";
  do {
    const q = encodeURIComponent(`'${pastaId}' in parents and trashed = false`);
    const u = `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,files(id,name,mimeType,size,createdTime)${pagina ? "&pageToken=" + pagina : ""}`;
    const r = await fetch(u, { headers: { Authorization: "Bearer " + token } });
    if (!r.ok) throw new Error("Não deu pra ler a pasta do Drive: " + r.status + " (a pasta foi compartilhada com a conta de serviço?)");
    const j = await r.json();
    itens.push(...j.files);
    pagina = j.nextPageToken || "";
  } while (pagina);
  return itens;
}

/** Todos os vídeos da pasta e subpastas, com o nome da pasta onde estão. */
async function videosDoDrive(token) {
  const saida = [];
  const fila = [{ id: DRIVE_FOLDER_ID, nome: "Portfólio (pasta principal)" }];
  const vistas = new Set();
  while (fila.length) {
    const p = fila.shift();
    if (vistas.has(p.id)) continue;
    vistas.add(p.id);
    for (const f of await listar(token, p.id)) {
      if (f.mimeType === "application/vnd.google-apps.folder") { fila.push({ id: f.id, nome: f.name.trim() }); continue; }
      if (!/^video\//.test(f.mimeType || "") && !/\.(mov|mp4|m4v|webm|mkv|avi)$/i.test(f.name)) continue;
      if (IGNORAR.test(f.name)) continue;
      saida.push({ id: f.id, nome: f.name, mb: Math.round((Number(f.size) || 0) / 1048576), pasta: p.nome, criado: f.createdTime });
    }
  }
  return saida.sort((a, b) => String(b.criado).localeCompare(String(a.criado)));
}

async function baixar(token, id, destino) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: "Bearer " + token } });
  if (!r.ok) throw new Error("download " + r.status);
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(destino));
}

// ------------------------------------------------------------------
// Vídeo: cópia leve 720p + capa
// ------------------------------------------------------------------
const ffmpeg = (args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
const duracao = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim()) || 0;
// 720p no lado menor (vertical 720x1280, horizontal 1280x720), sem aumentar vídeo menor
const ESCALA = "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'";

function prepararVideo(origem, saida) {
  ffmpeg(["-i", origem, "-vf", ESCALA, "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-maxrate", "3M", "-bufsize", "6M",
    "-profile:v", "high", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", saida]);
  if (fs.statSync(saida).size / 1048576 <= LIMITE_MB) return;
  // ficou grande (vídeo longo): refaz com taxa calculada pra caber
  const kbps = Math.max(600, Math.floor((LIMITE_MB * 8192) / Math.max(1, duracao(origem))) - 140);
  ffmpeg(["-i", origem, "-vf", ESCALA, "-c:v", "libx264", "-preset", "medium", "-b:v", kbps + "k", "-maxrate", kbps + "k", "-bufsize", kbps * 2 + "k",
    "-profile:v", "high", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", saida]);
  if (fs.statSync(saida).size / 1048576 > 49) throw new Error("ficou acima de 50 MB mesmo comprimido");
}

function prepararCapa(origem, saida) {
  const d = duracao(origem);
  ffmpeg(["-ss", String(Math.min(1, d / 3)), "-i", origem, "-frames:v", "1", "-vf", ESCALA, "-q:v", "3", saida]);
}

// ------------------------------------------------------------------
// Supabase (REST com a chave secreta)
// ------------------------------------------------------------------
const cab = (extra = {}) => {
  const h = { apikey: SUPABASE_SERVICE_KEY, ...extra };
  if (!SUPABASE_SERVICE_KEY.startsWith("sb_")) h.Authorization = "Bearer " + SUPABASE_SERVICE_KEY;
  return h;
};

async function linha(id) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/portfolio?id=eq.${id}&select=dados,updated_at`, { headers: cab() });
  if (!r.ok) throw new Error(`ler ${id}: ${r.status}`);
  return (await r.json())[0] || null;
}

async function gravarLinha(id, dados) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/portfolio`, {
    method: "POST",
    headers: cab({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify({ id, dados, publicado: false, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`gravar ${id}: ${r.status} ${await r.text()}`);
}

/** Atualiza o portfólio sem atropelar quem salvou no meio do caminho (tenta de novo). */
async function mexerNoPortfolio(fn) {
  for (let t = 0; t < 4; t++) {
    const atual = await linha("principal");
    if (!atual) { console.log("Portfólio ainda não foi salvo nenhuma vez: nada pra acertar."); return false; }
    const dados = structuredClone(atual.dados);
    if (!fn(dados)) return false; // nada mudou
    const r = await fetch(`${SUPABASE_URL}/rest/v1/portfolio?id=eq.principal&updated_at=eq.${encodeURIComponent(atual.updated_at)}`, {
      method: "PATCH",
      headers: cab({ "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ dados, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error("atualizar portfólio: " + r.status);
    if ((await r.json()).length) return true;
    await new Promise((ok) => setTimeout(ok, 1500)); // alguém salvou agora: lê de novo
  }
  throw new Error("o portfólio mudou várias vezes seguidas; tento na próxima rodada");
}

async function enviar(caminho, arquivo, tipo) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/portfolio/${caminho}`, {
    method: "POST",
    headers: cab({ "Content-Type": tipo, "cache-control": "max-age=31536000" }),
    body: fs.readFileSync(arquivo),
  });
  if (!r.ok) throw new Error(`enviar arquivo: ${r.status} ${await r.text()}`);
  return `${SUPABASE_URL}/storage/v1/object/public/portfolio/${caminho}`;
}

// ------------------------------------------------------------------
// Rodada
// ------------------------------------------------------------------
const token = await tokenGoogle();
const videos = await videosDoDrive(token);
const antes = (await linha("curadoria_drive"))?.dados || {};
const processados = antes.processados || {};
const erros = antes.erros || {};
const tentativas = antes.tentativas || {};
const votos = (await linha("curadoria"))?.dados?.votos || {};
const aprovado = (id) => votos[id] && votos[id].voto === "sim";
const salvarEstado = () => gravarLinha("curadoria_drive", { videos, processados, erros, tentativas, sincronizadoEm: Date.now() });
await salvarEstado();
console.log(`Drive: ${videos.length} vídeo(s) na vitrine. Aprovados: ${Object.keys(votos).filter(aprovado).length}.`);

// 2. prepara os aprovados que ainda não foram preparados
const noDrive = new Map(videos.map((v) => [v.id, v]));
const fila = [...noDrive.keys()].filter((id) => aprovado(id) && !processados[id] && (tentativas[id] || 0) < MAX_TENTATIVAS).slice(0, POR_RODADA);
let feitos = 0;
for (const id of fila) {
  const v = noDrive.get(id);
  const origem = path.join(tmp, "origem"), saida = path.join(tmp, "saida.mp4"), capa = path.join(tmp, "capa.jpg");
  try {
    await baixar(token, id, origem);
    prepararVideo(origem, saida);
    prepararCapa(origem, capa);
    const nome = crypto.randomUUID();
    processados[id] = {
      url: await enviar(`videos/${nome}.mp4`, saida, "video/mp4"),
      capa: await enviar(`fotos/${nome}.jpg`, capa, "image/jpeg"),
      nome: v.nome, pasta: v.pasta, em: Date.now(),
    };
    delete erros[id];
    feitos++;
  } catch (e) {
    tentativas[id] = (tentativas[id] || 0) + 1;
    erros[id] = String(e.message || e).slice(0, 200);
    console.log(`Um vídeo falhou (tentativa ${tentativas[id]} de ${MAX_TENTATIVAS}).`);
  } finally {
    for (const f of [origem, saida, capa]) fs.rmSync(f, { force: true });
  }
  await salvarEstado();
}
console.log(`Preparados nesta rodada: ${feitos}.`);

// 3. acerta o portfólio
const mudou = await mexerNoPortfolio((d) => {
  let mexeu = false;
  d.trabalhos = d.trabalhos || [];
  // tira os que perderam o 👍
  const antesN = d.trabalhos.length;
  d.trabalhos = d.trabalhos.filter((x) => !x.driveId || aprovado(x.driveId));
  if (d.trabalhos.length !== antesN) mexeu = true;
  // marca/nicho mudaram na vitrine: aplica (o que você mudar no editor fica, até mudar de novo na vitrine)
  for (const x of d.trabalhos) {
    if (!x.driveId) continue;
    const vt = votos[x.driveId];
    const agora = { marca: (vt.marca || "").trim(), nicho: (vt.nicho || "").trim() };
    if (!x._vitrine || x._vitrine.marca !== agora.marca || x._vitrine.nicho !== agora.nicho) {
      x.marca = agora.marca; x.categoria = agora.nicho; x._vitrine = agora; mexeu = true;
    }
  }
  // coloca os 👍 prontos que ainda não estão
  const ja = new Set(d.trabalhos.map((x) => x.driveId).filter(Boolean));
  for (const [id, p] of Object.entries(processados)) {
    if (!aprovado(id) || ja.has(id)) continue;
    const vt = votos[id];
    const marca = (vt.marca || "").trim(), nicho = (vt.nicho || "").trim();
    d.trabalhos.push({ url: p.url, capa: p.capa, tipo: "video", categoria: nicho, marca, titulo: "", titulo_en: "", resultado: "", resultadoRotulo: "", destaque: false, driveId: id, _vitrine: { marca, nicho } });
    mexeu = true;
  }
  return mexeu;
});
console.log(mudou ? "Portfólio atualizado." : "Portfólio já estava em dia.");
fs.rmSync(tmp, { recursive: true, force: true });

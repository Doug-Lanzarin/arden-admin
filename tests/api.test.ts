/**
 * Testes de integração: rodam contra um servidor Next já iniciado.
 *   TEST_TOKEN=<chave> BASE_URL=http://localhost:3000 npm test
 * O servidor deve ter sido iniciado com CLOUDINARY_API_BASE=http://127.0.0.1:4010
 * (o teste sobe um mock do Cloudinary nessa porta) e CLOUDINARY_* preenchidos com qualquer valor.
 * ATENÇÃO: cria dados com prefixo "T-" que não podem ser removidos (o histórico é imutável).
 * Rode apenas contra um banco de TESTE, e recrie-o antes de cada execução.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const TOKEN = process.env.TEST_TOKEN ?? "";
let cookie = "";

async function call(method: string, path: string, body?: unknown, opts: { auth?: boolean; form?: FormData; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.auth !== false && cookie) headers.cookie = cookie;
  let payload: BodyInit | undefined;
  if (opts.form) payload = opts.form;
  else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, headers: res.headers };
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
let mock: http.Server;
const destroyed: string[] = [];

before(async () => {
  assert.ok(TOKEN, "defina TEST_TOKEN");
  mock = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.url?.endsWith("/image/upload")) {
        res.end(JSON.stringify({ secure_url: `https://res.cloudinary.com/x/image/upload/${Date.now()}.png`, public_id: `pid-${Date.now()}` }));
      } else {
        const m = /name="public_id"\r\n\r\n([^\r]+)/.exec(body);
        if (m) destroyed.push(m[1]);
        res.end(JSON.stringify({ result: "ok" }));
      }
    });
  }).listen(4010);
});
// Mock do webhook do Discord (porta 4011): servidor iniciado com DISCORD_VAULT_WEBHOOK_URL=http://127.0.0.1:4011/api/webhooks/1/tok
type DiscordCall = { method: string; url: string; body: any; id?: string };
const discordCalls: DiscordCall[] = [];
let discordGoneIds = new Set<string>();
let discordThreadBroken = false; // simula tópico arquivado: posts com thread_id respondem 404
let discordNext = 1;
let discordMock: http.Server;
before(() => {
  discordMock = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body: any = null;
      try { body = JSON.parse(raw); } catch {}
      discordCalls.push({ method: req.method ?? "", url: req.url ?? "", body });
      res.setHeader("content-type", "application/json");
      const patch = /\/messages\/([^/?]+)$/.exec(req.url ?? "");
      if (req.method === "PATCH" && patch) {
        if (discordGoneIds.has(patch[1])) { res.statusCode = 404; return res.end("{}"); }
        return res.end("{}");
      }
      if (discordThreadBroken && (req.url ?? "").includes("thread_id=")) { res.statusCode = 404; return res.end('{"code":10003}'); }
      if ((req.url ?? "").includes("wait=true")) {
        const id = `msg-${discordNext++}`;
        discordCalls[discordCalls.length - 1].id = id;
        return res.end(JSON.stringify({ id }));
      }
      res.statusCode = 204;
      res.end();
    });
  }).listen(4011);
});
after(() => {
  mock.close();
  discordMock.close();
});
const waitFor = async (fn: () => boolean, ms = 6000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return true; await new Promise((r) => setTimeout(r, 100)); }
  return false;
};

describe("autenticação", () => {
  it("bloqueia API sem sessão", async () => {
    for (const p of ["/api/members", "/api/dashboard", "/api/vault/items", "/api/vault/transactions"]) {
      assert.equal((await call("GET", p, undefined, { auth: false })).status, 401, p);
    }
    assert.equal((await call("POST", "/api/members", { name: "x" }, { auth: false })).status, 401);
  });
  it("redireciona páginas para /login", async () => {
    const r = await call("GET", "/", undefined, { auth: false });
    assert.equal(r.status, 307);
    assert.match(r.headers.get("location") ?? "", /\/login$/);
  });
  it("rejeita chave inválida", async () => {
    assert.equal((await call("POST", "/api/auth/login", { token: "arden_errado" }, { auth: false })).status, 401);
    assert.equal((await call("POST", "/api/auth/login", {}, { auth: false })).status, 400);
  });
  it("aceita a chave correta e define cookie seguro", async () => {
    const r = await call("POST", "/api/auth/login", { token: TOKEN }, { auth: false });
    assert.equal(r.status, 200);
    const set = r.headers.get("set-cookie") ?? "";
    assert.match(set, /HttpOnly/i);
    assert.match(set, /SameSite=lax/i);
    assert.match(set, /Max-Age=\d+/i);
    cookie = set.split(";")[0];
  });
  it("rejeita mutação com Origin de outro site", async () => {
    const res = await fetch(BASE + "/api/members", {
      method: "POST",
      headers: { cookie, "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ name: "T-x", phone: "+5511999998888" }),
    });
    assert.equal(res.status, 403);
  });
  it("rejeita cookie adulterado", async () => {
    const r = await fetch(BASE + "/api/members", { headers: { cookie: cookie.slice(0, -3) + "abc" } });
    assert.equal(r.status, 401);
  });
});

describe("membros e personagens", () => {
  let memberId = "";
  let charId = "";
  it("valida campos", async () => {
    const r = await call("POST", "/api/members", { name: "", phone: "123" });
    assert.equal(r.status, 400);
    assert.ok(r.json.fields.name && r.json.fields.phone);
  });
  it("cria membro com telefone normalizado", async () => {
    const r = await call("POST", "/api/members", { name: "T-Aragorn", phone: "+55 (11) 99999-8888", notes: "" });
    assert.equal(r.status, 201);
    assert.equal(r.json.member.phone, "+5511999998888");
    assert.equal(r.json.member.notes, null);
    memberId = r.json.member.id;
  });
  it("cria personagens e rejeita subclasse inválida/duplicado", async () => {
    const a = await call("POST", `/api/members/${memberId}/characters`, { name: "T-Strider", subclass: "CACADOR" });
    assert.equal(a.status, 201);
    charId = a.json.character.id;
    assert.equal((await call("POST", `/api/members/${memberId}/characters`, { name: "T-Bad", subclass: "MAGO" })).status, 400);
    assert.equal((await call("POST", `/api/members/${memberId}/characters`, { name: "T-Strider", subclass: "BARBARO" })).status, 409);
    assert.equal((await call("POST", `/api/members/${memberId}/characters`, { name: "T-Boromir", subclass: "CAVALEIRO" })).status, 201);
  });
  it("pesquisa por membro e por personagem", async () => {
    assert.equal((await call("GET", "/api/members?q=aragorn")).json.members.length, 1);
    const r = await call("GET", "/api/members?q=strider");
    assert.equal(r.json.members[0].id, memberId);
    assert.equal(r.json.members[0].characters.length, 2);
    assert.equal((await call("GET", "/api/members?q=zzzz-nada")).json.members.length, 0);
  });
  it("edita membro e personagem", async () => {
    const m = await call("PATCH", `/api/members/${memberId}`, { name: "T-Aragorn II", phone: "+5511999998888", notes: "líder" });
    assert.equal(m.json.member.name, "T-Aragorn II");
    const c = await call("PATCH", `/api/characters/${charId}`, { name: "T-Strider", subclass: "ATIRADOR" });
    assert.equal(c.json.character.subclass, "ATIRADOR");
  });
  it("renomeia personagem, move para outro membro e edita o apelido da conta", async () => {
    const other = (await call("POST", "/api/members", { name: "T-Destino", phone: "+5511977776666" })).json.member;
    const mine = (await call("POST", `/api/members/${other.id}/characters`, { name: "T-Mover", subclass: "CACADOR" })).json.character;
    // renomear
    assert.equal((await call("PATCH", `/api/characters/${mine.id}`, { name: "T-Mover2", subclass: "CACADOR" })).json.character.name, "T-Mover2");
    // mover para outro membro: cai na Conta 1 dele
    const dest = (await call("POST", "/api/members", { name: "T-Destino2", phone: "+5511966665551" })).json.member;
    const moved = (await call("PATCH", `/api/characters/${mine.id}`, { name: "T-Mover2", subclass: "CACADOR", memberId: dest.id })).json.character;
    assert.equal(moved.memberId, dest.id);
    const d = (await call("GET", `/api/members/${dest.id}`)).json.member;
    assert.equal(d.characters.length, 1);
    assert.equal(moved.accountId, d.accounts[0].id);
    // conta de outro membro é recusada
    const otherAcc = (await call("GET", `/api/members/${other.id}`)).json.member.accounts[0].id;
    assert.equal((await call("PATCH", `/api/characters/${mine.id}`, { name: "T-Mover2", subclass: "CACADOR", accountId: otherAcc })).status, 400);
    // membro inexistente
    assert.equal((await call("PATCH", `/api/characters/${mine.id}`, { name: "T-Mover2", subclass: "CACADOR", memberId: "nao-existe" })).status, 404);
    // apelido da conta
    const acc = d.accounts[0].id;
    assert.equal((await call("PATCH", `/api/accounts/${acc}`, { label: "T-conta pvp" })).json.account.label, "T-conta pvp");
    assert.equal((await call("GET", `/api/members/${dest.id}`)).json.member.accounts[0].label, "T-conta pvp");
    assert.equal((await call("PATCH", `/api/accounts/${acc}`, { label: "" })).json.account.label, null);
    await call("DELETE", `/api/members/${other.id}`);
    await call("DELETE", `/api/characters/${mine.id}`);
    await call("DELETE", `/api/members/${dest.id}`);
  });
  it("membro sem histórico pode ser excluído (com personagens)", async () => {
    const m = await call("POST", "/api/members", { name: "T-Temp", phone: "+5511988887777" });
    await call("POST", `/api/members/${m.json.member.id}/characters`, { name: "T-TempChar", subclass: "WARLOCK" });
    assert.equal((await call("DELETE", `/api/members/${m.json.member.id}`)).status, 200);
    assert.equal((await call("GET", `/api/members/${m.json.member.id}`)).status, 404);
  });
});

describe("contas do membro", () => {
  let m: any;
  it("membro nasce com a Conta 1 e personagem sem conta informada vai para ela", async () => {
    m = (await call("POST", "/api/members", { name: "T-Multi", phone: "+5511977776666" })).json.member;
    assert.deepEqual(m.accounts.map((a: any) => a.number), [1]);
    const c = (await call("POST", `/api/members/${m.id}/characters`, { name: "T-Multi-A", subclass: "WARLOCK" })).json.character;
    assert.equal(c.accountId, m.accounts[0].id);
  });
  it("cria Conta 2 e 3, e reaproveita o menor número livre", async () => {
    const a2 = (await call("POST", `/api/members/${m.id}/accounts`)).json.account;
    const a3 = (await call("POST", `/api/members/${m.id}/accounts`)).json.account;
    assert.deepEqual([a2.number, a3.number], [2, 3]);
    assert.equal((await call("DELETE", `/api/accounts/${a2.id}`)).status, 200);
    const a2b = (await call("POST", `/api/members/${m.id}/accounts`)).json.account;
    assert.equal(a2b.number, 2);
    m.a2 = a2b.id; m.a3 = a3.id;
  });
  it("personagem na conta escolhida; conta de outro membro é recusada", async () => {
    const c = await call("POST", `/api/members/${m.id}/characters`, { name: "T-Multi-B", subclass: "ATIRADOR", accountId: m.a2 });
    assert.equal(c.status, 201);
    assert.equal(c.json.character.accountId, m.a2);
    const other = (await call("POST", "/api/members", { name: "T-Outro", phone: "+5511966665555" })).json.member;
    const bad = await call("POST", `/api/members/${other.id}/characters`, { name: "T-X", subclass: "BARBARO", accountId: m.a2 });
    assert.equal(bad.status, 400);
    // mover personagem entre contas
    const moved = await call("PATCH", `/api/characters/${c.json.character.id}`, { name: "T-Multi-B", subclass: "ATIRADOR", accountId: m.a3 });
    assert.equal(moved.json.character.accountId, m.a3);
    assert.equal((await call("PATCH", `/api/characters/${c.json.character.id}`, { name: "T-Multi-B", subclass: "ATIRADOR", accountId: other.accounts[0].id })).status, 400);
    m.charB = c.json.character.id;
  });
  it("não exclui conta com personagens nem a única conta do membro", async () => {
    assert.equal((await call("DELETE", `/api/accounts/${m.a3}`)).status, 409);
    const solo = (await call("POST", "/api/members", { name: "T-Solo", phone: "+5511955554444" })).json.member;
    assert.equal((await call("DELETE", `/api/accounts/${solo.accounts[0].id}`)).status, 409);
  });
  it("lista e dashboard refletem as contas; excluir membro remove as contas", async () => {
    const list = (await call("GET", "/api/members?q=T-Multi")).json.members[0];
    assert.deepEqual(list.accounts.map((a: any) => a.number), [1, 2, 3]);
    const d = (await call("GET", "/api/dashboard")).json;
    const all = (await call("GET", "/api/members")).json.members;
    assert.equal(d.accounts, all.reduce((n: number, x: any) => n + x.accounts.length, 0));
    const tmp = (await call("POST", "/api/members", { name: "T-Tmp2", phone: "+5511944443333" })).json.member;
    await call("POST", `/api/members/${tmp.id}/accounts`);
    assert.equal((await call("DELETE", `/api/members/${tmp.id}`)).status, 200);
  });
});

describe("listagem de personagens", () => {
  it("lista todos e filtra por classe, subclasse, membro, busca e itens emprestados", async () => {
    const mkMember = async (name: string, phone: string) => (await call("POST", "/api/members", { name, phone })).json.member;
    const a = await mkMember("T-LP-Ana", "+5511911110000");
    const b = await mkMember("T-LP-Beto", "+5511922220000");
    const ch = async (m: any, name: string, subclass: string) => (await call("POST", `/api/members/${m.id}/characters`, { name, subclass })).json.character;
    const k1 = await ch(a, "T-LP-Cav", "CAVALEIRO");
    await ch(a, "T-LP-Barb", "BARBARO");
    await ch(b, "T-LP-Cac", "CACADOR");
    await ch(b, "T-LP-Lock", "WARLOCK");
    const item = (await call("POST", "/api/vault/items", { name: "T-LP-Item", classGroup: "GUERREIRO", level: 10 })).json.item;
    await call("POST", `/api/vault/items/${item.id}/loan`, { characterId: k1.id });

    const names = async (qs: string) => (await call("GET", `/api/characters?q=T-LP-&${qs}`)).json.characters.map((c: any) => c.name).sort();
    assert.deepEqual(await names(""), ["T-LP-Barb", "T-LP-Cac", "T-LP-Cav", "T-LP-Lock"]);
    assert.deepEqual(await names("classGroup=GUERREIRO"), ["T-LP-Barb", "T-LP-Cav"]);
    assert.deepEqual(await names("classGroup=ARQUEIRO"), ["T-LP-Cac"]);
    assert.deepEqual(await names("subclass=WARLOCK"), ["T-LP-Lock"]);
    assert.deepEqual(await names("subclass=ATIRADOR"), []);
    assert.deepEqual(await names(`memberId=${b.id}`), ["T-LP-Cac", "T-LP-Lock"]);
    assert.deepEqual(await names("holding=yes"), ["T-LP-Cav"]);
    assert.deepEqual(await names("holding=no"), ["T-LP-Barb", "T-LP-Cac", "T-LP-Lock"]);
    assert.deepEqual(await names("classGroup=GUERREIRO&holding=no"), ["T-LP-Barb"]);
    // busca pelo nome do membro
    assert.deepEqual((await call("GET", "/api/characters?q=T-LP-Beto")).json.characters.map((c: any) => c.name).sort(), ["T-LP-Cac", "T-LP-Lock"]);
    const row = (await call("GET", "/api/characters?q=T-LP-Cav")).json.characters[0];
    assert.equal(row.member.name, "T-LP-Ana");
    assert.equal(row.account.number, 1);
    assert.deepEqual(row.heldItems.map((i: any) => i.name), ["T-LP-Item"]);
    assert.equal((await call("GET", "/api/characters", undefined, { auth: false })).status, 401);
  });
});

describe("baú: itens, empréstimo, devolução, histórico", () => {
  let memberId = "", charId = "", otherCharId = "", itemId = "";
  before(async () => {
    const m = (await call("GET", "/api/members?q=T-Aragorn")).json.members[0];
    memberId = m.id;
    charId = m.characters.find((c: any) => c.name === "T-Strider").id;
    otherCharId = m.characters.find((c: any) => c.name === "T-Boromir").id;
  });

  it("cria item e valida", async () => {
    assert.equal((await call("POST", "/api/vault/items", { name: "T-sem-classe" })).status, 400);
    const r = await call("POST", "/api/vault/items", { name: "T-Espada Rúnica", category: "Armas", description: "", classGroup: "GUERREIRO", level: 10, subclass: "CAVALEIRO" });
    assert.equal(r.status, 201);
    assert.equal(r.json.item.status, "AVAILABLE");
    itemId = r.json.item.id;
  });
  it("nome é opcional: vazio gera nome automático pela classe/tipo", async () => {
    const a = (await call("POST", "/api/vault/items", { classGroup: "GUERREIRO", level: 10, subclass: "CAVALEIRO", category: "Arma" })).json.item;
    assert.equal(a.name, "Arma de Guerreiro (Cavaleiro) - Level 10");
    const b = (await call("POST", "/api/vault/items", { name: "   ", classGroup: "FEITICEIRO", level: 10 })).json.item;
    assert.equal(b.name, "Item de Feiticeiro - Level 10");
    // informar nome mantém; editar limpando o nome volta ao automático
    const c = (await call("POST", "/api/vault/items", { name: "T-Nome Próprio", classGroup: "ARQUEIRO", level: 10 })).json.item;
    assert.equal(c.name, "T-Nome Próprio");
    const d = (await call("PATCH", `/api/vault/items/${c.id}`, { name: "", classGroup: "ARQUEIRO", level: 10, subclass: "CACADOR", category: "Armadura" })).json.item;
    assert.equal(d.name, "Armadura de Arqueiro (Caçador) - Level 10");
    assert.equal(d.nameIsAuto, true);
    assert.equal(c.nameIsAuto, false);
    // editar o level refaz o nome automático
    const e = (await call("PATCH", `/api/vault/items/${d.id}`, { name: "", classGroup: "ARQUEIRO", subclass: "CACADOR", category: "Armadura", level: 55 })).json.item;
    assert.equal(e.name, "Armadura de Arqueiro (Caçador) - Level 55");
    assert.equal(e.level, 55);
  });
  it("level é obrigatório e deve ser inteiro de 1 a 60", async () => {
    const base = { name: "T-Lv", classGroup: "GUERREIRO" };
    const missing = await call("POST", "/api/vault/items", base);
    assert.equal(missing.status, 400);
    assert.ok(missing.json.fields.level);
    for (const bad of [0, -3, 61, 999, 12.5, "abc", ""]) {
      assert.equal((await call("POST", "/api/vault/items", { ...base, level: bad })).status, 400, `level ${bad}`);
    }
    const ok = await call("POST", "/api/vault/items", { ...base, level: "42" });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.item.level, 42);
    assert.equal((await call("POST", "/api/vault/items", { ...base, level: 60 })).status, 201);
  });
  it("classe é obrigatória; subclasse precisa pertencer à classe", async () => {
    const a = await call("POST", "/api/vault/items", { name: "T-SemClasse" });
    assert.equal(a.status, 400);
    assert.ok(a.json.fields.classGroup);
    const b = await call("POST", "/api/vault/items", { name: "T-Errado", classGroup: "GUERREIRO", level: 10, subclass: "CACADOR" });
    assert.equal(b.status, 400);
    assert.ok(b.json.fields.subclass);
    assert.equal((await call("POST", "/api/vault/items", { name: "T-Ok", classGroup: "ARQUEIRO", level: 10, subclass: "" })).json.item.subclass, null);
  });
  it("filtro por faixa de level", async () => {
    const mk = async (name: string, level: number) =>
      (await call("POST", "/api/vault/items", { name, classGroup: "ARQUEIRO", level })).json.item.id as string;
    const l10 = await mk("T-LV-10", 10);
    const l30 = await mk("T-LV-30", 30);
    const l60 = await mk("T-LV-60", 60);
    const ids = async (qs: string) => new Set<string>((await call("GET", `/api/vault/items?q=T-LV-&${qs}`)).json.items.map((i: any) => i.id));
    assert.deepEqual(await ids("levelMin=30"), new Set([l30, l60]));
    assert.deepEqual(await ids("levelMax=30"), new Set([l10, l30]));
    assert.deepEqual(await ids("levelMin=10&levelMax=30"), new Set([l10, l30]));
    assert.deepEqual(await ids("levelMin=30&levelMax=30"), new Set([l30]));
    assert.deepEqual(await ids("levelMin=40&levelMax=50"), new Set());
    assert.equal((await ids("")).size, 3);
  });
  it("filtro por classe/subclasse: item sem subclasse vale para toda a classe", async () => {
    const mk = async (name: string, classGroup: string, subclass?: string) =>
      (await call("POST", "/api/vault/items", { name, classGroup, subclass, level: 10 })).json.item.id as string;
    const geral = await mk("T-F-Geral", "GUERREIRO");
    const barb = await mk("T-F-Barbaro", "GUERREIRO", "BARBARO");
    const cav = await mk("T-F-Cavaleiro", "GUERREIRO", "CAVALEIRO");
    const arq = await mk("T-F-Cacador", "ARQUEIRO", "CACADOR");
    const ids = async (qs: string) =>
      new Set<string>((await call("GET", `/api/vault/items?q=T-F-&${qs}`)).json.items.map((i: any) => i.id));
    assert.deepEqual(await ids("subclass=CAVALEIRO"), new Set([geral, cav]));
    assert.deepEqual(await ids("subclass=BARBARO"), new Set([geral, barb]));
    assert.deepEqual(await ids("subclass=CACADOR"), new Set([arq]));
    assert.deepEqual(await ids("subclass=ATIRADOR"), new Set());
    // só a classe: apenas itens gerais da classe (item de Cavaleiro não serve para Bárbaro)
    assert.deepEqual(await ids("classGroup=GUERREIRO"), new Set([geral]));
    assert.deepEqual(await ids("classGroup=ARQUEIRO"), new Set());
    assert.deepEqual(await ids("classGroup=FEITICEIRO"), new Set());
    // classe + subclasse andam juntas
    assert.deepEqual(await ids("classGroup=GUERREIRO&subclass=CAVALEIRO"), new Set([geral, cav]));
    assert.deepEqual(await ids("classGroup=GUERREIRO&subclass=BARBARO"), new Set([geral, barb]));
    assert.deepEqual(await ids("classGroup=ARQUEIRO&subclass=CACADOR"), new Set([arq]));
    assert.deepEqual(await ids("classGroup=GUERREIRO&subclass=CACADOR"), new Set(), "subclasse de outra classe não retorna nada");
    assert.equal((await ids("")).size, 4);
  });
  it("upload: valida tamanho, tipo e conteúdo", async () => {
    const mk = (bytes: Uint8Array, type: string, name = "a.png") => {
      const f = new FormData();
      f.set("file", new File([bytes as BlobPart], name, { type }));
      return f;
    };
    assert.equal((await call("POST", `/api/vault/items/${itemId}/image`, undefined, { form: mk(PNG, "text/plain") })).status, 415);
    assert.equal((await call("POST", `/api/vault/items/${itemId}/image`, undefined, { form: mk(new Uint8Array(32), "image/png") })).status, 415);
    assert.equal((await call("POST", `/api/vault/items/${itemId}/image`, undefined, { form: mk(new Uint8Array(5 * 1024 * 1024 + 1), "image/png") })).status, 413);
    assert.equal((await call("POST", `/api/vault/items/${itemId}/image`, undefined, { form: new FormData() })).status, 400);
  });
  it("upload válido, substituição e remoção", async () => {
    const f = () => { const x = new FormData(); x.set("file", new File([PNG as BlobPart], "a.png", { type: "image/png" })); return x; };
    const a = await call("POST", `/api/vault/items/${itemId}/image`, undefined, { form: f() });
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.match(a.json.item.imageUrl, /^https:\/\/res\.cloudinary\.com\//);
    await new Promise((r) => setTimeout(r, 5));
    const b = await call("POST", `/api/vault/items/${itemId}/image`, undefined, { form: f() });
    assert.notEqual(b.json.item.imageUrl, a.json.item.imageUrl);
    assert.equal(destroyed.length, 1, "imagem anterior removida do Cloudinary");
    const c = await call("DELETE", `/api/vault/items/${itemId}/image`);
    assert.equal(c.json.item.imageUrl, null);
    assert.equal(destroyed.length, 2);
  });
  it("empréstimo exige personagem válido", async () => {
    assert.equal((await call("POST", `/api/vault/items/${itemId}/loan`, {})).status, 400);
    assert.equal((await call("POST", `/api/vault/items/${itemId}/loan`, { characterId: "nao-existe" })).status, 404);
  });
  it("empresta; segundo empréstimo e concorrência são bloqueados", async () => {
    const a = await call("POST", `/api/vault/items/${itemId}/loan`, { characterId: charId, notes: "para a guerra" });
    assert.equal(a.status, 200);
    assert.equal(a.json.item.status, "LOANED");
    assert.equal(a.json.item.currentCharacter.name, "T-Strider");
    assert.equal(a.json.item.currentCharacter.member.name, "T-Aragorn II");
    assert.equal((await call("POST", `/api/vault/items/${itemId}/loan`, { characterId: otherCharId })).status, 409);

    // concorrência: 6 empréstimos simultâneos de um item novo => exatamente 1 sucesso
    const it2 = (await call("POST", "/api/vault/items", { name: "T-Escudo", classGroup: "GUERREIRO", level: 10 })).json.item.id;
    const rs = await Promise.all(Array.from({ length: 6 }, () => call("POST", `/api/vault/items/${it2}/loan`, { characterId: otherCharId })));
    assert.equal(rs.filter((r) => r.status === 200).length, 1);
    assert.equal(rs.filter((r) => r.status === 409).length, 5);
    const tx = (await call("GET", "/api/vault/transactions?q=T-Escudo")).json;
    assert.equal(tx.total, 1, "somente 1 registro no histórico");
    await call("POST", `/api/vault/items/${it2}/return`, {});
  });
  it("bloqueia exclusões com empréstimo ativo", async () => {
    assert.equal((await call("DELETE", `/api/members/${memberId}`)).status, 409);
    assert.equal((await call("DELETE", `/api/characters/${charId}`)).status, 409);
    assert.equal((await call("DELETE", `/api/vault/items/${itemId}`)).status, 409);
  });
  it("filtros do baú", async () => {
    const loaned = (await call("GET", "/api/vault/items?status=LOANED&q=T-")).json.items;
    assert.ok(loaned.some((i: any) => i.id === itemId));
    const avail = (await call("GET", "/api/vault/items?status=AVAILABLE&q=T-")).json.items;
    assert.ok(!avail.some((i: any) => i.id === itemId));
    assert.ok((await call("GET", "/api/vault/items?category=Armas&q=T-")).json.items.length >= 1);
    assert.ok((await call("GET", "/api/vault/categories")).json.categories.includes("Armas"));
  });
  it("devolve; devolver de novo falha; histórico preservado", async () => {
    const r = await call("POST", `/api/vault/items/${itemId}/return`, { notes: "ok" });
    assert.equal(r.status, 200);
    assert.equal(r.json.item.status, "AVAILABLE");
    assert.equal(r.json.item.currentCharacter, null);
    assert.equal((await call("POST", `/api/vault/items/${itemId}/return`, {})).status, 409);
    const h = (await call("GET", "/api/vault/transactions?q=T-Espada")).json;
    assert.deepEqual(h.transactions.map((t: any) => t.type), ["RETURN", "LOAN"]);
    assert.equal(h.transactions[1].notes, "para a guerra");
    assert.equal(h.transactions[0].member.name, "T-Aragorn II");
    assert.equal((await call("GET", "/api/vault/transactions?type=LOAN&q=T-Espada")).json.total, 1);
  });
  it("histórico impede excluir personagem e membro", async () => {
    assert.equal((await call("DELETE", `/api/characters/${charId}`)).status, 409);
    assert.equal((await call("DELETE", `/api/members/${memberId}`)).status, 409);
    // personagem sem histórico pode ser removido
    const c = (await call("POST", `/api/members/${memberId}/characters`, { name: "T-Descartavel", subclass: "BARBARO" })).json.character;
    assert.equal((await call("DELETE", `/api/characters/${c.id}`)).status, 200);
  });
  it("item sem histórico pode ser excluído", async () => {
    const i = (await call("POST", "/api/vault/items", { name: "T-Lixo", classGroup: "ARQUEIRO", level: 10 })).json.item;
    assert.equal((await call("DELETE", `/api/vault/items/${i.id}`)).status, 200);
  });
  it("item com histórico pode ser excluído (devolvido) e leva o histórico junto", async () => {
    const i = (await call("POST", "/api/vault/items", { name: "T-ComHistorico", classGroup: "ARQUEIRO", level: 11 })).json.item;
    assert.equal((await call("POST", `/api/vault/items/${i.id}/loan`, { characterId: charId })).status, 200);
    assert.equal((await call("DELETE", `/api/vault/items/${i.id}`)).status, 409); // emprestado: bloqueado
    assert.equal((await call("POST", `/api/vault/items/${i.id}/return`, {})).status, 200);
    assert.equal((await call("DELETE", `/api/vault/items/${i.id}`)).status, 200);
    assert.equal((await call("GET", "/api/vault/transactions?q=T-ComHistorico")).json.total, 0);
  });
  it("dashboard reflete os números", async () => {
    const d = (await call("GET", "/api/dashboard")).json;
    const items = (await call("GET", "/api/vault/items")).json.items;
    assert.equal(d.items, items.length);
    assert.equal(d.loaned, items.filter((i: any) => i.status === "LOANED").length);
    assert.equal(d.available + d.loaned, d.items);
    assert.ok(d.members >= 1 && d.characters >= 2 && d.recent.length > 0);
  });
});

describe("inscrições (formulário público + aprovação)", () => {
  let n = 0;
  const ip = () => ({ "x-forwarded-for": `10.1.0.${++n}` });
  const submit = (body: unknown, ipHeader = ip()) => call("POST", "/api/public/submissions", body, { auth: false, headers: ipHeader });
  const valid = (over: Record<string, unknown> = {}) => ({
    name: "T-Insc Maria",
    phone: "+55 21 98888-7777",
    accounts: [
      { characters: [{ name: "T-Insc-A", subclass: "BARBARO" }, { name: "T-Insc-B", subclass: "WARLOCK" }] },
      { characters: [{ name: "T-Insc-C", subclass: "CACADOR" }] },
    ],
    ...over,
  });
  const pending = async () => (await call("GET", "/api/submissions?status=PENDING")).json.submissions as any[];
  const find = async (name: string) => (await pending()).find((s) => s.name === name);

  it("form-config é público e a API de revisão exige login", async () => {
    const cfg = await call("GET", "/api/public/form-config", undefined, { auth: false });
    assert.equal(cfg.status, 200);
    assert.equal(cfg.json.codeRequired, false);
    for (const [m, p] of [["GET", "/api/submissions"], ["GET", "/api/submissions/pending-count"], ["POST", "/api/submissions/x/approve"], ["POST", "/api/submissions/x/reject"], ["PATCH", "/api/submissions/x"], ["DELETE", "/api/submissions/x"]] as const) {
      assert.equal((await call(m, p, m === "GET" ? undefined : {}, { auth: false })).status, 401, `${m} ${p}`);
    }
  });
  it("envio público NÃO cria membro: fica pendente", async () => {
    const before = (await call("GET", "/api/members")).json.members.length;
    const r = await submit(valid());
    assert.equal(r.status, 201);
    assert.equal((await call("GET", "/api/members")).json.members.length, before, "nenhum membro criado");
    const sub = await find("T-Insc Maria");
    assert.ok(sub);
    assert.equal(sub.phone, "+5521988887777");
    assert.equal(sub.accounts.length, 2);
    assert.ok((await call("GET", "/api/submissions/pending-count")).json.pending >= 1);
  });
  it("valida os dados enviados", async () => {
    assert.equal((await submit(valid({ name: "" }))).status, 400);
    assert.equal((await submit(valid({ phone: "123" }))).status, 400);
    assert.equal((await submit(valid({ accounts: [] }))).status, 400);
    assert.equal((await submit(valid({ accounts: [{ characters: [] }] }))).status, 400);
    assert.equal((await submit(valid({ accounts: [{ characters: [{ name: "X", subclass: "MAGO" }] }] }))).status, 400);
    const dup = await submit(valid({ accounts: [{ characters: [{ name: "Igual", subclass: "BARBARO" }] }, { characters: [{ name: "igual", subclass: "WARLOCK" }] }] }));
    assert.equal(dup.status, 400);
    assert.match(dup.json.error, /mais de uma vez/);
    assert.equal((await submit(valid({ accounts: Array.from({ length: 11 }, (_, i) => ({ characters: [{ name: `C${i}`, subclass: "BARBARO" }] })) }))).status, 400);
    const big = await call("POST", "/api/public/submissions", { ...valid(), name: "x".repeat(30000) }, { auth: false, headers: ip() });
    assert.ok([400, 413].includes(big.status));
  });
  it("campo-armadilha (honeypot) descarta o envio sem gravar", async () => {
    const before = (await pending()).length;
    const r = await submit(valid({ name: "T-Insc Robo", website: "http://spam" }));
    assert.equal(r.status, 201);
    assert.equal((await pending()).length, before);
  });
  it("limita envios por IP", async () => {
    const same = { "x-forwarded-for": "10.9.9.9" };
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await submit(valid({ name: `T-Insc Rate${i}` }), same)).status);
    assert.deepEqual(codes.slice(0, 5), [201, 201, 201, 201, 201]);
    assert.equal(codes[5], 429);
    assert.equal(codes[6], 429);
    // limpa o que o teste criou
    for (const s of (await pending()).filter((x) => x.name.startsWith("T-Insc Rate"))) await call("POST", `/api/submissions/${s.id}/reject`);
  });
  it("editar antes de aprovar: corrige nome, telefone, contas e personagens", async () => {
    const sub = await find("T-Insc Maria");
    const edited = await call("PATCH", `/api/submissions/${sub.id}`, {
      name: "T-Insc Maria Silva",
      phone: "+5521977776666",
      accounts: [
        { characters: [{ name: "T-Insc-A", subclass: "CAVALEIRO" }, { name: "T-Insc-B", subclass: "WARLOCK" }] },
        { characters: [{ name: "T-Insc-C", subclass: "CACADOR" }, { name: "T-Insc-D", subclass: "ATIRADOR" }] },
        { characters: [{ name: "T-Insc-E", subclass: "CONJURADOR" }] },
      ],
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.json.submission.name, "T-Insc Maria Silva");
    assert.equal(edited.json.submission.accounts.length, 3);
    assert.equal((await call("PATCH", `/api/submissions/${sub.id}`, { name: "", phone: "1", accounts: [] })).status, 400);
    assert.equal((await call("PATCH", "/api/submissions/nao-existe", { name: "A", phone: "+5511999990000", accounts: [{ characters: [{ name: "Z", subclass: "BARBARO" }] }] })).status, 404);
  });
  it("aprovar cria membro, contas e personagens com os dados EDITADOS", async () => {
    const sub = await find("T-Insc Maria Silva");
    const r = await call("POST", `/api/submissions/${sub.id}/approve`);
    assert.equal(r.status, 201);
    const m = (await call("GET", `/api/members/${r.json.member.id}`)).json.member;
    assert.equal(m.name, "T-Insc Maria Silva");
    assert.equal(m.phone, "+5521977776666");
    assert.deepEqual(m.accounts.map((a: any) => a.number), [1, 2, 3]);
    const byAcc = (num: number) => m.characters.filter((c: any) => c.accountId === m.accounts.find((a: any) => a.number === num).id).map((c: any) => `${c.name}:${c.subclass}`).sort();
    assert.deepEqual(byAcc(1), ["T-Insc-A:CAVALEIRO", "T-Insc-B:WARLOCK"]);
    assert.deepEqual(byAcc(2), ["T-Insc-C:CACADOR", "T-Insc-D:ATIRADOR"]);
    assert.deepEqual(byAcc(3), ["T-Insc-E:CONJURADOR"]);
    // não é mais editável nem aprovável
    assert.equal((await call("POST", `/api/submissions/${sub.id}/approve`)).status, 409);
    assert.equal((await call("PATCH", `/api/submissions/${sub.id}`, { name: "X", phone: "+5511999990000", accounts: [{ characters: [{ name: "Z", subclass: "BARBARO" }] }] })).status, 409);
    assert.equal((await call("POST", `/api/submissions/${sub.id}/reject`)).status, 409);
    const approved = (await call("GET", "/api/submissions?status=APPROVED")).json.submissions.find((s: any) => s.id === sub.id);
    assert.equal(approved.memberId, r.json.member.id);
  });
  it("aprovações simultâneas criam um único membro", async () => {
    await submit(valid({ name: "T-Insc Corrida", phone: "+5531955554444", accounts: [{ characters: [{ name: "T-Insc-Race", subclass: "BARBARO" }] }] }));
    const sub = await find("T-Insc Corrida");
    const rs = await Promise.all(Array.from({ length: 5 }, () => call("POST", `/api/submissions/${sub.id}/approve`)));
    assert.equal(rs.filter((r) => r.status === 201).length, 1);
    assert.equal(rs.filter((r) => r.status === 409).length, 4);
    assert.equal((await call("GET", "/api/members?q=T-Insc Corrida")).json.members.length, 1);
  });
  it("avisa telefone já cadastrado, recusa e exclui só as analisadas", async () => {
    await submit(valid({ name: "T-Insc Duplicada", phone: "+5521977776666", accounts: [{ characters: [{ name: "T-Insc-Dup", subclass: "BARBARO" }] }] }));
    const sub = await find("T-Insc Duplicada");
    assert.equal(sub.duplicateOf, "T-Insc Maria Silva");
    assert.equal((await call("DELETE", `/api/submissions/${sub.id}`)).status, 409, "pendente não pode ser excluída");
    assert.equal((await call("POST", `/api/submissions/${sub.id}/reject`)).status, 200);
    assert.equal((await call("POST", `/api/submissions/${sub.id}/approve`)).status, 409);
    assert.equal((await call("GET", "/api/members?q=T-Insc Duplicada")).json.members.length, 0, "recusada não vira membro");
    assert.equal((await call("DELETE", `/api/submissions/${sub.id}`)).status, 200);
  });
});

describe("link público de item", () => {
  it("exige login para gerar/desativar e expõe só dados do item", async () => {
    const item = (await call("POST", "/api/vault/items", { name: "T-Share-Item", classGroup: "ARQUEIRO", level: 33, description: "Arco raro" })).json.item;
    assert.equal(item.shareToken, null);
    assert.equal((await call("POST", `/api/vault/items/${item.id}/share`, {}, { auth: false })).status, 401);
    assert.equal((await call("DELETE", `/api/vault/items/${item.id}/share`, undefined, { auth: false })).status, 401);
    assert.equal((await call("POST", "/api/vault/items/nao-existe/share", {})).status, 404);

    const a = (await call("POST", `/api/vault/items/${item.id}/share`, {})).json.item;
    assert.ok(a.shareToken && a.shareToken.length >= 30);
    const b = (await call("POST", `/api/vault/items/${item.id}/share`, {})).json.item;
    assert.equal(b.shareToken, a.shareToken, "idempotente");

    // público: sem cookie
    const page = await fetch(`${BASE}/i/${a.shareToken}`, { redirect: "manual" });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /T-Share-Item/);
    assert.match(html, /Arco raro/);
    assert.doesNotMatch(html, /Emprestado|Histórico/);

    assert.equal((await call("DELETE", `/api/vault/items/${item.id}/share`)).status, 200);
    const gone = await (await fetch(`${BASE}/i/${a.shareToken}`, { redirect: "manual" })).text();
    assert.match(gone, /Link indisponível/);
    assert.doesNotMatch(gone, /T-Share-Item/);
    const bogus = await fetch(`${BASE}/i/token-que-nao-existe-123456`, { redirect: "manual" });
    assert.equal(bogus.status, 200);
    assert.match(await bogus.text(), /Link indisponível/);
  });
});

describe("pedidos de empréstimo públicos", () => {
  let n = 0;
  const hdr = () => ({ "x-forwarded-for": `10.2.0.${++n}` });
  const pub = (body: any, h = hdr()) => call("POST", "/api/public/loan-requests", { phone: "+5511955556666", ...body }, { auth: false, headers: h });
  const pendingReqs = async () => (await call("GET", "/api/loan-requests?status=PENDING")).json.requests as any[];
  let m: any, ch: any, item: any, item2: any;

  it("prepara dados e exige login nas rotas de revisão", async () => {
    m = (await call("POST", "/api/members", { name: "T-LR Membro", phone: "+5511944443333" })).json.member;
    ch = (await call("POST", `/api/members/${m.id}/characters`, { name: "T-LR-Heroi", subclass: "CAVALEIRO" })).json.character;
    item = (await call("POST", "/api/vault/items", { classGroup: "GUERREIRO", subclass: "CAVALEIRO", category: "Arma", level: 40 })).json.item;
    item2 = (await call("POST", "/api/vault/items", { classGroup: "ARQUEIRO", category: "Arma", level: 41 })).json.item;
    for (const [mt, p] of [["GET", "/api/loan-requests"], ["GET", "/api/loan-requests/pending-count"], ["POST", "/api/loan-requests/x/approve"], ["POST", "/api/loan-requests/x/reject"], ["DELETE", "/api/loan-requests/x"]] as const) {
      assert.equal((await call(mt, p, mt === "GET" ? undefined : {}, { auth: false })).status, 401, `${mt} ${p}`);
    }
  });
  it("lista pública mostra só itens disponíveis, sem dados de empréstimo", async () => {
    const r = await call("GET", "/api/public/items", undefined, { auth: false });
    assert.equal(r.status, 200);
    const ids = r.json.items.map((i: any) => i.id);
    assert.ok(ids.includes(item.id));
    assert.deepEqual(Object.keys(r.json.items[0]).sort(), ["category", "classGroup", "description", "id", "imageUrl", "level", "name", "subclass"]);
  });
  it("valida o pedido: personagem inexistente, item inexistente, campos vazios", async () => {
    assert.equal((await pub({ itemId: item.id, characterName: "Ninguem-Existe" })).status, 422);
    assert.equal((await pub({ itemId: "nao-existe", characterName: "T-LR-Heroi" })).status, 404);
    assert.equal((await pub({ itemId: item.id, characterName: "" })).status, 400);
    assert.equal((await pub({ characterName: "T-LR-Heroi" })).status, 400);
    assert.equal((await pub({ itemId: item.id, characterName: "T-LR-Heroi", phone: "" })).status, 400, "telefone obrigatório");
    assert.equal((await pub({ itemId: item.id, characterName: "T-LR-Heroi", phone: "12" })).status, 400);
  });
  it("pedido NÃO empresta: fica pendente e aceita nome sem diferenciar maiúsculas", async () => {
    const r = await pub({ itemId: item.id, characterName: "t-lr-heroi", notes: "preciso para a guerra" });
    assert.equal(r.status, 201);
    const again = await pub({ itemId: item.id, characterName: "T-LR-HEROI" });
    assert.equal(again.status, 409, "pedido duplicado");
    const got = (await call("GET", "/api/vault/items")).json.items.find((i: any) => i.id === item.id);
    assert.equal(got.status, "AVAILABLE");
    const req = (await pendingReqs()).find((x) => x.itemId === item.id);
    assert.ok(req);
    assert.equal(req.matches.length, 1);
    assert.equal(req.phone, "+5511955556666");
    assert.equal(req.matches[0].id, ch.id);
    assert.ok((await call("GET", "/api/loan-requests/pending-count")).json.pending >= 1);
    const dash = (await call("GET", "/api/dashboard")).json;
    assert.ok(dash.pendingLoanRequests >= 1);
    assert.equal(typeof dash.pendingSubmissions, "number");
  });
  it("honeypot descarta e limite por IP responde 429", async () => {
    const before = (await pendingReqs()).length;
    assert.equal((await pub({ itemId: item2.id, characterName: "T-LR-Heroi", website: "x" })).status, 201);
    assert.equal((await pendingReqs()).length, before);
    const same = { "x-forwarded-for": "10.8.8.8" };
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await pub({ itemId: "nao-existe", characterName: "x" }, same)).status);
    assert.equal(codes[9] === 404 && codes[10], 429);
  });
  it("aprovar empresta de verdade (com histórico) e é à prova de corrida", async () => {
    const req = (await pendingReqs()).find((x) => x.itemId === item.id);
    const rs = await Promise.all(Array.from({ length: 4 }, () => call("POST", `/api/loan-requests/${req.id}/approve`, {})));
    assert.equal(rs.filter((r) => r.status === 201).length, 1);
    assert.equal(rs.filter((r) => r.status === 409).length, 3);
    const got = (await call("GET", "/api/vault/items")).json.items.find((i: any) => i.id === item.id);
    assert.equal(got.status, "LOANED");
    assert.equal(got.currentCharacter.id, ch.id);
    const tx = (await call("GET", "/api/vault/transactions")).json.transactions.filter((t: any) => t.item.id === item.id && t.type === "LOAN");
    assert.equal(tx.length, 1);
    // item já emprestado: não aparece no catálogo e novos pedidos são recusados
    const pubItems = (await call("GET", "/api/public/items", undefined, { auth: false })).json.items;
    assert.ok(!pubItems.some((i: any) => i.id === item.id));
    assert.equal((await pub({ itemId: item.id, characterName: "T-LR-Heroi" })).status, 409);
  });
  it("recusar, nome duplicado exige escolha e excluir só analisados", async () => {
    const m2 = (await call("POST", "/api/members", { name: "T-LR Outro", phone: "+5511933332222" })).json.member;
    const ch2 = (await call("POST", `/api/members/${m2.id}/characters`, { name: "T-LR-Heroi", subclass: "BARBARO" })).json.character;
    assert.equal((await pub({ itemId: item2.id, characterName: "T-LR-Heroi" })).status, 201);
    const req = (await pendingReqs()).find((x) => x.itemId === item2.id);
    assert.equal(req.matches.length, 2);
    assert.equal((await call("POST", `/api/loan-requests/${req.id}/approve`, {})).status, 409, "ambíguo");
    assert.equal((await call("POST", `/api/loan-requests/${req.id}/approve`, { characterId: "outro" })).status, 409);
    assert.equal((await call("DELETE", `/api/loan-requests/${req.id}`)).status, 409, "pendente não exclui");
    assert.equal((await call("POST", `/api/loan-requests/${req.id}/approve`, { characterId: ch2.id })).status, 201);
    const got = (await call("GET", "/api/vault/items")).json.items.find((i: any) => i.id === item2.id);
    assert.equal(got.currentCharacter.id, ch2.id);
    assert.equal((await call("POST", `/api/loan-requests/${req.id}/reject`)).status, 409);
    assert.equal((await call("DELETE", `/api/loan-requests/${req.id}`)).status, 200);

    // devolve e recusa um novo pedido
    await call("POST", `/api/vault/items/${item2.id}/return`, {});
    assert.equal((await pub({ itemId: item2.id, characterName: "T-LR-Heroi" })).status, 201);
    const r2 = (await pendingReqs()).find((x) => x.itemId === item2.id);
    assert.equal((await call("POST", `/api/loan-requests/${r2.id}/reject`)).status, 200);
    assert.equal((await call("GET", "/api/vault/items")).json.items.find((i: any) => i.id === item2.id).status, "AVAILABLE");
  });
});

describe("Discord: vitrine e feed do baú", () => {
  let enabled = false;
  // vitrine = POST ?wait=true sem tópico; feed = qualquer outro POST (no tópico ou no canal)
  const isShowcasePost = (c: DiscordCall) => c.method === "POST" && c.url.includes("wait=true") && !c.url.includes("thread_id=");
  const feed = () => discordCalls.filter((c) => c.method === "POST" && !isShowcasePost(c) && c.body?.embeds === undefined);
  const showcasePosts = () => discordCalls.filter(isShowcasePost);
  const patches = () => discordCalls.filter((c) => c.method === "PATCH");
  const text = (c: DiscordCall) => String(c.body?.content ?? "");
  const descr = () => JSON.stringify(discordCalls.filter((c) => c.method === "PATCH" || isShowcasePost(c)).at(-1)?.body?.embeds ?? []);

  it("detecta se o servidor foi iniciado com o webhook de teste", async () => {
    enabled = (await call("GET", "/api/settings")).json.discordConfigured === true;
    if (!enabled) console.log("   (pulado: inicie o servidor com DISCORD_VAULT_WEBHOOK_URL=http://127.0.0.1:4011/api/webhooks/1/tok)");
  });
  it("criar → feed 🆕 e vitrine criada uma única vez; depois só edita", async (t) => {
    if (!enabled) return t.skip();
    const r = await call("POST", "/api/vault/items", { classGroup: "FEITICEIRO", subclass: "WARLOCK", category: "Arma", level: 58 });
    assert.equal(r.status, 201);
    assert.ok(await waitFor(() => showcasePosts().length >= 1 && feed().some((c) => text(c).startsWith("🆕") && text(c).includes("Lv 58"))));
    assert.match(text(feed().find((c) => text(c).startsWith("🆕") && text(c).includes("Lv 58"))!), /Arma.*Feiticeiro\/Warlock, Lv 58/);
    assert.deepEqual(feed().find((c) => text(c).includes("Lv 58"))!.body.allowed_mentions, { parse: [] });
    const before = showcasePosts().length;
    await call("POST", "/api/vault/items", { classGroup: "ARQUEIRO", category: "Armadura", level: 33 });
    assert.ok(await waitFor(() => patches().length >= 1));
    assert.equal(showcasePosts().length, before, "não cria nova mensagem: edita a existente");
    assert.ok(patches().at(-1)!.url.endsWith(`/messages/${showcasePosts()[0].id}`), "edita a mensagem criada na primeira vez");
  });
  it("emprestar, devolver e remover geram o feed certo e a vitrine reflete o estado", async (t) => {
    if (!enabled) return t.skip();
    const m = (await call("POST", "/api/members", { name: "T-DC Membro", phone: "+5511966665555" })).json.member;
    const ch = (await call("POST", `/api/members/${m.id}/characters`, { name: "T-DC-Heroi", subclass: "WARLOCK" })).json.character;
    const item = (await call("POST", "/api/vault/items", { classGroup: "FEITICEIRO", subclass: "WARLOCK", category: "Arma", level: 59, description: "Cajado de teste de Madeira\nsegredo-de-descricao" })).json.item;
    await waitFor(() => feed().some((c) => /Lv 59/.test(text(c))));
    const n0 = feed().length;

    await call("POST", `/api/vault/items/${item.id}/loan`, { characterId: ch.id, notes: "segredo-de-nota" });
    assert.ok(await waitFor(() => feed().slice(n0).some((c) => text(c).startsWith("📤") && text(c).includes("→ **T-DC-Heroi**"))));
    assert.ok(await waitFor(() => descr().includes("🔴") && descr().includes("com T-DC-Heroi desde")));

    await call("POST", `/api/vault/items/${item.id}/return`, {});
    assert.ok(await waitFor(() => feed().some((c) => text(c).startsWith("📥") && /disponível de novo/.test(text(c)))));
    assert.ok(await waitFor(() => !descr().includes("T-DC-Heroi")));

    const nEdit = feed().length;
    await call("PATCH", `/api/vault/items/${item.id}`, { classGroup: "FEITICEIRO", subclass: "WARLOCK", category: "Arma", level: 57 });
    assert.ok(await waitFor(() => descr().includes("Lv 57")));
    assert.equal(feed().length, nEdit, "edição não posta no feed");

    // item sem histórico pode ser removido
    const tmp = (await call("POST", "/api/vault/items", { classGroup: "GUERREIRO", category: "Outro", level: 12 })).json.item;
    await waitFor(() => descr().includes("Lv 12"));
    assert.equal((await call("DELETE", `/api/vault/items/${tmp.id}`)).status, 200);
    assert.ok(await waitFor(() => feed().some((c) => text(c).startsWith("🗑️") && /Lv 12/.test(text(c)))));
    assert.ok(await waitFor(() => !descr().includes("Lv 12")));

    // privacidade: nunca telefone, notas, nome do membro nem as linhas extras da descrição (só a 1ª linha, o nome do item, vai)
    const everything = JSON.stringify(discordCalls);
    for (const secret of ["5511966665555", "segredo-de-nota", "segredo-de-descricao", "T-DC Membro"]) assert.ok(!everything.includes(secret), secret);
    assert.ok(everything.includes("Cajado de teste de Madeira"), "nome real do item aparece na vitrine");
  });
  it("aprovar pedido público também vai para o feed", async (t) => {
    if (!enabled) return t.skip();
    const m = (await call("POST", "/api/members", { name: "T-DC2", phone: "+5511922221111" })).json.member;
    await call("POST", `/api/members/${m.id}/characters`, { name: "T-DC2-Char", subclass: "BARBARO" });
    const it = (await call("POST", "/api/vault/items", { classGroup: "GUERREIRO", category: "Arma", level: 44 })).json.item;
    const sent = await call("POST", "/api/public/loan-requests", { itemId: it.id, characterName: "T-DC2-Char", phone: "+5511933334444" }, { auth: false, headers: { "x-forwarded-for": "10.77.0.1" } });
    assert.equal(sent.status, 201);
    const req = (await call("GET", "/api/loan-requests?status=PENDING")).json.requests.find((x: any) => x.itemId === it.id);
    assert.equal((await call("POST", `/api/loan-requests/${req.id}/approve`, {})).status, 201);
    assert.ok(await waitFor(() => feed().some((c) => text(c).startsWith("📤") && text(c).includes("T-DC2-Char"))));
    assert.ok(!JSON.stringify(discordCalls).includes("5511933334444"));
  });
  it("mensagem apagada no Discord (404) → cria outra e passa a editar a nova", async (t) => {
    if (!enabled) return t.skip();
    const last = patches().at(-1)!.url.split("/messages/")[1];
    discordGoneIds.add(last);
    const posts = showcasePosts().length;
    await call("POST", "/api/vault/items", { classGroup: "ARQUEIRO", category: "Arma", level: 21 });
    assert.ok(await waitFor(() => showcasePosts().length === posts + 1));
    const newId = `msg-${discordNext - 1}`;
    const p0 = patches().length;
    await call("POST", "/api/vault/items", { classGroup: "ARQUEIRO", category: "Arma", level: 22 });
    assert.ok(await waitFor(() => patches().length > p0 && patches().at(-1)!.url.endsWith(`/messages/${newId}`)));
  });
  it("feed vai para o tópico; vitrine fica no canal; tópico indisponível → cai no canal", async (t) => {
    if (!enabled) return t.skip();
    const threadCalls = () => discordCalls.filter((c) => c.method === "POST" && c.url.includes("thread_id="));
    if (threadCalls().length === 0) return t.skip(); // servidor sem DISCORD_VAULT_LOG_THREAD_ID
    assert.match(threadCalls()[0].url, /\?wait=true&thread_id=111222333$/);
    assert.ok(feed().every((c) => c.url.includes("thread_id=")), "todo evento do feed usa o tópico");
    assert.ok([...showcasePosts(), ...patches()].every((c) => !c.url.includes("thread_id=")), "vitrine nunca usa o tópico");

    discordThreadBroken = true;
    try {
      const n = discordCalls.length;
      await call("POST", "/api/vault/items", { classGroup: "GUERREIRO", category: "Arma", level: 31 });
      assert.ok(await waitFor(() => discordCalls.slice(n).some((c) => c.method === "POST" && !c.url.includes("thread_id=") && !c.url.includes("wait=true") && /Lv 31/.test(String(c.body?.content)))));
      assert.ok(discordCalls.slice(n).some((c) => c.url.includes("thread_id=")), "tentou o tópico primeiro");
    } finally {
      discordThreadBroken = false;
    }
  });
  it("Ressincronizar exige login; cron exige CRON_SECRET", async (t) => {
    assert.equal((await call("POST", "/api/discord/sync", {}, { auth: false })).status, 401);
    const noAuth = await call("GET", "/api/cron/discord-vault", undefined, { auth: false });
    assert.ok([401, 503].includes(noAuth.status));
    assert.equal((await call("GET", "/api/cron/discord-vault", undefined, { auth: false, headers: { authorization: "Bearer errado" } })).status === 200, false);
    if (!enabled) return t.skip();
    const before = patches().length;
    assert.equal((await call("POST", "/api/discord/sync", {})).status, 200);
    assert.ok(patches().length > before);
    if (process.env.TEST_CRON_SECRET) {
      const r = await call("GET", "/api/cron/discord-vault", undefined, { auth: false, headers: { authorization: `Bearer ${process.env.TEST_CRON_SECRET}` } });
      assert.equal(r.status, 200);
      assert.equal(r.json.showcase, true);
    }
  });
});

describe("logout", () => {
  it("encerra a sessão", async () => {
    const r = await call("POST", "/api/auth/logout");
    assert.equal(r.status, 200);
    assert.match(r.headers.get("set-cookie") ?? "", /arden_session=;/);
  });
});

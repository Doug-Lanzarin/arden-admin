/**
 * Detecta automaticamente o quadro de descrição de item (fundo azul-marinho/escuro) dentro de um print de tela
 * inteira do jogo. Puro e sem dependências: recebe os pixels RGBA e devolve retângulos candidatos.
 *
 * Como funciona: classifica o fundo por cor (dois perfis: quadro opaco azul-marinho e quadro translúcido escuro),
 * procura o MAIOR retângulo "denso" nessa cor (tolera o texto e o ícone no meio) cujas bordas sejam firmes
 * (logo fora dele a cor acaba) e, por fim, ajusta cada lado ao pixel usando a moldura fina do quadro.
 */
export type Rect = { x: number; y: number; w: number; h: number };
type Pixels = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };

const CELL = 4;
const MIN_W = 90, MIN_H = 80; // px
const MAX_H = 760; // px

type Profile = (r: number, g: number, b: number) => boolean;
const luma = (r: number, g: number, b: number) => (r * 299 + g * 587 + b * 114) / 1000;
/** Quadro opaco azul-marinho (ex.: item na janela de doação do baú): luma ~35–70. */
const NAVY: Profile = (r, g, b) => { const l = luma(r, g, b); return l >= 33 && l < 75 && b >= r + 8 && b >= g + 2; };
/** Quadro translúcido escuro (tooltip ao passar o mouse): luma < 33. */
const DARK: Profile = (r, g, b) => luma(r, g, b) < 33 && b >= r + 3 && b >= g - 1;

/** Versões "soft" (qualquer matiz na mesma faixa de brilho): contornos e sombras do texto contam como fundo. */
const NAVY_SOFT: Profile = (r, g, b) => { const l = luma(r, g, b); return l >= 33 && l < 75; };
const DARK_SOFT: Profile = (r, g, b) => luma(r, g, b) < 33;

/** Candidatos ordenados do melhor para o pior (o primeiro é o usado no recorte automático). */
export function detectPanels(img: Pixels, max = 4): Rect[] {
  if (img.width <= 700 && img.height <= 700) return []; // print pequeno: já é só o quadro
  // Os quadros achados pela moldura clara de 1 px (tooltip de passar o mouse, cabeçalho + corpo) são os mais confiáveis.
  const framed = detectFramed(img).map((rect) => ({ rect, score: 1e9 }));
  const all = [...framed, ...detectWith(img, NAVY, NAVY_SOFT), ...detectWith(img, DARK, DARK_SOFT)].sort((a, b) => b.score - a.score);
  const out: Rect[] = [];
  for (const o of all) if (!out.some((u) => overlap(u, o.rect) > 0.5)) out.push(o.rect);
  return out.slice(0, max);
}

type Cand = { rect: Rect; score: number };

function detectWith(img: Pixels, isPanel: Profile, isSoft: Profile): Cand[] {
  const { data, width, height } = img;
  const cw = Math.floor(width / CELL), ch = Math.floor(height / CELL);
  if (cw < 20 || ch < 20) return [];

  // Paredes: linhas finas e longas (moldura entre duas caixas do mesmo fundo). Letras têm traços curtos; molduras não.
  const wallH = new Uint8Array(width * height);
  const wallV = new Uint8Array(width * height);
  markWalls(img, wallH, wallV);

  // Grade de células: "quadro" quando ≥40% dos pixels têm a cor do fundo; "texto" quando há pixels claros.
  const panel = new Uint8Array(cw * ch);
  const text = new Uint8Array(cw * ch);
  const wh = new Uint8Array(cw * ch);
  const wv = new Uint8Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      let p = 0, t = 0, h = 0, v = 0, sf = 0;
      for (let y = 0; y < CELL; y++) {
        const row = ((cy * CELL + y) * width + cx * CELL) * 4;
        for (let x = 0; x < CELL; x++) {
          const i = row + x * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (isPanel(r, g, b)) p++;
          else if (isSoft(r, g, b)) sf++;
          else if (luma(r, g, b) > 100) t++;
          const px = (cy * CELL + y) * width + cx * CELL + x;
          h += wallH[px];
          v += wallV[px];
        }
      }
      wh[cy * cw + cx] = h >= 3 ? 1 : 0;
      wv[cy * cw + cx] = v >= 3 ? 1 : 0;
      // célula de quadro: bastante fundo, ou fundo + texto (linhas de título/atributos têm muito texto colorido)
      panel[cy * cw + cx] = p >= CELL * CELL * 0.4 || (p >= CELL * CELL * 0.15 && p + sf + t >= CELL * CELL * 0.7) ? 1 : 0;
      text[cy * cw + cx] = t >= 2 ? 1 : 0;
    }
  }

  // Somas acumuladas (imagem integral) do quadro e do texto.
  const W = cw + 1;
  const sumP = new Int32Array(W * (ch + 1));
  const sumT = new Int32Array(W * (ch + 1));
  const sumWh = new Int32Array(W * (ch + 1));
  const sumWv = new Int32Array(W * (ch + 1));
  for (let y = 0; y < ch; y++) {
    let rp = 0, rt = 0, rh = 0, rv = 0;
    for (let x = 0; x < cw; x++) {
      rp += panel[y * cw + x];
      rt += text[y * cw + x];
      rh += wh[y * cw + x];
      rv += wv[y * cw + x];
      sumP[(y + 1) * W + x + 1] = sumP[y * W + x + 1] + rp;
      sumT[(y + 1) * W + x + 1] = sumT[y * W + x + 1] + rt;
      sumWh[(y + 1) * W + x + 1] = sumWh[y * W + x + 1] + rh;
      sumWv[(y + 1) * W + x + 1] = sumWv[y * W + x + 1] + rv;
    }
  }
  const box = (s: Int32Array, x0: number, y0: number, x1: number, y1: number) => s[(y1 + 1) * W + x1 + 1] - s[y0 * W + x1 + 1] - s[(y1 + 1) * W + x0] + s[y0 * W + x0]; // inclusivo

  const minW = Math.ceil(MIN_W / CELL), minH = Math.ceil(MIN_H / CELL), maxH = Math.floor(MAX_H / CELL);
  const cands: Cand[] = [];
  const good = new Uint8Array(cw);

  for (let y0 = 0; y0 < ch - minH; y0++) {
    for (let y1 = y0 + minH - 1; y1 < Math.min(ch, y0 + maxH); y1++) {
      const h = y1 - y0 + 1;
      // colunas "boas": ≥55% de células de quadro ao longo da altura
      let any = false;
      for (let x = 0; x < cw; x++) {
        const g = box(sumP, x, y0, x, y1) >= h * 0.55 ? 1 : 0;
        good[x] = g;
        if (g) any = true;
      }
      if (!any) continue;
      let x = 0;
      while (x < cw) {
        if (!good[x]) { x++; continue; }
        // corrida de colunas boas, tolerando vãos de até 3 células (ícone, linhas coloridas)
        let xa = x, xb = x, gap = 0;
        for (let k = x + 1; k < cw; k++) {
          if (good[k]) { xb = k; gap = 0; } else if (++gap > 3) break;
        }
        x = xb + 1;
        const w = xb - xa + 1;
        if (w < minW) continue;
        const area = w * h;
        const dens = box(sumP, xa, y0, xb, y1) / area;
        if (dens < 0.72) continue;
        // Bordas firmes: logo fora do retângulo a cor precisa acabar (senão ele é só um pedaço de algo maior).
        const rowOut = (yy: number) => (yy < 0 || yy >= ch ? 0 : box(sumP, xa, yy, xb, yy) / w);
        const colOut = (xx: number) => (xx < 0 || xx >= cw ? 0 : box(sumP, xx, y0, xx, y1) / h);
        if (rowOut(y0 - 1) > 0.5 || rowOut(y1 + 1) > 0.5 || colOut(xa - 1) > 0.5 || colOut(xb + 1) > 0.5) continue;
        // E as bordas internas precisam ter quadro (a primeira/última linha e coluna não podem ser vazias).
        const rowIn = (yy: number) => box(sumP, xa, yy, xb, yy) / w;
        const colIn = (xx: number) => box(sumP, xx, y0, xx, y1) / h;
        if (Math.max(rowIn(y0), rowIn(y0 + 1)) < 0.55 || Math.max(rowIn(y1), rowIn(y1 - 1)) < 0.55 || Math.max(colIn(xa), colIn(xa + 1)) < 0.55 || Math.max(colIn(xb), colIn(xb - 1)) < 0.55) continue;
        // Sem paredes por dentro: uma moldura longa cortando o retângulo ao meio indica duas caixas coladas.
        let cut = false;
        for (let yy = y0 + 3; yy <= y1 - 3 && !cut; yy++) if (box(sumWh, xa, yy, xb, yy) / w >= 0.6) cut = true;
        for (let xx = xa + 3; xx <= xb - 3 && !cut; xx++) if (box(sumWv, xx, y0, xx, y1) / h >= 0.6) cut = true;
        if (cut) continue;
        // Um quadro de item sempre tem texto dentro.
        const txt = box(sumT, xa, y0, xb, y1) / area;
        if (txt < 0.06) continue;
        // Tooltips de item são mais altos que largos; faixas largas são cenário/barras da interface.
        if (h < w * 0.9 || w * CELL > 520) continue;
        const wPx = w * CELL, hPx = h * CELL;
        if (wPx > width * 0.85 && hPx > height * 0.85) continue; // a imagem inteira já é o quadro (ou cena toda escura)
        cands.push({ rect: { x: xa * CELL, y: y0 * CELL, w: wPx, h: hPx }, score: area * dens });
      }
    }
  }

  // Seleção gulosa: maiores primeiro, sem sobreposição relevante.
  cands.sort((a, b) => b.score - a.score);
  const picked: Cand[] = [];
  for (const c of cands) {
    if (picked.length >= 4) break;
    if (picked.some((p) => overlap(p.rect, c.rect) > 0.3)) continue;
    picked.push(c);
  }
  return picked.map((c) => ({ rect: snap(img, isPanel, c.rect), score: c.score }));
}

/** Fração da área do menor retângulo que está dentro do outro (detecta "um dentro do outro" e quase iguais). */
function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(a.w * a.h, b.w * b.h);
}

/**
 * Ajuste fino ao pixel: cada lado procura, perto da borda aproximada, a moldura do quadro (linha de 1–2 px que
 * contrasta com o interior). Sem moldura achada, mantém a borda da grade com uma folga pequena.
 */
function snap(img: Pixels, isPanel: Profile, r: Rect): Rect {
  const { data, width, height } = img;
  const L = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return -1;
    const i = (y * width + x) * 4;
    return luma(data[i], data[i + 1], data[i + 2]);
  };
  const P = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const i = (y * width + x) * 4;
    return isPanel(data[i], data[i + 1], data[i + 2]);
  };
  const R = 7; // procura ± R px em volta da borda da grade
  const x0 = r.x, x1 = r.x + r.w - 1, y0 = r.y, y1 = r.y + r.h - 1;
  const span = (a: number, b: number) => { const o: number[] = []; for (let v = a + 6; v <= b - 6; v += 2) o.push(v); return o; };
  const xs = span(x0, x1), ys = span(y0, y1);

  // Linha de moldura: pixel que difere do interior (dentro) E do exterior em pelo menos `d` de luma, na maior parte do trecho.
  const hFrame = (y: number, inward: 1 | -1) => {
    let n = 0;
    for (const x of xs) {
      const v = L(x, y), inside = L(x, y + inward * 2), outside = L(x, y - inward * 2);
      if (v >= 0 && inside >= 0 && Math.abs(v - inside) > 12 && (outside < 0 || Math.abs(v - outside) > 12 || !P(x, y - inward * 2))) n++;
    }
    return xs.length > 0 && n / xs.length >= 0.7;
  };
  const vFrame = (x: number, inward: 1 | -1) => {
    let n = 0;
    for (const y of ys) {
      const v = L(x, y), inside = L(x + inward * 2, y), outside = L(x - inward * 2, y);
      if (v >= 0 && inside >= 0 && Math.abs(v - inside) > 12 && (outside < 0 || Math.abs(v - outside) > 12 || !P(x - inward * 2, y))) n++;
    }
    return ys.length > 0 && n / ys.length >= 0.7;
  };
  const find = (center: number, test: (v: number) => boolean, outwardFirst: -1 | 1): number | null => {
    // prefere a moldura mais externa dentro da janela (o quadro inclui a moldura)
    for (let d = R; d >= -R; d--) { const v = center + outwardFirst * d; if (test(v)) return v; }
    return null;
  };
  const top = find(y0, (y) => hFrame(y, 1), -1);
  const bottom = find(y1, (y) => hFrame(y, -1), 1);
  const left = find(x0, (x) => vFrame(x, 1), -1);
  const right = find(x1, (x) => vFrame(x, -1), 1);
  const pad = 2;
  const nx0 = left ?? Math.max(0, x0 - pad), ny0 = top ?? Math.max(0, y0 - pad);
  const nx1 = right ?? Math.min(width - 1, x1 + pad), ny1 = bottom ?? Math.min(height - 1, y1 + pad);
  return { x: nx0, y: ny0, w: nx1 - nx0 + 1, h: ny1 - ny0 + 1 };
}

/** Marca pixels de linhas finas e longas (≥24 px): mais escuras ou mais claras que os dois lados. */
function markWalls(img: Pixels, wallH: Uint8Array, wallV: Uint8Array) {
  const { data, width, height } = img;
  const L = (x: number, y: number) => { const i = (y * width + x) * 4; return luma(data[i], data[i + 1], data[i + 2]); };
  const MIN_RUN = 24, D = 12;
  for (let y = 2; y < height - 2; y++) {
    let run = 0;
    for (let x = 0; x <= width; x++) {
      let line = false;
      if (x < width) {
        const v = L(x, y), a = L(x, y - 2), b = L(x, y + 2);
        line = (v - a) * (v - b) > 0 && Math.min(Math.abs(v - a), Math.abs(v - b)) > D;
      }
      if (line) run++;
      else { if (run >= MIN_RUN) for (let k = x - run; k < x; k++) wallH[y * width + k] = 1; run = 0; }
    }
  }
  for (let x = 2; x < width - 2; x++) {
    let run = 0;
    for (let y = 0; y <= height; y++) {
      let line = false;
      if (y < height) {
        const v = L(x, y), a = L(x - 2, y), b = L(x + 2, y);
        line = (v - a) * (v - b) > 0 && Math.min(Math.abs(v - a), Math.abs(v - b)) > D;
      }
      if (line) run++;
      else { if (run >= MIN_RUN) for (let k = y - run; k < y; k++) wallV[k * width + x] = 1; run = 0; }
    }
  }
}


/**
 * Tooltip escuro do jogo: cada caixa (cabeçalho com ícone/nome e corpo com atributos) tem moldura de 1 px clara
 * (brilho ~65–95) e interior escuro. Procura as linhas horizontais dessa moldura, agrupa as que têm o mesmo
 * x-início/x-fim em sequência (caixas coladas, vão ≤ 8 px) e devolve o retângulo que cobre todas.
 */
function detectFramed(img: Pixels): Rect[] {
  const { data, width, height } = img;
  const L = (x: number, y: number) => { const i = (y * width + x) * 4; return luma(data[i], data[i + 1], data[i + 2]); };
  type Edge = { y: number; x0: number; x1: number; kind: "top" | "bottom" };
  const edges: Edge[] = [];
  const isLine = (v: number) => v >= 62 && v <= 110; // moldura clara, sem confundir com texto branco
  for (let y = 4; y < height - 4; y++) {
    for (const kind of ["top", "bottom"] as const) {
      const dy = kind === "top" ? 2 : -2; // top: interior (escuro) fica abaixo; bottom: acima
      let start = -1, gap = 0, last = -1;
      for (let x = 0; x <= width; x++) {
        const ok = x < width && isLine(L(x, y)) && L(x, y + dy) < 45 && L(x, y + 3 * dy) < 45;
        if (ok) { if (start < 0) start = x; last = x; gap = 0; }
        else if (start >= 0 && ++gap > 3) {
          const len = last - start + 1;
          if (len >= 150 && len <= 340) edges.push({ y, x0: start, x1: last, kind });
          start = -1; gap = 0;
        }
      }
    }
  }
  const same = (a: Edge, b: Edge) => Math.abs(a.x1 - b.x1) <= 10 && Math.abs(a.x0 - b.x0) <= 60; // o ícone do cabeçalho interrompe a linha à esquerda
  const out: Rect[] = [];
  const used = new Set<Edge>();
  const tops = edges.filter((e) => e.kind === "top").sort((a, b) => a.y - b.y);
  for (const t of tops) {
    if (used.has(t)) continue;
    // Percorre a cadeia: topo → base da mesma caixa → (vão pequeno) → topo da próxima caixa → ...
    let cur = t, bottomY = -1, boxes = 0, minX0 = t.x0, maxX1 = t.x1;
    for (;;) {
      const b = edges.filter((e) => e.kind === "bottom" && e.y > cur.y + 20 && e.y - cur.y <= 760 && same(t, e)).sort((a, c) => a.y - c.y)[0];
      if (!b) break;
      bottomY = b.y; boxes++; minX0 = Math.min(minX0, b.x0, cur.x0); maxX1 = Math.max(maxX1, b.x1, cur.x1);
      used.add(cur);
      const next = tops.find((e) => e.y > b.y && e.y - b.y <= 8 && same(t, e));
      if (!next) break;
      cur = next;
    }
    if (bottomY < 0 || boxes < 2) continue; // tooltip = caixa do nome + caixa dos atributos
    const h = bottomY - t.y + 1;
    if (h < MIN_H || h < (maxX1 - minX0 + 1) * 0.9) continue;
    out.push({ x: minX0, y: t.y, w: maxX1 - minX0 + 1, h });
  }
  // Nenhum candidato se sobrepõe a outro: mantém o maior.
  const keep: Rect[] = [];
  for (const r of out.sort((a, b) => b.w * b.h - a.w * a.h)) if (!keep.some((k) => overlap(k, r) > 0.3)) keep.push(r);
  return keep.slice(0, 4);
}

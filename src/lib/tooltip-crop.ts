/**
 * Detecta automaticamente o quadro de descrição de item (fundo azul-marinho escuro) dentro de um print de tela
 * inteira do jogo. Puro e sem dependências: recebe os pixels RGBA e devolve o retângulo (ou null).
 */
export type Rect = { x: number; y: number; w: number; h: number };
type Pixels = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };

const CELL = 6;

/** Fundo do quadro: escuro e azulado (ex.: (32,40,56) no baú, (10,16,24) no tooltip translúcido). */
type Profile = (r: number, g: number, b: number) => boolean;
const luma = (r: number, g: number, b: number) => (r * 299 + g * 587 + b * 114) / 1000;
/** Quadro opaco azul-marinho (janela de doação do baú). */
const NAVY: Profile = (r, g, b) => luma(r, g, b) < 80 && b >= r + 6 && b >= g + 2;
/** Quadro translúcido quase preto (tooltip ao passar o mouse). */
const DARK: Profile = (r, g, b) => luma(r, g, b) < 34 && b >= r + 4 && b >= g;

/** Candidatos ordenados do melhor para o pior (o primeiro é o usado no recorte automático). */
export function detectPanels(img: Pixels, max = 4): Rect[] {
  const all = [...detectWith(img, NAVY), ...detectWith(img, DARK)].sort((a, b) => b.score - a.score);
  const uniq: Rect[] = [];
  for (const o of all) if (!uniq.some((u) => iou(u, o.rect) > 0.6)) uniq.push(o.rect);
  return uniq.slice(0, max);
}

function detectWith(img: Pixels, isPanel: Profile): { rect: Rect; score: number }[] {
  const { data, width, height } = img;
  const cw = Math.floor(width / CELL);
  const ch = Math.floor(height / CELL);
  if (cw < 8 || ch < 8) return [];

  // Célula "de quadro" quando ≥45% dos pixels têm a cor do fundo (o texto não derruba a célula).
  // Também conta pixels "de texto" (claros/coloridos) por célula, para exigir conteúdo dentro do quadro.
  const panel = new Uint8Array(cw * ch);
  const text = new Uint8Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      let p = 0, t = 0;
      for (let y = 0; y < CELL; y += 2) {
        for (let x = 0; x < CELL; x += 2) {
          const i = ((cy * CELL + y) * width + cx * CELL + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (isPanel(r, g, b)) p++;
          else if ((r * 299 + g * 587 + b * 114) / 1000 > 110) t++;
        }
      }
      const n = (CELL / 2) ** 2;
      panel[cy * cw + cx] = p / n >= 0.45 ? 1 : 0;
      text[cy * cw + cx] = t / n >= 0.1 ? 1 : 0;
    }
  }

  const out: { rect: Rect; score: number }[] = [];
  const accept = (cx0: number, cy0: number, bw: number, bh: number, area: number, txt: number) => {
    const fill = area / (bw * bh);
    const wPx = bw * CELL, hPx = bh * CELL;
    // Tamanho plausível, bem preenchido e com texto dentro (quadro de item sempre tem texto).
    if (wPx < 90 || hPx < 80 || fill < 0.6 || txt / area < 0.04) return;
    if (wPx > width * 0.9 && hPx > height * 0.9) return; // cena inteira escura, não um quadro
    out.push({ rect: refine(img, isPanel, { x: cx0 * CELL, y: cy0 * CELL, w: wPx, h: hPx }), score: area * fill });
  };

  // 1) Componentes conexos (4 vizinhos) das células de quadro.
  const seen = new Uint8Array(cw * ch);
  const stack: number[] = [];
  for (let s = 0; s < panel.length; s++) {
    if (!panel[s] || seen[s]) continue;
    let minX = cw, minY = ch, maxX = 0, maxY = 0, area = 0, txt = 0;
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const c = stack.pop()!;
      const cx = c % cw, cy = (c / cw) | 0;
      area++;
      txt += text[c];
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      for (const n of [cx > 0 ? c - 1 : -1, cx < cw - 1 ? c + 1 : -1, cy > 0 ? c - cw : -1, cy < ch - 1 ? c + cw : -1]) {
        if (n >= 0 && panel[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    accept(minX, minY, maxX - minX + 1, maxY - minY + 1, area, txt);
  }

  // 2) Quando um quadro se sobrepõe a outra janela escura (ex.: tooltip sobre o baú), os componentes se fundem:
  //    extrai os maiores retângulos densos, um a um.
  const work = Uint8Array.from(panel);
  for (let k = 0; k < 4; k++) {
    const best = largestRect(work, cw, ch);
    if (!best || best.w * best.h < 40) break;
    let area = 0, txt = 0;
    for (let y = best.y; y < best.y + best.h; y++) for (let x = best.x; x < best.x + best.w; x++) { area++; txt += text[y * cw + x]; work[y * cw + x] = 0; }
    accept(best.x, best.y, best.w, best.h, area, txt);
  }

  return out;
}

/** Ajusta as bordas ao pixel e inclui a moldura (alguns pixels além do fundo). */
function refine(img: Pixels, isPanel: Profile, r: Rect): Rect {
  const { data, width, height } = img;
  const ratioRow = (y: number, x0: number, x1: number) => {
    let n = 0;
    for (let x = x0; x < x1; x++) { const i = (y * width + x) * 4; if (isPanel(data[i], data[i + 1], data[i + 2])) n++; }
    return n / Math.max(1, x1 - x0);
  };
  const ratioCol = (x: number, y0: number, y1: number) => {
    let n = 0;
    for (let y = y0; y < y1; y++) { const i = (y * width + x) * 4; if (isPanel(data[i], data[i + 1], data[i + 2])) n++; }
    return n / Math.max(1, y1 - y0);
  };
  let x0 = r.x, y0 = r.y, x1 = Math.min(width, r.x + r.w), y1 = Math.min(height, r.y + r.h);
  const T = 0.5;
  while (y0 > 0 && ratioRow(y0 - 1, x0, x1) >= T) y0--;
  while (y0 < y1 - 1 && ratioRow(y0, x0, x1) < T) y0++;
  while (y1 < height && ratioRow(y1, x0, x1) >= T) y1++;
  while (y1 > y0 + 1 && ratioRow(y1 - 1, x0, x1) < T) y1--;
  while (x0 > 0 && ratioCol(x0 - 1, y0, y1) >= T) x0--;
  while (x0 < x1 - 1 && ratioCol(x0, y0, y1) < T) x0++;
  while (x1 < width && ratioCol(x1, y0, y1) >= T) x1++;
  while (x1 > x0 + 1 && ratioCol(x1 - 1, y0, y1) < T) x1--;
  // Cada lado usa a moldura quando ela é achada (limite exato); senão, a borda por cor + uma folga de 3 px.
  const f = snapFrame(img, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  const pad = 3;
  const nx0 = f.left ?? Math.max(0, x0 - pad), ny0 = f.top ?? Math.max(0, y0 - pad);
  const nx1 = f.right !== undefined ? f.right + 1 : Math.min(width, x1 + pad);
  const ny1 = f.bottom !== undefined ? f.bottom + 1 : Math.min(height, y1 + pad);
  return { x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 };
}

function iou(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}

/** Maior retângulo só de 1s (algoritmo do histograma), em células. */
function largestRect(grid: Uint8Array, w: number, h: number): Rect | null {
  const heights = new Int32Array(w);
  let best: Rect | null = null, bestArea = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) heights[x] = grid[y * w + x] ? heights[x] + 1 : 0;
    const st: number[] = [];
    for (let x = 0; x <= w; x++) {
      const cur = x === w ? 0 : heights[x];
      while (st.length && heights[st[st.length - 1]] >= cur) {
        const top = st.pop()!;
        const hh = heights[top];
        const left = st.length ? st[st.length - 1] + 1 : 0;
        const ww = x - left;
        if (hh * ww > bestArea) { bestArea = hh * ww; best = { x: left, y: y - hh + 1, w: ww, h: hh }; }
      }
      st.push(x);
    }
  }
  return best;
}

/**
 * O quadro do jogo tem uma moldura fina (1 px) mais clara que o fundo. Quando o quadro está colado em outra janela
 * escura (e a detecção por cor junta as duas), a moldura marca o limite real. Cada lado é independente.
 */
function snapFrame(img: Pixels, r: Rect): { top?: number; bottom?: number; left?: number; right?: number } {
  const { data, width, height } = img;
  const L = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    const i = (y * width + x) * 4;
    return luma(data[i], data[i + 1], data[i + 2]);
  };
  const bright = (v: number, a: number, b: number) => v >= 40 && v <= 180 && v - a > 20 && v - b > 20;
  const hLine = (y: number) => { // linha horizontal clara em quase toda a largura
    let n = 0, t = 0;
    for (let x = r.x + 4; x < r.x + r.w - 4; x += 2) { t++; if (bright(L(x, y), L(x, y - 2), L(x, y + 2))) n++; }
    return t > 0 && n / t >= 0.7;
  };
  const vLine = (x: number) => {
    let n = 0, t = 0;
    for (let y = r.y + 4; y < r.y + r.h - 4; y += 2) { t++; if (bright(L(x, y), L(x - 2, y), L(x + 2, y))) n++; }
    return t > 0 && n / t >= 0.7;
  };
  const out: { top?: number; bottom?: number; left?: number; right?: number } = {};
  for (let y = r.y; y < r.y + r.h * 0.5; y++) if (hLine(y)) { out.top = y; break; }
  for (let y = r.y + r.h - 1; y > r.y + r.h * 0.5; y--) if (hLine(y)) { out.bottom = y; break; }
  for (let x = r.x; x < r.x + r.w * 0.5; x++) if (vLine(x)) { out.left = x; break; }
  for (let x = r.x + r.w - 1; x > r.x + r.w * 0.5; x--) if (vLine(x)) { out.right = x; break; }
  return out;
}

// Lógica de estoque: unidades, custo médio, receitas e baixa por venda.
// Tudo aqui é função pura (sem React), para ser fácil de testar.

import { norm } from "./utils";

export const UNITS = ["un", "g", "kg", "ml", "L"];

const FAMILY = {
  un: { fam: "un", f: 1 },
  g: { fam: "massa", f: 1 },
  kg: { fam: "massa", f: 1000 },
  ml: { fam: "volume", f: 1 },
  L: { fam: "volume", f: 1000 },
};

const UNIT_ALIASES = {
  un: "un", und: "un", unid: "un", unidade: "un", unidades: "un",
  g: "g", gr: "g", grama: "g", gramas: "g",
  kg: "kg", kilo: "kg", kilos: "kg", quilo: "kg", quilos: "kg",
  ml: "ml",
  l: "L", lt: "L", litro: "L", litros: "L",
};

export const normalizeUnit = (u) => UNIT_ALIASES[String(u || "").trim().toLowerCase()] || "un";

export const unitsOfFamily = (unit) => {
  const fam = FAMILY[unit]?.fam;
  return fam ? UNITS.filter((u) => FAMILY[u].fam === fam) : UNITS;
};

export const canConvert = (a, b) => !!FAMILY[a] && !!FAMILY[b] && FAMILY[a].fam === FAMILY[b].fam;

// Converte quantidade entre unidades da mesma família (kg<->g, L<->ml). Retorna null se incompatível.
export const convertQty = (qty, from, to) =>
  canConvert(from, to) ? (Number(qty) * FAMILY[from].f) / FAMILY[to].f : null;

export const round4 = (n) => Math.round(n * 1e4) / 1e4;
export const round6 = (n) => Math.round(n * 1e6) / 1e6;

// ---------- Normalização (migra dados antigos sem quebrar) ----------

export function normalizeInsumo(i) {
  return {
    id: i.id,
    name: i.name,
    unit: normalizeUnit(i.unit),
    qty: Number(i.qty) || 0,
    minQty: Number(i.minQty) || 0,
    avgCost: Number(i.avgCost) || 0,
  };
}

export function normalizeProduto(p) {
  const recipe = (Array.isArray(p.recipe) ? p.recipe : []).map((l) => ({
    insumoId: l.insumoId,
    qty: Number(l.qty) || 0,
    unit: normalizeUnit(l.unit),
  }));
  const manualCost = p.manualCost !== undefined ? Number(p.manualCost) || 0 : Number(p.cost) || 0;
  // Produtos antigos (sem receita) continuam com o custo que já tinham, como "manual"
  const costMode = p.costMode === "auto" || p.costMode === "manual" ? p.costMode : "manual";
  return {
    ...p,
    price: Number(p.price) || 0,
    cost: Number(p.cost) || 0,
    recipe,
    costMode,
    manualCost,
  };
}

// ---------- Custo ----------

// Custo calculado da receita, com base no custo médio atual de cada insumo
export function recipeCost(p, insumos) {
  const byId = new Map(insumos.map((i) => [i.id, i]));
  let total = 0;
  for (const line of p.recipe || []) {
    const ins = byId.get(line.insumoId);
    if (!ins) continue;
    const q = convertQty(line.qty, line.unit, ins.unit);
    if (q === null) continue;
    total += q * ins.avgCost;
  }
  return total;
}

// Custo efetivamente usado nas vendas: calculado (padrão) ou manual (se ela escolheu)
export function productCost(p, insumos) {
  return p.costMode === "manual" ? p.manualCost : recipeCost(p, insumos);
}

// Aponta ingredientes sem custo ou cujo insumo foi removido
export function recipeIssues(p, insumos) {
  const byId = new Map(insumos.map((i) => [i.id, i]));
  const semCusto = [];
  const removidos = [];
  for (const line of p.recipe || []) {
    const ins = byId.get(line.insumoId);
    if (!ins) removidos.push(line.insumoId);
    else if (!(ins.avgCost > 0)) semCusto.push(ins.name);
  }
  return { semCusto, removidos };
}

export function lineCost(line, insumos) {
  const ins = insumos.find((i) => i.id === line.insumoId);
  if (!ins) return null;
  const q = convertQty(line.qty, line.unit, ins.unit);
  return q === null ? null : q * ins.avgCost;
}

export const recipeText = (p, insumos) => {
  const byId = new Map(insumos.map((i) => [i.id, i]));
  return (p.recipe || [])
    .map((l) => {
      const ins = byId.get(l.insumoId);
      const q = Number(l.qty).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
      return `${q} ${l.unit} ${ins ? ins.name : "(insumo removido)"}`;
    })
    .join(" · ");
};

// ---------- Estoque ----------

export const stockValue = (insumos) =>
  insumos.reduce((s, i) => s + Math.max(i.qty, 0) * i.avgCost, 0);

// Quantas unidades do produto ainda dá pra fazer com o estoque atual, e qual insumo limita
export function servingsPossible(p, insumos) {
  const byId = new Map(insumos.map((i) => [i.id, i]));
  let best = null;
  for (const line of p.recipe || []) {
    const ins = byId.get(line.insumoId);
    if (!ins) continue;
    const need = convertQty(line.qty, line.unit, ins.unit);
    if (need === null || !(need > 0)) continue;
    const n = Math.floor(Math.max(ins.qty, 0) / need + 1e-9);
    if (best === null || n < best.n) best = { n, limiting: ins.name };
  }
  return best;
}

// Para cada insumo: quantos de cada produto ainda rende (os mais limitados primeiro)
export function insumoYield(insumo, produtos) {
  const out = [];
  for (const p of produtos) {
    for (const line of p.recipe || []) {
      if (line.insumoId !== insumo.id) continue;
      const need = convertQty(line.qty, line.unit, insumo.unit);
      if (need === null || !(need > 0)) continue;
      out.push({ name: p.name, n: Math.floor(Math.max(insumo.qty, 0) / need + 1e-9) });
      break;
    }
  }
  return out.sort((a, b) => a.n - b.n).slice(0, 3);
}

// ---------- Baixa automática por venda ----------

// Total de cada insumo consumido por uma lista de itens vendidos (na unidade do insumo)
export function consumoDaVenda(items, produtos, insumos) {
  const byInsumo = new Map(insumos.map((i) => [i.id, i]));
  const prodById = new Map(produtos.map((p) => [p.id, p]));
  const acc = new Map();
  for (const it of items) {
    const p = prodById.get(it.productId);
    if (!p) continue;
    for (const line of p.recipe || []) {
      const ins = byInsumo.get(line.insumoId);
      if (!ins) continue;
      const q = convertQty(line.qty, line.unit, ins.unit);
      if (q === null || !(q > 0)) continue;
      acc.set(ins.id, (acc.get(ins.id) || 0) + q * it.qty);
    }
  }
  return [...acc].map(([insumoId, qty]) => ({ insumoId, qty: round6(qty) }));
}

// sign = -1 baixa o estoque (venda); +1 devolve (venda excluída)
export function applyConsumo(insumos, consumo, sign = -1) {
  if (!consumo || !consumo.length) return insumos;
  const delta = new Map(consumo.map((c) => [c.insumoId, c.qty]));
  return insumos.map((i) =>
    delta.has(i.id) ? { ...i, qty: round4(i.qty + sign * delta.get(i.id)) } : i
  );
}

// ---------- Compras e custo médio ----------

// buyQty já na unidade do insumo; total = quanto foi pago no total
export function applyCompra(insumo, buyQty, total) {
  const unitCost = total / buyQty;
  const base = Math.max(insumo.qty, 0); // estoque negativo não "puxa" o custo
  const avg = (base * insumo.avgCost + buyQty * unitCost) / (base + buyQty);
  return { ...insumo, qty: round4(insumo.qty + buyQty), avgCost: round6(avg) };
}

// Desfaz uma compra: tira a quantidade e refaz o custo médio (exato se não houve consumo no meio)
export function undoCompra(insumo, compra) {
  const q = convertQty(compra.qty, compra.unit, insumo.unit) ?? compra.qty;
  const newQty = insumo.qty - q;
  let avg = insumo.avgCost;
  if (newQty > 0 && insumo.qty > 0) {
    const value = insumo.qty * insumo.avgCost - compra.total;
    if (value > 0) avg = value / newQty;
  }
  return { ...insumo, qty: round4(newQty), avgCost: round6(avg) };
}

// ---------- Vínculo automático (revenda) ----------

// Para produtos sem receita, acha o insumo de mesmo nome (ignorando acento/maiúscula)
export function autoLinkMatches(produtos, insumos) {
  const byName = new Map(insumos.map((i) => [norm(i.name), i]));
  return produtos
    .filter((p) => !p.recipe.length && byName.has(norm(p.name)))
    .map((p) => ({ produtoId: p.id, insumo: byName.get(norm(p.name)) }));
}

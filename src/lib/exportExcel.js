// Geração de planilhas Excel (.xlsx). A biblioteca só é carregada quando alguém clica em "Baixar".

import { productCost, recipeCost, recipeText, stockValue } from "./estoque";
import { localDateStr } from "./utils";

const BRL = '"R$" #,##0.00';
const BRL4 = '"R$" #,##0.00##';
const NUM = "#,##0.###";
const PCT = "0.0%";
const DT = "dd/mm/yyyy";
const DTH = "dd/mm/yyyy hh:mm";

// "2026-11-18" -> Date local (meia-noite)
const isoToDate = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

// ---------- Montagem dos dados (testável, sem biblioteca) ----------

export function buildEstoqueSheets(insumos, compras, produtos) {
  const sorted = [...insumos].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const statusOf = (i) => (i.qty < 0 ? "Negativo" : i.qty <= i.minQty ? "Acabando" : "OK");

  const insumosRows = [
    ["Insumo", "Unidade", "Estoque", "Mínimo", "Custo médio (por unidade)", "Valor em estoque", "Status"],
    ...sorted.map((i) => [i.name, i.unit, i.qty, i.minQty, i.avgCost, Math.max(i.qty, 0) * i.avgCost, statusOf(i)]),
    [],
    ["TOTAL parado em estoque", "", "", "", "", stockValue(insumos), ""],
  ];

  const comprasRows = [
    ["Data", "Insumo", "Quantidade", "Unidade", "Total pago", "Custo por unidade", "Registrado por"],
    ...[...compras]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map((c) => [isoToDate(c.date), c.insumoName, c.qty, c.unit, c.total, c.unitCost, c.by || ""]),
  ];

  const produtosRows = [
    ["Produto", "Categoria", "Preço de venda", "CMV (custo usado)", "Origem do custo", "Custo calculado (receita)", "Lucro por unidade", "Margem", "CMV %", "Receita"],
    ...[...produtos]
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((p) => {
        const custo = productCost(p, insumos);
        const lucro = p.price - custo;
        return [
          p.name,
          p.category,
          p.price,
          custo,
          p.costMode === "manual" ? "Manual" : "Calculado",
          recipeCost(p, insumos),
          lucro,
          p.price > 0 ? lucro / p.price : 0,
          p.price > 0 ? custo / p.price : 0,
          recipeText(p, insumos) || "—",
        ];
      }),
  ];

  return [
    { name: "Insumos", rows: insumosRows, widths: [28, 9, 11, 9, 24, 18, 11], formats: { 2: NUM, 3: NUM, 4: BRL4, 5: BRL } },
    { name: "Compras", rows: comprasRows, widths: [12, 28, 12, 9, 13, 18, 16], formats: { 0: DT, 2: NUM, 4: BRL, 5: BRL4 } },
    { name: "Produtos", rows: produtosRows, widths: [28, 18, 15, 17, 16, 24, 16, 9, 9, 60], formats: { 2: BRL, 3: BRL, 5: BRL4, 6: BRL, 7: PCT, 8: PCT } },
  ];
}

export function buildVendasSheets(vendas, saidas = []) {
  const sorted = [...vendas].sort((a, b) => new Date(a.closedAt) - new Date(b.closedAt));

  const vendasRows = [
    ["Ticket", "Data e hora", "Funcionário", "Pagamento", "Itens", "Total", "Custo", "Lucro"],
    ...sorted.map((v) => [
      v.ticketNumber,
      new Date(v.closedAt),
      v.closedBy || "",
      v.paymentMethod || "",
      v.items.map((it) => `${it.qty}x ${it.name}`).join(", "),
      v.total,
      v.totalCost,
      v.profit,
    ]),
    [],
    ["TOTAL", "", "", "", "", sorted.reduce((s, v) => s + v.total, 0), sorted.reduce((s, v) => s + v.totalCost, 0), sorted.reduce((s, v) => s + v.profit, 0)],
  ];

  const itensRows = [
    ["Data e hora", "Ticket", "Produto", "Quantidade", "Preço unitário", "Custo unitário", "Total", "Lucro"],
    ...sorted.flatMap((v) =>
      v.items.map((it) => [
        new Date(v.closedAt),
        v.ticketNumber,
        it.name,
        it.qty,
        it.price,
        it.cost,
        it.price * it.qty,
        (it.price - it.cost) * it.qty,
      ])
    ),
  ];

  const totalVend = sorted.reduce((s, v) => s + v.total, 0);
  const cmv = sorted.reduce((s, v) => s + v.totalCost, 0);
  const lucroBruto = sorted.reduce((s, v) => s + v.profit, 0);
  const totalSaidas = saidas.reduce((s, x) => s + x.amount, 0);
  const pct = (n) => (totalVend > 0 ? n / totalVend : 0);
  const resumoRows = [
    ["Indicador", "Valor", "% das vendas"],
    ["Total vendido", totalVend, 1],
    ["CMV (custo das vendas)", cmv, pct(cmv)],
    ["Lucro bruto (vendas − CMV)", lucroBruto, pct(lucroBruto)],
    ["Saídas de valores", totalSaidas, pct(totalSaidas)],
    ["LUCRO REAL (lucro bruto − saídas)", lucroBruto - totalSaidas, pct(lucroBruto - totalSaidas)],
  ];

  const saidasRows = [
    ["Data", "Descrição", "Valor", "Registrado por"],
    ...[...saidas]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((x) => [isoToDate(x.date), x.desc, x.amount, x.by || ""]),
    [],
    ["TOTAL", "", totalSaidas, ""],
  ];

  return [
    { name: "Resumo", rows: resumoRows, widths: [38, 16, 14], formats: { 1: BRL, 2: PCT } },
    { name: "Vendas", rows: vendasRows, widths: [8, 17, 16, 12, 50, 12, 12, 12], formats: { 1: DTH, 5: BRL, 6: BRL, 7: BRL } },
    { name: "Itens vendidos", rows: itensRows, widths: [17, 8, 28, 11, 14, 14, 12, 12], formats: { 0: DTH, 4: BRL, 5: BRL4, 6: BRL, 7: BRL } },
    { name: "Saídas", rows: saidasRows, widths: [12, 36, 14, 16], formats: { 0: DT, 2: BRL } },
  ];
}

// ---------- Escrita do arquivo ----------

export async function downloadWorkbook(filename, sheets) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const sh of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sh.rows, { cellDates: true });
    ws["!cols"] = sh.widths.map((w) => ({ wch: w }));
    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let r = 1; r <= range.e.r; r++) {
      for (const [col, fmt] of Object.entries(sh.formats)) {
        const cell = ws[XLSX.utils.encode_cell({ r, c: Number(col) })];
        if (cell && (cell.t === "n" || cell.t === "d")) cell.z = fmt;
      }
    }
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 0, c: range.e.c } }) };
    XLSX.utils.book_append_sheet(wb, ws, sh.name);
  }
  XLSX.writeFile(wb, filename, { cellDates: true });
}

export const stampName = (prefix) => `${prefix}-${localDateStr()}.xlsx`;

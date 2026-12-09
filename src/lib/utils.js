// Funções utilitárias compartilhadas (datas locais, formatação e leitura de números)

export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const pad = (n) => String(n).padStart(2, "0");

// Data no fuso do aparelho (não UTC), para o "dia" virar à meia-noite local
export const localDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localMonthStr = (d = new Date()) => localDateStr(d).slice(0, 7);
export const todayStr = () => localDateStr();

export const fmtBRL = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Custo unitário pode ser fração de centavo (ex.: R$ 0,0128 por grama)
export const fmtUnitCost = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });

export const fmtQty = (n) => (Number(n) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export const fmtPct = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

// "18/11/2026" a partir de "2026-11-18"
export const fmtDateBR = (iso) => {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : "";
};

// Aceita "3,19", "3.19", "1.234,56", "R$ 5,80"
export function parseNum(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  let s = String(v ?? "").trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}
export const parseMoney = parseNum;

// Número -> texto para preencher campos (vírgula decimal)
export const numToStr = (n) => String(Math.round((Number(n) || 0) * 1e6) / 1e6).replace(".", ",");

// Compara nomes ignorando acento, maiúsculas e espaços extras
export const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

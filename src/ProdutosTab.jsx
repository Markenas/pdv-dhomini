import React, { useState } from "react";
import { Plus, Trash2, Pencil, X, Link2 } from "lucide-react";
import { Field, SelectField, inputStyle } from "./ui";
import {
  UNITS, unitsOfFamily, canConvert, convertQty, recipeCost, productCost, recipeIssues,
  lineCost, recipeText, servingsPossible, autoLinkMatches,
} from "./lib/estoque";
import { genId, fmtBRL, fmtUnitCost, fmtPct, parseNum, numToStr } from "./lib/utils";

const btn = "rounded-lg text-sm font-medium px-3 py-2.5";

const toDraft = (p) => ({
  name: p.name,
  category: p.category,
  price: numToStr(p.price),
  costMode: p.costMode,
  manualCost: numToStr(p.manualCost),
  recipe: p.recipe.map((l) => ({ insumoId: l.insumoId, qty: numToStr(l.qty), unit: l.unit })),
});

// Converte o rascunho (textos dos campos) de volta em produto, já com o custo efetivo
const fromDraft = (d, base, insumos) => {
  const recipe = d.recipe
    .filter((l) => l.insumoId && parseNum(l.qty) > 0)
    .map((l) => ({ insumoId: l.insumoId, qty: parseNum(l.qty), unit: l.unit }));
  const p = {
    ...base,
    name: d.name.trim() || base.name,
    category: d.category.trim() || "Outros",
    price: parseNum(d.price),
    recipe,
    costMode: d.costMode,
    manualCost: parseNum(d.manualCost),
  };
  p.cost = productCost(p, insumos);
  return p;
};

export default function ProdutosTab({ produtos, setProdutos, insumos }) {
  const [form, setForm] = useState({ name: "", category: "", price: "", cost: "" });
  const [editId, setEditId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  const matches = autoLinkMatches(produtos, insumos);

  const add = () => {
    if (!form.name.trim() || !form.price) return;
    const manualCost = parseNum(form.cost);
    const p = {
      id: genId(),
      name: form.name.trim(),
      category: form.category.trim() || "Outros",
      price: parseNum(form.price),
      cost: manualCost,
      manualCost,
      // Sem custo informado: já nasce pronto para calcular pela receita
      costMode: manualCost > 0 ? "manual" : "auto",
      recipe: [],
    };
    setProdutos([...produtos, p]);
    setForm({ name: "", category: "", price: "", cost: "" });
    setEditId(p.id);
    setDraft(toDraft(p));
  };

  const startEdit = (p) => { setEditId(p.id); setDraft(toDraft(p)); };
  const cancelEdit = () => { setEditId(null); setDraft(null); };
  const saveEdit = () => {
    setProdutos(produtos.map((p) => (p.id === editId ? fromDraft(draft, p, insumos) : p)));
    cancelEdit();
  };
  const remove = (id) => { setProdutos(produtos.filter((p) => p.id !== id)); setConfirmId(null); };

  const autoLink = () => {
    const byProd = new Map(matches.map((m) => [m.produtoId, m.insumo]));
    setProdutos(
      produtos.map((p) => {
        const ins = byProd.get(p.id);
        if (!ins) return p;
        const linked = { ...p, recipe: [{ insumoId: ins.id, qty: 1, unit: ins.unit }], costMode: "auto" };
        linked.cost = productCost(linked, insumos);
        return linked;
      })
    );
  };

  // Agrupa por categoria para ficar fácil de achar
  const sorted = [...produtos].sort(
    (a, b) => a.category.localeCompare(b.category, "pt-BR") || a.name.localeCompare(b.name, "pt-BR")
  );

  return (
    <div className="space-y-4">
      <div className="pdv-card rounded-lg p-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <Field label="Produto" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field label="Categoria" value={form.category} onChange={(v) => setForm({ ...form, category: v })} />
          <Field label="Preço" value={form.price} onChange={(v) => setForm({ ...form, price: v })} numeric />
          <Field label="Custo manual (opc.)" value={form.cost} onChange={(v) => setForm({ ...form, cost: v })} numeric />
          <button onClick={add} className={btn} style={{ background: "#C99A4A", color: "#231912" }}>Adicionar</button>
        </div>
        <p className="text-xs mt-2" style={{ color: "#8A7863" }}>
          Depois de adicionar, monte a receita para o custo ser calculado sozinho e o estoque baixar a cada venda.
        </p>
      </div>

      {matches.length > 0 && (
        <button
          onClick={autoLink}
          className={`${btn} flex items-center gap-2`}
          style={{ background: "#3A2A1F", color: "#F2E9DA", border: "1px solid #4A3B2A" }}
        >
          <Link2 size={16} />
          Ligar {matches.length} produto{matches.length > 1 ? "s" : ""} ao estoque pelo nome (revenda 1 para 1)
        </button>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {sorted.map((p) =>
          editId === p.id ? (
            <Editor
              key={p.id}
              base={p}
              draft={draft}
              setDraft={setDraft}
              insumos={insumos}
              onSave={saveEdit}
              onCancel={cancelEdit}
            />
          ) : (
            <ProdutoCard
              key={p.id}
              p={p}
              insumos={insumos}
              confirming={confirmId === p.id}
              onEdit={() => startEdit(p)}
              onAskRemove={() => setConfirmId(p.id)}
              onCancelRemove={() => setConfirmId(null)}
              onRemove={() => remove(p.id)}
            />
          )
        )}
        {produtos.length === 0 && (
          <p className="text-sm col-span-full" style={{ color: "#8A7863" }}>Nenhum produto cadastrado.</p>
        )}
      </div>
    </div>
  );
}

function ProdutoCard({ p, insumos, confirming, onEdit, onAskRemove, onCancelRemove, onRemove }) {
  const custo = productCost(p, insumos);
  const lucro = p.price - custo;
  const margem = p.price > 0 ? (lucro / p.price) * 100 : 0;
  const cmvPct = p.price > 0 ? (custo / p.price) * 100 : 0;
  const calc = recipeCost(p, insumos);
  const hasRecipe = p.recipe.length > 0;
  const servings = servingsPossible(p, insumos);
  const issues = recipeIssues(p, insumos);

  return (
    <div className="pdv-card rounded-lg p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-base font-medium" style={{ color: "#F2E9DA" }}>{p.name}</div>
          <div className="text-xs" style={{ color: "#C9B79C" }}>{p.category}</div>
        </div>
        <div className="pdv-mono text-lg" style={{ color: "#C99A4A" }}>{fmtBRL(p.price)}</div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs" style={{ color: "#C9B79C" }}>
        <div>
          CMV {p.costMode === "manual" ? "(manual)" : "(calculado)"}
          <div className="pdv-mono text-sm" style={{ color: "#F2E9DA" }}>{fmtBRL(custo)}</div>
        </div>
        <div>
          Lucro
          <div className="pdv-mono text-sm" style={{ color: lucro >= 0 ? "#7C8A5C" : "#C1553D" }}>{fmtBRL(lucro)}</div>
        </div>
        <div>
          Margem
          <div className="pdv-mono text-sm" style={{ color: "#F2E9DA" }}>{fmtPct(margem)}</div>
        </div>
        <div>
          CMV %
          <div className="pdv-mono text-sm" style={{ color: "#E0A36E" }}>{fmtPct(cmvPct)}</div>
        </div>
      </div>

      <div className="text-xs mt-3" style={{ color: "#8A7863" }}>
        {hasRecipe ? recipeText(p, insumos) : "Sem receita — o estoque não baixa nas vendas deste produto."}
      </div>
      {hasRecipe && p.costMode === "manual" && Math.abs(calc - custo) > 0.005 && (
        <div className="text-xs mt-1" style={{ color: "#E0A36E" }}>
          Custo calculado pela receita: {fmtBRL(calc)} (está usando o manual)
        </div>
      )}
      {hasRecipe && issues.semCusto.length > 0 && (
        <div className="text-xs mt-1" style={{ color: "#E0A36E" }}>
          Sem custo registrado: {issues.semCusto.join(", ")}. Registre uma compra para calcular.
        </div>
      )}
      {issues.removidos.length > 0 && (
        <div className="text-xs mt-1" style={{ color: "#C1553D" }}>Receita usa insumo que foi removido do estoque.</div>
      )}
      {servings && (
        <div className="text-xs mt-1" style={{ color: servings.n === 0 ? "#C1553D" : "#8A7863" }}>
          Estoque dá para ~{servings.n} (limita: {servings.limiting})
        </div>
      )}

      <div className="flex items-center gap-2 mt-3">
        <button onClick={onEdit} className={`${btn} flex-1 flex items-center justify-center gap-2`} style={{ background: "#3A2A1F", color: "#F2E9DA" }}>
          <Pencil size={14} /> Editar / receita
        </button>
        {confirming ? (
          <div className="flex gap-1">
            <button onClick={onRemove} className="text-xs px-3 py-2.5 rounded-lg" style={{ background: "#C1553D", color: "#F2E9DA" }}>Excluir</button>
            <button onClick={onCancelRemove} className="text-xs px-3 py-2.5 rounded-lg" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Não</button>
          </div>
        ) : (
          <button onClick={onAskRemove} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }} title="Excluir">
            <Trash2 size={16} color="#C1553D" />
          </button>
        )}
      </div>
    </div>
  );
}

function Editor({ base, draft, setDraft, insumos, onSave, onCancel }) {
  const preview = fromDraft(draft, base, insumos);
  const calc = recipeCost(preview, insumos);
  const custo = productCost(preview, insumos);
  const lucro = preview.price - custo;
  const margem = preview.price > 0 ? (lucro / preview.price) * 100 : 0;
  const sortedInsumos = [...insumos].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const setLine = (idx, patch) =>
    setDraft({ ...draft, recipe: draft.recipe.map((l, i) => (i === idx ? { ...l, ...patch } : l)) });

  const pickInsumo = (idx, insumoId) => {
    const ins = insumos.find((i) => i.id === insumoId);
    setLine(idx, { insumoId, unit: ins ? ins.unit : "un" });
  };

  const addLine = () => setDraft({ ...draft, recipe: [...draft.recipe, { insumoId: "", qty: "", unit: "un" }] });
  const removeLine = (idx) => setDraft({ ...draft, recipe: draft.recipe.filter((_, i) => i !== idx) });

  return (
    <div className="pdv-card rounded-lg p-4 space-y-4 lg:col-span-2" style={{ borderColor: "#C99A4A" }}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Produto" value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
        </div>
        <Field label="Categoria" value={draft.category} onChange={(v) => setDraft({ ...draft, category: v })} />
        <Field label="Preço de venda (R$)" value={draft.price} onChange={(v) => setDraft({ ...draft, price: v })} numeric />
      </div>

      <div>
        <div className="text-sm pdv-serif mb-2" style={{ color: "#F2E9DA" }}>
          Receita <span className="text-xs" style={{ color: "#8A7863" }}>(quanto de cada insumo vai em 1 unidade vendida)</span>
        </div>

        <div className="space-y-2">
          {draft.recipe.map((l, idx) => {
            const ins = insumos.find((i) => i.id === l.insumoId);
            const units = ins ? unitsOfFamily(ins.unit) : UNITS;
            const unit = ins && canConvert(l.unit, ins.unit) ? l.unit : ins ? ins.unit : l.unit;
            const lc = ins ? lineCost({ insumoId: l.insumoId, qty: parseNum(l.qty), unit }, insumos) : null;
            return (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-12 sm:col-span-5">
                  <SelectField label={idx === 0 ? "Insumo" : ""} value={l.insumoId} onChange={(v) => pickInsumo(idx, v)}>
                    <option value="">Escolha...</option>
                    {sortedInsumos.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </SelectField>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <Field label={idx === 0 ? "Quantidade" : ""} value={l.qty} onChange={(v) => setLine(idx, { qty: v })} numeric />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <SelectField label={idx === 0 ? "Unidade" : ""} value={unit} onChange={(v) => setLine(idx, { unit: v })}>
                    {units.map((u) => <option key={u} value={u}>{u}</option>)}
                  </SelectField>
                </div>
                <div className="col-span-3 sm:col-span-2 pdv-mono text-sm pb-2.5 text-right" style={{ color: "#C9B79C" }}>
                  {ins ? (ins.avgCost > 0 ? fmtUnitCost(lc ?? 0) : "sem custo") : ""}
                </div>
                <div className="col-span-1 pb-1.5 flex justify-end">
                  <button onClick={() => removeLine(idx)} className="p-2" title="Remover ingrediente">
                    <X size={20} color="#C1553D" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={addLine}
          disabled={insumos.length === 0}
          className={`${btn} mt-3 flex items-center gap-2 disabled:opacity-40`}
          style={{ background: "#3A2A1F", color: "#F2E9DA" }}
        >
          <Plus size={16} /> Ingrediente
        </button>
        {insumos.length === 0 && (
          <p className="text-xs mt-2" style={{ color: "#8A7863" }}>Cadastre os insumos na aba Estoque primeiro.</p>
        )}
      </div>

      <div className="rounded-lg p-3 space-y-2" style={{ background: "#231912", border: "1px solid #4A3B2A" }}>
        <div className="text-sm" style={{ color: "#F2E9DA" }}>
          Custo calculado pela receita: <b className="pdv-mono">{fmtBRL(calc)}</b>
        </div>
        <label className="flex items-center gap-2 text-sm" style={{ color: "#C9B79C" }}>
          <input type="radio" checked={draft.costMode === "auto"} onChange={() => setDraft({ ...draft, costMode: "auto" })} className="w-4 h-4" />
          Usar o custo calculado (recomendado)
        </label>
        <label className="flex items-center gap-2 text-sm flex-wrap" style={{ color: "#C9B79C" }}>
          <input type="radio" checked={draft.costMode === "manual"} onChange={() => setDraft({ ...draft, costMode: "manual" })} className="w-4 h-4" />
          Usar custo manual:
          <input
            inputMode="decimal"
            value={draft.manualCost}
            onChange={(e) => setDraft({ ...draft, costMode: "manual", manualCost: e.target.value })}
            className="w-28 px-2 py-2 rounded text-sm pdv-mono"
            style={inputStyle}
          />
        </label>
        {draft.costMode === "manual" && preview.recipe.length > 0 && Math.abs(calc - custo) > 0.005 && (
          <div className="text-xs" style={{ color: "#E0A36E" }}>
            O manual está {fmtBRL(Math.abs(custo - calc))} {custo > calc ? "acima" : "abaixo"} do calculado. O estoque continua baixando pela receita.
          </div>
        )}
        <div className="text-sm pt-1" style={{ color: "#F2E9DA" }}>
          CMV <b className="pdv-mono">{fmtBRL(custo)}</b> ({fmtPct(preview.price > 0 ? (custo / preview.price) * 100 : 0)}) · Lucro{" "}
          <b className="pdv-mono" style={{ color: lucro >= 0 ? "#7C8A5C" : "#C1553D" }}>{fmtBRL(lucro)}</b> · Margem{" "}
          <b className="pdv-mono">{fmtPct(margem)}</b>
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={onSave} className={btn} style={{ background: "#7C8A5C", color: "#1D2314" }}>Salvar</button>
        <button onClick={onCancel} className={btn} style={{ background: "#3A2A1F", color: "#C9B79C" }}>Cancelar</button>
      </div>
    </div>
  );
}

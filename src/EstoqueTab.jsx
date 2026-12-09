import React, { useState } from "react";
import { Plus, Minus, Trash2, Pencil, Download, AlertTriangle } from "lucide-react";
import { Field, SelectField, Stat, inputStyle } from "./ui";
import {
  UNITS, unitsOfFamily, canConvert, convertQty, normalizeUnit,
  applyCompra, undoCompra, stockValue, insumoYield,
} from "./lib/estoque";
import {
  genId, todayStr, localMonthStr, fmtBRL, fmtUnitCost, fmtQty, fmtDateBR, parseNum, numToStr,
} from "./lib/utils";

const STEP = { un: 1, kg: 1, L: 1, g: 100, ml: 100 };

const btn = "rounded-lg text-sm font-medium px-3 py-2.5";

export default function EstoqueTab({
  insumos, setInsumos, compras, setCompras, produtos, currentEmployee, onExport, exporting,
}) {
  const isDono = currentEmployee.role === "dono";
  const [view, setView] = useState("insumos");
  const [buyPreset, setBuyPreset] = useState("");

  const baixos = insumos.filter((i) => i.qty <= i.minQty).length;
  const mes = localMonthStr();
  const gastoMes = compras
    .filter((c) => String(c.date || "").slice(0, 7) === mes)
    .reduce((s, c) => s + c.total, 0);

  const goCompra = (insumoId) => {
    setBuyPreset(insumoId);
    setView("compras");
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Stat label="Valor parado em estoque" value={fmtBRL(stockValue(insumos))} color="#F2E9DA" sub="estoque × custo médio" />
        <Stat label="Gasto em compras no mês" value={fmtBRL(gastoMes)} color="#C99A4A" />
        <Stat label="Insumos acabando" value={baixos} color={baixos ? "#E0A36E" : "#7C8A5C"} sub={baixos ? "no mínimo ou abaixo" : "tudo em dia"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[{ id: "insumos", label: "Insumos" }, { id: "compras", label: "Compras" }].map((t) => (
          <button
            key={t.id}
            onClick={() => { setBuyPreset(""); setView(t.id); }}
            className={`${btn}`}
            style={{ background: view === t.id ? "#C99A4A" : "#3A2A1F", color: view === t.id ? "#231912" : "#C9B79C" }}
          >
            {t.label}
          </button>
        ))}
        {isDono && (
          <button
            onClick={onExport}
            disabled={exporting}
            className={`${btn} ml-auto flex items-center gap-2 disabled:opacity-50`}
            style={{ background: "#3A2A1F", color: "#F2E9DA", border: "1px solid #4A3B2A" }}
          >
            <Download size={16} /> {exporting ? "Gerando..." : "Baixar Excel"}
          </button>
        )}
      </div>

      {view === "insumos" ? (
        <InsumosView
          insumos={insumos}
          setInsumos={setInsumos}
          produtos={produtos}
          onBuy={goCompra}
        />
      ) : (
        <ComprasView
          key={buyPreset || "none"}
          preset={buyPreset}
          insumos={insumos}
          setInsumos={setInsumos}
          compras={compras}
          setCompras={setCompras}
          currentEmployee={currentEmployee}
        />
      )}
    </div>
  );
}

/* ---------------- INSUMOS ---------------- */

function InsumosView({ insumos, setInsumos, produtos, onBuy }) {
  const [form, setForm] = useState({ name: "", unit: "un", qty: "", cost: "", minQty: "" });

  const add = () => {
    if (!form.name.trim()) return;
    setInsumos([
      ...insumos,
      {
        id: genId(),
        name: form.name.trim(),
        unit: form.unit,
        qty: parseNum(form.qty),
        minQty: parseNum(form.minQty),
        avgCost: parseNum(form.cost),
      },
    ]);
    setForm({ name: "", unit: form.unit, qty: "", cost: "", minQty: "" });
  };

  const sorted = [...insumos].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="space-y-4">
      <div className="pdv-card rounded-lg p-4">
        <div className="text-xs mb-2" style={{ color: "#C9B79C" }}>
          Novo insumo (depois use "Compras" para registrar cada compra e o custo médio se ajusta sozinho)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <div className="col-span-2">
            <Field label="Insumo" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Ex.: Leite" />
          </div>
          <SelectField label="Unidade" value={form.unit} onChange={(v) => setForm({ ...form, unit: v })}>
            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </SelectField>
          <Field label="Estoque atual" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} numeric />
          <Field label={`Custo por ${form.unit} (opc.)`} value={form.cost} onChange={(v) => setForm({ ...form, cost: v })} numeric />
          <Field label="Estoque mín." value={form.minQty} onChange={(v) => setForm({ ...form, minQty: v })} numeric />
        </div>
        <button onClick={add} className={`${btn} w-full sm:w-auto mt-3`} style={{ background: "#C99A4A", color: "#231912" }}>
          Adicionar insumo
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {sorted.map((i) => (
          <InsumoCard
            key={i.id}
            insumo={i}
            produtos={produtos}
            usedIn={produtos.filter((p) => p.recipe.some((l) => l.insumoId === i.id)).length}
            onBuy={() => onBuy(i.id)}
            onChange={(next) => setInsumos(insumos.map((x) => (x.id === i.id ? next : x)))}
            onRemove={() => setInsumos(insumos.filter((x) => x.id !== i.id))}
          />
        ))}
        {insumos.length === 0 && (
          <p className="text-sm col-span-full" style={{ color: "#8A7863" }}>Nenhum insumo cadastrado ainda.</p>
        )}
      </div>
    </div>
  );
}

function InsumoCard({ insumo: i, produtos, usedIn, onBuy, onChange, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState(null);

  const low = i.qty <= i.minQty;
  const negative = i.qty < 0;
  const noCost = !(i.avgCost > 0);
  const yields = insumoYield(i, produtos);

  const startEdit = () => {
    setDraft({
      name: i.name,
      unit: i.unit,
      qty: numToStr(i.qty),
      minQty: numToStr(i.minQty),
      avgCost: numToStr(i.avgCost),
    });
    setEditing(true);
  };

  // Ao trocar a unidade dentro da mesma família, converte estoque, mínimo e custo na hora
  const changeUnit = (u) => {
    const from = draft.unit;
    if (canConvert(from, u)) {
      const k = convertQty(1, from, u); // 1 `from` = k `u`
      setDraft({
        ...draft,
        unit: u,
        qty: numToStr(parseNum(draft.qty) * k),
        minQty: numToStr(parseNum(draft.minQty) * k),
        avgCost: numToStr(parseNum(draft.avgCost) / k),
      });
    } else {
      setDraft({ ...draft, unit: u });
    }
  };

  const save = () => {
    onChange({
      ...i,
      name: draft.name.trim() || i.name,
      unit: normalizeUnit(draft.unit),
      qty: parseNum(draft.qty),
      minQty: parseNum(draft.minQty),
      avgCost: parseNum(draft.avgCost),
    });
    setEditing(false);
  };

  const adjust = (delta) => onChange({ ...i, qty: Math.round((i.qty + delta) * 1e4) / 1e4 });

  if (editing) {
    return (
      <div className="pdv-card rounded-lg p-4 space-y-2 lg:col-span-2">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <div className="col-span-2 sm:col-span-1">
            <Field label="Nome" value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
          </div>
          <SelectField label="Unidade" value={draft.unit} onChange={changeUnit}>
            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </SelectField>
          <Field label="Estoque atual" value={draft.qty} onChange={(v) => setDraft({ ...draft, qty: v })} numeric />
          <Field label="Estoque mín." value={draft.minQty} onChange={(v) => setDraft({ ...draft, minQty: v })} numeric />
          <Field label={`Custo médio por ${draft.unit}`} value={draft.avgCost} onChange={(v) => setDraft({ ...draft, avgCost: v })} numeric />
        </div>
        <p className="text-xs" style={{ color: "#8A7863" }}>
          O custo médio se atualiza sozinho a cada compra. Edite aqui só para corrigir algum valor.
        </p>
        <div className="flex gap-2">
          <button onClick={save} className={btn} style={{ background: "#7C8A5C", color: "#1D2314" }}>Salvar</button>
          <button onClick={() => setEditing(false)} className={btn} style={{ background: "#3A2A1F", color: "#C9B79C" }}>Cancelar</button>
        </div>
      </div>
    );
  }

  return (
    <div className="pdv-card rounded-lg p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-base font-medium flex items-center gap-2 flex-wrap" style={{ color: "#F2E9DA" }}>
            {i.name}
            {negative && <Badge color="#C1553D">negativo</Badge>}
            {!negative && low && <Badge color="#E0A36E"><AlertTriangle size={11} /> acabando</Badge>}
            {noCost && <Badge color="#8A7863">sem custo</Badge>}
          </div>
          <div className="pdv-mono text-sm mt-1" style={{ color: negative ? "#C1553D" : "#F2E9DA" }}>
            {fmtQty(i.qty)} {i.unit} <span style={{ color: "#8A7863" }}>(mín. {fmtQty(i.minQty)})</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => adjust(-STEP[i.unit])} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }} title={`- ${STEP[i.unit]} ${i.unit}`}>
            <Minus size={18} color="#F2E9DA" />
          </button>
          <button onClick={() => adjust(STEP[i.unit])} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }} title={`+ ${STEP[i.unit]} ${i.unit}`}>
            <Plus size={18} color="#F2E9DA" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-3 text-xs" style={{ color: "#C9B79C" }}>
        <div>
          Custo médio
          <div className="pdv-mono text-sm" style={{ color: "#F2E9DA" }}>
            {noCost ? "—" : `${fmtUnitCost(i.avgCost)}/${i.unit}`}
          </div>
        </div>
        <div>
          Valor parado
          <div className="pdv-mono text-sm" style={{ color: "#F2E9DA" }}>{fmtBRL(Math.max(i.qty, 0) * i.avgCost)}</div>
        </div>
      </div>

      {yields.length > 0 && (
        <div className="text-xs mt-2" style={{ color: "#8A7863" }}>
          Rende ainda: {yields.map((y) => `~${y.n} ${y.name}`).join(" · ")}
        </div>
      )}
      {usedIn === 0 && (
        <div className="text-xs mt-2" style={{ color: "#8A7863" }}>Ainda não usado em nenhuma receita.</div>
      )}

      <div className="flex items-center gap-2 mt-3">
        <button onClick={onBuy} className={`${btn} flex-1`} style={{ background: "#C99A4A", color: "#231912" }}>+ Compra</button>
        <button onClick={startEdit} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }} title="Editar">
          <Pencil size={16} color="#C9B79C" />
        </button>
        {confirming ? (
          <div className="flex gap-1">
            <button onClick={onRemove} className="text-xs px-3 py-2.5 rounded-lg" style={{ background: "#C1553D", color: "#F2E9DA" }}>
              {usedIn ? `Excluir (em ${usedIn} receita${usedIn > 1 ? "s" : ""})` : "Confirmar"}
            </button>
            <button onClick={() => setConfirming(false)} className="text-xs px-3 py-2.5 rounded-lg" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Não</button>
          </div>
        ) : (
          <button onClick={() => setConfirming(true)} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }} title="Excluir">
            <Trash2 size={16} color="#C1553D" />
          </button>
        )}
      </div>
    </div>
  );
}

function Badge({ color, children }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded" style={{ background: "#3A2A1F", color }}>
      {children}
    </span>
  );
}

/* ---------------- COMPRAS ---------------- */

function ComprasView({ preset, insumos, setInsumos, compras, setCompras, currentEmployee }) {
  const isDono = currentEmployee.role === "dono";
  const [form, setForm] = useState({ insumoId: preset || "", qty: "", unit: "", mode: "total", value: "", date: todayStr() });
  const [okMsg, setOkMsg] = useState("");
  const [undoId, setUndoId] = useState(null);
  const [periodo, setPeriodo] = useState("todas");
  const [fDia, setFDia] = useState(todayStr());
  const [fMes, setFMes] = useState(localMonthStr());

  const comprasFiltradas = compras.filter((c) => {
    const d = String(c.date || "");
    if (periodo === "hoje") return d === todayStr();
    if (periodo === "dia") return d === fDia;
    if (periodo === "mes") return d.slice(0, 7) === fMes;
    return true;
  });
  const totalFiltrado = comprasFiltradas.reduce((s, c) => s + c.total, 0);

  const ins = insumos.find((i) => i.id === form.insumoId);
  const unit = ins ? (canConvert(form.unit, ins.unit) ? form.unit : ins.unit) : "un";

  const qtyN = parseNum(form.qty);
  const valN = parseNum(form.value);
  const qtyIns = ins ? convertQty(qtyN, unit, ins.unit) : null;
  const total = form.mode === "total" ? valN : valN * qtyN;
  const unitCost = qtyIns > 0 ? total / qtyIns : 0;
  const valid = !!ins && qtyIns > 0 && total > 0;
  const preview = valid ? applyCompra(ins, qtyIns, total) : null;

  const submit = () => {
    if (!valid) return;
    const compra = {
      id: genId(),
      insumoId: ins.id,
      insumoName: ins.name,
      qty: qtyIns,
      unit: ins.unit,
      qtyEntered: qtyN,
      unitEntered: unit,
      total,
      unitCost,
      date: form.date || todayStr(),
      by: currentEmployee.name,
    };
    setInsumos(insumos.map((x) => (x.id === ins.id ? applyCompra(x, qtyIns, total) : x)));
    setCompras([compra, ...compras]);
    setForm({ ...form, qty: "", value: "" });
    setOkMsg(`Compra de ${ins.name} registrada.`);
    setTimeout(() => setOkMsg(""), 3000);
  };

  const undo = (c) => {
    const target = insumos.find((x) => x.id === c.insumoId);
    if (target) setInsumos(insumos.map((x) => (x.id === target.id ? undoCompra(x, c) : x)));
    setCompras(compras.filter((x) => x.id !== c.id));
    setUndoId(null);
  };

  const sorted = [...insumos].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="space-y-4">
      <div className="pdv-card rounded-lg p-4 space-y-3">
        <div className="text-sm pdv-serif" style={{ color: "#F2E9DA" }}>Registrar compra</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <div className="col-span-2">
            <SelectField label="Insumo" value={form.insumoId} onChange={(v) => setForm({ ...form, insumoId: v, unit: "" })}>
              <option value="">Escolha...</option>
              {sorted.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
            </SelectField>
          </div>
          <Field label="Quantidade comprada" value={form.qty} onChange={(v) => setForm({ ...form, qty: v })} numeric />
          <SelectField label="Unidade" value={unit} onChange={(v) => setForm({ ...form, unit: v })}>
            {(ins ? unitsOfFamily(ins.unit) : UNITS).map((u) => <option key={u} value={u}>{u}</option>)}
          </SelectField>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <SelectField label="Informar" value={form.mode} onChange={(v) => setForm({ ...form, mode: v })}>
            <option value="total">Valor total pago</option>
            <option value="unit">Valor por unidade</option>
          </SelectField>
          <Field
            label={form.mode === "total" ? "Total pago (R$)" : `Valor por ${unit} (R$)`}
            value={form.value}
            onChange={(v) => setForm({ ...form, value: v })}
            numeric
          />
          <label className="text-xs" style={{ color: "#C9B79C" }}>
            Data
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="block w-full mt-1 px-2 py-2 rounded text-sm pdv-mono"
              style={inputStyle}
            />
          </label>
        </div>

        <div className="text-sm min-h-[2.5rem]" style={{ color: "#C9B79C" }}>
          {preview ? (
            <>
              <span className="pdv-mono" style={{ color: "#F2E9DA" }}>
                {fmtBRL(total)} ÷ {fmtQty(qtyIns)} {ins.unit} = {fmtUnitCost(unitCost)} por {ins.unit}
              </span>
              <br />
              <span className="text-xs">
                Custo médio passa de {fmtUnitCost(ins.avgCost)} para <b>{fmtUnitCost(preview.avgCost)}</b> por {ins.unit} · estoque vai para {fmtQty(preview.qty)} {ins.unit}
              </span>
            </>
          ) : (
            <span className="text-xs" style={{ color: "#8A7863" }}>
              Ex.: 10 L de leite, total R$ 58,00 → R$ 5,80 por litro.
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={submit}
            disabled={!valid}
            className={`${btn} disabled:opacity-40`}
            style={{ background: "#7C8A5C", color: "#1D2314" }}
          >
            Registrar compra
          </button>
          {okMsg && <span className="text-sm" style={{ color: "#7C8A5C" }}>{okMsg}</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {[{ id: "todas", label: "Todas" }, { id: "hoje", label: "Hoje" }, { id: "dia", label: "Escolher dia" }, { id: "mes", label: "Mensal" }].map((f) => (
          <button key={f.id} onClick={() => setPeriodo(f.id)} className="px-3 py-2 rounded text-sm"
            style={{ background: periodo === f.id ? "#C99A4A" : "#3A2A1F", color: periodo === f.id ? "#231912" : "#C9B79C" }}>{f.label}</button>
        ))}
        {periodo === "dia" && (
          <input type="date" value={fDia} onChange={(e) => e.target.value && setFDia(e.target.value)}
            className="px-2 py-2 rounded text-sm pdv-mono" style={inputStyle} />
        )}
        {periodo === "mes" && (
          <input type="month" value={fMes} onChange={(e) => setFMes(e.target.value)}
            className="px-2 py-2 rounded text-sm pdv-mono" style={inputStyle} />
        )}
        <div className="ml-auto text-sm" style={{ color: "#C9B79C" }}>
          {comprasFiltradas.length} compra(s) · <b className="pdv-mono" style={{ color: "#F2E9DA" }}>{fmtBRL(totalFiltrado)}</b>
        </div>
      </div>

      <div className="pdv-card rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ color: "#C99A4A" }} className="text-left">
              <th className="p-3">Data</th>
              <th className="p-3">Insumo</th>
              <th className="p-3">Quantidade</th>
              <th className="p-3">Total</th>
              <th className="p-3">Por unidade</th>
              <th className="p-3 hidden sm:table-cell">Por</th>
              {isDono && <th className="p-3"></th>}
            </tr>
          </thead>
          <tbody>
            {comprasFiltradas.slice(0, 300).map((c) => (
              <tr key={c.id} style={{ borderTop: "1px solid #4A3B2A", color: "#F2E9DA" }}>
                <td className="p-3 pdv-mono">{fmtDateBR(c.date)}</td>
                <td className="p-3">{c.insumoName}</td>
                <td className="p-3 pdv-mono">{fmtQty(c.qtyEntered ?? c.qty)} {c.unitEntered ?? c.unit}</td>
                <td className="p-3 pdv-mono">{fmtBRL(c.total)}</td>
                <td className="p-3 pdv-mono" style={{ color: "#C9B79C" }}>{fmtUnitCost(c.unitCost)}/{c.unit}</td>
                <td className="p-3 hidden sm:table-cell" style={{ color: "#C9B79C" }}>{c.by}</td>
                {isDono && (
                  <td className="p-3">
                    {undoId === c.id ? (
                      <div className="flex gap-1">
                        <button onClick={() => undo(c)} className="text-xs px-2 py-1.5 rounded" style={{ background: "#C1553D", color: "#F2E9DA" }} title="Remove a compra e ajusta estoque e custo médio">Desfazer</button>
                        <button onClick={() => setUndoId(null)} className="text-xs px-2 py-1.5 rounded" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Não</button>
                      </div>
                    ) : (
                      <button onClick={() => setUndoId(c.id)} title="Desfazer compra"><Trash2 size={14} color="#C1553D" /></button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {comprasFiltradas.length === 0 && (
              <tr><td colSpan={7} className="p-4 text-center" style={{ color: "#8A7863" }}>{compras.length === 0 ? "Nenhuma compra registrada ainda." : "Nenhuma compra neste período."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

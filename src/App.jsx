import React, { useState, useEffect, useMemo } from "react";
import { Coffee, Package, Receipt, Plus, Minus, Trash2, AlertTriangle, X, Users, LogOut, Search, Clock, Download } from "lucide-react";
import { loadShared, saveShared, subscribeShared, TEST_MODE } from "./lib/storage";
import { Field, Stat, inputStyle } from "./ui";
import EstoqueTab from "./EstoqueTab";
import ProdutosTab from "./ProdutosTab";
import { genId, todayStr, localDateStr, localMonthStr, fmtBRL, fmtPct, fmtDateBR, parseMoney, norm } from "./lib/utils";
import {
  normalizeInsumo, normalizeProduto, productCost, consumoDaVenda, applyConsumo,
} from "./lib/estoque";
import { buildEstoqueSheets, buildVendasSheets, downloadWorkbook, stampName } from "./lib/exportExcel";

const FONT_LINK_ID = "pdv-cafeteria-fonts";

function TestBanner() {
  if (!TEST_MODE) return null;
  return (
    <div className="text-center text-xs font-semibold px-3 py-1.5" style={{ background: "#E0A36E", color: "#231912" }}>
      MODO TESTE — estes dados são só de teste, nada aqui afeta o sistema real
    </div>
  );
}

function ensureFonts() {
  if (typeof document === "undefined") return;
  if (document.getElementById(FONT_LINK_ID)) return;
  const link = document.createElement("link");
  link.id = FONT_LINK_ID;
  link.rel = "stylesheet";
  link.href =
    "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=IBM+Plex+Mono:wght@400;600&family=Inter:wght@400;500;600&display=swap";
  document.head.appendChild(link);
}

const SEED_PRODUTOS = [
  { id: "p1", name: "Espresso", category: "Bebida quente", price: 6, cost: 1.5 },
  { id: "p2", name: "Cappuccino", category: "Bebida quente", price: 9, cost: 2.8 },
  { id: "p3", name: "Café com Leite", category: "Bebida quente", price: 7, cost: 2 },
  { id: "p4", name: "Latte", category: "Bebida quente", price: 10, cost: 3 },
  { id: "p5", name: "Suco Natural", category: "Bebida fria", price: 8, cost: 3 },
  { id: "p6", name: "Pão de Queijo", category: "Salgado", price: 6, cost: 2 },
  { id: "p7", name: "Bolo do Dia (fatia)", category: "Doce", price: 9, cost: 3 },
  { id: "p8", name: "Croissant", category: "Doce", price: 11, cost: 4 },
];

const SEED_INSUMOS = [
  { id: "i1", name: "Café em grão", unit: "kg", qty: 5, minQty: 1 },
  { id: "i2", name: "Leite", unit: "L", qty: 10, minQty: 3 },
  { id: "i3", name: "Copos descartáveis", unit: "un", qty: 200, minQty: 50 },
  { id: "i4", name: "Açúcar", unit: "kg", qty: 4, minQty: 1 },
  { id: "i5", name: "Pão de Queijo (congelado)", unit: "un", qty: 60, minQty: 20 },
];

const PAY_METHODS = ["Dinheiro", "Cartão", "Pix"];
const CAFE_NAME = "Pausa Café";

const SEED_CONFIG = { maxTickets: 30 };

const KEYS = {
  produtos: "cafeteria-produtos",
  insumos: "cafeteria-insumos",
  comandas: "cafeteria-comandas",
  funcionarios: "cafeteria-funcionarios",
  config: "cafeteria-config",
  compras: "cafeteria-compras",
  saidas: "cafeteria-saidas",
};

export default function PDVCafeteria() {
  useEffect(() => {
    ensureFonts();
  }, []);

  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState("comandas");
  const [produtos, setProdutos] = useState([]);
  const [insumos, setInsumos] = useState([]);
  const [comandas, setComandas] = useState([]);
  const [funcionarios, setFuncionarios] = useState([]);
  const [config, setConfig] = useState(SEED_CONFIG);
  const [currentEmployee, setCurrentEmployee] = useState(null);
  const [caixaFiltro, setCaixaFiltro] = useState("hoje");
  const [caixaMes, setCaixaMes] = useState(localMonthStr());
  const [caixaDia, setCaixaDia] = useState(todayStr());
  const [saidas, setSaidas] = useState([]);
  const [compras, setCompras] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [printData, setPrintData] = useState(null);

  useEffect(() => {
    if (!printData) return;
    const t = setTimeout(() => window.print(), 80);
    const onAfter = () => setPrintData(null);
    window.addEventListener("afterprint", onAfter);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", onAfter); };
  }, [printData]);

  useEffect(() => {
    (async () => {
      const [p, i, c, f, cfg, cp, sd] = await Promise.all([
        loadShared(KEYS.produtos, SEED_PRODUTOS),
        loadShared(KEYS.insumos, SEED_INSUMOS),
        loadShared(KEYS.comandas, []),
        loadShared(KEYS.funcionarios, []),
        loadShared(KEYS.config, SEED_CONFIG),
        loadShared(KEYS.compras, []),
        loadShared(KEYS.saidas, []),
      ]);
      setProdutos(p.map(normalizeProduto));
      setInsumos(i.map(normalizeInsumo));
      setComandas(c);
      setFuncionarios(f);
      setConfig({ ...SEED_CONFIG, ...cfg });
      setCompras(cp);
      setSaidas(sd);
      setReady(true);
    })();
  }, []);

  // Mantém os 3 aparelhos sincronizados em tempo real
  useEffect(() => {
    const setterByKey = {
      [KEYS.produtos]: (v) => setProdutos(v.map(normalizeProduto)),
      [KEYS.insumos]: (v) => setInsumos(v.map(normalizeInsumo)),
      [KEYS.comandas]: setComandas,
      [KEYS.funcionarios]: setFuncionarios,
      [KEYS.config]: setConfig,
      [KEYS.compras]: setCompras,
      [KEYS.saidas]: setSaidas,
    };
    const unsubscribe = subscribeShared((key, value) => {
      const setter = setterByKey[key];
      if (setter) setter(value);
    });
    return unsubscribe;
  }, []);

  const persistProdutos = (next) => { setProdutos(next); saveShared(KEYS.produtos, next); };
  const persistInsumos = (next) => { setInsumos(next); saveShared(KEYS.insumos, next); };
  const persistComandas = (next) => { setComandas(next); saveShared(KEYS.comandas, next); };
  const persistFuncionarios = (next) => { setFuncionarios(next); saveShared(KEYS.funcionarios, next); };
  const persistConfig = (next) => { setConfig(next); saveShared(KEYS.config, next); };
  const persistCompras = (next) => { setCompras(next); saveShared(KEYS.compras, next); };
  const persistSaidas = (next) => { setSaidas(next); saveShared(KEYS.saidas, next); };

  const runExport = async (filename, sheets) => {
    setExporting(true);
    try {
      await downloadWorkbook(filename, sheets);
    } catch (e) {
      console.error(e);
      alert("Não consegui gerar a planilha. Tente de novo.");
    } finally {
      setExporting(false);
    }
  };
  const exportEstoque = () =>
    runExport(stampName("estoque-pausa-cafe"), buildEstoqueSheets(insumos, compras, produtos));
  const exportVendas = (label) =>
    runExport(stampName(`vendas-${label}-pausa-cafe`), buildVendasSheets(vendasFiltradas, saidasFiltradas));

  const lowStock = insumos.filter((i) => i.qty <= i.minQty);
  const comandasAbertas = comandas.filter((c) => c.status === "aberta");

  const vendasFiltradas = useMemo(() => {
    const pagas = comandas.filter((c) => c.status === "paga" && c.closedAt);
    if (caixaFiltro === "todos") return pagas;
    if (caixaFiltro === "mes") return pagas.filter((c) => localMonthStr(new Date(c.closedAt)) === caixaMes);
    const alvo = caixaFiltro === "dia" ? caixaDia : todayStr();
    return pagas.filter((c) => localDateStr(new Date(c.closedAt)) === alvo);
  }, [comandas, caixaFiltro, caixaMes, caixaDia]);

  const saidasFiltradas = useMemo(() => {
    if (caixaFiltro === "todos") return saidas;
    if (caixaFiltro === "mes") return saidas.filter((x) => String(x.date || "").slice(0, 7) === caixaMes);
    const alvo = caixaFiltro === "dia" ? caixaDia : todayStr();
    return saidas.filter((x) => x.date === alvo);
  }, [saidas, caixaFiltro, caixaMes, caixaDia]);

  if (!ready) {
    return (
      <div style={{ fontFamily: "Inter, sans-serif" }} className="min-h-screen flex items-center justify-center bg-stone-900 text-amber-50">
        Carregando caixa...
      </div>
    );
  }

  if (!currentEmployee) {
    return (
      <LoginScreen
        funcionarios={funcionarios}
        setFuncionarios={persistFuncionarios}
        onLogin={setCurrentEmployee}
      />
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "#231912", fontFamily: "Inter, sans-serif" }}>
      <style>{`
        .pdv-serif { font-family: 'Fraunces', serif; }
        .pdv-mono { font-family: 'IBM Plex Mono', monospace; }
        .pdv-card { background: #2F241A; border: 1px solid #4A3B2A; }
        .pdv-tab-active { background: #C99A4A; color: #231912; }
        .pdv-tab { color: #C9B79C; }
        .pdv-scroll::-webkit-scrollbar { width: 6px; }
        .pdv-scroll::-webkit-scrollbar-thumb { background: #4A3B2A; border-radius: 4px; }
        @keyframes pdvFloatUp { 0% { opacity: 0; transform: translateY(4px) scale(0.8); } 30% { opacity: 1; transform: translateY(-2px) scale(1.1); } 100% { opacity: 0; transform: translateY(-16px) scale(1); } }
        .pdv-receipt-print { display: none; }
        @media print {
          @page { size: 80mm auto; margin: 0; }
          body * { visibility: hidden; }
          .pdv-receipt-print, .pdv-receipt-print * { visibility: visible; }
          .pdv-receipt-print {
            display: block !important;
            position: absolute; top: 0; left: 0; width: 76mm;
            padding: 4mm; font-family: 'IBM Plex Mono', monospace; color: #000; background: #fff;
          }
        }
      `}</style>

      <ReceiptPrint data={printData} />
      <TestBanner />

      <header className="px-4 sm:px-6 py-4 flex items-center justify-between border-b" style={{ borderColor: "#4A3B2A" }}>
        <div className="flex items-center gap-2">
          <Coffee size={22} color="#C99A4A" />
          <h1 className="pdv-serif text-xl sm:text-2xl" style={{ color: "#F2E9DA" }}>{CAFE_NAME} · PDV</h1>
        </div>
        <div className="flex items-center gap-3">
          {lowStock.length > 0 && (
            <div className="hidden sm:flex items-center gap-1 text-xs px-2 py-1 rounded" style={{ background: "#3A2A1F", color: "#E0A36E" }}>
              <AlertTriangle size={14} />
              {lowStock.length} insumo(s) em baixa
            </div>
          )}
          <div className="flex items-center gap-2 text-sm" style={{ color: "#F2E9DA" }}>
            <span className="pdv-mono">{currentEmployee.name}</span>
            <button onClick={() => setCurrentEmployee(null)} title="Trocar usuário">
              <LogOut size={16} color="#C9B79C" />
            </button>
          </div>
        </div>
      </header>

      <nav className="flex gap-1 px-4 sm:px-6 pt-3 overflow-x-auto pdv-scroll">
        {[
          { id: "comandas", label: "Comandas", icon: Receipt },
          { id: "produtos", label: "Produtos", icon: Coffee },
          { id: "estoque", label: "Estoque", icon: Package },
          ...(currentEmployee.role === "dono" ? [{ id: "caixa", label: "Caixa", icon: Receipt }] : []),
          { id: "equipe", label: "Equipe", icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${active ? "pdv-tab-active" : "pdv-tab"}`}>
              <Icon size={15} />{t.label}
              {t.id === "comandas" && comandasAbertas.length > 0 && (
                <span className="pdv-mono text-xs px-1.5 rounded-full" style={{ background: active ? "#231912" : "#C99A4A", color: active ? "#C99A4A" : "#231912" }}>
                  {comandasAbertas.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <main className="p-4 sm:p-6" style={{ borderTop: "1px solid #4A3B2A" }}>
        {tab === "comandas" && (
          <ComandasTab
            produtos={produtos}
            comandas={comandas}
            setComandas={persistComandas}
            currentEmployee={currentEmployee}
            onPrint={setPrintData}
            maxTickets={config.maxTickets}
            insumos={insumos}
            setInsumos={persistInsumos}
          />
        )}
        {tab === "produtos" && <ProdutosTab produtos={produtos} setProdutos={persistProdutos} insumos={insumos} />}
        {tab === "estoque" && (
          <EstoqueTab
            insumos={insumos}
            setInsumos={persistInsumos}
            compras={compras}
            setCompras={persistCompras}
            produtos={produtos}
            currentEmployee={currentEmployee}
            onExport={exportEstoque}
            exporting={exporting}
          />
        )}
        {tab === "caixa" && currentEmployee.role === "dono" && (
          <CaixaTab
            vendas={vendasFiltradas}
            filtro={caixaFiltro}
            setFiltro={setCaixaFiltro}
            mes={caixaMes}
            setMes={setCaixaMes}
            dia={caixaDia}
            setDia={setCaixaDia}
            saidas={saidasFiltradas}
            setSaidasAll={persistSaidas}
            todasSaidas={saidas}
            currentEmployee={currentEmployee}
            comandas={comandas}
            setComandas={persistComandas}
            insumos={insumos}
            setInsumos={persistInsumos}
            onExport={exportVendas}
            exporting={exporting}
          />
        )}
        {tab === "equipe" && (
          <EquipeTab
            funcionarios={funcionarios}
            setFuncionarios={persistFuncionarios}
            currentEmployee={currentEmployee}
            config={config}
            setConfig={persistConfig}
          />
        )}
      </main>
    </div>
  );
}

/* ---------------- LOGIN ---------------- */

function LoginScreen({ funcionarios, setFuncionarios, onLogin }) {
  const [selected, setSelected] = useState(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [setupName, setSetupName] = useState("");
  const [setupPin, setSetupPin] = useState("");

  useEffect(() => { ensureFonts(); }, []);

  const tryLogin = () => {
    const f = funcionarios.find((x) => x.id === selected);
    if (!f) return;
    if (pin === f.pin) {
      onLogin({ id: f.id, name: f.name, role: f.role || "funcionario" });
    } else {
      setError("PIN incorreto.");
      setPin("");
    }
  };

  const createFirst = () => {
    if (!setupName || setupPin.length !== 4) return;
    const novo = { id: genId(), name: setupName, pin: setupPin, role: "dono" };
    setFuncionarios([novo]);
    onLogin({ id: novo.id, name: novo.name, role: "dono" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "#231912", fontFamily: "Inter, sans-serif" }}>
      <div style={{ position: "fixed", top: 0, left: 0, right: 0 }}><TestBanner /></div>
      <style>{`.pdv-serif { font-family: 'Fraunces', serif; } .pdv-mono { font-family: 'IBM Plex Mono', monospace; }`}</style>
      <div className="pdv-card rounded-xl p-6 w-full max-w-sm" style={{ background: "#2F241A", border: "1px solid #4A3B2A" }}>
        <div className="flex items-center gap-2 mb-5 justify-center">
          <Coffee size={22} color="#C99A4A" />
          <h1 className="pdv-serif text-xl" style={{ color: "#F2E9DA" }}>{CAFE_NAME}</h1>
        </div>

        {funcionarios.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm" style={{ color: "#C9B79C" }}>Nenhum funcionário cadastrado ainda. Crie o primeiro acesso — ele será o acesso do <strong>dono</strong>, com visão do Caixa:</p>
            <input placeholder="Nome" value={setupName} onChange={(e) => setSetupName(e.target.value)}
              className="w-full px-3 py-2 rounded text-sm" style={{ background: "#231912", border: "1px solid #4A3B2A", color: "#F2E9DA" }} />
            <input placeholder="PIN de 4 dígitos" value={setupPin} maxLength={4}
              onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, ""))}
              className="w-full px-3 py-2 rounded text-sm pdv-mono" style={{ background: "#231912", border: "1px solid #4A3B2A", color: "#F2E9DA" }} />
            <button onClick={createFirst} className="w-full py-2 rounded font-semibold" style={{ background: "#C99A4A", color: "#231912" }}>
              Criar acesso e entrar
            </button>
          </div>
        ) : !selected ? (
          <div className="space-y-2">
            <p className="text-sm mb-2" style={{ color: "#C9B79C" }}>Quem é você?</p>
            {funcionarios.map((f) => (
              <button key={f.id} onClick={() => { setSelected(f.id); setError(""); }}
                className="w-full text-left px-3 py-2 rounded text-sm" style={{ background: "#3A2A1F", color: "#F2E9DA" }}>
                {f.name}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm" style={{ color: "#C9B79C" }}>
              PIN de {funcionarios.find((f) => f.id === selected)?.name}
            </p>
            <input
              type="password" value={pin} maxLength={4} autoFocus
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && tryLogin()}
              className="w-full px-3 py-2 rounded text-center text-lg tracking-widest pdv-mono"
              style={{ background: "#231912", border: "1px solid #4A3B2A", color: "#F2E9DA" }}
            />
            {error && <p className="text-xs" style={{ color: "#C1553D" }}>{error}</p>}
            <div className="flex gap-2">
              <button onClick={() => { setSelected(null); setPin(""); setError(""); }}
                className="flex-1 py-2 rounded text-sm" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Voltar</button>
              <button onClick={tryLogin} className="flex-1 py-2 rounded font-semibold" style={{ background: "#C99A4A", color: "#231912" }}>Entrar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- COMANDAS ---------------- */

function ComandasTab({ produtos, comandas, setComandas, currentEmployee, onPrint, maxTickets, insumos, setInsumos }) {
  const [mode, setMode] = useState("lista"); // lista | nova | editar | pagar
  const [activeId, setActiveId] = useState(null);
  const [cart, setCart] = useState([]);
  const [clientName, setClientName] = useState("");
  const [buscaTicket, setBuscaTicket] = useState("");
  const [buscaErro, setBuscaErro] = useState("");
  const [flashId, setFlashId] = useState(null);
  const [buscaProduto, setBuscaProduto] = useState("");

  const abertas = comandas.filter((c) => c.status === "aberta").sort((a, b) => a.ticketNumber - b.ticketNumber);

  const categorias = useMemo(() => {
    const cats = [];
    produtos.forEach((p) => { if (!cats.includes(p.category)) cats.push(p.category); });
    return cats;
  }, [produtos]);

  const nextTicketNumber = () => {
    const emUso = new Set(comandas.filter((c) => c.status === "aberta").map((c) => c.ticketNumber));
    for (let n = 1; n <= maxTickets; n++) {
      if (!emUso.has(n)) return n;
    }
    return maxTickets + 1; // todas as fichas em uso — número extra temporário
  };

  const startNova = () => { setBuscaProduto(""); setCart([]); setClientName(""); setMode("nova"); setActiveId(null); };

  const startEditar = (comanda) => { setBuscaProduto(""); setActiveId(comanda.id); setCart(comanda.items); setMode("editar"); };

  const startPagar = (comanda) => { setActiveId(comanda.id); setMode("pagar"); };

  const buscarPorNumero = () => {
    const num = parseInt(buscaTicket, 10);
    const c = abertas.find((x) => x.ticketNumber === num);
    if (!c) { setBuscaErro("Nenhuma comanda aberta com esse número."); return; }
    setBuscaErro("");
    startPagar(c);
  };

  const addToCart = (produto) => {
    setCart((prev) => {
      const idx = prev.findIndex((it) => it.productId === produto.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { productId: produto.id, name: produto.name, price: produto.price, cost: productCost(produto, insumos), qty: 1 }];
    });
    setFlashId(produto.id);
    window.clearTimeout(window.__pdvFlashTimeout);
    window.__pdvFlashTimeout = window.setTimeout(() => setFlashId(null), 450);
  };
  const changeQty = (idx, delta) => {
    setCart((prev) => {
      const next = [...prev];
      const item = { ...next[idx], qty: next[idx].qty + delta };
      if (item.qty <= 0) { next.splice(idx, 1); return next; }
      next[idx] = item;
      return next;
    });
  };
  const removeItem = (idx) => setCart((prev) => prev.filter((_, i) => i !== idx));
  const cartTotal = useMemo(() => cart.reduce((s, it) => s + it.price * it.qty, 0), [cart]);

  const salvarNova = () => {
    if (cart.length === 0) return;
    const comanda = {
      id: genId(),
      ticketNumber: nextTicketNumber(),
      dateStr: todayStr(),
      clientName: clientName || null,
      items: cart,
      status: "aberta",
      openedBy: currentEmployee.name,
      openedAt: new Date().toISOString(),
      closedBy: null, closedAt: null, paymentMethod: null,
    };
    setComandas([comanda, ...comandas]);
    setMode("lista");
  };

  const salvarEdicao = () => {
    setComandas(comandas.map((c) => (c.id === activeId ? { ...c, items: cart } : c)));
    setMode("lista");
  };

  const [payMethod, setPayMethod] = useState("Dinheiro");
  const confirmarPagamento = () => {
    const comanda = comandas.find((c) => c.id === activeId);
    if (!comanda) return;
    // Custo de cada item vale o do momento do pagamento (custo médio atual dos insumos)
    const items = comanda.items.map((it) => {
      const p = produtos.find((x) => x.id === it.productId);
      return p ? { ...it, cost: productCost(p, insumos) } : it;
    });
    const total = items.reduce((s, it) => s + it.price * it.qty, 0);
    const totalCost = items.reduce((s, it) => s + it.cost * it.qty, 0);
    const closedAt = new Date().toISOString();
    // Baixa automática dos insumos pela receita; guarda o que saiu para poder devolver se a venda for excluída
    const consumo = consumoDaVenda(items, produtos, insumos);
    const comandaFechada = {
      ...comanda, items, status: "paga", closedBy: currentEmployee.name, closedAt,
      paymentMethod: payMethod, total, totalCost, profit: total - totalCost, consumo,
    };
    if (consumo.length) setInsumos(applyConsumo(insumos, consumo, -1));
    setComandas(comandas.map((c) => c.id === activeId ? comandaFechada : c));
    setMode("lista");
    setPayMethod("Dinheiro");
    setBuscaTicket("");
  };

  const cancelarComanda = (id) => {
    setComandas(comandas.filter((c) => c.id !== id));
    setMode("lista");
  };

  if (mode === "nova" || mode === "editar") {
    const termo = norm(buscaProduto.trim());
    const produtosVisiveis = termo ? produtos.filter((p) => norm(p.name).includes(termo) || norm(p.category).includes(termo)) : produtos;
    const categoriasVisiveis = categorias.filter((cat) => produtosVisiveis.some((p) => p.category === cat));
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-5">
          {mode === "nova" && (
            <input placeholder="Nome do cliente (opcional)" value={clientName} onChange={(e) => setClientName(e.target.value)}
              className="w-full px-3 py-2 rounded text-sm mb-2" style={{ background: "#2F241A", border: "1px solid #4A3B2A", color: "#F2E9DA" }} />
          )}
          <div className="relative">
            <Search size={18} color="#8A7863" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              inputMode="search"
              placeholder="Buscar produto..."
              value={buscaProduto}
              onChange={(e) => setBuscaProduto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && produtosVisiveis.length === 1) { addToCart(produtosVisiveis[0]); setBuscaProduto(""); }
              }}
              className="w-full pl-10 pr-10 py-3 rounded text-base"
              style={{ background: "#2F241A", border: "1px solid #4A3B2A", color: "#F2E9DA" }}
            />
            {buscaProduto && (
              <button onClick={() => setBuscaProduto("")} title="Limpar busca" className="absolute p-1" style={{ right: 10, top: "50%", transform: "translateY(-50%)" }}>
                <X size={18} color="#C9B79C" />
              </button>
            )}
          </div>
          {termo && categoriasVisiveis.length === 0 && (
            <div className="text-sm" style={{ color: "#8A7863" }}>Nenhum produto encontrado para "{buscaProduto}".</div>
          )}
          {categoriasVisiveis.map((cat) => (
            <div key={cat}>
              <h3 className="pdv-serif text-sm uppercase tracking-wide mb-2" style={{ color: "#C99A4A" }}>{cat}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {produtosVisiveis.filter((p) => p.category === cat).map((p) => {
                  const flashing = flashId === p.id;
                  return (
                    <button key={p.id} onClick={() => addToCart(p)}
                      className="pdv-card rounded-lg p-3 text-left hover:brightness-110 transition relative overflow-hidden"
                      style={{
                        transform: flashing ? "scale(0.94)" : "scale(1)",
                        borderColor: flashing ? "#7C8A5C" : "#4A3B2A",
                        boxShadow: flashing ? "0 0 0 2px #7C8A5C" : "none",
                        transition: "transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease",
                      }}>
                      <div className="text-sm font-medium" style={{ color: "#F2E9DA" }}>{p.name}</div>
                      <div className="pdv-mono text-sm mt-1" style={{ color: "#C99A4A" }}>{fmtBRL(p.price)}</div>
                      {flashing && (
                        <span className="pdv-serif" style={{
                          position: "absolute", top: 4, right: 6, color: "#7C8A5C",
                          fontSize: "13px", fontWeight: 700, animation: "pdvFloatUp 450ms ease-out forwards",
                        }}>
                          +1
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="pdv-card rounded-lg p-4 flex flex-col" style={{ minHeight: "420px" }}>
          <h3 className="pdv-serif text-lg mb-3" style={{ color: "#F2E9DA" }}>
            {mode === "nova" ? "Nova comanda" : "Adicionar itens"}
          </h3>
          <div className="flex-1 overflow-y-auto pdv-scroll space-y-2" style={{ maxHeight: "320px" }}>
            {cart.length === 0 && <p className="text-sm" style={{ color: "#8A7863" }}>Toque em um produto para adicionar.</p>}
            {cart.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between text-sm" style={{ color: "#F2E9DA" }}>
                <span className="flex-1 truncate">{it.name}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => changeQty(idx, -1)} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }}><Minus size={20} color="#F2E9DA" /></button>
                  <span className="w-6 text-center pdv-mono text-base">{it.qty}</span>
                  <button onClick={() => changeQty(idx, 1)} className="p-3 rounded-lg" style={{ background: "#3A2A1F" }}><Plus size={20} color="#F2E9DA" /></button>
                  <span className="w-16 text-right pdv-mono">{fmtBRL(it.price * it.qty)}</span>
                  <button onClick={() => removeItem(idx)} className="p-2"><X size={20} color="#C1553D" /></button>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t mt-3 pt-3" style={{ borderColor: "#4A3B2A", borderStyle: "dashed" }}>
            <div className="flex justify-between pdv-mono text-lg font-semibold" style={{ color: "#F2E9DA" }}>
              <span>Total</span><span>{fmtBRL(cartTotal)}</span>
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={() => setMode("lista")} className="flex-1 py-2 rounded text-sm" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Cancelar</button>
              <button onClick={mode === "nova" ? salvarNova : salvarEdicao} disabled={cart.length === 0}
                className="flex-1 py-2 rounded-lg font-semibold pdv-serif disabled:opacity-40" style={{ background: "#7C8A5C", color: "#1D2314" }}>
                {mode === "nova" ? "Abrir Comanda" : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "pagar") {
    const comanda = comandas.find((c) => c.id === activeId);
    if (!comanda) { setMode("lista"); return null; }
    const total = comanda.items.reduce((s, it) => s + it.price * it.qty, 0);
    return (
      <div className="max-w-md mx-auto pdv-card rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="pdv-serif text-lg" style={{ color: "#F2E9DA" }}>Ticket #{comanda.ticketNumber}</h3>
          <span className="text-xs" style={{ color: "#C9B79C" }}>{comanda.clientName || "sem nome"}</span>
        </div>
        <div className="space-y-1 mb-3">
          {comanda.items.map((it, i) => (
            <div key={i} className="flex justify-between text-sm" style={{ color: "#F2E9DA" }}>
              <span>{it.qty}x {it.name}</span>
              <span className="pdv-mono">{fmtBRL(it.price * it.qty)}</span>
            </div>
          ))}
        </div>
        <div className="flex justify-between pdv-mono text-xl font-semibold border-t pt-2" style={{ borderColor: "#4A3B2A", color: "#F2E9DA" }}>
          <span>Total</span><span>{fmtBRL(total)}</span>
        </div>
        <div className="flex gap-2 mt-4">
          {PAY_METHODS.map((m) => (
            <button key={m} onClick={() => setPayMethod(m)} className="flex-1 text-xs py-1.5 rounded"
              style={{ background: payMethod === m ? "#C99A4A" : "#3A2A1F", color: payMethod === m ? "#231912" : "#C9B79C" }}>
              {m}
            </button>
          ))}
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={() => onPrint({ type: "comprovante", comanda: { ...comanda, total, paymentMethod: payMethod }, timestamp: new Date().toISOString() })}
            className="py-2 px-3 rounded text-sm" style={{ background: "#3A2A1F", color: "#C9B79C" }} title="Imprimir comprovante">🖨 Imprimir</button>
          <button onClick={() => setMode("lista")} className="flex-1 py-2 rounded text-sm" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Voltar</button>
          <button onClick={confirmarPagamento} className="flex-1 py-2 rounded-lg font-semibold pdv-serif" style={{ background: "#7C8A5C", color: "#1D2314" }}>
            Confirmar Pagamento
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <button onClick={startNova} className="px-4 py-2 rounded-lg font-semibold pdv-serif w-full sm:w-auto" style={{ background: "#C99A4A", color: "#231912" }}>
          + Nova Comanda
        </button>
        <div className="flex gap-2">
          <div className="flex items-center gap-1 pdv-card rounded px-2">
            <Search size={14} color="#C9B79C" />
            <input placeholder="Nº do ticket" value={buscaTicket}
              onChange={(e) => { setBuscaTicket(e.target.value.replace(/\D/g, "")); setBuscaErro(""); }}
              onKeyDown={(e) => e.key === "Enter" && buscarPorNumero()}
              className="bg-transparent px-2 py-2 text-sm pdv-mono w-24" style={{ color: "#F2E9DA" }} />
          </div>
          <button onClick={buscarPorNumero} className="px-3 py-2 rounded text-sm" style={{ background: "#3A2A1F", color: "#F2E9DA" }}>Pagar</button>
        </div>
      </div>
      {buscaErro && <p className="text-xs" style={{ color: "#C1553D" }}>{buscaErro}</p>}
      {abertas.length >= maxTickets && (
        <p className="text-xs" style={{ color: "#E0A36E" }}>
          Todas as {maxTickets} fichas estão em uso no momento. A próxima comanda vai receber um número extra até alguma ficha ser liberada.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {abertas.map((c) => {
          const total = c.items.reduce((s, it) => s + it.price * it.qty, 0);
          const mins = Math.max(0, Math.round((Date.now() - new Date(c.openedAt).getTime()) / 60000));
          return (
            <div key={c.id} className="pdv-card rounded-lg p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="pdv-serif text-2xl" style={{ color: "#C99A4A" }}>#{c.ticketNumber}</div>
                  <div className="text-xs" style={{ color: "#C9B79C" }}>{c.clientName || "Sem nome"} · aberto por {c.openedBy}</div>
                </div>
                <button onClick={() => cancelarComanda(c.id)} title="Cancelar comanda"><Trash2 size={14} color="#C1553D" /></button>
              </div>
              <div className="text-xs mt-2 flex items-center gap-1" style={{ color: "#8A7863" }}>
                <Clock size={11} /> há {mins} min
              </div>
              <div className="space-y-0.5 mt-2 pb-2 border-b" style={{ borderColor: "#4A3B2A" }}>
                {c.items.map((it, i) => (
                  <div key={i} className="flex justify-between text-xs" style={{ color: "#C9B79C" }}>
                    <span>{it.qty}x {it.name}</span>
                    <span className="pdv-mono">{fmtBRL(it.price * it.qty)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between items-center pdv-mono text-lg mt-2" style={{ color: "#F2E9DA" }}>
                <span className="text-xs pdv-serif" style={{ color: "#8A7863" }}>Total</span>
                <span>{fmtBRL(total)}</span>
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={() => startEditar(c)} className="flex-1 py-1.5 rounded text-xs" style={{ background: "#3A2A1F", color: "#C9B79C" }}>+ Itens</button>
                <button onClick={() => onPrint({ type: "ticket", comanda: c, timestamp: c.openedAt })} className="py-1.5 px-2 rounded text-xs" style={{ background: "#3A2A1F", color: "#C9B79C" }} title="Reimprimir senha">🖨</button>
                <button onClick={() => startPagar(c)} className="flex-1 py-1.5 rounded text-xs font-semibold" style={{ background: "#7C8A5C", color: "#1D2314" }}>Pagar</button>
              </div>
            </div>
          );
        })}
        {abertas.length === 0 && (
          <p className="text-sm col-span-full" style={{ color: "#8A7863" }}>Nenhuma comanda aberta no momento.</p>
        )}
      </div>
    </div>
  );
}

/* ---------------- PRODUTOS ---------------- */

function EquipeTab({ funcionarios, setFuncionarios, currentEmployee, config, setConfig }) {
  const [form, setForm] = useState({ name: "", pin: "", role: "funcionario" });
  const [fichas, setFichas] = useState(String(config.maxTickets));
  const add = () => {
    if (!form.name || form.pin.length !== 4) return;
    setFuncionarios([...funcionarios, { id: genId(), name: form.name, pin: form.pin, role: form.role }]);
    setForm({ name: "", pin: "", role: "funcionario" });
  };
  const remove = (id) => setFuncionarios(funcionarios.filter((f) => f.id !== id));
  const isDono = currentEmployee.role === "dono";
  const salvarFichas = () => {
    const n = parseInt(fichas, 10);
    if (n > 0) setConfig({ ...config, maxTickets: n });
  };
  return (
    <div className="space-y-4 max-w-md">
      {isDono && (
        <div className="pdv-card rounded-lg p-4 space-y-2">
          <label className="text-xs block" style={{ color: "#C9B79C" }}>Quantidade de fichas físicas do estabelecimento</label>
          <div className="flex gap-2">
            <input value={fichas} inputMode="numeric" onChange={(e) => setFichas(e.target.value.replace(/\D/g, ""))}
              className="w-24 px-2 py-1.5 rounded text-sm pdv-mono" style={{ background: "#231912", border: "1px solid #4A3B2A", color: "#F2E9DA" }} />
            <button onClick={salvarFichas} className="px-3 py-1.5 rounded text-sm font-medium" style={{ background: "#C99A4A", color: "#231912" }}>Salvar</button>
          </div>
          <p className="text-xs" style={{ color: "#8A7863" }}>Atual: {config.maxTickets} fichas. O número de uma comanda volta a ficar livre assim que ela é paga.</p>
        </div>
      )}
      {isDono && (
        <div className="pdv-card rounded-lg p-4 space-y-2">
          <Field label="Nome" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field label="PIN (4 dígitos)" value={form.pin} onChange={(v) => setForm({ ...form, pin: v.replace(/\D/g, "").slice(0, 4) })} numeric />
          <label className="text-xs block" style={{ color: "#C9B79C" }}>
            Cargo
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="block w-full mt-1 px-2 py-1.5 rounded text-sm" style={{ background: "#231912", border: "1px solid #4A3B2A", color: "#F2E9DA" }}>
              <option value="funcionario">Funcionário</option>
              <option value="dono">Dono (vê o Caixa)</option>
            </select>
          </label>
          <button onClick={add} className="w-full py-2 rounded font-medium" style={{ background: "#C99A4A", color: "#231912" }}>Cadastrar funcionário</button>
        </div>
      )}
      <div className="space-y-2">
        {funcionarios.map((f) => (
          <div key={f.id} className="pdv-card rounded-lg p-3 flex items-center justify-between">
            <span className="text-sm" style={{ color: "#F2E9DA" }}>
              {f.name} {f.role === "dono" && <span className="pdv-mono text-xs" style={{ color: "#C99A4A" }}>· dono</span>}
            </span>
            {isDono && <button onClick={() => remove(f.id)}><Trash2 size={14} color="#C1553D" /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- CAIXA ---------------- */

function CaixaTab({ vendas, filtro, setFiltro, mes, setMes, dia, setDia, saidas, setSaidasAll, todasSaidas, currentEmployee, setComandas, comandas, insumos, setInsumos, onExport, exporting }) {
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmSaida, setConfirmSaida] = useState(null);
  const [saidaForm, setSaidaForm] = useState({ desc: "", value: "", date: todayStr() });
  const excluirVenda = (id) => {
    const venda = comandas.find((c) => c.id === id);
    // Se a venda tinha baixado insumos, devolve ao estoque
    if (venda && venda.consumo && venda.consumo.length) setInsumos(applyConsumo(insumos, venda.consumo, +1));
    setComandas(comandas.filter((c) => c.id !== id));
    setConfirmDelete(null);
  };
  const rotulo = filtro === "mes" ? mes : filtro === "dia" ? dia : filtro === "hoje" ? "hoje" : "total";
  const total = vendas.reduce((s, v) => s + v.total, 0);
  const cmv = vendas.reduce((s, v) => s + v.totalCost, 0);
  const lucroBruto = vendas.reduce((s, v) => s + v.profit, 0);
  const totalSaidas = saidas.reduce((s, x) => s + x.amount, 0);
  const lucroReal = lucroBruto - totalSaidas;
  const porPagamento = PAY_METHODS.reduce((acc, m) => { acc[m] = vendas.filter((v) => v.paymentMethod === m).reduce((s, v) => s + v.total, 0); return acc; }, {});
  const porFuncionario = {};
  vendas.forEach((v) => { porFuncionario[v.closedBy] = (porFuncionario[v.closedBy] || 0) + v.total; });

  const saidaValor = parseMoney(saidaForm.value);
  const saidaOk = saidaForm.desc.trim() && saidaValor > 0;
  const addSaida = () => {
    if (!saidaOk) return;
    const nova = { id: genId(), date: saidaForm.date || todayStr(), desc: saidaForm.desc.trim(), amount: saidaValor, by: currentEmployee.name };
    setSaidasAll([nova, ...todasSaidas]);
    setSaidaForm({ ...saidaForm, desc: "", value: "" });
  };
  const removeSaida = (id) => { setSaidasAll(todasSaidas.filter((x) => x.id !== id)); setConfirmSaida(null); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        {[{ id: "hoje", label: "Hoje" }, { id: "dia", label: "Escolher dia" }, { id: "mes", label: "Mensal" }, { id: "todos", label: "Todo o período" }].map((f) => (
          <button key={f.id} onClick={() => setFiltro(f.id)} className="px-3 py-2 rounded text-sm"
            style={{ background: filtro === f.id ? "#C99A4A" : "#3A2A1F", color: filtro === f.id ? "#231912" : "#C9B79C" }}>{f.label}</button>
        ))}
        {filtro === "dia" && (
          <input type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)}
            className="px-2 py-2 rounded text-sm pdv-mono" style={{ background: "#2F241A", border: "1px solid #4A3B2A", color: "#F2E9DA" }} />
        )}
        {filtro === "mes" && (
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)}
            className="px-2 py-2 rounded text-sm pdv-mono" style={{ background: "#2F241A", border: "1px solid #4A3B2A", color: "#F2E9DA" }} />
        )}
        <button
          onClick={() => onExport(rotulo)}
          disabled={exporting || (vendas.length === 0 && saidas.length === 0)}
          className="ml-auto flex items-center gap-2 px-3 py-2 rounded-lg text-sm disabled:opacity-40"
          style={{ background: "#3A2A1F", color: "#F2E9DA", border: "1px solid #4A3B2A" }}
        >
          <Download size={16} /> {exporting ? "Gerando..." : "Baixar Excel"}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Stat label="Total vendido" value={fmtBRL(total)} color="#F2E9DA" sub={`${vendas.length} comanda(s) paga(s)`} />
        <Stat label="CMV (custo das vendas)" value={fmtBRL(cmv)} color="#E0A36E" sub={total ? `${fmtPct((cmv / total) * 100)} das vendas` : "—"} />
        <Stat label="Lucro bruto" value={fmtBRL(lucroBruto)} color="#7C8A5C" sub="vendas − CMV" />
        <Stat label="Saídas de valores" value={fmtBRL(totalSaidas)} color="#C1553D" sub={`${saidas.length} lançamento(s)`} />
        <Stat label="Lucro real" value={fmtBRL(lucroReal)} color={lucroReal >= 0 ? "#7C8A5C" : "#C1553D"} sub="lucro bruto − saídas" />
        <Stat label="Margem real" value={total ? fmtPct((lucroReal / total) * 100) : "—"} color="#C99A4A" sub="lucro real ÷ vendido" />
      </div>

      <div className="grid grid-cols-3 gap-3">
        {PAY_METHODS.map((m) => (
          <div key={m} className="pdv-card rounded-lg p-3">
            <div className="text-xs" style={{ color: "#C9B79C" }}>{m}</div>
            <div className="pdv-mono text-lg" style={{ color: "#F2E9DA" }}>{fmtBRL(porPagamento[m])}</div>
          </div>
        ))}
      </div>

      {Object.keys(porFuncionario).length > 0 && (
        <div className="pdv-card rounded-lg p-4">
          <h4 className="pdv-serif text-sm mb-2" style={{ color: "#C99A4A" }}>Por funcionário</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {Object.entries(porFuncionario).map(([nome, val]) => (
              <div key={nome} className="text-sm" style={{ color: "#F2E9DA" }}>
                {nome}: <span className="pdv-mono">{fmtBRL(val)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pdv-card rounded-lg p-4 space-y-3">
        <div>
          <h4 className="pdv-serif text-sm" style={{ color: "#C99A4A" }}>Saídas de valores</h4>
          <div className="text-xs" style={{ color: "#8A7863" }}>
            Gastos que não são compra de estoque (luz, água, aluguel...). Saem direto do lucro real. Compras de insumos não entram aqui: o custo delas já está no CMV.
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["Conta de luz", "Água", "Aluguel", "Internet", "Salário", "Manutenção"].map((n) => (
            <button key={n} onClick={() => setSaidaForm({ ...saidaForm, desc: n })} className="text-xs px-2.5 py-1.5 rounded-full"
              style={{ background: "#3A2A1F", color: "#C9B79C" }}>{n}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <div className="col-span-2">
            <Field label="Descrição" value={saidaForm.desc} onChange={(v) => setSaidaForm({ ...saidaForm, desc: v })} placeholder="Ex.: Conta de luz de novembro" />
          </div>
          <Field label="Valor (R$)" value={saidaForm.value} onChange={(v) => setSaidaForm({ ...saidaForm, value: v })} numeric />
          <label className="text-xs" style={{ color: "#C9B79C" }}>
            Data
            <input type="date" value={saidaForm.date} onChange={(e) => setSaidaForm({ ...saidaForm, date: e.target.value })}
              className="block w-full mt-1 px-2 py-2 rounded text-sm pdv-mono" style={inputStyle} />
          </label>
        </div>
        <button onClick={addSaida} disabled={!saidaOk} className="px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-40"
          style={{ background: "#C1553D", color: "#F2E9DA" }}>Lançar saída</button>

        {saidas.length > 0 && (
          <div className="overflow-hidden rounded" style={{ border: "1px solid #4A3B2A" }}>
            <table className="w-full text-sm">
              <tbody>
                {[...saidas].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((x) => (
                  <tr key={x.id} style={{ borderTop: "1px solid #4A3B2A", color: "#F2E9DA" }}>
                    <td className="p-2.5 pdv-mono">{fmtDateBR(x.date)}</td>
                    <td className="p-2.5">{x.desc}</td>
                    <td className="p-2.5 pdv-mono" style={{ color: "#C1553D" }}>− {fmtBRL(x.amount)}</td>
                    <td className="p-2.5 hidden sm:table-cell" style={{ color: "#C9B79C" }}>{x.by}</td>
                    <td className="p-2.5 text-right">
                      {confirmSaida === x.id ? (
                        <div className="flex gap-1 justify-end">
                          <button onClick={() => removeSaida(x.id)} className="text-xs px-2 py-1.5 rounded" style={{ background: "#C1553D", color: "#F2E9DA" }}>Apagar</button>
                          <button onClick={() => setConfirmSaida(null)} className="text-xs px-2 py-1.5 rounded" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Não</button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmSaida(x.id)} title="Apagar saída"><Trash2 size={14} color="#C1553D" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {saidas.length === 0 && <div className="text-xs" style={{ color: "#8A7863" }}>Nenhuma saída neste período.</div>}
      </div>

      <div className="pdv-card rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr style={{ color: "#C99A4A" }} className="text-left">
            <th className="p-3">Ticket</th><th className="p-3">Hora</th><th className="p-3">Itens</th><th className="p-3">Pagamento</th><th className="p-3">Funcionário</th><th className="p-3">Total</th><th className="p-3">Lucro</th><th className="p-3"></th>
          </tr></thead>
          <tbody>
            {[...vendas].sort((a, b) => new Date(b.closedAt) - new Date(a.closedAt)).map((v) => (
              <tr key={v.id} style={{ borderTop: "1px solid #4A3B2A", color: "#F2E9DA" }}>
                <td className="p-3 pdv-mono">#{v.ticketNumber}</td>
                <td className="p-3 pdv-mono">{new Date(v.closedAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                <td className="p-3" style={{ color: "#C9B79C" }}>{v.items.map((it) => `${it.qty}x ${it.name}`).join(", ")}</td>
                <td className="p-3">{v.paymentMethod}</td>
                <td className="p-3" style={{ color: "#C9B79C" }}>{v.closedBy}</td>
                <td className="p-3 pdv-mono">{fmtBRL(v.total)}</td>
                <td className="p-3 pdv-mono" style={{ color: "#7C8A5C" }}>{fmtBRL(v.profit)}</td>
                <td className="p-3">
                  {confirmDelete === v.id ? (
                    <div className="flex gap-1">
                      <button onClick={() => excluirVenda(v.id)} className="text-xs px-2 py-1 rounded" style={{ background: "#C1553D", color: "#F2E9DA" }}>Confirmar</button>
                      <button onClick={() => setConfirmDelete(null)} className="text-xs px-2 py-1 rounded" style={{ background: "#3A2A1F", color: "#C9B79C" }}>Cancelar</button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmDelete(v.id)} title="Excluir esta venda"><Trash2 size={14} color="#C1553D" /></button>
                  )}
                </td>
              </tr>
            ))}
            {vendas.length === 0 && (
              <tr><td colSpan={8} className="p-4 text-center" style={{ color: "#8A7863" }}>Nenhuma comanda paga neste período.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- SHARED UI ---------------- */

function ReceiptPrint({ data }) {
  if (!data) return <div className="pdv-receipt-print" />;
  const now = new Date(data.timestamp || Date.now());
  const dataHora = now.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

  if (data.type === "ticket") {
    const c = data.comanda;
    const total = c.items.reduce((s, it) => s + it.price * it.qty, 0);
    return (
      <div className="pdv-receipt-print">
        <div style={{ textAlign: "center", fontWeight: 700, fontSize: "14px" }}>PAUSA CAFÉ</div>
        <div style={{ textAlign: "center", fontSize: "10px", marginBottom: "6px" }}>{dataHora}</div>
        <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />
        <div style={{ textAlign: "center", fontSize: "11px", marginTop: "6px" }}>SENHA</div>
        <div style={{ textAlign: "center", fontWeight: 700, fontSize: "42px", lineHeight: 1 }}>#{c.ticketNumber}</div>
        {c.clientName && (
          <div style={{ textAlign: "center", fontSize: "11px", marginTop: "4px" }}>{c.clientName}</div>
        )}
        <div style={{ borderTop: "1px dashed #000", margin: "8px 0 4px" }} />
        {c.items.map((it, i) => (
          <div key={i} style={{ fontSize: "11px", display: "flex", justifyContent: "space-between" }}>
            <span>{it.qty}x {it.name}</span>
            <span>{fmtBRL(it.price * it.qty)}</span>
          </div>
        ))}
        <div style={{ borderTop: "1px dashed #000", margin: "6px 0" }} />
        <div style={{ fontSize: "13px", fontWeight: 700, display: "flex", justifyContent: "space-between" }}>
          <span>TOTAL</span><span>{fmtBRL(total)}</span>
        </div>
        <div style={{ borderTop: "1px dashed #000", margin: "8px 0 4px" }} />
        <div style={{ textAlign: "center", fontSize: "10px" }}>Guarde este número para pagar</div>
      </div>
    );
  }

  // type === "comprovante"
  const c = data.comanda;
  const total = c.items.reduce((s, it) => s + it.price * it.qty, 0);
  return (
    <div className="pdv-receipt-print">
      <div style={{ textAlign: "center", fontWeight: 700, fontSize: "14px" }}>PAUSA CAFÉ</div>
      <div style={{ textAlign: "center", fontSize: "10px", marginBottom: "6px" }}>{dataHora}</div>
      <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />
      <div style={{ fontSize: "11px" }}>Comanda #{c.ticketNumber} {c.clientName ? `· ${c.clientName}` : ""}</div>
      <div style={{ borderTop: "1px dashed #000", margin: "6px 0" }} />
      {c.items.map((it, i) => (
        <div key={i} style={{ fontSize: "11px", display: "flex", justifyContent: "space-between" }}>
          <span>{it.qty}x {it.name}</span>
          <span>{fmtBRL(it.price * it.qty)}</span>
        </div>
      ))}
      <div style={{ borderTop: "1px dashed #000", margin: "6px 0" }} />
      <div style={{ fontSize: "13px", fontWeight: 700, display: "flex", justifyContent: "space-between" }}>
        <span>TOTAL</span><span>{fmtBRL(total)}</span>
      </div>
      <div style={{ fontSize: "10px", marginTop: "2px" }}>Pagamento: {c.paymentMethod || "-"}</div>
      <div style={{ borderTop: "1px dashed #000", margin: "8px 0 4px" }} />
      <div style={{ textAlign: "center", fontSize: "10px" }}>Obrigado, volte sempre!</div>
    </div>
  );
}

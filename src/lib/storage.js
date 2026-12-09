import { supabase } from "./supabaseClient";

// Modo teste: com VITE_DATA_PREFIX=teste- (só no .env local), tudo é lido e gravado em chaves
// separadas ("teste-cafeteria-..."), então o sistema real nunca é tocado.
export const DATA_PREFIX = import.meta.env.VITE_DATA_PREFIX || "";
export const TEST_MODE = DATA_PREFIX !== "";

export async function loadShared(key, seed) {
  const { data, error } = await supabase
    .from("pdv_data")
    .select("value")
    .eq("key", DATA_PREFIX + key)
    .maybeSingle();
  if (error || !data) return seed;
  return data.value;
}

export async function saveShared(key, value) {
  const { error } = await supabase
    .from("pdv_data")
    .upsert({ key: DATA_PREFIX + key, value, updated_at: new Date().toISOString() });
  if (error) console.error("Erro ao salvar", key, error);
}

// Mantém todos os aparelhos sincronizados em tempo real (sem precisar recarregar a página)
export function subscribeShared(onChange) {
  const channel = supabase
    .channel("pdv_data_changes" + DATA_PREFIX)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "pdv_data" },
      (payload) => {
        const row = payload.new;
        if (!row || !row.key) return;
        if (DATA_PREFIX) {
          if (row.key.startsWith(DATA_PREFIX)) onChange(row.key.slice(DATA_PREFIX.length), row.value);
        } else if (!row.key.startsWith("teste-")) {
          onChange(row.key, row.value);
        }
      }
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}

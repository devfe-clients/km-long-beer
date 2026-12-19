import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { hojeISO, intervaloPeriodo, type Periodo } from "@/lib/domain";
import { Button, Input, Select } from "./ui";

export function useSeletorPeriodo(inicial: Periodo = "hoje") {
  const hoje = hojeISO();
  const [periodo, setPeriodo] = useState<Periodo>(inicial);
  const [de, setDe] = useState(hoje);
  const [ate, setAte] = useState(hoje);
  const intervalo = useMemo(() => intervaloPeriodo(periodo, { de, ate }, hoje), [periodo, de, ate, hoje]);
  return { periodo, setPeriodo, de, setDe, ate, setAte, hoje, intervalo };
}

export function SeletorPeriodo({ seletor, carregando, atualizar }: { seletor: ReturnType<typeof useSeletorPeriodo>; carregando: boolean; atualizar: () => void }) {
  const { periodo, setPeriodo, de, setDe, ate, setAte, hoje } = seletor;
  // Campo limpo ou data incompleta não dispara consulta.
  const mudar = (definir: (v: string) => void) => (e: { target: { value: string } }) => { if (/^20\d{2}-\d{2}-\d{2}$/.test(e.target.value)) definir(e.target.value); };
  return <div className="flex flex-wrap items-center gap-2">
    <Select value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} className="w-44" aria-label="Período">
      <option value="hoje">Hoje</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="mes">Mês atual</option><option value="personalizado">Personalizado</option>
    </Select>
    {periodo === "personalizado" && <>
      <Input type="date" className="w-40" aria-label="Data inicial" value={de} max={hoje} onChange={mudar(setDe)} />
      <Input type="date" className="w-40" aria-label="Data final" value={ate} max={hoje} onChange={mudar(setAte)} />
    </>}
    <Button variant="ghost" size="icon" onClick={atualizar} disabled={carregando} aria-label="Atualizar período"><RefreshCw className={`size-4 ${carregando ? "animate-spin" : ""}`} /></Button>
  </div>;
}

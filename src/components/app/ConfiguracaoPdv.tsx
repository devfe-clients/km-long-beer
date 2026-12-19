import { useState, type FormEvent } from "react";
import { KeyRound, Save } from "lucide-react";
import { toast } from "sonner";
import type { Taxas } from "@/lib/domain";
import { useApp } from "@/lib/store";
import { Badge, Button, Field, Input, Modal } from "./ui";

const CAMPOS: [keyof Taxas, string][] = [["debito", "Débito (%)"], ["credito", "Crédito à vista (%)"], ["creditoParcelado", "Crédito parcelado (%)"], ["pix", "PIX (%)"]];
const numero = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : NaN);

/** Montado só quando aberto, para partir sempre dos valores salvos. */
export function ConfiguracaoPdv({ onClose }: { onClose: () => void }) {
  const { dados, ocupado, salvarConfiguracao, definirPin } = useApp();
  const { taxas, limiteSangriaSemPin, pinDefinido } = dados.configuracao;
  const [form, setForm] = useState(() => Object.fromEntries(CAMPOS.map(([c]) => [c, String(taxas[c])])) as Record<keyof Taxas, string>);
  const [limite, setLimite] = useState(String(limiteSangriaSemPin));
  const [pin, setPin] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const r = await salvarConfiguracao({ taxas: { pix: numero(form.pix), debito: numero(form.debito), credito: numero(form.credito), creditoParcelado: numero(form.creditoParcelado) }, limiteSangriaSemPin: numero(limite) });
    setEnviando(false);
    if (!r.ok) toast.error(r.erro); else { toast.success("Taxas e limite salvos. Valem para as próximas vendas."); onClose(); }
  }
  async function salvarPin(e: FormEvent) {
    e.preventDefault();
    if (pin !== confirmacao) { toast.error("Os dois PINs não são iguais."); return; }
    setEnviando(true);
    const r = await definirPin(pin);
    setEnviando(false);
    if (!r.ok) toast.error(r.erro); else { toast.success("PIN de autorização salvo."); setPin(""); setConfirmacao(""); }
  }
  const digitos = (definir: (v: string) => void) => (e: { target: { value: string } }) => definir(e.target.value.replace(/\D/g, ""));

  return <Modal open onClose={onClose} title="Taxas e segurança" description="Somente a proprietária vê e altera estes dados.">
    <form onSubmit={salvar} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">{CAMPOS.map(([campo, rotulo]) => <Field key={campo} label={rotulo}><Input required type="number" inputMode="decimal" min="0" max="30" step="0.01" value={form[campo]} onChange={(e) => setForm({ ...form, [campo]: e.target.value })} /></Field>)}</div>
      <Field label="Sangria exige PIN a partir de (R$)" hint="Soma as retiradas do funcionário no mesmo turno."><Input required type="number" inputMode="decimal" min="0" step="0.01" value={limite} onChange={(e) => setLimite(e.target.value)} /></Field>
      <p className="text-xs text-muted-foreground">Confira as taxas no contrato da sua maquininha. Vendas já feitas não mudam.</p>
      <Button size="lg" type="submit" className="w-full" disabled={enviando || ocupado}><Save className="size-5" />Salvar taxas e limite</Button>
    </form>
    <form onSubmit={salvarPin} className="mt-6 space-y-4 border-t pt-5">
      <div className="flex items-center justify-between"><p className="font-bold">PIN de autorização</p><Badge tone={pinDefinido ? "success" : "warning"}>{pinDefinido ? "Cadastrado" : "Não cadastrado"}</Badge></div>
      <p className="text-xs text-muted-foreground">Libera desconto acima de 10%, cancelamento e sangria alta no caixa do funcionário. Prefira 6 dígitos.</p>
      <div className="grid grid-cols-2 gap-3"><Field label="Novo PIN"><Input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={digitos(setPin)} /></Field><Field label="Repita o PIN"><Input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={confirmacao} onChange={digitos(setConfirmacao)} /></Field></div>
      <Button variant="secondary" size="lg" type="submit" className="w-full" disabled={enviando || (pin.length !== 4 && pin.length !== 6)}><KeyRound className="size-5" />{pinDefinido ? "Trocar PIN" : "Cadastrar PIN"}</Button>
    </form>
  </Modal>;
}

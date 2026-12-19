import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { firebaseConfigurado } from "@/lib/firebase";
import { PIN_DEMO, type Resultado } from "@/lib/store";
import { Button, Field, Input, Modal } from "./ui";

type Pedido = { motivo: string; tentar: (pin: string) => Promise<Resultado>; resolver: (r: Resultado) => void };

/** Executa a ação e, se o servidor exigir, pede o PIN e repete. Quem decide se precisa é o servidor. */
export function useAutorizacao() {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  async function comAutorizacao(tentar: (pin?: string) => Promise<Resultado>): Promise<Resultado> {
    const r = await tentar();
    if (r.codigo !== "PIN_NECESSARIO") return r;
    return new Promise((resolver) => setPedido({ motivo: r.erro ?? "", tentar, resolver }));
  }
  return { comAutorizacao, modalPin: pedido && <PinModal pedido={pedido} fechar={() => setPedido(null)} /> };
}

function PinModal({ pedido, fechar }: { pedido: Pedido; fechar: () => void }) {
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  async function confirmar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true); setErro("");
    const r = await pedido.tentar(pin);
    setEnviando(false); setPin("");
    if (r.codigo?.startsWith("PIN_")) { setErro(r.erro ?? "PIN incorreto."); return; }
    pedido.resolver(r); fechar();
  }
  function cancelar() {
    if (enviando) return;
    pedido.resolver({ ok: false, erro: "Autorização cancelada." }); fechar();
  }
  return <Modal open onClose={cancelar} title="Autorização da proprietária" description={pedido.motivo}>
    <form onSubmit={confirmar} className="space-y-4">
      <Field label="PIN da proprietária" {...(firebaseConfigurado ? {} : { hint: `Demonstração: o PIN inicial é ${PIN_DEMO}.` })}>
        <Input autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="4 ou 6 dígitos" className="text-center text-2xl tracking-[0.5em]" />
      </Field>
      {erro && <p role="alert" className="text-sm font-bold text-destructive">{erro}</p>}
      <Button size="lg" type="submit" className="w-full" disabled={enviando || (pin.length !== 4 && pin.length !== 6)}><ShieldCheck className="size-5" />{enviando ? "Conferindo…" : "Autorizar"}</Button>
    </form>
  </Modal>;
}

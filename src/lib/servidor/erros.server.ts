/** Erro cuja mensagem pode ser mostrada a quem usa o sistema. */
export class ErroApi extends Error {
  constructor(readonly status: number, message: string, readonly codigo?: string) {
    super(message);
  }
}

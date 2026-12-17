import type { DadosLoja, Usuario, Venda } from '../src/lib/domain';
export function applyOperation(input: {id:string;lojaId:string;acao:string;payload:unknown}, state:DadosLoja, user:Usuario, now:string):{dados:DadosLoja;result:{ok:boolean;erro?:string;venda?:Venda}};

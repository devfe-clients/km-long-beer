import type { z } from 'zod';
import type { ConfiguracaoLoja, DadosLoja, Pagamento, Taxas, Usuario, Venda } from '../src/lib/domain';
export type Operacao = {id:string;lojaId:string;acao:string;payload:unknown};
export type ResultadoOperacao = {ok:boolean;erro?:string;venda?:Venda};
export const CONFIGURACAO_PADRAO: ConfiguracaoLoja;
export const LIMITE_DESCONTO: number;
export const ACOES_COM_PIN: Set<string>;
export const envelope: z.ZodType<{id:string;lojaId:string;acao:string;payload?:unknown}>;
export const schemaConfiguracao: z.ZodType<Omit<ConfiguracaoLoja,'pinDefinido'>>;
export const schemaPin: z.ZodType<string>;
export class PinNecessario extends Error { codigo: 'PIN_NECESSARIO' }
export function percentualTaxa(taxas:Taxas,pagamento:Pagamento,parcelas?:number):number;
export function applyOperation(input:Operacao, state:DadosLoja, user:Usuario, now:string, contexto?:{configuracao?:ConfiguracaoLoja|undefined;pinValidado?:boolean}):{dados:DadosLoja;result:ResultadoOperacao};

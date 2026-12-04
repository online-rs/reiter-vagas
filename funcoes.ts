import { supabase } from './supabase';

export interface Funcao {
  id: number;
  nome: string;
  tipo_cargo: string;
  ativa: boolean;
  criado_por: string | null;
  criado_em: string;
  alterado_por: string | null;
  alterado_em: string;
}

export const TIPOS_CARGO = ['Outras Funções', 'Motorista'];

/** Padrão de gravação: MAIÚSCULAS, sem espaços sobrando (o banco também força isso). */
export const formatarNomeFuncao = (nome: string) =>
  nome.replace(/\s+/g, ' ').trim().toUpperCase();

/** Para comparar/buscar: sem acentos, maiúsculas, espaços únicos. */
export const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

/** Nome sem o nível no final (I, II, III...) e sem a modalidade depois do " - ". */
const base = (nomeNormalizado: string) =>
  nomeNormalizado
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s+(I{1,3}|IV|V|L{1,3})$/, '')
    .trim();

const distancia = (a: string, b: string) => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const atual = linha[j];
      linha[j] = Math.min(
        linha[j] + 1,
        linha[j - 1] + 1,
        anterior + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      anterior = atual;
    }
  }
  return linha[b.length];
};

/** Funções com o mesmo nome (ignorando acentos/maiúsculas), se houver. */
export const funcaoIgual = (nome: string, funcoes: Funcao[]) => {
  const n = normalizar(nome);
  return funcoes.find(f => normalizar(f.nome) === n) || null;
};

/**
 * Funções parecidas com o nome digitado: variações de nível/modalidade
 * (ARMAZENISTA x ARMAZENISTA II) e erros de digitação (ARMZENISTA).
 * Serve só de aviso: não impede criar.
 */
export const funcoesParecidas = (nome: string, funcoes: Funcao[], limite = 6) => {
  const n = normalizar(nome);
  if (n.length < 3) return [];
  const b = base(n);
  return funcoes
    .filter(f => {
      const fn = normalizar(f.nome);
      if (fn === n) return false;
      const fb = base(fn);
      return (
        fb === b ||
        (n.length >= 4 && (fn.includes(n) || n.includes(fn))) ||
        distancia(fn, n) <= 2 ||
        distancia(fb, b) <= 2
      );
    })
    .slice(0, limite);
};

export const buscarFuncoes = async (somenteAtivas = false) => {
  let query = supabase.from('funcoes').select('*').order('nome', { ascending: true });
  if (somenteAtivas) query = query.eq('ativa', true);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Funcao[];
};

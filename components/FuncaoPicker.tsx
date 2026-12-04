import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { User } from '../types';
import {
  Funcao,
  TIPOS_CARGO,
  buscarFuncoes,
  formatarNomeFuncao,
  funcaoIgual,
  funcoesParecidas,
  normalizar
} from '../funcoes';
import { Search, Plus, X, Loader2, AlertCircle, AlertTriangle, Check, Briefcase, RotateCcw, ChevronDown, Flame } from 'lucide-react';

interface FuncaoPickerProps {
  user: User;
  value: string;
  onSelect: (funcao: { nome: string; tipo_cargo: string }) => void;
  className?: string;
}

const FuncaoPicker: React.FC<FuncaoPickerProps> = ({ user, value, onSelect, className }) => {
  const [open, setOpen] = useState(false);
  const [modo, setModo] = useState<'buscar' | 'criar'>('buscar');
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [maisUsadas, setMaisUsadas] = useState<{ id: number; nome: string; tipo_cargo: string; total: number }[]>([]);
  const [loading, setLoading] = useState(false);
  const [busca, setBusca] = useState('');
  const [novoNome, setNovoNome] = useState('');
  const [novoTipo, setNovoTipo] = useState(TIPOS_CARGO[0]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const buscaRef = useRef<HTMLInputElement>(null);

  const carregar = async () => {
    setLoading(true);
    setErro(null);
    try {
      const [lista, top] = await Promise.all([
        buscarFuncoes(false),
        supabase.rpc('funcoes_mais_usadas', { limite: 3 })
      ]);
      setFuncoes(lista);
      if (top.error) console.error('Erro ao buscar funções mais usadas:', top.error);
      setMaisUsadas(top.data || []);
    } catch (e: any) {
      setErro('Não foi possível carregar as funções: ' + (e?.message || e));
    }
    setLoading(false);
  };

  const abrir = () => {
    setOpen(true);
    setModo('buscar');
    setBusca('');
    setErro(null);
    carregar();
  };

  useEffect(() => {
    if (open && modo === 'buscar') setTimeout(() => buscaRef.current?.focus(), 50);
  }, [open, modo]);

  const ativas = useMemo(() => funcoes.filter(f => f.ativa), [funcoes]);

  const resultado = useMemo(() => {
    const termo = normalizar(busca);
    if (!termo) return ativas;
    const partes = termo.split(' ');
    return ativas.filter(f => {
      const n = normalizar(f.nome);
      return partes.every(p => n.includes(p));
    });
  }, [busca, ativas]);

  const escolher = (f: { nome: string; tipo_cargo: string }) => {
    onSelect({ nome: f.nome, tipo_cargo: f.tipo_cargo });
    setOpen(false);
  };

  const irParaCriar = () => {
    setNovoNome(formatarNomeFuncao(busca));
    setNovoTipo(TIPOS_CARGO[0]);
    setErro(null);
    setModo('criar');
  };

  // Checagens do nome novo
  const nomeFormatado = formatarNomeFuncao(novoNome);
  const igual = nomeFormatado ? funcaoIgual(nomeFormatado, funcoes) : null;
  const parecidas = useMemo(
    () => (nomeFormatado ? funcoesParecidas(nomeFormatado, funcoes) : []),
    [nomeFormatado, funcoes]
  );

  const criar = async () => {
    if (!nomeFormatado || igual) return;
    setSalvando(true);
    setErro(null);
    const { data, error } = await supabase
      .from('funcoes')
      .insert([{ nome: nomeFormatado, tipo_cargo: novoTipo, criado_por: user.username }])
      .select()
      .single();
    setSalvando(false);
    if (error) {
      setErro(
        error.code === '23505'
          ? 'Essa função já existe. Atualize a lista e selecione-a.'
          : 'Erro ao criar função: ' + error.message
      );
      return;
    }
    escolher(data as Funcao);
  };

  const reativar = async (f: Funcao) => {
    setSalvando(true);
    setErro(null);
    const { error } = await supabase.from('funcoes').update({ ativa: true }).eq('id', f.id);
    setSalvando(false);
    if (error) {
      setErro('Erro ao reativar: ' + error.message);
      return;
    }
    escolher(f);
  };

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className={`${className || ''} flex items-center justify-between text-left`}
      >
        <span className={value ? 'text-black' : 'text-gray-400 font-bold'}>
          {value || 'Clique para buscar a função...'}
        </span>
        <ChevronDown size={16} className="text-gray-400 shrink-0 ml-2" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="bg-white w-full max-w-xl rounded-[32px] shadow-2xl overflow-hidden border-t-[10px] border-black flex flex-col max-h-[85vh] animate-in fade-in zoom-in duration-200">
            <div className="px-8 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
              <h2 className="text-lg font-black uppercase tracking-tighter flex items-center space-x-3">
                {modo === 'buscar'
                  ? <><Briefcase size={22} className="text-[#e31e24]" /><span>Selecionar Função</span></>
                  : <><Plus size={22} className="text-[#41a900]" /><span>Nova Função</span></>}
              </h2>
              <button type="button" onClick={() => setOpen(false)} className="text-gray-300 hover:text-black transition-colors">
                <X size={28} />
              </button>
            </div>

            {erro && (
              <div className="mx-8 mt-5 p-3 bg-red-50 border-l-4 border-[#e31e24] text-red-700 text-[11px] font-bold flex items-center space-x-2 rounded-xl">
                <AlertCircle size={16} className="shrink-0" />
                <span>{erro}</span>
              </div>
            )}

            {modo === 'buscar' ? (
              <>
                <div className="px-8 pt-5 shrink-0">
                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      ref={buscaRef}
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (resultado.length === 1) escolher(resultado[0]);
                        }
                      }}
                      placeholder="Digite parte do nome. Ex: carreta, conferente..."
                      className="w-full pl-12 pr-4 py-3 rounded-2xl border-2 border-gray-200 focus:border-black focus:outline-none font-bold text-sm"
                    />
                  </div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mt-3 ml-1">
                    {loading ? 'Carregando...' : `${resultado.length} função(ões) encontrada(s)`}
                  </p>
                </div>

                {!busca.trim() && !loading && maisUsadas.length > 0 && (
                  <div className="px-8 pt-4 shrink-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2 ml-1 flex items-center space-x-1.5">
                      <Flame size={12} className="text-[#e31e24]" /><span>Mais usadas</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {maisUsadas.map(f => (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => escolher(f)}
                          className="px-3 py-3 bg-black text-white hover:bg-[#e31e24] rounded-xl text-left transition-all"
                        >
                          <span className="block text-[11px] font-black leading-tight">{f.nome}</span>
                          <span className="block text-[9px] font-bold text-[#41a900] mt-1 uppercase tracking-wider">{f.tipo_cargo}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto px-8 py-3 space-y-1.5 min-h-[120px]">
                  {loading ? (
                    <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[#e31e24]" size={32} /></div>
                  ) : resultado.length === 0 ? (
                    <div className="text-center py-8 text-gray-400 text-xs font-bold">
                      Nenhuma função encontrada{busca ? <> para <span className="text-black">"{busca}"</span></> : ''}.
                    </div>
                  ) : (
                    resultado.map(f => {
                      const selecionada = normalizar(f.nome) === normalizar(value);
                      return (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => escolher(f)}
                          className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 text-left transition-all ${selecionada ? 'border-black bg-gray-50' : 'border-transparent hover:border-gray-200 hover:bg-gray-50'}`}
                        >
                          <span className="text-xs font-black text-black">{f.nome}</span>
                          <span className="flex items-center space-x-2 shrink-0 ml-3">
                            <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${f.tipo_cargo === 'Motorista' ? 'bg-red-50 text-[#e31e24]' : 'bg-gray-100 text-gray-500'}`}>
                              {f.tipo_cargo}
                            </span>
                            {selecionada && <Check size={16} className="text-[#41a900]" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="px-8 py-5 border-t border-gray-100 bg-white shrink-0">
                  <button
                    type="button"
                    onClick={irParaCriar}
                    className="w-full py-3.5 border-2 border-dashed border-gray-300 rounded-2xl text-gray-500 hover:text-black hover:border-black font-black text-xs uppercase tracking-widest flex items-center justify-center space-x-2 transition-all"
                  >
                    <Plus size={16} strokeWidth={3} />
                    <span>Nova função{busca.trim() ? `: "${formatarNomeFuncao(busca)}"` : ''}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto px-8 py-5 space-y-5">
                <div>
                  <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Nome da função</label>
                  <input
                    autoFocus
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value.toUpperCase())}
                    placeholder="EX: ARMAZENISTA II"
                    className="w-full px-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:border-black focus:outline-none text-black font-black text-sm uppercase"
                  />
                  <p className="text-[10px] font-bold text-gray-400 mt-1.5 ml-1">Será salva como: <span className="text-black">{nomeFormatado || '—'}</span></p>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Tipo de cargo</label>
                  <select
                    value={novoTipo}
                    onChange={(e) => setNovoTipo(e.target.value)}
                    className="w-full px-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:border-black focus:outline-none text-black font-bold text-xs"
                  >
                    {TIPOS_CARGO.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>

                {igual && igual.ativa && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-2xl space-y-3">
                    <p className="text-[11px] font-black text-red-700 flex items-center space-x-2">
                      <AlertCircle size={16} /><span>Essa função já existe. Não é possível criar outra igual.</span>
                    </p>
                    <button type="button" onClick={() => escolher(igual)} className="px-4 py-2 bg-black text-[#41a900] rounded-xl text-[10px] font-black uppercase tracking-widest">
                      Usar {igual.nome}
                    </button>
                  </div>
                )}

                {igual && !igual.ativa && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-3">
                    <p className="text-[11px] font-black text-amber-800 flex items-center space-x-2">
                      <AlertTriangle size={16} /><span>Essa função existe, mas está desativada.</span>
                    </p>
                    <button type="button" disabled={salvando} onClick={() => reativar(igual)} className="px-4 py-2 bg-black text-[#41a900] rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center space-x-2 disabled:opacity-50">
                      <RotateCcw size={14} /><span>Reativar e usar {igual.nome}</span>
                    </button>
                  </div>
                )}

                {!igual && parecidas.length > 0 && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-3">
                    <p className="text-[11px] font-black text-amber-800 flex items-center space-x-2">
                      <AlertTriangle size={16} /><span>Já existem funções parecidas. Confira se não é uma delas:</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {parecidas.map(f => (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => (f.ativa ? escolher(f) : reativar(f))}
                          className="px-3 py-1.5 bg-white border border-amber-300 hover:border-black rounded-lg text-[10px] font-black text-black"
                          title={f.ativa ? 'Usar esta função' : 'Reativar e usar esta função'}
                        >
                          Usar {f.nome}{!f.ativa ? ' (desativada)' : ''}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] font-bold text-amber-700">Se for mesmo uma função diferente (ex: outro nível), pode criar normalmente.</p>
                  </div>
                )}

                <div className="flex space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => { setModo('buscar'); setErro(null); }}
                    className="flex-1 py-3.5 border-2 border-gray-100 rounded-2xl text-gray-400 hover:text-black hover:border-black font-black text-[10px] uppercase tracking-widest"
                  >
                    Voltar à busca
                  </button>
                  <button
                    type="button"
                    disabled={!nomeFormatado || !!igual || salvando}
                    onClick={criar}
                    className="flex-[2] py-3.5 bg-black text-[#41a900] rounded-2xl hover:bg-[#e31e24] hover:text-white font-black text-[10px] uppercase tracking-widest flex items-center justify-center space-x-2 disabled:opacity-40 transition-all"
                  >
                    {salvando ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} strokeWidth={3} />}
                    <span>{parecidas.length > 0 && !igual ? 'Criar mesmo assim' : 'Criar função'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default FuncaoPicker;

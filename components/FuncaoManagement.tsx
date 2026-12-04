import React, { useEffect, useMemo, useState } from 'react';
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
import {
  ArrowLeft, Plus, Edit, Save, X, Search, Loader2, AlertCircle, AlertTriangle,
  Briefcase, History, Power, RotateCcw
} from 'lucide-react';

interface FuncaoManagementProps {
  user: User;
  onBack: () => void;
}

interface HistoricoRow {
  id: number;
  funcao_id: number;
  acao: string;
  usuario: string | null;
  dados_antigos: Partial<Funcao> | null;
  dados_novos: Partial<Funcao> | null;
  criado_em: string;
}

type Filtro = 'ativas' | 'inativas' | 'todas';

const fmtData = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

const corAcao: Record<string, string> = {
  CRIOU: 'bg-green-50 text-[#41a900]',
  ALTEROU: 'bg-blue-50 text-blue-600',
  DESATIVOU: 'bg-red-50 text-[#e31e24]',
  REATIVOU: 'bg-amber-50 text-amber-700',
  EXCLUIU: 'bg-gray-200 text-gray-700'
};

const descreverMudanca = (h: HistoricoRow) => {
  const a = h.dados_antigos || {};
  const n = h.dados_novos || {};
  if (h.acao === 'CRIOU') return `${n.nome} (${n.tipo_cargo})`;
  const partes: string[] = [];
  if (a.nome !== n.nome) partes.push(`Nome: ${a.nome} → ${n.nome}`);
  if (a.tipo_cargo !== n.tipo_cargo) partes.push(`Tipo: ${a.tipo_cargo} → ${n.tipo_cargo}`);
  if (a.ativa !== n.ativa) partes.push(n.ativa ? 'Reativada' : 'Desativada');
  return partes.join(' · ') || '—';
};

const FuncaoManagement: React.FC<FuncaoManagementProps> = ({ user, onBack }) => {
  const isAdmin = user.role === 'admin';
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('ativas');
  const [erroLista, setErroLista] = useState<string | null>(null);

  // Modal de edição/criação
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Funcao | null>(null);
  const [formNome, setFormNome] = useState('');
  const [formTipo, setFormTipo] = useState(TIPOS_CARGO[0]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Histórico
  const [historicoDe, setHistoricoDe] = useState<Funcao | null>(null);
  const [historico, setHistorico] = useState<HistoricoRow[]>([]);
  const [historicoLoading, setHistoricoLoading] = useState(false);

  const carregar = async () => {
    setLoading(true);
    setErroLista(null);
    try {
      setFuncoes(await buscarFuncoes(false));
    } catch (e: any) {
      setErroLista('Erro ao carregar funções: ' + (e?.message || e));
    }
    setLoading(false);
  };

  useEffect(() => { carregar(); }, []);

  const lista = useMemo(() => {
    const termo = normalizar(busca);
    return funcoes.filter(f => {
      if (filtro === 'ativas' && !f.ativa) return false;
      if (filtro === 'inativas' && f.ativa) return false;
      if (!termo) return true;
      const n = normalizar(f.nome);
      return termo.split(' ').every(p => n.includes(p));
    });
  }, [funcoes, busca, filtro]);

  const contagem = useMemo(() => ({
    ativas: funcoes.filter(f => f.ativa).length,
    inativas: funcoes.filter(f => !f.ativa).length,
    todas: funcoes.length
  }), [funcoes]);

  const abrirModal = (f?: Funcao) => {
    setErro(null);
    setEditando(f || null);
    setFormNome(f ? f.nome : '');
    setFormTipo(f ? f.tipo_cargo : TIPOS_CARGO[0]);
    setModalAberto(true);
  };

  const nomeFormatado = formatarNomeFuncao(formNome);
  const outras = useMemo(() => funcoes.filter(f => f.id !== editando?.id), [funcoes, editando]);
  const igual = nomeFormatado ? funcaoIgual(nomeFormatado, outras) : null;
  const parecidas = useMemo(
    () => (nomeFormatado ? funcoesParecidas(nomeFormatado, outras) : []),
    [nomeFormatado, outras]
  );

  const salvar = async () => {
    if (!nomeFormatado || igual) return;
    setSalvando(true);
    setErro(null);
    const { error } = editando
      ? await supabase.from('funcoes')
          .update({ nome: nomeFormatado, tipo_cargo: formTipo, alterado_por: user.username })
          .eq('id', editando.id)
      : await supabase.from('funcoes')
          .insert([{ nome: nomeFormatado, tipo_cargo: formTipo, criado_por: user.username }]);
    setSalvando(false);
    if (error) {
      setErro(error.code === '23505' ? 'Já existe uma função com esse nome.' : 'Erro ao salvar: ' + error.message);
      return;
    }
    setModalAberto(false);
    carregar();
  };

  const alternarAtiva = async (f: Funcao) => {
    if (f.ativa && !window.confirm(`Desativar a função "${f.nome}"?\n\nEla deixa de aparecer na abertura de vagas. As vagas que já usam esse nome não mudam.`)) return;
    const { error } = await supabase.from('funcoes')
      .update({ ativa: !f.ativa, alterado_por: user.username })
      .eq('id', f.id);
    if (error) {
      alert('Erro: ' + error.message);
      return;
    }
    carregar();
  };

  const abrirHistorico = async (f: Funcao) => {
    setHistoricoDe(f);
    setHistorico([]);
    setHistoricoLoading(true);
    const { data, error } = await supabase
      .from('funcoes_historico')
      .select('*')
      .eq('funcao_id', f.id)
      .order('criado_em', { ascending: false });
    if (error) console.error('Erro ao carregar histórico:', error);
    setHistorico((data || []) as HistoricoRow[]);
    setHistoricoLoading(false);
  };

  const th = 'px-6 py-4 text-left text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]';

  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col font-sans">
      <header className="bg-black text-white px-8 py-5 flex items-center justify-between shadow-2xl relative z-10">
        <div className="flex items-center space-x-4">
          <button onClick={onBack} className="p-2 hover:bg-gray-800 rounded-full transition-colors text-white">
            <ArrowLeft size={24} />
          </button>
          <div className="bg-[#41a900] p-2 rounded-lg transform -skew-x-12">
            <Briefcase size={24} className="text-black transform skew-x-12" />
          </div>
          <h1 className="text-2xl font-black tracking-tighter uppercase italic">
            GESTÃO DE <span className="text-[#41a900]">FUNÇÕES</span>
          </h1>
        </div>
        <button
          onClick={() => abrirModal()}
          className="bg-[#41a900] hover:bg-white text-black px-6 py-2.5 rounded-xl flex items-center justify-center font-black text-[10px] tracking-widest uppercase shadow-lg transform transition active:scale-95 space-x-2"
        >
          <Plus size={18} />
          <span>Nova Função</span>
        </button>
      </header>

      <main className="flex-1 p-8">
        <div className="mb-6 flex flex-col md:flex-row md:items-center gap-4">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Pesquisar função..."
              className="w-full pl-12 pr-4 py-3 rounded-2xl border-2 border-gray-100 focus:border-black focus:outline-none transition-all font-bold text-sm"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div className="flex bg-white border-2 border-gray-100 rounded-2xl p-1">
            {(['ativas', 'inativas', 'todas'] as Filtro[]).map(f => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${filtro === f ? 'bg-black text-[#41a900]' : 'text-gray-400 hover:text-black'}`}
              >
                {f} ({contagem[f]})
              </button>
            ))}
          </div>
        </div>

        {erroLista && (
          <div className="mb-6 p-4 bg-red-50 border-l-4 border-[#e31e24] text-red-700 text-xs font-bold flex items-center space-x-2 rounded-xl">
            <AlertCircle size={16} /><span>{erroLista}</span>
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-96 space-y-4">
              <Loader2 className="animate-spin text-[#e31e24]" size={40} />
              <p className="text-gray-400 font-bold uppercase tracking-widest text-[10px]">Carregando funções...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead>
                  <tr className="bg-[#fafafa]">
                    <th className={th}>Função</th>
                    <th className={th}>Tipo</th>
                    <th className={th}>Status</th>
                    <th className={th}>Criada</th>
                    <th className={th}>Última alteração</th>
                    <th className={`${th} text-right`}>Ações</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {lista.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-gray-400 font-bold uppercase text-[10px] tracking-widest">
                        Nenhuma função encontrada.
                      </td>
                    </tr>
                  ) : lista.map(f => (
                    <tr key={f.id} className={`hover:bg-gray-50 transition-colors ${!f.ativa ? 'opacity-60' : ''}`}>
                      <td className="px-6 py-4 text-sm font-black text-black tracking-tight">{f.nome}</td>
                      <td className="px-6 py-4">
                        <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded ${f.tipo_cargo === 'Motorista' ? 'bg-red-50 text-[#e31e24]' : 'bg-gray-100 text-gray-500'}`}>
                          {f.tipo_cargo}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded ${f.ativa ? 'bg-green-50 text-[#41a900]' : 'bg-gray-200 text-gray-500'}`}>
                          {f.ativa ? 'Ativa' : 'Inativa'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-[10px] font-bold text-gray-500">
                        <div className="text-black">{f.criado_por || '—'}</div>
                        <div>{fmtData(f.criado_em)}</div>
                      </td>
                      <td className="px-6 py-4 text-[10px] font-bold text-gray-500">
                        <div className="text-black">{f.alterado_por || '—'}</div>
                        <div>{fmtData(f.alterado_em)}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end space-x-1">
                          <button onClick={() => abrirHistorico(f)} title="Histórico" className="p-2 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg transition-all">
                            <History size={18} />
                          </button>
                          {isAdmin && (
                            <>
                              <button onClick={() => abrirModal(f)} title="Editar" className="p-2 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg transition-all">
                                <Edit size={18} />
                              </button>
                              <button
                                onClick={() => alternarAtiva(f)}
                                title={f.ativa ? 'Desativar' : 'Reativar'}
                                className={`p-2 rounded-lg transition-all ${f.ativa ? 'text-gray-400 hover:text-[#e31e24] hover:bg-red-50' : 'text-gray-400 hover:text-[#41a900] hover:bg-green-50'}`}
                              >
                                {f.ativa ? <Power size={18} /> : <RotateCcw size={18} />}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Modal criar/editar */}
      {modalAberto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="bg-white w-full max-w-lg rounded-[32px] shadow-2xl overflow-hidden border-t-[10px] border-black">
            <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-black uppercase tracking-tighter">
                {editando ? 'Editar Função' : 'Nova Função'}
              </h2>
              <button onClick={() => setModalAberto(false)} className="text-gray-300 hover:text-black transition-colors">
                <X size={28} />
              </button>
            </div>
            <div className="p-8 space-y-5">
              {erro && (
                <div className="p-3 bg-red-50 border-l-4 border-[#e31e24] text-red-700 text-[11px] font-bold flex items-center space-x-2 rounded-xl">
                  <AlertCircle size={16} className="shrink-0" /><span>{erro}</span>
                </div>
              )}
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Nome da função</label>
                <input
                  autoFocus
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value.toUpperCase())}
                  className="w-full px-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:border-black focus:outline-none text-black font-black text-sm uppercase"
                  placeholder="EX: ARMAZENISTA II"
                />
                {editando && (
                  <p className="text-[10px] font-bold text-gray-400 mt-1.5 ml-1">
                    Renomear não altera as vagas já abertas com o nome antigo.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Tipo de cargo</label>
                <select
                  value={formTipo}
                  onChange={(e) => setFormTipo(e.target.value)}
                  className="w-full px-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:border-black focus:outline-none text-black font-bold text-xs"
                >
                  {TIPOS_CARGO.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              {igual && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-[11px] font-black text-red-700 flex items-center space-x-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>Já existe a função "{igual.nome}"{!igual.ativa ? ' (inativa — reative-a na lista)' : ''}.</span>
                </div>
              )}
              {!igual && parecidas.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-bold text-amber-800 space-y-1">
                  <div className="flex items-center space-x-2 font-black"><AlertTriangle size={16} /><span>Funções parecidas:</span></div>
                  <div>{parecidas.map(p => p.nome + (p.ativa ? '' : ' (inativa)')).join(' · ')}</div>
                </div>
              )}

              <div className="flex space-x-3 pt-2">
                <button
                  onClick={() => setModalAberto(false)}
                  className="flex-1 py-3.5 border-2 border-gray-100 rounded-2xl text-gray-400 hover:text-black hover:border-black font-black text-[10px] uppercase tracking-widest"
                >
                  Cancelar
                </button>
                <button
                  onClick={salvar}
                  disabled={!nomeFormatado || !!igual || salvando}
                  className="flex-[2] py-3.5 bg-black text-[#41a900] rounded-2xl hover:bg-[#e31e24] hover:text-white font-black text-[10px] uppercase tracking-widest flex items-center justify-center space-x-2 disabled:opacity-40 transition-all"
                >
                  {salvando ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                  <span>Salvar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal histórico */}
      {historicoDe && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="bg-white w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden border-t-[10px] border-black flex flex-col max-h-[85vh]">
            <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
              <div>
                <h2 className="text-xl font-black uppercase tracking-tighter flex items-center space-x-2">
                  <History size={20} className="text-[#e31e24]" /><span>Histórico</span>
                </h2>
                <p className="text-[11px] font-black text-gray-500 mt-1">{historicoDe.nome}</p>
              </div>
              <button onClick={() => setHistoricoDe(null)} className="text-gray-300 hover:text-black transition-colors">
                <X size={28} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-8 space-y-3">
              {historicoLoading ? (
                <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[#e31e24]" size={32} /></div>
              ) : historico.length === 0 ? (
                <p className="text-center text-gray-400 text-xs font-bold py-8">Nenhum registro no histórico.</p>
              ) : historico.map(h => (
                <div key={h.id} className="p-4 border border-gray-100 rounded-2xl flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${corAcao[h.acao] || 'bg-gray-100 text-gray-600'}`}>
                      {h.acao}
                    </span>
                    <p className="text-xs font-bold text-black">{descreverMudanca(h)}</p>
                  </div>
                  <div className="text-right text-[10px] font-bold text-gray-500 shrink-0">
                    <div className="text-black">{h.usuario || '—'}</div>
                    <div>{fmtData(h.criado_em)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FuncaoManagement;

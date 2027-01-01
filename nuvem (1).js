// Conversa com o Supabase: login, leitura e gravação. O login vale só enquanto a janela do navegador está aberta.
const Nuvem = (() => {
  const sb = supabase.createClient(CONFIG.url, CONFIG.chave, { db: { schema: 'financeiro' }, auth: { storage: sessionStorage, persistSession: true, detectSessionInUrl: false } });
  const cent = v => Math.round(Number(v) * 100), reais = c => (c / 100).toFixed(2);
  const traduz = m => /JWT|not authenticated|401/i.test(m) ? 'Seu acesso expirou. Entre de novo.' : /Failed to fetch|NetworkError|Load failed/i.test(m) ? 'Sem conexão com o banco de dados. Confira a internet e tente de novo.'
    : /row-level security|permission denied/i.test(m) ? 'Seu papel não permite essa ação.' : /duplicate key/i.test(m) ? 'Esse registro já existe.' : /schema must be one of|Invalid schema/i.test(m) ? 'Falta liberar o schema "financeiro" no Supabase (Exposed schemas).' : m;
  const ok = ({ data, error }) => { if (error) throw new Error(traduz(error.message || String(error))); return data; };
  async function tudo(tabela, cols, ordem, filtro) { // o banco devolve até 1.000 linhas por vez
    const r = []; for (let i = 0; ; i += 1000) { let q = sb.from(tabela).select(cols); if (filtro) q = filtro(q); for (const o of ordem) q = q.order(o); const p = ok(await q.range(i, i + 999)); r.push(...p); if (p.length < 1000) return r; }
  }
  const rpc = async (f, a) => ok(await sb.rpc(f, a));
  const item = l => ({ categoria: l.cat, descricao: l.desc, contato: l.contato || '', competencia: l.comp, vencimento: l.venc, valor: reais(l.valor), sinal: l.s, centro_custo: l.cc || '' });
  let fixo = null;
  async function carregar() {
    if (!fixo) {
      const [g, s, h, su] = await Promise.all([tudo('dre_grupos', '*', ['codigo']), tudo('dre_subgrupos', '*', ['codigo']), tudo('historico', 'mes,categoria,valor', ['mes', 'categoria']), tudo('sugestoes', 'chave,sinal,categoria,firme', ['chave', 'sinal']).catch(() => [])]);
      fixo = { h, su, GRUPOS: g.map(x => ({ c: x.codigo, n: x.nome, t: x.total, tn: x.nome_total, s: s.filter(y => y.grupo === x.codigo).map(y => [y.codigo, y.nome, y.sinal]) })) };
    }
    const [c, ct, cb, l, e, k] = await Promise.all([tudo('categorias', 'id,nome,subgrupo,ativa', ['id']), tudo('contatos', 'id,nome', ['id']), tudo('contas_bancarias', '*', ['id']),
      tudo('lancamentos', 'id,categoria,descricao,contato,competencia,vencimento,valor,sinal,centro_custo,situacao,pago_em,conta_bancaria', ['id']), tudo('extrato', 'id,conta_bancaria,data,descricao,valor,ordem,arquivado', ['id']), tudo('conciliacao', '*', ['lancamento'])]);
    const cn = Object.fromEntries(c.map(x => [x.id, x.nome])), pn = Object.fromEntries(ct.map(x => [x.id, x.nome])), lig = {}; k.forEach(x => (lig[x.extrato] ??= []).push(x.lancamento));
    const H = {}; fixo.h.forEach(x => (H[x.mes.slice(0, 7)] ??= []).push([cn[x.categoria], cent(x.valor)]));
    return { SUGESTOES: Object.fromEntries(fixo.su.map(x => [x.chave + (x.sinal < 0 ? '-' : '+'), { cat: cn[x.categoria], firme: x.firme }])), GRUPOS: fixo.GRUPOS, CATS: c.map(x => [x.nome, x.subgrupo || 'X', x.ativa]), HISTORICO: H, contatos: ct.map(x => x.nome),
      contas: cb.filter(x => x.ativa).map(c => ({ id: c.id, nome: c.nome, saldo: cent(c.saldo_inicial), data: c.data_saldo })),
      l: l.map(x => ({ id: x.id, cat: cn[x.categoria], desc: x.descricao, contato: pn[x.contato] || '', comp: x.competencia, venc: x.vencimento, valor: cent(x.valor), s: x.sinal, cc: x.centro_custo || '', sit: x.situacao, pago: x.pago_em, conta: x.conta_bancaria })),
      e: e.map(x => ({ id: x.id, conta: x.conta_bancaria, data: x.data, desc: x.descricao, valor: cent(x.valor), ordem: x.ordem, arq: x.arquivado, lanc: lig[x.id] || null })) };
  }
  return {
    carregar, sessao: async () => (await sb.auth.getSession()).data.session, papel: () => rpc('meu_papel'),
    async entrar(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(/invalid/i.test(error.message) ? 'E-mail ou senha não conferem.' : traduz(error.message)); },
    async sair() { fixo = null; try { await sb.auth.signOut({ scope: 'local' }); } catch {} },
    async trocarSenha(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw new Error(/different/i.test(error.message) ? 'A senha nova precisa ser diferente da atual.' : /weak|characters/i.test(error.message) ? 'Senha fraca. Use uma mais longa.' : traduz(error.message)); },
    novaCategoria: async (nome, subgrupo) => ok(await sb.from('categorias').insert({ nome, subgrupo })),
    // Cópia de tudo num arquivo só. Se alguém gravar algo durante a leitura, lê de novo, para a cópia não sair pela metade.
    async copia() {
      const T = { usuarios: 'user_id', dre_grupos: 'codigo', dre_subgrupos: 'codigo', categorias: 'id', contatos: 'id', contas_bancarias: 'id', historico: 'mes,categoria', meses: 'mes', lancamentos: 'id', extrato: 'id', conciliacao: 'lancamento', registro: 'id', registro_cadastros: 'id', sugestoes: 'chave,sinal' };
      const marca = async () => { const r = []; for (const t of ['registro', 'registro_cadastros', 'extrato', 'conciliacao']) { const { count, error } = await sb.from(t).select('*', { count: 'exact', head: true }); if (error) throw new Error(traduz(error.message || 'Não consegui ler o banco.')); r.push(count); } return r.join(); };
      for (let i = 0; i < 3; i++) {
        const m = await marca(), tabelas = {}; for (const t in T) tabelas[t] = await tudo(t, '*', T[t].split(','));
        if (m === await marca()) return { sistema: 'Financeiro Coopercolo', versao: 1, feita_em: new Date().toISOString(), linhas: Object.fromEntries(Object.entries(tabelas).map(([k, v]) => [k, v.length])), tabelas };
      }
      throw new Error('Há gente gravando agora. Tente a cópia daqui a pouco.');
    },
    lancar: (ls, aprovar, extrato) => rpc('lancar', { p_itens: ls.map(item), p_aprovar: !!aprovar, p_extrato: extrato ?? null }),
    editar: (id, l) => rpc('editar_lancamento', { p_id: id, p_item: item(l) }),
    mudar: (id, acao, data, conta) => rpc('mudar_situacao', { p_id: id, p_acao: acao, p_pago_em: data ?? null, p_conta: conta ?? null }),
    aprovarVarios: ids => rpc('mudar_varios', { p_ids: ids, p_acao: 'aprovar' }),
    conciliar: (e, ls) => rpc('conciliar', { p_extrato: e, p_lancamentos: ls }), desconciliar: e => rpc('desconciliar', { p_extrato: e }),
    conciliarVarios: lista => rpc('conciliar_varios', { p_lista: lista.map(x => x.lancamento ? x : { extrato: x.extrato, item: item(x.item) }) }),
    arquivar: async (id, arquivado) => ok(await sb.from('extrato').update({ arquivado }).eq('id', id)),
    importar: (conta, ls) => rpc('importar_extrato', { p_conta: conta, p_linhas: ls.map(l => ({ data: l.data, descricao: l.desc, valor: reais(l.valor), ordem: l.ordem })) }),
    async conta(c) { const d = { nome: c.nome, saldo_inicial: reais(c.saldo), data_saldo: c.data }; const r = ok(await (c.id ? sb.from('contas_bancarias').update(d).eq('id', c.id) : sb.from('contas_bancarias').insert(d)).select()); if (!r.length) throw new Error('Só a diretoria muda o saldo inicial.'); }
  };
})();

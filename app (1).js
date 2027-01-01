{
const $ = i => document.getElementById(i), MES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const INICIO = '2027-01'; // até o mês anterior, o DRE vem do Conta Azul; daqui em diante, dos lançamentos
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 });
const num = c => nf.format(c / 100), rs = c => (c < 0 ? '-' : '') + 'R$ ' + num(Math.abs(c));
const cor = c => c ? `<span class="${c < 0 ? 'neg' : ''}">${num(c)}</span>` : '–';
const br = d => d ? d.split('-').reverse().join('/') : '';
const pad = n => String(n).padStart(2, '0');
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dias = (a, b) => Math.abs(new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5;
const maisMes = (d, n) => { const [a, m, x] = d.split('-').map(Number), t = new Date(a, m - 1 + n, 1), u = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(Math.min(x, u))}`; };
let SUB = {}, GRUPOS = [], HISTORICO = {}, FORA = [], REGRAS = {}, SUGESTOES = {};
const transf = c => /^transfer.ncia ent/i.test(c);

/* ---------- dados ---------- */
const SEM = { id: null, nome: 'Bradesco', saldo: 0, data: '2026-12-31' };
let S = { l: [], e: [], contas: [], conta: SEM, cats: [], contatos: [] }; // conta: a que está aberta na Conciliação
let papel = null, mes = INICIO, view = 'lancamentos', filtro = 'todos', busca = '', cv = 'pend', dv = 'mes', aberto = new Set(), ocupado = false, lidoEm = 0;
async function recarrega() {
  const d = await Nuvem.carregar();
  GRUPOS = d.GRUPOS; HISTORICO = d.HISTORICO; SUGESTOES = d.SUGESTOES; S = { l: d.l, e: d.e, contas: d.contas, conta: d.contas.find(c => c.id === S.conta.id) || d.contas[0] || SEM, cats: d.CATS, contatos: d.contatos };
  SUB = { X: { n: 'Fora do DRE', s: 0, g: 'X' } }; GRUPOS.forEach(g => g.s.forEach(([c, n, s]) => SUB[c] = { n, s, g: g.c }));
  FORA = S.cats.filter(x => x[1] === 'X').map(x => x[0]); REGRAS = {};
  for (const e of S.e) if (e.lanc?.length === 1) { const l = S.l.find(x => x.id === e.lanc[0]); if (l) { const k = norma(e.desc) + (e.valor < 0 ? '-' : '+'); REGRAS[k] = { cat: l.cat, mista: REGRAS[k]?.mista || (!!REGRAS[k] && REGRAS[k].cat !== l.cat) }; } }
  lidoEm = Date.now();
}
const cats = () => S.cats;
const subDe = c => (cats().find(x => x[0] === c) || [])[1];
const sinal = l => l.s || SUB[subDe(l.cat)]?.s || 1, efeito = l => l.valor * sinal(l);
const ids = e => e.lanc || []; // um movimento do banco pode cobrir vários lançamentos
const daConta = (x, c = S.conta) => x.conta === c.id, nomeConta = i => S.contas.find(c => c.id === i)?.nome || '';
const ligado = l => S.e.find(e => ids(e).includes(l.id));

function aviso(m, ruim) { const t = $('toast'); t.firstElementChild.textContent = m; t.className = ruim ? 'ruim' : ''; t.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => t.hidden = true, ruim ? 12000 : 5000); }
$('toast').lastElementChild.onclick = () => { $('toast').hidden = true; };
// Toda gravação passa por aqui: grava no banco, lê de novo e redesenha. Devolve a mensagem de erro, se houver.
async function muda(msg, f) {
  if (ocupado) return 'Aguarde terminar a gravação anterior.';
  ocupado = true; document.body.classList.add('grava'); let erro = '';
  try { await f(); } catch (x) { erro = x.message; }
  try { await recarrega(); } catch (x) { erro ||= 'Gravou, mas não consegui atualizar a tela. ' + x.message; }
  ocupado = false; document.body.classList.remove('grava'); desenha();
  if (erro) aviso(erro, true); else aviso(msg);
  return erro;
}

/* ---------- lançamentos ---------- */
const doMes = () => S.l.filter(l => l.venc.slice(0, 7) === mes);
const esperando = l => l.sit === 'rascunho';
function etiqueta(l) {
  if (l.sit === 'cancelado') return '<span class="tag c">Cancelado</span>';
  if (l.sit === 'rascunho') return `<span class="tag r">Aguardando aprovação</span>${l.pago ? `<small>já saiu ou entrou no banco em ${br(l.pago)}</small>` : ''}`;
  const pg = sinal(l) < 0 ? 'Pago' : 'Recebido';
  if (l.sit === 'pago') return `<span class="tag">${pg} em ${br(l.pago)}</span>${ligado(l) ? '<small>conciliado</small>' : ''}`;
  return `<span class="tag a">Aprovado</span>${l.venc < hoje() ? '<small class="neg">vencido</small>' : ''}`;
}
const semConta = () => S.conta.id ? '' : `<section class="esp"><p><b>Falta o saldo inicial do banco.</b> ${papel === 'diretoria' ? 'Cadastre para poder importar o extrato e marcar pagamentos.' : 'Peça à diretoria para cadastrar.'}</p>${papel === 'diretoria' ? '<button class="b p" data-a="saldo">Cadastrar saldo inicial</button>' : ''}</section>`;
function telaLanc() {
  if (mes < INICIO) { $('view').innerHTML = '<div class="vazio"><p>Até dezembro de 2026, só há o total de cada mês, no DRE.</p><button class="b p" data-a="ir" data-id="dre">Ver o DRE</button></div>'; return; }
  const ms = doMes(), ab = ms.filter(l => !l.pago && l.sit !== 'cancelado'), so = (a, s) => a.filter(l => sinal(l) === s).reduce((t, l) => t + l.valor, 0);
  const esp = ms.filter(esperando), q = Extrato.semAcento(busca).toLowerCase();
  const lista = ms.filter(l => filtro === 'todos' ? l.sit !== 'cancelado' : filtro === 'pagar' ? sinal(l) < 0 && !l.pago && l.sit !== 'cancelado' : filtro === 'receber' ? sinal(l) > 0 && !l.pago && l.sit !== 'cancelado' : filtro === 'aprovar' ? esperando(l) : l.sit === 'cancelado')
    .filter(l => !q || Extrato.semAcento([l.desc, l.contato, l.cat, num(l.valor)].join(' ')).toLowerCase().includes(q)).sort((a, b) => a.venc.localeCompare(b.venc) || a.id - b.id);
  const dir = papel === 'diretoria';
  $('view').innerHTML = `${semConta()}<div class="sum"><div><span>A pagar</span><b>${rs(so(ab, -1))}</b></div><div><span>A receber</span><b>${rs(so(ab, 1))}</b></div><div><span>Aguardando aprovação</span><b>${esp.length}</b></div><div><span>${S.contas.length > 1 ? 'Saldo nos bancos' : 'Saldo no banco'}</span><b>${rs(saldoTodos())}</b></div></div>
  <div class="bar"><button class="b p" data-a="nova" data-t="-1">+ Nova despesa</button><button class="b" data-a="nova" data-t="1">+ Nova receita</button><span class="sp"></span>${esp.length && dir ? `<button class="b" data-a="aprovartodos">Aprovar todos (${esp.length})</button>` : ''}</div>
  <div class="bar"><select id="filtro" aria-label="Mostrar">${[['todos','Todos'],['pagar','A pagar'],['receber','A receber'],['aprovar','Aguardando aprovação'],['cancelado','Cancelados']].map(([v, n]) => `<option value="${v}" ${v === filtro ? 'selected' : ''}>${n}</option>`).join('')}</select><input type="search" id="busca" aria-label="Buscar" placeholder="Buscar descrição, fornecedor, categoria ou valor" value="${esc(busca)}"></div>
  ${lista.length ? `<table class="stack"><thead><tr><th>Vencimento</th><th>Descrição</th><th class="n">Valor (R$)</th><th>Situação</th><th></th></tr></thead><tbody>${lista.map(l => `<tr><td>${br(l.venc)}</td><td><b>${esc(l.desc)}</b><small>${esc(l.cat)}${l.contato ? ' · ' + esc(l.contato) : ''}${l.cc ? ' · ' + esc(l.cc) : ''}</small></td><td class="n">${cor(efeito(l))}</td><td>${etiqueta(l)}</td><td><div class="ac">${acoes(l, dir)}</div></td></tr>`).join('')}</tbody></table>` : `<div class="vazio">Nada para mostrar neste mês com esse filtro.</div>`}
  ${papel !== 'financeiro' ? '' : '<p class="nota">Como Financeiro, você lança, edita rascunhos e marca como pago o que já foi aprovado. A aprovação é da diretoria.</p>'}`;
  $('filtro').onchange = e => { filtro = e.target.value; desenha(); };
  $('busca').oninput = e => { busca = e.target.value; const p = e.target.selectionStart; desenha(); $('busca').focus(); $('busca').setSelectionRange(p, p); };
}
function acoes(l, dir) {
  if (papel === 'leitura') return '';
  const b = (a, n) => `<button class="b s" data-a="${a}" data-id="${l.id}">${n}</button>`;
  if (l.sit === 'rascunho') return (dir ? b('aprovar', 'Aprovar') : '') + b('editar', 'Editar') + (ligado(l) ? '' : b('cancelar', 'Cancelar'));
  if (l.sit === 'aprovado') return b('pagar', sinal(l) < 0 ? 'Marcar pago' : 'Marcar recebido') + (dir ? b('devolver', 'Reabrir') : '');
  if (l.sit === 'pago' && !ligado(l) && dir) return b('devolver', 'Reabrir');
  return '';
}

/* ---------- formulário ---------- */
let ed = null, sg = -1;
function opcoes(s, sel, nova) {
  return GRUPOS.flatMap(g => g.s).filter(x => !s || x[2] === s).map(([c, n]) => { const k = cats().filter(x => x[1] === c && (x[2] || x[0] === sel)).map(x => x[0]).sort((a, b) => a.localeCompare(b, 'pt-BR')); return k.length ? `<optgroup label="${esc(c + ' ' + n)}">${k.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>` : ''; }).join('') + `<optgroup label="Fora do DRE, como no Conta Azul">${FORA.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>` + (nova ? '<option value="+">+ Criar nova categoria…</option>' : '');
}
function abreForm(s, l) {
  ed = l || null; sg = s; const n = s < 0 ? 'despesa' : 'receita';
  $('flt').textContent = (l ? 'Editar ' : 'Nova ') + n; $('f-cl').textContent = s < 0 ? 'Fornecedor' : 'Convênio ou cliente';
  $('f-desc').value = l?.desc || ''; $('f-valor').value = l ? num(l.valor) : ''; $('f-cont').value = l?.contato || ''; $('f-cc').value = l?.cc || '';
  $('ccs').innerHTML = [...new Set(S.l.map(x => x.cc).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('');
  $('f-cat').innerHTML = '<option value="">Escolha…</option>' + opcoes(s, l?.cat, true);
  $('f-ncs').innerHTML = GRUPOS.flatMap(g => g.s).filter(x => x[2] === s).map(([c, m]) => `<option value="${c}" ${c === (s < 0 ? '04.2' : '01.1') ? 'selected' : ''}>${esc(c + ' ' + m)}</option>`).join('');
  $('conts').innerHTML = S.contatos.map(x => `<option value="${esc(x)}">`).join('');
  const d = hoje().slice(0, 7) === mes ? hoje() : mes + '-01';
  $('f-comp').value = l?.comp || d; $('f-venc').value = l?.venc || d; $('f-ncn').value = ''; $('f-rep').checked = false; $('f-n').value = 12;
  $('f-valor').disabled = !!(l && ligado(l)); $('f-repl').hidden = !!l; $('f-repl').style.display = l ? 'none' : ''; $('f-er').textContent = ''; $('f-ja').hidden = !!l || papel !== 'diretoria'; mostra(); $('dl').showModal(); $('f-desc').focus();
}
function mostra() { const v = $('f-cat').value === '+'; document.querySelectorAll('.nc').forEach(x => { x.hidden = !v; x.style.display = v ? '' : 'none'; }); const r = $('f-rep').checked; $('f-nl').hidden = !r; $('f-nl').style.display = r ? '' : 'none'; }
$('f-cat').onchange = $('f-rep').onchange = mostra;
$('fl').onsubmit = async ev => {
  ev.preventDefault(); const ja = ev.submitter?.id === 'f-ja' && papel === 'diretoria'; const er = m => { $('f-er').textContent = m; };
  const desc = $('f-desc').value.trim(), valor = Extrato.centavos($('f-valor').value), comp = $('f-comp').value, venc = $('f-venc').value; let cat = $('f-cat').value;
  if (!desc) return er('Escreva a descrição.'); if (!(valor > 0)) return er('Informe um valor maior que zero, por exemplo 1.250,00.');
  if (!cat) return er('Escolha a categoria.'); if (!comp || !venc) return er('Informe as duas datas.');
  if (comp.slice(0, 7) < INICIO) return er('Até dezembro de 2026, os lançamentos vêm do Conta Azul. Lance a partir de janeiro de 2027.');
  let nova = null; if (cat === '+') { cat = $('f-ncn').value.trim(); if (!cat) return er('Dê um nome à nova categoria.'); if (subDe(cat)) return er('Essa categoria já existe. Escolha na lista.'); nova = [cat, $('f-ncs').value]; }
  const n = !ed && $('f-rep').checked ? Math.trunc(+$('f-n').value) : 1; if (!(n >= 1 && n <= 60) || ($('f-rep').checked && n < 2)) return er('A repetição vai de 2 a 60 meses.');
  const base = { desc, valor, cat, contato: $('f-cont').value.trim(), cc: $('f-cc').value.trim(), comp, venc, s: sg }, e = ed;
  mes = venc.slice(0, 7);
  const m = await muda(e ? 'Lançamento alterado.' : ja ? (n > 1 ? `${n} lançamentos criados e aprovados.` : 'Lançamento criado e aprovado.') : n > 1 ? `${n} lançamentos criados. Falta aprovar.` : 'Lançamento criado. Falta aprovar.', async () => {
    if (nova) await Nuvem.novaCategoria(...nova);
    if (e) await Nuvem.editar(e.id, base);
    else await Nuvem.lancar(Array.from({ length: n }, (_, i) => ({ ...base, desc: n > 1 ? `${i + 1}/${n} - ${desc}` : desc, comp: maisMes(comp, i), venc: maisMes(venc, i) })), ja);
  });
  if (m) er(m); else $('dl').close();
};
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
let aoOk = null;
function pergunta(t, html, ok, f) { $('dgt').textContent = t; $('dgc').innerHTML = html; $('dgo').textContent = ok; $('dg-er').textContent = ''; aoOk = f; $('dg').showModal(); }
$('fg').onsubmit = async e => { e.preventDefault(); const m = await aoOk(); if (m) $('dg-er').textContent = m; else $('dg').close(); };

/* ---------- conciliação ---------- */
const saldoBanco = (d = '9999', c = S.conta) => c.saldo + S.e.filter(e => daConta(e, c) && e.data <= d).reduce((t, e) => t + e.valor, 0);
const saldoTodos = () => S.contas.reduce((t, c) => t + saldoBanco('9999', c), 0), iniciais = () => S.contas.reduce((t, c) => t + c.saldo, 0);
const saldoSis = (d = '9999') => S.conta.saldo + S.l.filter(l => daConta(l) && l.pago && l.pago > S.conta.data && l.pago <= d && l.sit !== 'cancelado').reduce((t, l) => t + efeito(l), 0);
const norma = d => Extrato.semAcento(d).toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(w => w.length > 1).slice(0, 5).join(' ');
const ENTRE = 'TRANSFERENCIA ENTE CONTAS';
const PALPITE = [[/COOPERCOLO/, 1, ENTRE], [/COOPERCOLO/, -1, ENTRE], [/^SAUDE CAIXA/, 1, 'Receitas de Serviços'], [/^(TARIFA|TAR |MENSALIDADE CESTA)/, -1, 'Tarifas Bancárias'], [/^RENTAB/, 1, 'Rendimentos de Aplicações'], [/CARTAO/, -1, 'Despesas Cartão Crédito'], [/^(PIX RECEBIDO|TED)/, 1, 'Receitas de Serviços'], [/ENERGIA|COELBA/, -1, 'Energia Elétrica'], [/TELEC/, -1, 'Telefonia e Internet']];
const pend = () => S.e.filter(e => !e.lanc && !e.arq);
function sugere(e, usados) {
  const s = Math.sign(e.valor);
  const c = S.l.filter(l => !l.pago && l.sit !== 'cancelado' && !usados?.has(l.id) && efeito(l) === e.valor && dias(l.venc, e.data) <= 7).sort((a, b) => dias(a.venc, e.data) - dias(b.venc, e.data))[0];
  if (c) return { l: c };
  const n = norma(e.desc), k = n + (s < 0 ? '-' : '+'), vale = c => cats().find(x => x[0] === c)?.[2] && [s, 0].includes(SUB[subDe(c)]?.s), r = REGRAS[k], h = SUGESTOES[k];
  // Só é "certa" (pode confirmar em bloco) quando a descrição teve sempre a mesma categoria
  if (r && vale(r.cat)) return r.mista || (h && (!h.firme || h.cat !== r.cat)) ? { cat: r.cat, pq: 'Última categoria usada. Já houve outras, confira' } : { cat: r.cat, certa: true, pq: 'Você já usou esta categoria para esta descrição' };
  if (h && vale(h.cat)) return h.firme ? { cat: h.cat, certa: true, pq: 'Sempre foi esta categoria em 2026' } : { cat: h.cat, pq: 'Categoria mais usada em 2026, confira' };
  const p = PALPITE.find(([re, x]) => x === s && re.test(n)); return p ? { cat: p[2] } : {};
}
const doBanco = (e, cat, valor) => ({ desc: e.desc, contato: '', cat, s: Math.sign(e.valor), valor: valor ?? Math.abs(e.valor), comp: e.data, venc: e.data, cc: '' });
function planoTodos() { const u = new Set(); return pend().filter(e => daConta(e) && e.data.slice(0, 7) === mes).map(e => { const s = sugere(e, u); if (s.l) u.add(s.l.id); return [e, s]; }).filter(([, s]) => s.l || s.certa); }
function telaConc() {
  const pc = pend().filter(e => daConta(e)), p = pc.filter(e => e.data.slice(0, 7) === mes).sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id), usados = new Set();
  const fora = pc.length - p.length, sb = saldoBanco(), ss = saldoSis(), pl = planoTodos();
  let corpo = '';
  if (cv === 'pend') corpo = p.length ? p.map(e => {
    const s = sugere(e, usados); if (s.l) usados.add(s.l.id);
    return `<div class="par"><div class="bk"><div class="l1"><b>${esc(e.desc)}</b><b class="${e.valor < 0 ? 'neg' : ''}">${num(e.valor)}</b></div><p>${br(e.data)} no banco</p></div><div class="sg">${s.l
      ? `<p class="q">Combina com <b>${esc(s.l.desc)}</b>, ${esc(s.l.cat)}, vencimento ${br(s.l.venc)}</p><button class="b p s" data-a="conc" data-id="${e.id}" data-l="${s.l.id}">Conciliar</button>`
      : `<p class="q">${s.pq ? s.pq : s.cat ? 'Categoria sugerida, confira' : 'Escolha a categoria'}</p><select id="c${e.id}" aria-label="Categoria"><option value="">Escolha…</option>${opcoes(Math.sign(e.valor), s.cat)}</select><button class="b p s" data-a="lanca" data-id="${e.id}">Lançar e conciliar</button>`}
      <button class="b s" data-a="divide" data-id="${e.id}">Dividir</button><button class="b s" data-a="outro" data-id="${e.id}">Ligar a outros</button><button class="b s" data-a="arquiva" data-id="${e.id}">Arquivar</button></div></div>`; }).join('')
    : `<div class="vazio"><b>Tudo conciliado neste mês.</b>${fora ? `<br>Há ${fora} linha(s) pendente(s) em outros meses.` : ''}</div>`;
  else if (cv === 'dias') {
    const ds = [...new Set([...S.e.filter(e => daConta(e)).map(e => e.data), ...S.l.filter(l => daConta(l) && l.pago && l.pago > S.conta.data).map(l => l.pago)])].filter(d => d.slice(0, 7) === mes).sort();
    corpo = ds.length ? `<table><thead><tr><th>Dia</th><th class="n">Sistema</th><th class="n">Banco</th><th class="n">Diferença</th></tr></thead><tbody>${ds.map(d => { const a = saldoSis(d), b = saldoBanco(d); return `<tr><td>${br(d)}</td><td class="n">${num(a)}</td><td class="n">${num(b)}</td><td class="n">${a === b ? '<span class="tag">Confere</span>' : `<span class="neg">${num(b - a)}</span>`}</td></tr>`; }).join('')}</tbody></table>` : '<div class="vazio">Sem movimento neste mês.</div>';
  } else {
    const f = S.e.filter(e => daConta(e) && (e.lanc || e.arq) && e.data.slice(0, 7) === mes).sort((a, b) => a.data.localeCompare(b.data));
    corpo = f.length ? `<table class="stack"><thead><tr><th>Data</th><th>No banco</th><th>No sistema</th><th class="n">Valor (R$)</th><th></th></tr></thead><tbody>${f.map(e => { const ls = S.l.filter(x => ids(e).includes(x.id)), l = ls[0]; return `<tr><td>${br(e.data)}</td><td>${esc(e.desc)}</td><td>${l ? ls.map(l => `${esc(l.desc)}<small>${esc(l.cat)}${ls.length > 1 ? ' · ' + num(efeito(l)) : ''}</small>`).join('') : '<span class="tag c">Arquivado</span>'}</td><td class="n">${cor(e.valor)}</td><td><div class="ac"><button class="b s" data-a="desv" data-id="${e.id}">${l ? 'Desvincular' : 'Desarquivar'}</button></div></td></tr>`; }).join('')}</tbody></table>` : '<div class="vazio">Nada conciliado neste mês ainda.</div>';
  }
  const bancos = S.contas.length > 1 ? `<div class="bar"><div class="tabs">${S.contas.map(c => { const q = pend().filter(e => daConta(e, c)).length; return `<button data-a="conta" data-id="${c.id}" aria-pressed="${c.id === S.conta.id}">${esc(c.nome)}${q ? ` (${q})` : ''}</button>`; }).join('')}</div></div>` : '';
  $('view').innerHTML = `${semConta()}${bancos}<div class="sum"><div><span>Banco</span><b>${rs(sb)}</b></div><div><span>Sistema</span><b>${rs(ss)}</b></div><div><span>Diferença</span><b class="${sb === ss ? '' : 'neg'}">${sb === ss ? 'Confere' : rs(sb - ss)}</b></div><div><span>Falta conciliar</span><b>${pc.length}</b></div></div>
  <div class="bar"><button class="b p" data-a="importa">Importar extrato</button><button class="b" data-a="digita">Digitar movimento</button><button class="b" data-a="saldo">Saldo inicial</button>${papel === 'diretoria' && S.conta.id ? '<button class="b" data-a="novaconta">+ Outro banco</button>' : ''}<span class="sp"></span>${cv === 'pend' && pl.length ? `<button class="b" data-a="conctodos">Confirmar os ${pl.length} reconhecidos</button>` : ''}</div>
  <div class="bar"><div class="tabs">${[['pend','Pendentes'],['feitos','Conciliados'],['dias','Saldo por dia']].map(([v, n]) => `<button data-a="cv" data-id="${v}" aria-pressed="${v === cv}">${n}</button>`).join('')}</div></div>${corpo}
  <p class="nota">${esc(S.conta.nome)}. Saldo inicial de ${rs(S.conta.saldo)} em ${br(S.conta.data)}. O extrato pode ser OFX ou CSV.</p>`;
}
$('arq').onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  let ls = []; try { ls = Extrato.ler(await f.arrayBuffer()); } catch {}
  ls.forEach(l => { l.desc = l.desc.replace(/\s+/g, ' ').trim(); }); const saldoArq = ls.saldo, cont = {}, ch = l => `${l.data}|${l.valor}|${l.desc}`; ls.forEach(l => { l.ordem = cont[ch(l)] = (cont[ch(l)] || 0) + 1; });
  const tem = new Set(S.e.filter(e => daConta(e)).map(e => ch(e) + '|' + e.ordem)), antes = ls.filter(l => l.data <= S.conta.data).length, val = ls.filter(l => l.data > S.conta.data), novas = val.filter(l => !tem.has(ch(l) + '|' + l.ordem));
  if (!ls.length) return pergunta('Não consegui ler', '<p>Não encontrei lançamentos nesse arquivo. Use o extrato em OFX ou CSV baixado do site do banco.</p>', 'Entendi', () => null);
  pergunta('Importar extrato: ' + S.conta.nome, `<p><b>${novas.length}</b> movimento(s) novo(s), ${val.length - novas.length} já importado(s).</p>${antes ? `<p>${antes} ficam de fora, por serem de ${br(S.conta.data)} ou antes, a data do saldo inicial.</p>` : ''}${saldoArq ? `<p>Saldo no fim do extrato: ${rs(saldoArq.fim.valor)}. ${!saldoArq.ok ? '<b class="neg">A soma das linhas do arquivo não fecha. Baixe de novo.</b>' : (d => d ? `<b class="neg">No sistema daria ${rs(saldoArq.fim.valor - d)}. Confira o saldo inicial ou se falta algum período.</b>` : 'Confere com o sistema.')(saldoArq.fim.valor - saldoBanco(saldoArq.fim.data) - novas.reduce((t, l) => t + l.valor, 0))}</p>` : ''}`, novas.length ? `Importar ${novas.length}` : 'Fechar', () => {
    if (novas.length) { mes = novas[0].data.slice(0, 7); cv = 'pend'; return muda(`${novas.length} movimentos importados.`, () => Nuvem.importar(S.conta.id, novas)); }
  });
};

/* ---------- DRE ---------- */
function calc(m) {
  const c = {}, add = (k, v) => c[k] = (c[k] || 0) + v;
  if (m < INICIO) (HISTORICO[m] || []).forEach(([k, v]) => add(k, v * SUB[subDe(k)].s));
  else S.l.filter(l => ['aprovado', 'pago'].includes(l.sit) && l.comp.slice(0, 7) === m).forEach(l => add(l.cat, efeito(l)));
  return c;
}
function linhasDre(cols) { // cols: lista de {categoria: valor}
  const r = [], acc = cols.map(() => 0);
  for (const g of GRUPOS) {
    const pos = r.length, tg = cols.map(() => 0);
    for (const [c, n] of g.s) {
      const ks = cats().filter(x => x[1] === c).map(x => x[0]).filter(k => cols.some(o => o[k])).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      const ts = cols.map(o => ks.reduce((t, k) => t + (o[k] || 0), 0)); ts.forEach((v, i) => tg[i] += v);
      if (ks.length) r.push({ t: 's', c, n, v: ts }, ...ks.map(k => ({ t: 'c', c: '', n: k, v: cols.map(o => o[k] || 0) })));
    }
    r.splice(pos, 0, { t: 'g', c: g.c, n: g.n, v: tg }); tg.forEach((v, i) => acc[i] += v);
    if (g.t) r.push({ t: g.t === '07T' ? 't f' : 't', c: g.t, n: g.tn, v: [...acc] });
  }
  const fo = FORA.filter(k => cols.some(o => o[k])).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (fo.length) r.push({ t: 'x', c: '', n: 'Fora do DRE (falta definir com o contador)', v: cols.map(o => fo.reduce((t, k) => t + (o[k] || 0), 0)) }, ...fo.map(k => ({ t: 'c', c: '', n: k, v: cols.map(o => o[k] || 0) })));
  return r;
}
function dreAtual() {
  const a = +mes.slice(0, 4), m = +mes.slice(5), soma = os => os.reduce((t, o) => { for (const k in o) t[k] = (t[k] || 0) + o[k]; return t; }, {}), ks = n => Array.from({ length: n }, (_, i) => calc(`${a}-${pad(i + 1)}`));
  if (dv === 'ano') { const c = ks(12); return { h: [...MES.map(x => x.slice(0, 3)), 'Total'], r: linhasDre([...c, soma(c)]) }; }
  const an = maisMes(mes + '-01', -1).slice(0, 7);
  return { h: [`${MES[m - 1].slice(0, 3)}/${a}`, `${MES[+an.slice(5) - 1].slice(0, 3)}/${an.slice(0, 4)}`, `Acumulado ${a}`], r: linhasDre([calc(mes), calc(an), soma(ks(m))]) };
}
function telaDre() {
  const { h, r } = dreAtual(), esp = mes >= INICIO && dv === 'mes' ? S.l.filter(l => esperando(l) && l.comp.slice(0, 7) === mes) : [], nao = esp.length;
  const det = k => { if (dv !== 'mes' || mes < INICIO || !aberto.has(k)) return ''; const ls = S.l.filter(l => l.cat === k && ['aprovado', 'pago'].includes(l.sit) && l.comp.slice(0, 7) === mes).map(l => [l.comp, l.desc, efeito(l)]);
    return ls.slice(0, 60).map(([d, n, v]) => `<tr class="d"><td>${br(d)} · ${esc(n)}</td><td class="n">${num(v)}</td><td></td><td></td></tr>`).join('') + (ls.length > 60 ? `<tr class="d"><td colspan="4">e mais ${ls.length - 60}. <button data-a="vermov" data-id="${esc(k)}">Ver todos em Movimentações</button></td></tr>` : ''); };
  const lin = l => `<tr><td>${br(l.comp)}</td><td><b>${esc(l.desc)}</b><small>${esc(l.cat)}</small></td><td class="n">${cor(efeito(l))}</td><td><div class="ac">${papel === 'diretoria' ? `<button class="b s" data-a="aprovar" data-id="${l.id}">Aprovar</button>` : '<span class="tag r">Aguardando aprovação</span>'}</div></td></tr>`;
  $('view').innerHTML = `<div class="bar"><div class="tabs"><button data-a="dv" data-id="mes" aria-pressed="${dv === 'mes'}">Mês</button><button data-a="dv" data-id="ano" aria-pressed="${dv === 'ano'}">Ano</button></div><select id="ano" aria-label="Ano">${Array.from({ length: 10 }, (_, i) => 2028 - i).map(y => `<option ${y === +mes.slice(0, 4) ? 'selected' : ''}>${y}</option>`).join('')}</select><span class="sp"></span><button class="b" data-a="copia">Copiar para o Excel</button></div>
  ${nao ? `<section class="esp"><p><b>Fora deste DRE: ${nao} lançamento(s) aguardando aprovação.</b> Eles entram assim que forem aprovados.</p><table class="stack"><tbody>${esp.map(lin).join('')}</tbody></table></section>` : ''}
  <div class="scroll"><table class="dre"><thead><tr><th>Categoria</th>${h.map(x => `<th class="n">${x}</th>`).join('')}</tr></thead><tbody>${r.map(x => { const ab = x.t === 'c' && dv === 'mes' && mes >= INICIO && x.v[0]; return `<tr class="${x.t}"><td>${ab ? `<button data-a="abre" data-id="${esc(x.n)}" aria-expanded="${aberto.has(x.n)}">${esc(x.n)}</button>` : esc((x.c ? x.c + ' ' : '') + x.n)}</td>${x.v.map(v => `<td class="n">${cor(v)}</td>`).join('')}</tr>${x.t === 'c' ? det(x.n) : ''}`; }).join('')}</tbody></table></div>
  <p class="nota">Valores em R$, por mês de competência. ${mes < INICIO ? 'Totais importados do Conta Azul.' : 'Clique numa categoria para ver os lançamentos.'}${mes.slice(0, 4) === '2026' ? ' Dezembro de 2026 está incompleto.' : ''}</p>`;
  $('ano').onchange = e => { mes = e.target.value + mes.slice(4); desenha(); };
}

/* ---------- movimentações e fluxo de caixa ---------- */
const movs = () => [...S.l.filter(l => l.pago && l.sit !== 'cancelado').map(l => ({ data: l.pago, desc: l.desc, contato: l.contato, cat: l.cat, valor: efeito(l), pago: true, conta: nomeConta(l.conta), cc: l.cc || '', comp: l.comp, obs: '' }))];
let mf = { q: '', cat: '', cc: '', conta: '', per: 'mes', n: 100 };
function telaMov() {
  const no = l => mf.per === 'ano' ? l.data.slice(0, 4) === mes.slice(0, 4) : l.data.slice(0, 7) === mes, q = Extrato.semAcento(mf.q).toLowerCase(), base = movs().filter(l => l.pago && no(l));
  const ls = base.filter(l => (!mf.cat || l.cat === mf.cat) && (!mf.cc || l.cc === mf.cc) && (!mf.conta || l.conta === mf.conta) && (!q || Extrato.semAcento([l.desc, l.contato, l.cat, l.obs, num(l.valor)].join(' ')).toLowerCase().includes(q))).sort((a, b) => a.data.localeCompare(b.data));
  const en = ls.filter(l => l.valor > 0 && !transf(l.cat)).reduce((t, l) => t + l.valor, 0), sa = ls.filter(l => l.valor < 0 && !transf(l.cat)).reduce((t, l) => t + l.valor, 0);
  const op = (id, nome, vs, v) => `<select id="${id}" aria-label="${nome}"><option value="">${nome}</option>${vs.sort((a, b) => a.localeCompare(b, 'pt-BR')).map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`, un = k => [...new Set([...base.map(l => l[k]), mf[k]].filter(Boolean))];
  $('view').innerHTML = `<div class="sum"><div><span>Entrou</span><b>${rs(en)}</b></div><div><span>Saiu</span><b class="neg">${rs(sa)}</b></div><div><span>Diferença</span><b class="${en + sa < 0 ? 'neg' : ''}">${rs(en + sa)}</b></div><div><span>Lançamentos</span><b>${ls.length}</b></div></div>
  <div class="bar"><input type="search" id="mq" aria-label="Buscar" placeholder="Buscar nome, descrição ou valor" value="${esc(mf.q)}"><div class="tabs"><button data-a="mper" data-id="mes" aria-pressed="${mf.per === 'mes'}">Mês</button><button data-a="mper" data-id="ano" aria-pressed="${mf.per === 'ano'}">Ano todo</button></div></div>
  <div class="bar filtros">${op('m-cat', 'Todas as categorias', un('cat'), mf.cat)}${op('m-cc', 'Todos os centros de custo', un('cc'), mf.cc)}${op('m-conta', 'Todas as contas', un('conta'), mf.conta)}<button class="b" data-a="mlimpa">Limpar</button><button class="b" data-a="mcopia">Copiar para o Excel</button></div>
  ${ls.length ? `<table class="stack"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th class="n">Valor (R$)</th></tr></thead><tbody>${ls.slice(0, mf.n).map(l => `<tr><td>${br(l.data)}</td><td>${esc(l.desc)}${l.contato && !l.desc.includes(l.contato) || l.obs ? `<small>${esc([l.desc.includes(l.contato) ? '' : l.contato, l.obs].filter(Boolean).join(' · '))}</small>` : ''}</td><td>${esc(l.cat)}${l.cc ? `<small>${esc(l.cc)}</small>` : ''}</td><td>${esc(l.conta)}</td><td class="n">${cor(l.valor)}</td></tr>`).join('')}</tbody></table>${ls.length > mf.n ? `<div class="bar mais"><button class="b" data-a="mmais">Mostrar mais (faltam ${ls.length - mf.n})</button></div>` : ''}` : `<div class="vazio">Nada encontrado. ${mes < INICIO ? 'Até dezembro de 2026, só há o total do mês, no DRE.' : ''}</div>`}
  <p class="nota">Só o que já foi pago ou recebido. Transferências entre contas aparecem na lista, mas não somam no total.</p>`;
  telaMov.ls = ls;
  for (const k of ['cat', 'cc', 'conta']) $('m-' + k).onchange = e => { mf[k] = e.target.value; mf.n = 100; desenha(); };
  $('mq').oninput = e => { mf.q = e.target.value; mf.n = 100; const p = e.target.selectionStart; desenha(); $('mq').focus(); $('mq').setSelectionRange(p, p); };
}
function telaFluxo() {
  const a = mes.slice(0, 4), real = false;
  if (mes < INICIO) { $('view').innerHTML = '<div class="vazio">O fluxo de caixa começa em janeiro de 2027. Antes disso, só há o total do mês, no DRE.</div>'; return; }
  const prev = S.l.filter(l => !l.pago && l.sit !== 'cancelado').map(l => ({ data: l.venc, valor: efeito(l), cat: l.cat })), todos = [...movs().filter(l => l.data >= INICIO), ...prev];
  const uso = todos.filter(l => !transf(l.cat)), s0 = real ? 0 : iniciais() + uso.filter(l => l.data < a + '-01').reduce((t, l) => t + l.valor, 0);
  const linhas = (gs, ini) => { let s = ini; return gs.map(([n, f]) => { const x = uso.filter(f), e = x.filter(l => l.valor > 0).reduce((t, l) => t + l.valor, 0), d = x.filter(l => l.valor < 0).reduce((t, l) => t + l.valor, 0); s += e + d; return { n, e, d, s }; }); };
  const uf = real ? 'Acumulado no ano' : 'Saldo no fim', tab = (t, ls) => { const mx = Math.max(1, ...ls.map(l => Math.max(l.e, -l.d))); return `<div class="scroll"><table class="fx"><thead><tr><th>${t}</th><th class="n">Entrou</th><th class="n">Saiu</th><th class="gr">Comparação</th><th class="n">Diferença</th><th class="n">${uf}</th></tr></thead><tbody>${ls.map(l => `<tr><td>${l.n}</td><td class="n">${cor(l.e)}</td><td class="n">${cor(l.d)}</td><td class="gr"><i style="width:${l.e / mx * 100}%"></i><i class="sa" style="width:${-l.d / mx * 100}%"></i></td><td class="n"><b>${cor(l.e + l.d)}</b></td><td class="n">${cor(l.s)}</td></tr>`).join('')}</tbody></table></div>`; };
  const ms = linhas(MES.map((n, i) => [n, l => l.data.slice(0, 7) === `${a}-${pad(i + 1)}`]), s0), t = ms.reduce((x, l) => [x[0] + l.e, x[1] + l.d], [0, 0]), fim = ms[11].s;
  let sem = '';
  if (!real) { const u = new Date(+a, +mes.slice(5), 0).getDate(), g = []; for (let d = 1; d <= u;) { let f = d; while (f < u && new Date(+a, mes.slice(5) - 1, f).getDay() !== 0) f++; const i = `${mes}-${pad(d)}`, j = `${mes}-${pad(f)}`; g.push([`${pad(d)} a ${pad(f)}/${mes.slice(5)}`, l => l.data >= i && l.data <= j]); d = f + 1; } sem = `<h2 class="sb">${MES[mes.slice(5) - 1]}, por semana</h2>` + tab('Semana', linhas(g, iniciais() + uso.filter(l => l.data < mes + '-01').reduce((x, l) => x + l.valor, 0))); }
  $('view').innerHTML = `<div class="sum">${real ? '' : `<div><span>Saldo no começo</span><b>${rs(s0)}</b></div>`}<div><span>${real ? "Entrou" : "Entra"} em ${a}</span><b>${rs(t[0])}</b></div><div><span>${real ? "Saiu" : "Sai"} em ${a}</span><b class="neg">${rs(t[1])}</b></div><div><span>${real ? 'Diferença no ano' : 'Saldo no fim'}</span><b class="${fim < 0 ? 'neg' : ''}">${rs(fim)}</b></div></div>${sem}${real ? '' : `<h2 class="sb">${a}, por mês</h2>`}${tab('Mês', ms)}
  <p class="nota">Soma o que já aconteceu com o que está previsto pelo vencimento, mesmo sem aprovação.</p>`;
}

/* ---------- ações ---------- */
$('view').onclick = async ev => {
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, id = b.dataset.id, l = S.l.find(x => x.id === +id), e = S.e.find(x => x.id === +id);
  if (a === 'ir') location.hash = id;
  else if (a === 'vermov') { mf = { q: '', cat: id, cc: '', conta: '', per: 'mes', n: 100 }; location.hash = 'movimentacoes'; }
  else if (a === 'mper') { mf.per = id; mf.n = 100; desenha(); }
  else if (a === 'mmais') { mf.n += 300; desenha(); }
  else if (a === 'mlimpa') { mf = { q: '', cat: '', cc: '', conta: '', per: mf.per, n: 100 }; desenha(); }
  else if (a === 'mcopia') { const t = [['Data', 'Competência', 'Descrição', 'Fornecedor ou cliente', 'Categoria', 'Centro de custo', 'Conta', 'Valor', 'Observação'], ...telaMov.ls.map(l => [br(l.data), br(l.comp), l.desc, l.contato, l.cat, l.cc, l.conta, (l.valor / 100).toFixed(2).replace('.', ','), l.obs])].map(x => x.map(y => String(y).replace(/[\t\n\r]/g, ' ').replace(/^[=+@]/, "'$&")).join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); b.textContent = 'Copiado. Cole no Excel'; } catch { b.textContent = 'O navegador não deixou copiar'; } }
  else if (a === 'nova') abreForm(+b.dataset.t);
  else if (a === 'editar') abreForm(sinal(l), l);
  else if (a === 'aprovar') muda('Aprovado.', () => Nuvem.mudar(l.id, 'aprovar'));
  else if (a === 'aprovartodos') { const t = doMes().filter(esperando); pergunta('Aprovar todos', `<p>${t.length} lançamento(s) de ${MES[+mes.slice(5) - 1].toLowerCase()} vão passar a contar no DRE:</p><ul>${t.map(x => `<li>${esc(x.desc)}: ${rs(efeito(x))}</li>`).join('')}</ul>`, 'Aprovar', () => muda(`${t.length} aprovados.`, () => Nuvem.aprovarVarios(t.map(x => x.id)))); }
  else if (a === 'cancelar') muda('Lançamento cancelado.', () => Nuvem.mudar(l.id, 'cancelar'));
  else if (a === 'devolver') muda('Voltou para rascunho.', () => Nuvem.mudar(l.id, 'devolver'));
  else if (a === 'pagar') { if (!S.conta.id) return aviso('Cadastre antes o saldo inicial do banco.', true); const r = sinal(l) > 0; pergunta(r ? 'Marcar como recebido' : 'Marcar como pago', `<p>${esc(l.desc)}: ${rs(l.valor)}. O sistema só anota. ${r ? '' : 'O pagamento é feito por você, no banco.'}</p><div class="fs"><label>Data<input type="date" id="g-d" value="${l.venc}"></label>${S.contas.length > 1 ? `<label>Banco<select id="g-b">${S.contas.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label>` : ''}</div>`, 'Confirmar', () => { const d = $('g-d').value; if (!d) return 'Informe a data.'; return muda(r ? 'Marcado como recebido.' : 'Marcado como pago.', () => Nuvem.mudar(l.id, 'pagar', d, +($('g-b')?.value || S.conta.id))); }); }
  else if (a === 'importa') S.conta.id ? $('arq').click() : aviso('Cadastre antes o saldo inicial do banco.', true);
  else if (a === 'cv') { cv = id; desenha(); }
  else if (a === 'dv') { dv = id; desenha(); }
  else if (a === 'abre') { aberto.has(id) ? aberto.delete(id) : aberto.add(id); desenha(); }
  else if (a === 'conc') muda('Conciliado.', () => Nuvem.conciliar(e.id, [+b.dataset.l]));
  else if (a === 'lanca') { const c = $('c' + id).value; if (!c) { $('c' + id).focus(); return; } muda(papel === 'diretoria' ? 'Lançado e conciliado.' : 'Conciliado. Falta a diretoria aprovar.', () => Nuvem.lancar([doBanco(e, c)], false, e.id)); }
  else if (a === 'conctodos') { const p = planoTodos(); muda(`${p.length} conciliados.`, () => Nuvem.conciliarVarios(p.map(([x, s]) => s.l ? { extrato: x.id, lancamento: s.l.id } : { extrato: x.id, item: doBanco(x, s.cat) }))); }
  else if (a === 'arquiva') muda('Arquivado. Continua contando no saldo do banco.', () => Nuvem.arquivar(e.id, true));
  else if (a === 'desv') muda('Voltou para pendentes.', () => e.arq ? Nuvem.arquivar(e.id, false) : Nuvem.desconciliar(e.id));
  else if (a === 'outro') {
    const sg = Math.sign(e.valor), o = S.l.filter(x => !x.pago && x.sit !== 'cancelado' && Math.sign(efeito(x)) === sg).sort((x, y) => dias(x.venc, e.data) - dias(y.venc, e.data)).slice(0, 80), m = () => [...document.querySelectorAll('.g-o:checked')].map(x => S.l.find(y => y.id === +x.value));
    pergunta('Ligar a lançamentos', o.length ? `<p>${esc(e.desc)}: <b>${rs(e.valor)}</b>. Marque um ou mais, até a soma bater.</p><div class="lst">${o.map(x => `<label><input type="checkbox" class="g-o" value="${x.id}" id="go${x.id}"><span>${br(x.venc)} · ${esc(x.desc)}</span><b>${num(efeito(x))}</b></label>`).join('')}</div><p id="g-t"></p>` : '<p>Não há lançamento em aberto desse tipo. Use "Lançar e conciliar".</p>', o.length ? 'Conciliar' : 'Entendi', () => { if (!o.length) return; const g = m(), t = g.reduce((q, x) => q + efeito(x), 0); if (t !== e.valor) return `A soma marcada é ${rs(t)} e precisa ser ${rs(e.valor)}.`; return muda('Conciliado.', () => Nuvem.conciliar(e.id, g.map(x => x.id))); });
    const at = () => { if ($('g-t')) $('g-t').textContent = 'Soma marcada: ' + rs(m().reduce((q, x) => q + efeito(x), 0)); }; at(); document.querySelectorAll('.g-o').forEach(x => x.onchange = at);
  }
  else if (a === 'divide') {
    const sg = Math.sign(e.valor), tot = Math.abs(e.valor), lin = () => `<div class="dv"><select aria-label="Categoria"><option value="">Escolha a categoria…</option>${opcoes(sg)}</select><input type="text" inputmode="decimal" placeholder="0,00" aria-label="Valor"></div>`;
    const ler = () => [...document.querySelectorAll('.dv')].map(d => ({ cat: d.children[0].value, v: Extrato.centavos(d.children[1].value) })).filter(x => x.cat || x.v);
    pergunta('Dividir em categorias', `<p>${esc(e.desc)}: <b>${rs(tot)}</b></p><div id="g-dv">${lin()}${lin()}</div><button type="button" class="b s" id="g-m">+ Outra categoria</button><p id="g-t"></p>`, 'Lançar e conciliar', () => { const p = ler(); if (p.length < 2) return 'Use pelo menos duas categorias.'; if (p.some(x => !x.cat || !(x.v > 0))) return 'Preencha a categoria e o valor em cada linha.'; const t = p.reduce((q, x) => q + x.v, 0); if (t !== tot) return `A soma é ${rs(t)} e precisa ser ${rs(tot)}.`; return muda(`Dividido em ${p.length} lançamentos.`, () => Nuvem.lancar(p.map(x => doBanco(e, x.cat, x.v)), false, e.id)); });
    const at = () => { $('g-t').textContent = 'Falta distribuir: ' + rs(tot - ler().reduce((q, x) => q + (x.v || 0), 0)); }; at(); $('g-dv').oninput = at; $('g-m').onclick = () => $('g-dv').insertAdjacentHTML('beforeend', lin());
  }
  else if (a === 'conta') { S.conta = S.contas.find(c => c.id === +id); desenha(); }
  else if (a === 'saldo' || a === 'novaconta') {
    const nova = a === 'novaconta', c = nova ? { ...SEM, nome: '' } : S.conta;
    if (papel !== 'diretoria') return aviso('Só a diretoria muda o saldo inicial.', true);
    pergunta(nova ? 'Outro banco' : 'Saldo inicial: ' + c.nome, `<p>Copie do extrato do banco o saldo no fim de um dia. A conferência começa no dia seguinte.</p><div class="fs">${nova ? '<label class="i">Nome do banco<input type="text" id="g-n" maxlength="40" placeholder="Caixa"></label>' : ''}<label>Saldo (R$)<input type="text" id="g-s" inputmode="decimal" value="${nova ? '' : num(c.saldo)}"></label><label>No fim do dia<input type="date" id="g-d" value="${c.data}"></label></div>`, 'Salvar', async () => {
      const v = Extrato.centavos($('g-s').value), d = $('g-d').value, nome = nova ? $('g-n').value.trim() : c.nome;
      if (!nome) return 'Escreva o nome do banco.'; if (nova && S.contas.some(x => x.nome.toLowerCase() === nome.toLowerCase())) return 'Esse banco já está cadastrado.';
      if (v === null || !d) return 'Informe o saldo e a data.'; if (!nova && S.e.some(x => daConta(x) && x.data <= d)) return 'Já há extrato importado nesse dia ou antes. Escolha uma data anterior.';
      const m = await muda(nova ? 'Banco cadastrado.' : 'Saldo inicial salvo.', () => Nuvem.conta({ ...c, nome, saldo: v, data: d }));
      if (!m && nova) { S.conta = S.contas.find(x => x.nome === nome) || S.conta; desenha(); } return m;
    });
  }
  else if (a === 'digita') { // para banco sem arquivo de extrato: o saldo do papel confere cada linha
    if (!S.conta.id) return aviso('Cadastre antes o saldo inicial do banco.', true);
    const ult = S.e.filter(x => daConta(x)).reduce((t, x) => x.data > t ? x.data : t, ''), sb = saldoBanco();
    pergunta('Digitar movimento: ' + S.conta.nome, `<p>Copie do extrato, um por vez, do mais antigo para o mais novo. Saldo até agora: <b>${rs(sb)}</b>.</p><div class="fs"><label class="i">Descrição, como no extrato<input type="text" id="g-t" maxlength="120"></label><label>Data<input type="date" id="g-d" value="${ult}"></label><label>Tipo<select id="g-e"><option value="1">Entrou (C)</option><option value="-1">Saiu (D)</option></select></label><label>Valor (R$)<input type="text" id="g-v" inputmode="decimal"></label><label>Saldo depois dele (R$)<input type="text" id="g-s"></label></div><p>Se o saldo no extrato tiver D, digite com D no fim: 611,91 D.</p>`, 'Gravar', () => {
      const t = $('g-t').value.replace(/\s+/g, ' ').trim(), d = $('g-d').value, v = Extrato.centavos($('g-v').value), sx = $('g-s').value.trim(), neg = /d$/i.test(sx), s1 = Extrato.centavos(sx.replace(/\s*[cd]$/i, ''));
      if (!t || !d) return 'Preencha a descrição e a data.'; if (!(v > 0)) return 'Informe o valor sem sinal, por exemplo 125,00.'; if (s1 === null) return 'Informe o saldo que aparece ao lado do movimento.';
      if (d <= S.conta.data) return `A data precisa ser depois de ${br(S.conta.data)}, o dia do saldo inicial.`; if (d > hoje()) return 'Essa data ainda não chegou.'; if (d < ult) return `Já há movimento em ${br(ult)}. Digite do mais antigo para o mais novo.`;
      const valor = v * +$('g-e').value, s = neg ? -Math.abs(s1) : s1; if (sb + valor !== s) return `Não fecha: ${rs(sb)} com este movimento dá ${rs(sb + valor)}. Confira o valor, o tipo e o saldo, ou se pulou algum.`;
      mes = d.slice(0, 7); cv = 'pend'; const ordem = 1 + S.e.filter(x => daConta(x) && x.data === d && x.desc === t && x.valor === valor).length;
      return muda('Movimento gravado. Falta conciliar.', () => Nuvem.importar(S.conta.id, [{ data: d, desc: t, valor, ordem }]));
    });
  }
  else if (a === 'copia') { const { h, r } = dreAtual(), t = [['Código', 'Categoria', ...h], ...r.map(x => [x.c, x.n, ...x.v.map(v => (v / 100).toFixed(2).replace('.', ','))])].map(x => x.join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); b.textContent = 'Copiado. Cole no Excel'; } catch { b.textContent = 'O navegador não deixou copiar'; } }
};
$('ant').onclick = () => { const m = maisMes(mes + '-01', porAno() ? -12 : -1).slice(0, 7); if (m >= '2019-01') mes = m; desenha(); };
$('pro').onclick = () => { mes = maisMes(mes + '-01', porAno() ? 12 : 1).slice(0, 7); desenha(); };
document.querySelectorAll('nav button').forEach(b => b.onclick = () => { location.hash = b.dataset.v; });
function rota() { const h = location.hash.slice(1); view = ['lancamentos', 'conciliacao', 'movimentacoes', 'fluxo', 'dre'].includes(h) ? h : 'lancamentos'; desenha(); }
addEventListener('hashchange', rota);
const porAno = () => (view === 'dre' && dv === 'ano') || (view === 'movimentacoes' && mf.per === 'ano');
function desenha() {
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('tit').textContent = { lancamentos: 'Lançamentos', conciliacao: 'Conciliação', movimentacoes: 'Movimentações', fluxo: 'Fluxo de caixa', dre: 'DRE' }[view]; $('mesn').textContent = porAno() ? mes.slice(0, 4) : `${MES[+mes.slice(5) - 1]} ${mes.slice(0, 4)}`;
  const n = pend().length; $('npend').hidden = !n; $('npend').textContent = n;
  ({ lancamentos: telaLanc, conciliacao: telaConc, movimentacoes: telaMov, fluxo: telaFluxo, dre: telaDre })[view]();
}

/* ---------- entrada ---------- */
const mostraTela = t => { $('entrada').hidden = t !== 'entrada'; $('app').hidden = t !== 'app'; };
async function abre() {
  papel = await Nuvem.papel();
  if (!papel) { await Nuvem.sair(); throw new Error('Este login ainda não tem acesso ao financeiro. Peça à diretoria.'); }
  document.body.dataset.papel = papel; $('copia').hidden = papel !== 'diretoria'; $('quem').textContent = { diretoria: 'Diretoria', financeiro: 'Financeiro', leitura: 'Só consulta' }[papel];
  await recarrega(); mostraTela('app'); rota();
}
async function fecha(m) { await Nuvem.sair(); S.l = []; S.e = []; S.contas = []; S.conta = SEM; HISTORICO = {}; $('view').textContent = ''; document.querySelectorAll('dialog[open]').forEach(d => d.close()); mostraTela('entrada'); $('en-er').textContent = m || ''; }
$('en').onsubmit = async ev => {
  ev.preventDefault(); const b = $('en-b'); $('en-er').textContent = ''; b.disabled = true; b.textContent = 'Entrando…';
  try { await Nuvem.entrar($('en-email').value.trim(), $('en-senha').value); $('en-senha').value = ''; await abre(); } catch (x) { $('en-er').textContent = x.message; }
  b.disabled = false; b.textContent = 'Entrar';
};
$('sair').onclick = () => fecha();
$('copia').onclick = () => pergunta('Cópia de segurança', '<p>Baixa um arquivo com tudo o que está no financeiro: lançamentos, extratos, categorias, histórico e registro de quem fez o quê.</p><p><b>O arquivo tem dados reservados.</b> Guarde numa pasta da cooperativa com acesso restrito. Não mande por WhatsApp nem suba no GitHub.</p>', 'Baixar cópia', async () => {
  let c; try { c = await Nuvem.copia(); } catch (x) { return x.message; }
  const d = new Date(), a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(c)], { type: 'application/json' }));
  a.href = u; a.download = `copia financeiro ${hoje()} ${pad(d.getHours())}h${pad(d.getMinutes())}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60e3);
  aviso(`Cópia baixada: ${c.linhas.lancamentos} lançamentos e ${c.linhas.extrato} movimentos do banco.`);
});
$('senha').onclick = () => pergunta('Trocar senha', '<div class="fs"><label class="i">Senha nova, com 12 caracteres ou mais<input type="password" id="g-s1" autocomplete="new-password"></label><label class="i">Repita a senha nova<input type="password" id="g-s2" autocomplete="new-password"></label></div>', 'Trocar', async () => {
  const p = $('g-s1').value; if (p.length < 12) return 'Use pelo menos 12 caracteres.'; if (p !== $('g-s2').value) return 'As duas senhas não são iguais.';
  try { await Nuvem.trocarSenha(p); } catch (x) { return x.message; } aviso('Senha trocada.');
});
let mexeu = Date.now(); for (const x of ['pointerdown', 'keydown']) addEventListener(x, () => { mexeu = Date.now(); }, true);
setInterval(() => { if (!$('app').hidden && Date.now() - mexeu > 30 * 60e3) fecha('Saímos porque a tela ficou 30 minutos parada.'); }, 60e3);
// ao voltar para a janela, busca o que os colegas lançaram
addEventListener('focus', async () => { if ($('app').hidden || ocupado || Date.now() - lidoEm < 60e3 || document.querySelector('dialog[open]')) return; try { await recarrega(); if (!document.querySelector('dialog[open]')) desenha(); } catch (x) { aviso(x.message, true); } });
(async () => { try { if (await Nuvem.sessao()) return await abre(); } catch (x) { $('en-er').textContent = x.message; } mostraTela('entrada'); })();
}

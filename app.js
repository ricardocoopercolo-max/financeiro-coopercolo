{
const VERSAO='piloto 1.1 (24/12/2026)';
const CAD='cadastro@coopercolo.com.br';
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/* Código do prestador exigido na guia de solicitação (Manual Fature Certo, v.20, set/2024) */
const PREST=[[/\bamil\b/,'13441060'],[/\bgeap\b/,'38152/01'],[/\blife\b/,'4032039'],[/\bpostal\b/,'15.315.871/0001-71'],[/saude caixa/,'11412'],[/\btrt\b/,'15315']];
const prestDe=c=>{const n=norm(c);return (PREST.find(([re])=>re.test(n))||[])[1]||''};
const pad=n=>String(n).padStart(2,'0');
const fmtD=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d.split('-').reverse().join('/'):(d||'');
const hoje=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const crmKey=v=>String(v||'').replace(/\D/g,'').replace(/^0+/,'');

/* ---------- armazenamento local (só neste aparelho) ---------- */
const KEY='coopercolo-piloto-v1';
let DB={perfil:{},envios:[],modelos:[]};
try{const t=localStorage.getItem(KEY);if(t)DB=Object.assign(DB,JSON.parse(t))}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(DB));return true}catch{return false}};
const anexosMem={}; // arquivos ficam só na memória até fechar a página

const novoHon=()=>({valor:'',base:'',instr:true,ok:'',menos:''});
const blank=()=>({med:{nome:'',crm:''},pac:{nome:'',cpf:'',nasc:'',tel:'',cart:''},conv:'',prest:'',hosp:'',data:'',regime:'Internação',carater:'Eletiva',cid:null,cid2:null,procs:[{cod:'',desc:'',qtd:1,lado:'Não se aplica',livre:false}],robotica:false,princMan:false,cassi:'',grauEndo:'',plano:'',eq:{},hon:novoHon(),opme:'Não',opmeDesc:'',indic:'',obs:'',modo:'pedido',eletiva:false,rec:null,recPerg:null,urg:{data:'',inicio:'',fim:'',aux1:'',aux1crm:'',aux1coop:'',aux2:'',aux2crm:'',aux2coop:'',aux3:'',aux3crm:'',aux3coop:'',instr:'',instrNome:'',rateio:false,destino:'Enfermaria / apartamento',declaro:false}});
let S=blank(),R={procs:[]},files=[],opFiles=[],L={cbhpm:[],hospitais:[],convenios:[]},CID=null,COOP=[],MED={},cur='novo';
S.med={nome:DB.perfil.nome||'',crm:DB.perfil.crm||''};

/* ---------- listas ---------- */
fetch('listas.json?v=9').then(r=>r.json()).then(j=>{L=j}).catch(()=>{});
fetch('cooperados.json').then(r=>r.json()).then(a=>{COOP=a.map(([nome,crm,esp])=>({nome,crm:crmKey(crm),esp,n:norm(nome+' '+crm)}));COOP.forEach(c=>MED[c.crm]=c.nome);if(shKind==='coop')renderSheet();crmCheck()}).catch(()=>{});
let EMP=[];fetch('empresas.json?v=11').then(r=>r.json()).then(a=>{EMP=a;if(shKind==='rec')renderSheet()}).catch(()=>{});
let ORD={cbhpm:{},promedica:{},aux:{}};
fetch('ordem.json?v=9').then(r=>r.json()).then(j=>{ORD=j;renderProcs();if(cur==='op')renderProcs('op-procs')}).catch(()=>{});
let cidP=null;
const loadCid=()=>cidP||(cidP=fetch('cid10.json').then(r=>r.json()).then(a=>CID=a.map(([c,d])=>({c,d,n:norm(c.replace('.','')+' '+c+' '+d)}))));

/* ---------- estado <-> campos ---------- */
const get=k=>k.split('.').reduce((o,p)=>o?.[p],S);
const put=(k,v)=>{const p=k.split('.');let o=S;while(p.length>1)o=o[p.shift()];o[p[0]]=v};
function fill(){
  document.querySelectorAll('[data-k]').forEach(e=>{if(e.type==='checkbox')e.checked=!!get(e.dataset.k);else e.value=get(e.dataset.k)??''});
  document.querySelectorAll('[data-seg]').forEach(g=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(S[g.dataset.seg]===b.dataset.v))));
  showPick('conv',S.conv);$('prest-wrap').hidden=!S.prest;showPick('hosp',S.hosp);
  showPick('cid',S.cid&&[S.cid.c,S.cid.d]);showPick('cid2',S.cid2&&[S.cid2.c,S.cid2.d]);
  $('opme-wrap').hidden=S.opme!=='Sim';
  const u=S.modo==='urgencia',el=u&&S.eletiva;
  document.querySelectorAll('[data-seg="modo"] button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===(el?'busca':S.modo))));
  $('s-urg').hidden=!u;$('cir-data-wrap').hidden=u;$('carater-wrap').hidden=u;
  $('opme-lbl').textContent=u?'Usou OPME?':'Vai precisar de OPME?';
  $('ind-lbl').innerHTML=u?(el?'Resumo do quadro (opcional)':'Justificativa da urgência (opcional)'):'Resumo do quadro e justificativa <b>*</b>';
  $('modo-hint').textContent=el?'O pedido deste paciente não está neste celular: preencha os dados e a realização de uma vez.':u?'Para quando você operou sem pedido prévio. Preencha tudo de uma vez: os dados do pedido e a realização.':'Para pedir a autorização antes da cirurgia. Depois de operar, toque em “Cirurgia realizada” e procure o paciente.';
  if(cur==='novo')$('ttl').textContent=el?'Cirurgia realizada':u?'Cirurgia de urgência':'Novo relatório cirúrgico';
  renderProcs();renderAux('urg');renderAux('ped');recTela('n');if(u){eqTela('urg');ratTela('urg')}docTela('n');naoTela();honTela('n',true);
}
function showPick(k,v){
  const b=$('p-'+k);
  if(!v){b.innerHTML='<em>'+({conv:'Toque para escolher o convênio',hosp:'Toque para escolher o hospital',cid:'Busque pelo código ou pelo nome da doença',cid2:'Opcional'})[k]+'</em>';return}
  b.innerHTML=Array.isArray(v)?'<strong>'+esc(v[0])+'</strong>'+esc(v[1]):esc(v);
}
document.addEventListener('input',e=>{
  const k=e.target.dataset?.k;if(!k)return;
  if(k==='pac.cpf'){const d=e.target.value.replace(/\D/g,'').slice(0,11);e.target.value=d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');$('cpf-err').hidden=d.length<11||cpfOk(d)}
  put(k,e.target.type==='checkbox'?e.target.checked:e.target.value);
  if(k==='med.crm')crmCheck(true);
});
document.addEventListener('change',e=>{const k=e.target.dataset?.k;if(k)put(k,e.target.type==='checkbox'?e.target.checked:e.target.value)});
document.querySelectorAll('[data-seg]').forEach(g=>g.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(g.dataset.seg==='modo'){if(b.dataset.v==='busca'){buscaPaciente();return}S.eletiva=false}
  S[g.dataset.seg]=b.dataset.v;fill()}));
/* cirurgia eletiva realizada: acha o pedido pelo nome ou pelo CPF do paciente */
function buscaPaciente(){openSheet('paci',v=>{if(v.novo){S.modo='urgencia';S.eletiva=true;if(v.nome&&!S.pac.nome)S.pac.nome=v.nome;if(cur!=='novo')showView('novo');fill();$('s-pac').scrollIntoView({behavior:'smooth'})}else openOp(v)})}
function crmCheck(typed){
  if(Nuvem.sessao){$('crm-hint').textContent='Preenchido pelo seu login.';return}
  const k=crmKey(S.med.crm),nm=MED[k];
  $('crm-hint').textContent=!k?'Digite o CRM ou o seu nome e escolha na lista. Fica guardado neste celular para os próximos relatórios.':nm?'CRM encontrado na lista de cooperados.':(k.length>=4?'CRM não encontrado na lista: escreva seu nome.':'');
  if(typed&&nm&&S.med.nome!==nm){S.med.nome=nm;$('med-nome').value=nm}
}
function cpfOk(d){
  if(!/^\d{11}$/.test(d)||/^(\d)\1{10}$/.test(d))return false;
  for(const n of [9,10]){let s=0;for(let i=0;i<n;i++)s+=+d[i]*(n+1-i);if((s*10%11)%10!==+d[n])return false}
  return true;
}

const telDig=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length>11&&d.startsWith('55'))d=d.slice(2);return d.replace(/^0+/,'')};
const telOk=v=>/^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(telDig(v));
const telFmt=v=>{const d=telDig(v).slice(0,11);return d.length<3?d:`(${d.slice(0,2)}) `+(d.length<7?d.slice(2):d.length<11?d.slice(2,6)+'-'+d.slice(6):d.slice(2,7)+'-'+d.slice(7))};
const cpfFmt=v=>String(v||'').replace(/\D/g,'').slice(0,11).replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');
$('op-cpf').addEventListener('input',e=>{e.target.value=cpfFmt(e.target.value)});
for(const w of ['n','op'])for(const k of ['cpf','tel'])$(`${w}-nao-${k}`).addEventListener('change',e=>{NAO[w][k]=e.target.checked});
for(const i of ['pac-tel','op-tel'])$(i).addEventListener('input',e=>{const t=e.target;if(t.selectionEnd===t.value.length)t.value=telFmt(t.value)});
const pedeCart=c=>!!c&&!/^(particular|reembolso|bradesco)/.test(norm(c));

/* ---------- nome do cirurgião: sugestões da lista de cooperados ---------- */
function sugere(){
  const el=$('med-sug'),q=norm(S.med.nome).trim(),t=q.split(/\s+/).filter(Boolean);
  const l=Nuvem.sessao||q.length<3||MED[crmKey(S.med.crm)]===S.med.nome?[]:COOP.filter(c=>t.every(x=>c.n.includes(x))).slice(0,6);
  el.innerHTML=l.map(c=>`<button type="button" class="pick sug" data-sug="${esc(c.crm)}"><strong>${esc(c.nome)}</strong><em>CRM ${esc(c.crm)}</em></button>`).join('');
}
$('med-nome').addEventListener('input',()=>setTimeout(sugere));
$('med-crm').addEventListener('input',()=>setTimeout(sugere));
$('med-sug').addEventListener('click',e=>{const b=e.target.closest('[data-sug]');if(!b)return;const k=b.dataset.sug;S.med={...S.med,crm:k,nome:MED[k]};$('med-crm').value=k;$('med-nome').value=MED[k];sugere();crmCheck()});

/* ---------- procedimentos ---------- */
const PL={procs:{arr:()=>S.procs,st:()=>S,conv:()=>S.conv},'op-procs':{arr:()=>R.procs,st:()=>R,conv:()=>R.convenio}};
/* Principal: vem marcado o de maior valor na tabela do convênio (ordem.json traz só a ordem, sem valores). */
const ehProm=c=>/promedica/.test(norm(c)),comCod=a=>a.filter(p=>p.cod);
const nivel=(id,p)=>ORD[ehProm(PL[id].conv())?'promedica':'cbhpm']?.[p.cod];
function sugerido(id){const a=comCod(PL[id].arr());if(a.length<2||a.some(p=>nivel(id,p)==null))return null;return a.reduce((m,p)=>nivel(id,p)>nivel(id,m)?p:m)}
function setPrinc(a,p){const c=comCod(a),old=c.find(x=>x.princ);if(old===p)return;
  if(c.length===2&&old){old.via=p.via||'';p.via=''}else c.forEach(x=>x.via='');
  a.forEach(x=>x.princ=x===p)}
function acerta(id){const st=PL[id].st(),a=PL[id].arr(),c=comCod(a);
  a.forEach(p=>{if(!p.cod){p.princ=false;p.via=''}});
  if(c.length<2){c.forEach(p=>{p.princ=false;p.via=''});st.princMan=false;return}
  const at=c.find(p=>p.princ);if(!at)st.princMan=false;
  if(!st.princMan){const g=sugerido(id);if(!g)c.forEach(p=>p.princ=false);else if(!at||nivel(id,g)!==nivel(id,at))setPrinc(a,g)}}
const faltaProc=id=>{acerta(id);const a=comCod(PL[id].arr()),f=[];if(a.length>1){if(!a.some(p=>p.princ))f.push('Qual é o procedimento principal');
  else if(!ehProm(PL[id].conv())&&a.some(p=>!p.princ&&!p.via))f.push('A via de acesso de cada procedimento secundário (mesma via ou via diferente)')}return f};
/* o que vai no relatório */
function saiProcs(id){acerta(id);const a=comCod(PL[id].arr()),g=PL[id].st().princMan?sugerido(id):null,m=a.find(p=>p.princ);
  return{procedimentos:a.map(x=>({codigo:x.cod,descricao:x.desc,quantidade:x.qtd,lado:x.lado,digitado:!!x.livre,papel:a.length<2?'Único':x.princ?'Principal':'Secundário',via:a.length>1&&!x.princ?x.via||'':''})),
    principalEscolhido:!!PL[id].st().princMan,principalMaiorValor:g&&m&&nivel(id,g)>nivel(id,m)?{codigo:g.cod,descricao:g.desc}:null}}
const papelTxt=x=>x.papel==='Único'?'Único':x.papel==='Principal'?'Principal':x.papel?(x.via||'Secundário'):'';
/* recados para a equipe: vão só no e-mail e no relatório interno, nunca na solicitação ao convênio */
function avisos(r){const o=r.realizada||r,l=[];
  if(o.principalMaiorValor){const m=(o.procedimentos||[]).find(p=>p.papel==='Principal');l.push(`O médico escolheu como principal ${m?.codigo} ${m?.descricao}. Pela tabela, o de maior valor é ${o.principalMaiorValor.codigo} ${o.principalMaiorValor.descricao}.`)}
  if(r.grauEndometriose)l.push('Endometriose (Promédica): '+r.grauEndometriose+'.');
  if(r.valorMedico)l.push('Valor informado pelo médico (Planserv): '+r.valorMedico+'.');
  const z=r.realizada;
  if(z?.faltam?.length)l.push('FALTA RECEBER: '+z.faltam.join('; ')+'.');
  const rc=z||r.medico;if(rc?.recebePadrao)l.push(`FOLHA: neste caso o médico quer receber por ${rc.recebePor.nome}. O padrão dele é ${rc.recebePadrao.nome}.`);
  if(r.semPedido)l.push('O médico não achou o pedido no aplicativo e preencheu tudo agora. Conferir se já existe pedido ou orçamento deste paciente.');
  if(z&&!r.semPedido&&r.tipo!=='urgencia'){
    if(z.hospital&&z.hospital!==r.hospital)l.push(`HOSPITAL MUDOU: pedido para ${r.hospital}, cirurgia realizada em ${z.hospital}.`);
    if(z.cidMudou)l.push(`CID MUDOU: pedido com ${[r.cid?.c,r.cid2?.c].filter(Boolean).join(' e ')}, realizado com ${[z.cid?.c,z.cid2?.c].filter(Boolean).join(' e ')}.`);
    if(z.codigosNovos?.length||z.codigosRetirados?.length)l.push('CÓDIGOS MUDARAM em relação ao pedido.'+(z.codigosNovos?.length?' Acrescentados: '+z.codigosNovos.join(', ')+'.':'')+(z.codigosRetirados?.length?' Não realizados: '+z.codigosRetirados.join(', ')+'.':''))}
  const ax=r.realizada?.auxiliares;
  if(ax?.deixouDeCobrar)l.push(`Auxiliares: ${ax.previstos==null?'o app não tem o número previsto para esta cirurgia':'a cirurgia prevê '+ax.previstos+' e o médico informou '+ax.informados}. O médico confirmou deixar de cobrar ${ax.emBranco.length?ax.emBranco.join(' e '):'auxiliar'}.`);
  const h=o.honorarios||r.honorarios;
  if(h){l.push(`Valor definido pelo médico: ${brl(h.valor)} ${h.base==='equipe'?'para a equipe toda':'só do cirurgião, com a equipe somada'}. Total: ${brl(h.total)}.`);
    l.push('Divisão aprovada pelo médico: '+h.itens.map(i=>`${i.funcao}${i.nome?' ('+i.nome+')':''} ${brl(i.valor)}`).join('; ')+'.');
    if(h.confirmouMenos)l.push(`Auxiliares: ${h.previstos==null?'o app não tem o número previsto para esta cirurgia':'a cirurgia prevê '+h.previstos}; ${h.informados?`o médico informou ${h.informados} e confirmou que só ${h.informados===1?'esse participa':'esses participam'}`:'o médico confirmou que opera sem auxiliar'}.`)}
  if(o.robotica)l.push('Cirurgia robótica.');
  if(r.realizada?.rateio===true)l.push('FOLHA: o médico pediu o rateio entre a equipe. A divisão está no arquivo “Ficha para a folha”.');
  return l}
const ehCassi=()=>/^cassi\b/.test(norm(S.conv));
const ehEndo=()=>ehProm(S.conv)&&(/^N80/.test(S.cid?.c||'')||/^N80/.test(S.cid2?.c||'')||S.procs.some(p=>/endometrios/.test(norm(p.desc))));
function extras(){$('cassi-wrap').hidden=!ehCassi();$('plano-wrap').hidden=!/^reembolso/.test(norm(S.conv));$('endo-wrap').hidden=!ehEndo()}
const newProc=()=>({cod:'',desc:'',qtd:1,lado:'Não se aplica',livre:false,princ:false,via:''});
function renderProcs(id='procs'){
  acerta(id);if(id==='procs')extras();
  const a=PL[id].arr(),st=PL[id].st(),pre=id==='procs'?'p':'o',mult=comCod(a).length>1,prom=ehProm(PL[id].conv()),sug=mult?sugerido(id):null,at=a.find(p=>p.princ);
  $(id).innerHTML=a.map((p,i)=>`<div class="proc">
${a.length>1?`<button type="button" class="del" data-del="${i}">Remover</button>`:''}
<label>Procedimento ${i+1} <b>*</b></label>
<button type="button" class="pick" data-pickproc="${i}">${p.cod?'<strong>'+esc(p.cod)+'</strong>'+esc(p.livre?'':p.desc):'<em>Busque pelo código CBHPM ou pelo nome</em>'}</button>
${p.livre?`<label for="${pre}d-${i}">Descrição do procedimento</label><input id="${pre}d-${i}" data-pdesc="${i}" value="${esc(p.desc)}">`:''}
<div class="row">
<div><label for="${pre}q-${i}">Quantidade</label><input id="${pre}q-${i}" type="number" min="1" inputmode="numeric" data-pq="${i}" value="${esc(p.qtd)}"></div>
<div><label for="${pre}l-${i}">Lado</label><select id="${pre}l-${i}" data-pl="${i}">${['Não se aplica','Direito','Esquerdo','Bilateral'].map(o=>`<option${o===p.lado?' selected':''}>${o}</option>`).join('')}</select></div>
</div>${mult&&p.cod?papelHTML(p,i):''}</div>`).join('');
  function papelHTML(p,i){
    if(p.princ)return `<div class="papel"><span class="tag okk">Principal</span> <span class="small">${st.princMan?'Escolhido por você.':'É o de maior valor na tabela.'}</span>${st.princMan&&sug&&nivel(id,sug)!==nivel(id,p)?'<button type="button" class="lnk" data-auto>Voltar ao de maior valor</button>':''}</div>`;
    if(st.pergunta===p)return `<div class="box warn" role="alert"><strong>Mudar o principal reduz o valor da cirurgia</strong><p>${esc(p.desc)} vale menos na tabela do que ${esc(at.desc)}. O principal é pago inteiro, e os outros, só em parte. Se você trocar, o valor total cai.</p><div class="toolbar" style="margin:8px 0 0"><button type="button" class="btn" data-nao>Manter como está</button><button type="button" class="btn sair" data-sim="${i}">Trocar mesmo assim</button></div></div>`;
    const troca=`<button type="button" class="lnk" data-princ="${i}">${at?'Tornar este o principal':'Este é o principal'}</button>`;
    if(!at)return `<div class="papel"><span class="small">Qual é o principal?</span> ${troca}</div>`;
    return `<div class="papel">${prom?'<span class="tag">Secundário</span> ':`<label>Via de acesso, em relação ao principal <b>*</b></label><div class="seg">${['Mesma via','Via diferente'].map(v=>`<button type="button" data-via="${i}" data-v="${v}" aria-pressed="${p.via===v}">${v}</button>`).join('')}</div>`}${troca}</div>`;
  }
}
for(const id of Object.keys(PL)){
  const el=$(id),A=()=>PL[id].arr();
  el.addEventListener('click',e=>{
    const d=e.target.closest('[data-del]');if(d){PL[id].st().pergunta=null;A().splice(+d.dataset.del,1);renderProcs(id);return}
    const st=PL[id].st(),b=e.target.closest('button');
    if(b?.dataset.via){A()[+b.dataset.via].via=b.dataset.v;renderProcs(id);return}
    if(b&&'auto' in b.dataset){st.princMan=false;st.pergunta=null;renderProcs(id);return}
    if(b&&'nao' in b.dataset){st.pergunta=null;renderProcs(id);return}
    if(b?.dataset.princ||b?.dataset.sim){const a=A(),q=a[+(b.dataset.princ||b.dataset.sim)],at=a.find(x=>x.princ);
      if(!livre(PL[id].conv())&&b.dataset.princ&&at&&nivel(id,q)<nivel(id,at)){st.pergunta=q;renderProcs(id);return}
      st.pergunta=null;setPrinc(a,q);const g=sugerido(id);st.princMan=!(g&&nivel(id,g)===nivel(id,q));renderProcs(id);return}
    const p=e.target.closest('[data-pickproc]');if(p){const i=+p.dataset.pickproc;openSheet('cbhpm',v=>{Object.assign(A()[i],v,{princ:false,via:''});PL[id].st().pergunta=null;renderProcs(id)})}
  });
  const upd=e=>{const t=e.target,a=A();
    if(t.dataset.pq)a[+t.dataset.pq].qtd=Math.max(1,parseInt(t.value)||1);
    if(t.dataset.pdesc)a[+t.dataset.pdesc].desc=t.value;
    if(t.dataset.pl)a[+t.dataset.pl].lado=t.value;
  };
  el.addEventListener('input',upd);el.addEventListener('change',upd);
}
const addProc=id=>{const a=PL[id].arr();a.push(newProc());renderProcs(id);openSheet('cbhpm',v=>{Object.assign(a[a.length-1],v);renderProcs(id)})};
$('add-proc').onclick=()=>addProc('procs');
$('op-add-proc').onclick=()=>addProc('op-procs');

/* ---------- busca (folha de seleção) ---------- */
let shKind=null,shCb=null,shItems=[];
const TIT={conv:'Convênio',hosp:'Hospital',cid:'CID principal',cid2:'CID secundário',cbhpm:'Procedimento CBHPM',coop:'Escolher auxiliar',rec:'Você recebe por qual grupo?',paci:'Qual paciente você operou?'};
document.addEventListener('click',e=>{const b=e.target.closest('[data-pick]');if(!b)return;const k=b.dataset.pick;openSheet(k,v=>{S[k]=v;if(k==='conv'){S.prest=prestDe(v);S.cassi=/vida/i.test(v)?'Cassi Vida':''}fill()})});
function openSheet(kind,cb){
  shKind=kind;shCb=cb;$('sh-t').textContent=TIT[kind];$('sh-q').value='';
  $('sh-q').placeholder=kind==='paci'?'Digite o nome ou o CPF':kind==='rec'?'Digite parte do nome da empresa':kind==='coop'?'Digite parte do nome ou do CRM':kind==='conv'||kind==='hosp'?'Digite o nome':'Digite o código ou o nome';
  $('sheet').hidden=false;document.body.style.overflow='hidden';
  renderSheet();setTimeout(()=>$('sh-q').focus(),50);
}
function closeSheet(){$('sheet').hidden=true;document.body.style.overflow='';shKind=null}
$('sh-x').onclick=closeSheet;
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('sheet').hidden)closeSheet()});
$('sh-q').addEventListener('input',()=>renderSheet());
function renderSheet(){
  const q=$('sh-q').value.trim(),nq=norm(q),toks=nq.split(/\s+/).filter(Boolean),qd=q.replace(/\D/g,'');
  const ul=$('sh-list');let items=[],extra='';
  const hit=n=>toks.every(t=>n.includes(t.replace('.',''))||n.includes(t));
  if(shKind==='cid'||shKind==='cid2'){
    if(!CID){ul.innerHTML='<li class="more">Carregando a tabela CID-10…</li>';loadCid().then(()=>shKind&&renderSheet()).catch(()=>{ul.innerHTML='<li class="more">Não foi possível carregar a tabela CID-10. Verifique a internet.</li>'});return}
    if(!toks.length){ul.innerHTML='<li class="more">Digite o código (ex.: K80.2) ou parte do nome (ex.: colelitíase). A tabela tem '+CID.length.toLocaleString('pt-BR')+' códigos.</li>';shItems=[];return}
    const qc=nq.replace('.','');
    items=CID.filter(x=>hit(x.n)).sort((a,b)=>(b.c.replace('.','').toLowerCase().startsWith(qc))-(a.c.replace('.','').toLowerCase().startsWith(qc))).map(x=>({c:x.c,d:x.d}));
  }else if(shKind==='coop'){
    if(!COOP.length){ul.innerHTML='<li class="more">Carregando a lista de cooperados…</li>';shItems=[];return}
    const num=/^\d+$/.test(nq.replace(/\s/g,''));
    items=COOP.filter(x=>!toks.length||toks.every(t=>x.n.includes(t))).sort((a,b)=>num?(b.crm.startsWith(qd))-(a.crm.startsWith(qd)):0).map(x=>({c:x.crm||'s/ CRM',d:x.nome+(x.esp?' · '+x.esp:''),v:{nome:x.nome,crm:x.crm,coop:true}}));
    extra=q?`<li><button type="button" data-manual="1"><code>À mão</code><span>Não está na lista: usar “${esc(q)}” como não cooperado</span></button></li>`:`<li class="more">${COOP.length} cooperados na lista. Não achou? Digite o nome e escolha “À mão”.</li>`;
  }else if(shKind==='rec'){
    items=[{c:'PF',d:'Pessoa física (no meu nome)',v:{tipo:'PF',nome:'Pessoa física'}},...EMP.map(e=>({c:'PJ',d:e,v:{tipo:'PJ',nome:e}}))].filter(x=>!toks.length||toks.every(t=>norm(x.c+' '+x.d).includes(t)));
    extra='<li class="more">Só aparecem empresas já cadastradas na cooperativa. Se a sua não está aqui, fale com a Coopercolo.</li>';
  }else if(shKind==='paci'){
    items=DB.envios.filter(x=>!toks.length||(/^[\d.\-\s]+$/.test(q)?String(x.r.paciente?.cpf||'').replace(/\D/g,'').includes(qd):toks.every(t=>norm(x.r.paciente?.nome).includes(t))))
      .sort((a,b)=>!!a.r.realizada-!!b.r.realizada).map(x=>({c:'',d:x.r.paciente?.nome,v:x,s:[x.r.paciente?.cpf&&'CPF '+x.r.paciente.cpf,x.r.convenio,(x.r.procedimentos||[])[0]?.descricao,'pedido de '+new Date(x.r.criadoEm).toLocaleDateString('pt-BR'),x.r.realizada&&'cirurgia já informada'].filter(Boolean).join(' · ')}));
    extra=`<li><button type="button" data-novo="1"><code>Não achei</code><span>O pedido não está neste celular: preencher agora</span></button></li>`;
  }else if(shKind==='cbhpm'){
    items=L.cbhpm.map(([c,d])=>({c,d})).filter(x=>!toks.length||hit(norm(x.c+' '+x.d)));
    if(/^\d{8}$/.test(qd)&&!items.some(x=>x.c===qd))extra=`<li><button type="button" data-free="${qd}"><code>${qd}</code><span>Usar este código e escrever a descrição</span></button></li>`;
  }else{
    const src=shKind==='conv'?L.convenios:L.hospitais;
    items=src.filter(x=>!toks.length||hit(norm(x))).map(x=>({c:'',d:x}));
    if(q&&!src.some(x=>norm(x)===nq))extra=`<li><button type="button" data-other="1"><code>Outro</code><span>Usar “${esc(q)}”</span></button></li>`;
  }
  shItems=items.slice(0,120);
  ul.innerHTML=shItems.map((x,i)=>`<li><button type="button" data-i="${i}">${x.c?`<code>${esc(x.c)}</code>`:''}<span>${esc(x.d)}${x.s?`<br><small class="small">${esc(x.s)}</small>`:''}</span></button></li>`).join('')+
    extra+(items.length>120?`<li class="more">Mostrando 120 de ${items.length}. Digite mais para filtrar.</li>`:'')+
    (!items.length&&!extra?'<li class="more">Nada encontrado.'+(shKind==='cbhpm'?' Digite o código de 8 dígitos para usar um código que não está na lista.':'')+'</li>':'')+
    (shKind==='cbhpm'&&!toks.length?'<li class="more">Lista com os procedimentos das tabelas da cooperativa. Se não achar, digite o código de 8 dígitos e escreva a descrição.</li>':'');
}
$('sh-list').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const cb=shCb,k=shKind;let v;
  if(b.dataset.novo){const q=$('sh-q').value.trim();v={novo:true,nome:/\d/.test(q)?'':q}}
  else if(b.dataset.free)v={cod:b.dataset.free,desc:'',livre:true};
  else if(b.dataset.other)v=$('sh-q').value.trim();
  else if(b.dataset.manual){const q=$('sh-q').value.trim();v=/^[\d\s.\-\/]+$/.test(q)?{nome:'',crm:q.replace(/\D/g,''),coop:false}:{nome:q,crm:'',coop:false}}
  else{const x=shItems[+b.dataset.i];v=k==='coop'||k==='paci'||k==='rec'?x.v:k==='cbhpm'?{cod:x.c,desc:x.d,livre:false}:(k==='cid'||k==='cid2')?{c:x.c,d:x.d}:x.d}
  closeSheet();cb&&cb(v);
});

/* ---------- arquivos (ficam só na memória) ---------- */
const FL={files:()=>files,'op-files':()=>opFiles};
function renderFiles(id='files'){
  $(id).innerHTML=FL[id]().map((x,i)=>`<figure>${x.u?`<img src="${x.u}" alt="">`:`<span>${esc(x.f.name)}</span>`}<button type="button" data-rm="${i}" aria-label="Remover">×</button></figure>`).join('');
}
for(const [inp,id] of [['arq','files'],['op-arq','op-files']]){
  $(inp).addEventListener('change',e=>{for(const f of e.target.files)FL[id]().push({f,u:f.type.startsWith('image/')?URL.createObjectURL(f):''});e.target.value='';renderFiles(id)});
  $(id).addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;const x=FL[id]().splice(+b.dataset.rm,1)[0];x.u&&URL.revokeObjectURL(x.u);renderFiles(id)});
}
async function shrink(f){
  if(!f.type.startsWith('image/')||f.type==='image/gif')return f;
  try{
    const bmp=await createImageBitmap(f);const m=1800,r=Math.min(1,m/Math.max(bmp.width,bmp.height));
    const c=document.createElement('canvas');c.width=Math.round(bmp.width*r);c.height=Math.round(bmp.height*r);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    const b=await new Promise(res=>c.toBlob(res,'image/jpeg',.82));
    return b&&b.size<f.size?new File([b],f.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):f;
  }catch{return f}
}
/* Documentos com espaço próprio. Foto vira PDF. "Não tenho agora" deixa seguir e avisa a equipe. */
const DOC={cart:{t:'Foto da carteirinha',f:'carteirinha',a:'Carteirinha'},
  hon:{t:'Guia de honorários assinada',f:'guia de honorários assinada',a:'Guia de honorarios assinada',h:c=>ehProm(c)?'Na Promédica são três: a sua, a do auxiliar e a do instrumentador.':/^life/.test(norm(c))?'Na LIFE é a guia de autorização, assinada por você e pelo paciente.':'Assinada por você e pelo paciente. Guarde o papel: alguns convênios pedem o original.'},
  int:{t:'Guia de internação com a senha',f:'guia de internação com a senha',a:'Guia de internacao com senha',h:()=>'A senha precisa estar atualizada e legível na foto.'},
  just:{t:'Relatório explicando a mudança de código',f:'relatório da mudança de código',a:'Relatorio da mudanca de codigo',h:()=>'Vai para o convênio, para explicar por que o código mudou. Não mande a descrição cirúrgica, que é sigilosa.'}};
const D={n:{},op:{}},NAO={n:{},op:{}};
const pedeGuia=c=>!!c&&!livre(c);
const docAtivo=(w,k)=>w==='n'?(k==='cart'?pedeCart(S.conv):k!=='just'&&S.modo==='urgencia'&&pedeGuia(S.conv)):
  k==='cart'?pedeCart(R.convenio)&&R.semCart:k==='just'?!R.direto&&novosCods().length>0:pedeGuia(R.convenio);
const docTem=(w,k)=>(D[w][k]||[]).length>0||(w==='op'&&!!R.jaDocs?.[k])||(k==='cart'&&!!String(w==='n'?S.pac.cart:R.cart||'').trim());
const docFaltaErro=w=>Object.keys(DOC).filter(k=>docAtivo(w,k)&&!docTem(w,k)&&!(NAO[w][k]&&(w==='op'||S.modo==='urgencia'))).map(k=>k==='cart'?(w==='n'&&S.modo!=='urgencia'?'Carteirinha: o número ou a foto':'Carteirinha: o número, a foto ou “Não tenho agora”'):`${DOC[k].t}: a foto, o arquivo ou “Não tenho agora”`);
const docFaltam=w=>Object.keys(DOC).filter(k=>docAtivo(w,k)&&!docTem(w,k)).map(k=>DOC[k].f);
const docSit=w=>Object.fromEntries(Object.keys(DOC).filter(k=>docAtivo(w,k)||(w==='op'&&R.jaDocs?.[k])).map(k=>[k,docTem(w,k)?'enviado':'falta']));
const docLimpa=w=>{Object.values(D[w]).flat().forEach(x=>x.u&&URL.revokeObjectURL(x.u));D[w]={};NAO[w]={}};
document.querySelectorAll('[data-doc]').forEach(el=>{const [w,k]=el.dataset.doc.split(':'),i=`d-${w}-${k}`;
  el.innerHTML=`${k==='cart'?'':`<label>${DOC[k].t}</label>`}<p class="small" data-dh style="margin:0 0 8px"></p><label class="upl" for="${i}"><input id="${i}" type="file" accept="image/*,application/pdf" multiple>${k==='cart'?'Tirar foto da carteirinha':'Tirar foto ou escolher arquivo'}</label><div class="files" data-df></div><p class="hint" data-dj hidden>Já anexado antes. Só anexe de novo se quiser trocar.</p><label class="chk" data-dn><input type="checkbox"><span>Não tenho agora</span></label>`;
  $(i).addEventListener('change',e=>{for(const f of e.target.files)(D[w][k]??=[]).push({f,u:f.type.startsWith('image/')?URL.createObjectURL(f):''});e.target.value='';NAO[w][k]=false;docTela(w)});
  el.addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;const x=D[w][k].splice(+b.dataset.rm,1)[0];x.u&&URL.revokeObjectURL(x.u);docTela(w)});
  el.querySelector('[data-dn] input').addEventListener('change',e=>{NAO[w][k]=e.target.checked;docTela(w)})});
function naoTela(){const u=S.modo==='urgencia';for(const k of ['cpf','tel']){const l=$('n-nao-'+k).closest('label');l.hidden=!u||!!S.pac[k];$('n-nao-'+k).checked=!!NAO.n[k]}
  if(cur==='op')for(const k of ['cpf','tel'])$('op-nao-'+k).closest('label').hidden=!!R[k]}
function docTela(w){document.querySelectorAll(`[data-doc^="${w}:"]`).forEach(el=>{const k=el.dataset.doc.split(':')[1],at=docAtivo(w,k),l=D[w][k]||[],cv=w==='n'?S.conv:R.convenio;el.hidden=!at;if(!at)return;
  const urg=w==='op'||S.modo==='urgencia',hh=k==='cart'?(urg?'Digite o número ou mande a foto. Sem a carteirinha, vale a foto da ficha ou da etiqueta de internação.':'Digite o número ou mande a foto.'):DOC[k].h(cv);
  const dh=el.querySelector('[data-dh]');if(dh.textContent!==hh)dh.textContent=hh;
  const df=el.querySelector('[data-df]'),fx=l.map((x,i)=>`<figure>${x.u?`<img src="${x.u}" alt="">`:`<span>${esc(x.f.name)}</span>`}<button type="button" data-rm="${i}" aria-label="Remover">×</button></figure>`).join('');if(df.dataset.h!==fx){df.dataset.h=fx;df.innerHTML=fx}
  el.querySelector('[data-dj]').hidden=!(w==='op'&&R.jaDocs?.[k]&&!l.length);
  const dn=el.querySelector('[data-dn]');dn.hidden=!urg||docTem(w,k);dn.querySelector('input').checked=!!NAO[w][k]});
  if(w==='n'){$('n-guias').hidden=!docAtivo('n','hon')}else $('op-guias').hidden=!docAtivo('op','hon')}
async function docPdf(lista,nome,prot){
  const J=await loadJs(),im=lista.filter(x=>x.f.type.startsWith('image/')),out=[];let d=null;
  for(const x of im){try{
    const bmp=await createImageBitmap(x.f),r=Math.min(1,2000/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*r);c.height=Math.round(bmp.height*r);
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bmp,0,0,c.width,c.height);
    const dt=c.toDataURL('image/jpeg',.82),L=c.width>c.height,W=L?297:210,H=L?210:297,z=Math.min((W-16)/c.width,(H-16)/c.height);
    if(d)d.addPage('a4',L?'l':'p');else d=new J({unit:'mm',format:'a4',orientation:L?'l':'p'});
    d.addImage(dt,'JPEG',(W-c.width*z)/2,(H-c.height*z)/2,c.width*z,c.height*z)}catch{out.push(x.f)}}
  const pdfs=[...(d?[d.output('blob')]:[]),...lista.filter(x=>!x.f.type.startsWith('image/')).map(x=>x.f)];
  return [...pdfs.map((b,i)=>new File([b],`${nome}${pdfs.length>1?' '+(i+1):''} ${prot}.pdf`,{type:'application/pdf'})),...out]}
async function docArquivos(w,prot,prog){const o=[];for(const k of Object.keys(DOC))if(docAtivo(w,k)&&D[w][k]?.length){prog.textContent='Preparando: '+DOC[k].f+'…';o.push(...await docPdf(D[w][k],DOC[k].a,prot))}return o}

async function prepArquivos(list,prog){const out=[];for(let i=0;i<list.length;i++){prog.textContent=`Preparando arquivo ${i+1} de ${list.length}…`;out.push(await shrink(list[i].f))}return out}

/* ---------- equipe ---------- */
const AUXO={urg:()=>S.urg,op:()=>R,ped:()=>S.eq},AUXE={urg:'u-aux',op:'op-aux',ped:'n-aux'},AUXN=[1,2,3];
const auxIn=o=>{const r={};AUXN.forEach(n=>{const nm=o['aux'+n]||'',cr=o['aux'+n+'crm']||'';r['aux'+n]=nm;r['aux'+n+'crm']=cr;r['aux'+n+'cpf']=o['aux'+n+'cpf']||'';r['aux'+n+'coop']=o['aux'+n+'coop']??(nm||cr?!!MED[crmKey(cr)]:'')});return r};
const auxOut=o=>{const r={equipe:[]};AUXN.forEach(n=>{const nm=String(o['aux'+n]||'').trim(),cr=String(o['aux'+n+'crm']||'').trim(),co=nm||cr?o['aux'+n+'coop']!==false:null;r['aux'+n]=nm;r['aux'+n+'crm']=cr;r['aux'+n+'coop']=co;const cpf=co===false?String(o['aux'+n+'cpf']||'').trim():'';if(cpf)r['aux'+n+'cpf']=cpf;if(nm||cr)r.equipe.push({funcao:n+'º auxiliar',nome:nm,crm:cr,...(cpf?{cpf}:{}),cooperado:co})});return r};
const auxList=o=>AUXN.filter(n=>o['aux'+n]||o['aux'+n+'crm']).map(n=>{const nm=o['aux'+n]||'',cr=o['aux'+n+'crm']||'',c=o['aux'+n+'coop']??(MED[crmKey(cr)]?true:null);
  return {f:n+'º auxiliar',nome:nm,crm:cr,cpf:c===false?o['aux'+n+'cpf']||'':'',sit:c===false?'Não cooperado':c?'Cooperado':'—',t:(nm||'Sem nome')+' · '+(cr?'CRM '+cr:'CRM não informado')+(c===false?' · não cooperado':'')}});
const auxFalta=(o,pos)=>AUXN.filter(n=>o['aux'+n+'coop']===false).flatMap(n=>{const f=[],t=` do ${n}º auxiliar (não cooperado)`;
  if(!String(o['aux'+n]||'').trim())f.push('Nome'+t);
  if(pos){if(!crmKey(o['aux'+n+'crm']))f.push('CRM'+t);if(!cpfOk(String(o['aux'+n+'cpf']||'').replace(/\D/g,'')))f.push('CPF válido'+t)}
  return f});
const rateioTxt=o=>o.rateio===true?'Sim: ratear os honorários entre os componentes da equipe acima.':o.rateio===false&&auxList(o).length?'Não solicitado pelo médico.':'';
const rateioFalta=o=>o.rateio&&!auxList(o).length?['Pelo menos um auxiliar, para ratear os honorários']:[];
const auxLbl=(o,n)=>{const nm=o['aux'+n]||'',cr=o['aux'+n+'crm']||'';return nm||cr?`<strong>${esc(nm||'Sem nome')}</strong><em>${cr?'CRM '+esc(cr):'CRM não informado'}</em>`:'<em>Digite parte do nome ou do CRM</em>'};
/* CRM digitado à mão que é de um cooperado: oferece trocar (pode ser CRM de outro estado, por isso não troca sozinho) */
const auxDica=(o,n)=>{const k=crmKey(o['aux'+n+'crm']),m=o['aux'+n+'coop']===false&&MED[k];return m?`<p class="hint">Na lista, o CRM ${esc(k)} é de ${esc(m)}, cooperado.</p><button type="button" class="lnk" data-auxusa="${n}">Usar ${esc(m)}</button>`:''};
function renderAux(w){const o=AUXO[w]();
  $(AUXE[w]).innerHTML=AUXN.map(n=>{const nc=o['aux'+n+'coop']===false,has=o['aux'+n]||o['aux'+n+'crm'];
    return `<div class="aux"><label>${n}º auxiliar</label><button type="button" class="pick" data-auxpick="${n}">${auxLbl(o,n)}</button>
${nc?`<p style="margin:8px 0 0"><span class="tag nc">Não cooperado</span></p><label for="${w}-a${n}n">Nome completo <b>*</b></label><input id="${w}-a${n}n" data-auxn="${n}" value="${esc(o['aux'+n])}"><div class="row"><div><label for="${w}-a${n}c">CRM${w==='ped'?'':' <b>*</b>'}</label><input id="${w}-a${n}c" data-auxc="${n}" inputmode="numeric" value="${esc(o['aux'+n+'crm'])}"></div><div><label for="${w}-a${n}p">CPF${w==='ped'?'':' <b>*</b>'}</label><input id="${w}-a${n}p" data-auxcpf="${n}" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" value="${esc(o['aux'+n+'cpf'])}"></div></div><div data-auxdica="${n}">${auxDica(o,n)}</div>`:''}
${has||nc?`<button type="button" class="lnk" data-auxclr="${n}">Tirar o ${n}º auxiliar</button>`:''}</div>`}).join('');
}
for(const w of ['urg','op','ped']){const el=$(AUXE[w]);
  el.addEventListener('click',e=>{const p=e.target.closest('[data-auxpick]'),c=e.target.closest('[data-auxclr]'),us=e.target.closest('[data-auxusa]');
    if(us){const o=AUXO[w](),n=us.dataset.auxusa,k=crmKey(o['aux'+n+'crm']);o['aux'+n]=MED[k];o['aux'+n+'crm']=k;o['aux'+n+'cpf']='';o['aux'+n+'coop']=true;renderAux(w);return}
    if(p){const n=p.dataset.auxpick;openSheet('coop',v=>{const o=AUXO[w]();o['aux'+n]=v.nome;o['aux'+n+'crm']=v.crm;o['aux'+n+'cpf']='';o['aux'+n+'coop']=v.coop;renderAux(w);if(!v.coop)setTimeout(()=>$(w+'-a'+n+(v.nome?'c':'n'))?.focus(),60)})}
    if(c){const o=AUXO[w](),n=c.dataset.auxclr;o['aux'+n]='';o['aux'+n+'crm']='';o['aux'+n+'cpf']='';o['aux'+n+'coop']='';renderAux(w)}});
  el.addEventListener('input',e=>{const t=e.target,n=t.dataset.auxn||t.dataset.auxc||t.dataset.auxcpf;if(!n)return;const o=AUXO[w]();
    if(t.dataset.auxcpf){t.value=o['aux'+n+'cpf']=cpfFmt(t.value);return}
    if(t.dataset.auxn)o['aux'+n]=t.value;else o['aux'+n+'crm']=t.value.replace(/\D/g,'');
    const b=el.querySelector(`[data-auxpick="${n}"]`);if(b)b.innerHTML=auxLbl(o,n);
    const dc=el.querySelector(`[data-auxdica="${n}"]`);if(dc)dc.innerHTML=auxDica(o,n)});
}

/* ---------- por quem o cirurgião recebe (pessoa física ou empresa) ----------
   Fica fixo por CRM neste aparelho. Mudar vale só para a cirurgia, a não ser que ele diga "sempre". */
const GRUPO0={'10378':'CIMA SERVICOS MEDICOS SOCIEDADE SIMPLES LTDA'};
const recPadrao=crm=>{const k=crmKey(crm);return k?DB.recs?.[k]||(GRUPO0[k]?{tipo:'PJ',nome:GRUPO0[k]}:null):null};
const recIgual=(a,b)=>!!a&&!!b&&a.tipo===b.tipo&&a.nome===b.nome;
const REC={n:{o:()=>S,crm:()=>S.med.crm},op:{o:()=>R,crm:()=>R.crm}};
const recAtual=w=>REC[w].o().rec||recPadrao(REC[w].crm());
const recSai=w=>{const a=recAtual(w),p=recPadrao(REC[w].crm());return a?{recebePor:a,...(p&&!recIgual(a,p)?{recebePadrao:p}:{})}:{}};
const recGrava=(crm,v)=>{DB.recs={...(DB.recs||{}),[crmKey(crm)]:v};save()};
function recTela(w){const a=recAtual(w),o=REC[w].o(),p=recPadrao(REC[w].crm());
  htm($('p-rec-'+w),a?`<strong>${a.tipo==='PF'?'Pessoa física':esc(a.nome)}</strong>`:'<em>Toque para escolher</em>');
  htm($('rec-q-'+w),o.recPerg&&p&&!recIgual(a,p)?`<div class="box warn"><strong>Mudar só nesta cirurgia ou sempre?</strong><p>O seu padrão é ${esc(p.nome)}.</p><div class="toolbar" style="margin:8px 0 0"><button type="button" class="btn" data-so>Só nesta</button><button type="button" class="btn sair" data-sempre>Sempre</button></div></div>`:
    a&&p&&!recIgual(a,p)?'<p class="hint">Só nesta cirurgia. A equipe da folha será avisada.</p>':a?'<p class="hint">Fica fixo. Só mude se quiser receber de outro jeito.</p>':'<p class="hint">Você escolhe uma vez só, e fica fixo.</p>')}
for(const w of ['n','op']){
  $('p-rec-'+w).onclick=()=>openSheet('rec',v=>{const o=REC[w].o(),c=REC[w].crm();if(!recPadrao(c)&&crmKey(c)){recGrava(c,v);o.rec=null}else{o.rec=recIgual(v,recPadrao(c))?null:v;o.recPerg=!!o.rec}recTela(w)});
  $('rec-q-'+w).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const o=REC[w].o();if('sempre' in b.dataset){recGrava(REC[w].crm(),o.rec);o.rec=null}o.recPerg=null;recTela(w)})}

/* ---------- rateio na folha ----------
   Modelos da diretoria (planilha VALOR DA EQUIPE). O instrumentador vai para o cirurgião com 1 ou 2 auxiliares.
   A folha aplica o percentual sobre o valor recebido do convênio. Quem não é cooperado não recebe pela cooperativa: a parte fica com o cirurgião. */
const MODR={1:[1100/14,300/14],2:[68.75,18.75,12.5],3:[52,16,11,11,10]};
const pct=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
function rateioLinhas(o,cir){
  const eq=auxList(o),c={f:'Cirurgião',nome:cir.nome,crm:cir.crm,coop:true,rec:cir.rec?(cir.rec.tipo==='PF'?'Pessoa física':cir.rec.nome):'Conforme cadastro'};
  if(o.rateio!==true||!eq.length)return [{...c,p:100,obs:o.rateio===true?'':'Recebe tudo (não pediu rateio)'}];
  const m=MODR[eq.length],l=[{...c,p:m[0],obs:''}];
  eq.forEach((a,i)=>{const cp=a.sit==='Cooperado';if(cp)l.push({f:a.f,nome:a.nome,crm:a.crm,coop:true,rec:'Conforme cadastro',p:m[i+1],obs:''});
    else{l[0].p+=m[i+1];l[0].obs+=(l[0].obs?' ':'')+`Inclui ${pct(m[i+1])} do ${a.f}, ${a.nome}, não cooperado: o cirurgião repassa.`}});
  if(eq.length===3){const ins=o.instrumentador?.teve?o.instrumentador.nome:o.instr==='Sim'?o.instrNome||'':'';l.push({f:'Instrumentador',nome:ins||'—',crm:'',coop:false,rec:'A confirmar pela folha',p:m[4],obs:'Modelo de 3 auxiliares: destino desta parte a confirmar.'})}
  return l}
const RAT={op:()=>({o:R,nome:R.medNome,crm:R.crm}),urg:()=>({o:S.urg,nome:S.med.nome,crm:S.med.crm})};
function ratTela(w){const x=RAT[w](),o=x.o,p=w==='op'?'op':'u',tem=auxList(o).length;
  document.querySelectorAll(`[data-rat="${w}"] button`).forEach(b=>b.setAttribute('aria-pressed',String(String(!!o.rateio)===b.dataset.v)));
  const l=rateioLinhas(o,{nome:x.nome,crm:x.crm,rec:recAtual(w==='op'?'op':'n')});
  htm($(p+'-rat-p'),!o.rateio?'<p class="hint">Todo o valor vai para você na folha. Se combinou com a equipe, o repasse é por sua conta.</p>':!tem?'<p class="hint">Informe os auxiliares acima para ver a divisão.</p>':
    `<table class="previa"><caption>Como a folha vai dividir</caption><tbody>${l.map(i=>`<tr><td>${esc(i.f)}<br><span class="small">${esc(i.nome)}${i.obs?'<br>'+esc(i.obs):''}</span></td><td>${pct(i.p)}</td></tr>`).join('')}</tbody></table><p class="hint">Percentual sobre o que o convênio pagar, antes dos descontos de cada um. Quem tem acordo próprio de divisão na cooperativa segue o acordo.</p>`)}
for(const w of ['op','urg'])document.querySelector(`[data-rat="${w}"]`).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;RAT[w]().o.rateio=b.dataset.v==='true';ratTela(w)});

/* ---------- conferência da equipe na cirurgia realizada (todos os convênios) ----------
   Compara os auxiliares informados com o número previsto. Se ficar em branco, o médico confirma que vai deixar de cobrar. */
const previstos=cods=>{const ns=cods.map(p=>ORD.aux?.[p.cod]),s=ns.filter(n=>n!=null);return s.length&&(s.length===ns.length||Math.max(...s)>=2)?Math.max(...s):null};
const EQP={op:{o:()=>R,procs:()=>R.procs,p:'op'},urg:{o:()=>S.urg,procs:()=>S.procs,p:'u'}};
const plAux=n=>n===1?'1 auxiliar':n+' auxiliares';
function eqCalc(w){const g=EQP[w],o=g.o(),cods=comCod(g.procs()),prev=previstos(cods),tem=auxList(o).length,
    falta=cods.length?(prev==null?!tem:tem<prev):false,vagos=AUXN.filter(n=>!o['aux'+n]&&!o['aux'+n+'crm']),
    branco=!falta||prev==null?[]:vagos.slice(0,prev-tem).map(n=>`o ${n}º auxiliar`),sm=[cods.map(p=>p.cod),tem].join('|');
  return{o,cods,prev,tem,falta,vagos,branco,sm,menos:falta&&o.menos===sm}}
const AUXPERG='Auxiliar em branco: informe quem foi ou confirme que vai deixar de cobrar';
const eqFalta=w=>{const c=eqCalc(w),f=[];if(c.falta&&!c.menos)f.push(AUXPERG);
  if(!c.o.instr)f.push('Se teve instrumentador');else if(c.o.instr==='Sim'&&!String(c.o.instrNome||'').trim())f.push('Nome do instrumentador');return f};
const eqSai=w=>{const c=eqCalc(w);return{instrumentador:{teve:c.o.instr==='Sim',nome:c.o.instr==='Sim'?String(c.o.instrNome).trim():''},auxiliares:{previstos:c.prev,informados:c.tem,emBranco:c.branco,deixouDeCobrar:c.menos}}};
const htm=(e,h)=>{if(e.dataset.h!==h){e.dataset.h=h;e.innerHTML=h}};
function eqTela(w){const c=eqCalc(w),p=EQP[w].p,o=c.o,br=c.branco.join(' e ');
  htm($(p+'-prev'),!c.cods.length?'':c.prev==null?'O app não tem o número de auxiliares desta cirurgia. Informe todos os que operaram com você.':c.prev===0?'Esta cirurgia não prevê auxiliar.':`Esta cirurgia prevê <strong>${plAux(c.prev)}</strong>. Você informou <strong>${c.tem||'nenhum'}</strong>.`);
  htm($(p+'-falta'),!c.falta?'':c.menos?`<p class="hint">Você confirmou: vai deixar de cobrar ${br||'auxiliar'} nesta cirurgia.</p>`:!o.perg?'':
    `<div class="box warn" role="alert"><strong>${br?br.charAt(0).toUpperCase()+br.slice(1)+(c.branco.length>1?' ficaram':' ficou')+' em branco':'Você não informou nenhum auxiliar'}</strong><p>${c.prev==null?'':`Esta cirurgia prevê ${plAux(c.prev)}. `}Quem não for informado não é cobrado, e o valor recebido fica menor. Você vai deixar de cobrar?</p><div class="toolbar" style="margin:8px 0 0"><button type="button" class="btn" data-eqinf>Não, vou informar</button><button type="button" class="btn sair" data-eqmenos>Sim, deixar de cobrar</button></div></div>`);
  document.querySelectorAll(`[data-instr="${w}"] button`).forEach(b=>b.setAttribute('aria-pressed',String(o.instr===b.dataset.v)));
  $(p+'-instr-w').hidden=o.instr!=='Sim';if(document.activeElement!==$(p+'-instr-n'))$(p+'-instr-n').value=o.instrNome||''}
for(const w of ['op','urg']){const p=EQP[w].p;
  $(p+'-falta').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const c=eqCalc(w);
    if('eqmenos' in b.dataset)c.o.menos=c.sm;else $(AUXE[w]).querySelector(`[data-auxpick="${c.vagos[0]}"]`)?.click()});
  document.querySelector(`[data-instr="${w}"]`).addEventListener('click',e=>{const b=e.target.closest('button');if(b)EQP[w].o().instr=b.dataset.v});
  $(p+'-instr-n').addEventListener('input',e=>{EQP[w].o().instrNome=e.target.value})}
const eqAtual=()=>{recTela('n');if(cur==='op'){eqTela('op');recTela('op');ratTela('op')}else if(S.modo==='urgencia'){eqTela('urg');ratTela('urg')}};
/* tentou enviar: mostra a pergunta do auxiliar e, se for só isso que falta, leva direto a ela */
function perguntaAux(w,p,box){EQP[w].o().perg=true;eqTela(w);if(p.length!==1||p[0]!==AUXPERG)return false;box.hidden=true;$(EQP[w].p+'-falta').scrollIntoView({behavior:'smooth',block:'center'});return true}

/* ---------- honorários: particular, reembolso, Bradesco e Planserv ----------
   O valor é sempre o que o médico define. O app não mostra nem sugere preço; só soma ou divide pela equipe. */
const livre=c=>/^(particular|reembolso|bradesco|planserv)/.test(norm(c)),ehPartic=c=>/^particular/.test(norm(c)),ehReemb=c=>/^(reembolso|bradesco)/.test(norm(c));
const brl=v=>'R$ '+Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function lerValor(s){s=String(s||'').replace(/[^\d.,]/g,'');if(!s)return 0;
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');else if(!/^\d+\.\d{1,2}$/.test(s))s=s.replace(/\./g,'');
  const v=Math.round(parseFloat(s)*100)/100;return v>0?v:0}
const HON={n:{h:()=>S.hon,eq:()=>S.modo==='urgencia'?S.urg:S.eq,procs:()=>S.procs,conv:()=>S.conv},op:{h:()=>R.hon,eq:()=>R,procs:()=>R.procs,conv:()=>R.convenio}};
function honCalc(w){const g=HON[w],h=g.h();if(!h||!livre(g.conv()))return null;
  const cods=comCod(g.procs()),o=g.eq(),pos=w==='op'||S.modo==='urgencia',eq=auxList(o),prev=previstos(cods),tem=eq.length;
  if(pos&&o.instr)h.instr=o.instr==='Sim';
  const falta=!pos&&cods.length?(prev==null?!tem:tem<prev):false,sm=[cods.map(p=>p.cod),tem].join('|'),menos=falta&&h.menos===sm;
  const V=lerValor(h.valor),pesos=[100,...eq.map((_,i)=>i?20:30),...(h.instr?[10]:[])],soma=pesos.reduce((t,x)=>t+x,0),cent=Math.round(V*100);
  let itens=null;
  if(V&&h.base){const f=[{funcao:'Cirurgião',nome:''},...eq.map((x,i)=>({funcao:(i+1)+'º auxiliar',nome:x.nome,pct:i?20:30})),...(h.instr?[{funcao:'Instrumentador',nome:pos?String(o.instrNome||'').trim():'',pct:10}]:[])];
    const c=pesos.map(p=>Math.round(h.base==='equipe'?cent*p/soma:cent*p/100));if(h.base==='equipe')c[0]=cent-c.slice(1).reduce((t,x)=>t+x,0);
    itens=f.map((x,i)=>({...x,valor:c[i]/100}))}
  const total=itens?itens.reduce((t,x)=>t+Math.round(x.valor*100),0)/100:0,sig=itens?JSON.stringify([itens,h.base,sm]):'';
  return{h,pos,prev,tem,falta,menos,sm,V,itens,total,sig,ok:!!sig&&h.ok===sig}}
function honTela(w,tudo){const c=honCalc(w),P=w==='n'?'n-':'o-',box=$(P+'hon');if(!box)return;box.hidden=!c;if(!c)return;
  if(w==='n')$('n-eq').hidden=S.modo==='urgencia';
  if(tudo){$(P+'val').value=c.h.valor;$(P+'instr').checked=!!c.h.instr}
  box.querySelectorAll('[data-hbase]').forEach(b=>b.setAttribute('aria-pressed',String(c.h.base===b.dataset.hbase)));
  $(P+'instr').closest('label').hidden=c.pos;$(P+'prev').hidden=c.pos;
  const pl=n=>n===1?'1 auxiliar':n+' auxiliares',pt=(e,h)=>{if(e.dataset.h!==h){e.dataset.h=h;e.innerHTML=h}};
  pt($(P+'prev'),!comCod(HON[w].procs()).length?'Escolha os procedimentos para o app dizer quantos auxiliares a cirurgia prevê.':c.prev==null?'Informe todos os auxiliares que operam com você.':c.prev===0?'Esta cirurgia não prevê auxiliar. Se alguém for ajudar, pode informar.':`Esta cirurgia prevê <strong>${pl(c.prev)}</strong>. Informe todos os que operam com você.`);
  pt($(P+'falta'),!c.falta?'':c.menos?`<p class="small" style="margin:10px 0 0">Você confirmou: ${c.tem?'só '+pl(c.tem):'sem auxiliar'} nesta cirurgia.</p>`:
    `<div class="box warn" role="alert"><strong>${c.tem?`Você informou só ${pl(c.tem)}`:'Você não informou nenhum auxiliar'}</strong><p>${c.prev==null?'':`A cirurgia prevê ${pl(c.prev)}. `}A parte de quem não for informado não é cobrada, e o total recebido fica menor. Informe todos os que participam.</p><div class="toolbar" style="margin:8px 0 0"><button type="button" class="btn sair" data-hmenos>${c.tem?(c.tem===1?'Só esse participa':'Só esses participam'):'Opero sem auxiliar'}</button></div></div>`);
  pt($(P+'previa'),!c.itens?'<p class="hint">Preencha o valor e diga se é da equipe toda ou só seu. A prévia aparece aqui.</p>':
    `<table class="previa"><caption>Prévia</caption><tbody>${c.itens.map(i=>`<tr><td>${i.funcao}${i.pct?` <span class="small">(${i.pct}%)</span>`:''}${i.nome?`<br><span class="small">${esc(i.nome)}</span>`:''}</td><td>${brl(i.valor)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td>${brl(c.total)}</td></tr></tfoot></table><p class="hint">Valores brutos, antes de taxa e impostos.</p>`);
  $(P+'okw').hidden=!c.itens;$(P+'ok').checked=c.ok}
function honFalta(w){const c=honCalc(w);if(!c)return[];const f=[];
  if(!c.V)f.push('Valor dos honorários');if(!c.h.base)f.push('Se o valor é da equipe toda ou só do cirurgião');
  if(c.falta&&!c.menos)f.push(c.tem?'Os outros auxiliares, ou a confirmação de que só esses participam':'Os auxiliares, ou a confirmação de que opera sem auxiliar');
  if(c.itens&&!c.ok)f.push('A aprovação da prévia dos honorários');return f}
function honSai(w){const c=honCalc(w);return c?.itens?{honorarios:{valor:c.V,base:c.h.base,instrumentador:!!c.h.instr,itens:c.itens.map(({pct,...i})=>i),total:c.total,previstos:c.prev,informados:c.tem,confirmouMenos:c.falta&&c.menos}}:{}}
for(const w of ['n','op']){const P=w==='n'?'n-':'o-',box=$(P+'hon');
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const h=HON[w].h();
    if(b.dataset.hbase)h.base=b.dataset.hbase;if('hmenos' in b.dataset)h.menos=honCalc(w).sm});
  $(P+'val').addEventListener('input',e=>{HON[w].h().valor=e.target.value});
  $(P+'val').addEventListener('change',e=>{const v=lerValor(e.target.value);HON[w].h().valor=e.target.value=v?brl(v).slice(3):''});
  $(P+'instr').addEventListener('change',e=>{HON[w].h().instr=e.target.checked});
  $(P+'ok').addEventListener('change',e=>{HON[w].h().ok=e.target.checked?honCalc(w).sig:''})}
for(const ev of ['input','change','click'])document.addEventListener(ev,()=>setTimeout(()=>{eqAtual();docTela('n');naoTela();if(cur==='op')docTela('op');honTela('n');if(cur==='op')honTela('op')}));

/* ---------- PDFs ---------- */
let jsp=null,logoD=null;
const loadJs=()=>jsp||(jsp=new Promise((ok,no)=>{const s=document.createElement('script');s.src='jspdf.umd.min.js';s.onload=()=>window.jspdf?ok(window.jspdf.jsPDF):no(new Error('gerador de PDF indisponível'));s.onerror=()=>{jsp=null;no(new Error('não foi possível carregar o gerador de PDF; verifique a internet'))};document.head.appendChild(s)}));
const loadLogo=()=>logoD||(logoD=fetch('logo.svg').then(r=>r.ok?r.text():'').then(t=>{const m=t.match(/data:image\/jpeg;base64,[A-Za-z0-9+\/=]+/);return m?m[0]:null}).catch(()=>null));
const pdfNome=r=>`Relatorio cirurgico ${String(r.protocolo||'').replace(/[^\w-]/g,'')}.pdf`;
const autNome=r=>`Solicitacao de autorizacao ${String(r.protocolo||'').replace(/[^\w-]/g,'')}.pdf`;
const minus=s=>{s=String(s||'');return s.charAt(0).toLowerCase()+s.slice(1)};
const codF=c=>/^\d{8}$/.test(c||'')?`${c.slice(0,2)}.${c.slice(2,4)}.${c.slice(4,7)}-${c.slice(7)}`:(c||'');
async function pdfBlob(r){
  const [J,lg]=await Promise.all([loadJs(),loadLogo()]);
  const d=new J({unit:'mm',format:'a4'}),M=16,CW=178,H=297,o=r.realizada,urg=r.tipo==='urgencia';let y=M;
  const tc=c=>d.setTextColor(c),fn=(w,s)=>{d.setFont('helvetica',w);d.setFontSize(s)};
  const need=h=>{if(y+h>H-16){d.addPage();y=M+4}};
  const head=t=>{need(16);y+=5;fn('bold',13);tc('#5C887C');d.text(t,M,y);y+=2;d.setDrawColor('#AFDACE');d.setLineWidth(.4);d.line(M,y,M+CW,y);y+=6};
  const row=(l,v)=>{if(v==null||String(v).trim()==='')return;fn('normal',11);const ls=d.splitTextToSize(String(v),CW-40);need(Math.min(ls.length,3)*5+1.5);fn('bold',9);tc('#5C887C');d.text(l,M,y);fn('normal',11);tc('#222222');ls.forEach(t=>{need(5);d.text(t,M+40,y);y+=5});y+=1.5};
  const pl=a=>(a||[]).map(x=>`${x.codigo} ${x.descricao||''}${x.quantidade>1?' ('+x.quantidade+'x)':''}${x.lado&&x.lado!=='Não se aplica'?' – '+x.lado:''}${papelTxt(x)?' – '+papelTxt(x).toLowerCase():''}`).join('\n');
  const lh=56*218/700;if(lg)d.addImage(lg,'JPEG',M,y,56,lh);y+=lh+8;
  fn('bold',9);tc('#3F6891');d.setCharSpace(.6);d.text('RELATÓRIO CIRÚRGICO · COOPERCOLO',M,y);d.setCharSpace(0);y+=9;
  fn('bold',20);tc('#FFB94E');d.text(o?(urg?'Cirurgia de urgência realizada':'Cirurgia realizada'):'Pedido de autorização cirúrgica',M,y);y+=7;
  fn('normal',11);tc('#222222');d.text(d.splitTextToSize(`Protocolo ${r.protocolo||''}${r.criadoEm?' · gerado em '+new Date(r.criadoEm).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):''} · app piloto`,CW),M,y);y+=3;
  head('Médico');row('Nome',r.medico?.nome);row('CRM',r.medico?.crm);row('Recebe por',(o?.recebePor||r.medico?.recebePor)?.nome);
  head('Paciente');row('Nome',r.paciente?.nome);row('CPF',r.paciente?.cpf);row('Nascimento',fmtD(r.paciente?.nascimento));row('Telefone',r.paciente?.telefone);row('Convênio',r.convenio);row('Cód. prestador',r.codPrestador);row('Carteirinha',r.paciente?.carteirinha||(r.paciente?.carteirinhaFoto?'Foto em anexo':''));
  head(urg?'Dados da cirurgia':'Pedido');row('Hospital',r.hospital);if(!urg)row('Data prevista',fmtD(r.dataCirurgia));row('Regime',[r.regime,r.carater].filter(Boolean).join(' · '));
  row('CID',[r.cid&&r.cid.c+' '+r.cid.d,r.cid2&&r.cid2.c+' '+r.cid2.d].filter(Boolean).join('\n'));
  if(!urg){row('Procedimentos',pl(r.procedimentos));row('Técnica',r.robotica?'Robótica':r.tecnica);row('OPME',r.opme)}
  row(urg?'Justificativa':'Indicação',r.indicacao);row('Observações',r.observacoes);
  const av=avisos(r).filter(t=>!/rateio entre|robótica/.test(t));if(av.length)row('Para a equipe',av.join('\n'));
  if(o){head('Cirurgia realizada');row('Hospital',o.hospital);row('Data',fmtD(o.data)+(o.inicio?' · '+o.inicio+(o.fim?' às '+o.fim:''):''));row('Caráter',o.carater);if(o.cid)row('CID',[o.cid.c+' '+o.cid.d,o.cid2&&o.cid2.c+' '+o.cid2.d].filter(Boolean).join('\n'));row('Procedimentos',pl(o.procedimentos));row('Técnica',o.robotica?'Robótica':o.tecnica);
    head('Equipe');
    const rows=[['Cirurgião',r.medico?.nome||'',r.medico?.crm||'','Cooperado'],...auxList(o).map(a=>[a.f,(a.nome||'Sem nome')+(a.cpf?'\nCPF '+a.cpf:''),a.crm||'não informado',a.sit]),...(o.instrumentador?.teve?[['Instrumentador',o.instrumentador.nome,'—','—']]:[])],cw=[30,82,28,38];
    need(14);d.setFillColor('#5C887C');d.rect(M,y-5,CW,7.5,'F');fn('bold',10);tc('#FFFFFF');let x=M+2;['Função','Nome','CRM','Situação'].forEach((h,i)=>{d.text(h,x,y);x+=cw[i]});y+=7.5;
    rows.forEach((a,i)=>{fn('normal',10.5);const nl=d.splitTextToSize(String(a[1]),cw[1]-3),h=Math.max(7.5,nl.length*5+2.5);need(h);if(i%2){d.setFillColor('#D8E8E3');d.rect(M,y-5,CW,h,'F')}tc('#222222');let x=M+2;[a[0],nl,a[2],a[3]].forEach((t,j)=>{d.text(t,x,y);x+=cw[j]});y+=h});
    y+=2;if(o.instrumentador&&!o.instrumentador.teve)row('Instrumentador','Não teve');row('Rateio na folha',rateioTxt(o));row('OPME usado',o.opme);row('Destino',o.destino);
    row('Declaração',o.declaracao?'O médico declara que realizou a cirurgia nesta data, com os procedimentos informados acima.':'');row('Observações',o.obs)}
  const n=d.getNumberOfPages(),hj=new Date().toLocaleDateString('pt-BR');
  for(let i=1;i<=n;i++){d.setPage(i);d.setFillColor('#D1EAE3');d.rect(0,H-10,210,10,'F');fn('normal',8.5);tc('#3F6891');d.text('Coopercolo · gerado em '+hj+' · app piloto',M,H-4);d.text(`Página ${i} de ${n}`,210-M,H-4,{align:'right'})}
  return d.output('blob');
}
/* Ficha para a folha: uma por cirurgia realizada. Os nomes dos campos são fixos, para a folha ler sozinha. */
async function pdfFolha(r){
  const [J,lg]=await Promise.all([loadJs(),loadLogo()]),d=new J({unit:'mm',format:'a4'}),M=16,CW=178,o=r.realizada;let y=M;
  const tc=c=>d.setTextColor(c),fn=(w,s)=>{d.setFont('helvetica',w);d.setFontSize(s)};
  const lh=56*218/700;if(lg)d.addImage(lg,'JPEG',M,y,56,lh);y+=lh+10;
  fn('bold',20);tc('#FFB94E');d.text('Ficha para a folha',M,y);y+=9;
  const row=(l,v)=>{const ls=d.splitTextToSize(String(v||'—'),CW-44);fn('bold',9);tc('#5C887C');d.text(l,M,y);fn('normal',11);tc('#222222');d.text(ls,M+44,y);y+=ls.length*5+1.5};
  row('Protocolo',r.protocolo);row('Paciente',r.paciente?.nome);row('CPF do paciente',r.paciente?.cpf);row('Convênio',r.convenio);row('Hospital',o.hospital||r.hospital);row('Data da cirurgia',fmtD(o.data));row('Códigos',(o.procedimentos||[]).map(p=>p.codigo).join(', '));
  row('Cirurgião',`${r.medico?.nome} (CRM ${r.medico?.crm})`);row('Rateio',o.rateio===true?'SIM':'NÃO');y+=4;
  const cw=[26,58,18,54,20],hd=['Função','Nome','CRM','Recebe por','Parte'];d.setFillColor('#5C887C');d.rect(M,y,CW,8,'F');fn('bold',10);tc('#FFFFFF');let x=M+2;hd.forEach((t,i)=>{d.text(t,x,y+5.4);x+=cw[i]});y+=8;
  const l=rateioLinhas(o,{nome:r.medico?.nome,crm:r.medico?.crm,rec:o.recebePor||r.medico?.recebePor});
  l.forEach((i,n)=>{fn('normal',10);const c=[[i.f],d.splitTextToSize(i.nome,cw[1]-3),[i.crm||'—'],d.splitTextToSize(i.rec,cw[3]-3),[pct(i.p)]],hh=Math.max(...c.map(t=>t.length))*4.8+3.4;if(n%2){d.setFillColor('#D8E8E3');d.rect(M,y,CW,hh,'F')}tc('#222222');let x=M+2;c.forEach((t,k)=>{d.text(t,x,y+5);x+=cw[k]});y+=hh});
  y+=6;fn('normal',10);tc('#222222');for(const t of [...l.filter(i=>i.obs).map(i=>i.f+': '+i.obs),'Aplicar a parte de cada um sobre o valor recebido do convênio; depois, os descontos de cada um (pessoa física ou jurídica).','Conferir se o médico tem regra própria de divisão: se tiver, vale a regra dele.']){const ls=d.splitTextToSize('• '+t,CW);d.text(ls,M,y);y+=ls.length*4.8+1.5}
  d.setFillColor('#D1EAE3');d.rect(0,287,210,10,'F');fn('normal',8.5);tc('#3F6891');d.text('Coopercolo · uso interno da folha · não enviar ao convênio',M,293);
  return d.output('blob')}
async function pdfAut(r){
  const [J,lg]=await Promise.all([loadJs(),loadLogo()]);
  const d=new J({unit:'mm',format:'a4'}),M=18,CW=174,H=297,o=r.realizada,urgR=r.tipo==='urgencia';let y=12;
  const tc=c=>d.setTextColor(c),fn=(w,s)=>{d.setFont('helvetica',w);d.setFontSize(s)};
  const need=h=>{if(y+h>H-18){d.addPage();y=20}};
  const par=t=>{fn('normal',11);tc('#222222');const ls=d.splitTextToSize(t,CW);need(Math.min(ls.length,3)*5.4+2);ls.forEach(l=>{need(5.4);d.text(l,M,y);y+=5.4});y+=3};
  const lh=50*218/700;if(lg)d.addImage(lg,'JPEG',M,y,50,lh);
  fn('bold',8);tc('#3F6891');d.text(ehPartic(r.convenio)?'RELATÓRIO MÉDICO':'RELATÓRIO MÉDICO E SOLICITAÇÃO DE AUTORIZAÇÃO',M+CW,y+lh-2,{align:'right'});
  y+=lh+3;d.setDrawColor('#D1EAE3');d.setLineWidth(.6);d.line(M,y,M+CW,y);y+=11;
  fn('bold',20);tc('#FFB94E');d.text('Relatório médico',M,y);y+=9;
  const pac=r.paciente||{},procs=(urgR&&o?.procedimentos?.length?o.procedimentos:r.procedimentos)||[];
  const pt=ehPartic(r.convenio),rb=ehReemb(r.convenio),cv=String(r.convenio||'').replace(/^Reembolso \((.*)\)$/,'$1');
  par(pt?`Ao ${r.hospital||''}. Atendimento particular.`:`Ao convênio ${cv} — setor de autorizações, por intermédio do ${r.hospital||''}.`);
  par(`Atesto que o(a) paciente Sr(a). ${String(pac.nome||'').toUpperCase()}${pac.cpf?', CPF '+pac.cpf:''}${pac.carteirinha?', carteirinha nº '+pac.carteirinha:''}, está sob meus cuidados${r.indicacao?' e apresenta '+minus(r.indicacao):''}, quadro que configura o diagnóstico de ${minus(r.cid?.d)} (CID-10 ${r.cid?.c||''}${r.cid2?'; secundário: '+minus(r.cid2.d)+', CID-10 '+r.cid2.c:''}).`);
  const tec=x=>x?.robotica?' por via robótica':x?.tecnica?' por '+minus(x.tecnica):'';
  if(urgR&&o)par(`Diante disso, realizei em caráter de URGÊNCIA, em ${fmtD(o.data)}, no ${r.hospital||''}, tratamento cirúrgico${tec(o)}, ${pt?'com os':'e solicito autorização dos'} procedimentos abaixo, da tabela CBHPM.`);
  else par(`Diante disso, indico tratamento cirúrgico${tec(r)}${pt?'':' e solicito autorização'}, em caráter ${r.carater==='Urgência'?'de URGÊNCIA':'eletivo'}, ${pt?'a ser realizado':'para a realização da cirurgia'} no ${r.hospital||''}, em regime de ${minus(r.regime)}${r.dataCirurgia?', com data prevista para '+fmtD(r.dataCirurgia):''}, ${pt?'com os':'dos'} procedimentos abaixo, da tabela CBHPM.`);
  if(r.grauEndometriose)par('Endometriose: '+minus(r.grauEndometriose.replace(/ \(pacote.*/,''))+'.');
  y+=1;fn('bold',8);tc('#3F6891');d.setCharSpace(.5);d.text(pt?'PROCEDIMENTOS (CBHPM)':'PROCEDIMENTOS SOLICITADOS (CBHPM)',M,y);d.setCharSpace(0);y+=3;
  const cw=[27,82,22,29,14];need(9);d.setFillColor('#5C887C');d.rect(M,y,CW,7.5,'F');fn('bold',9.5);tc('#FFFFFF');let x=M+2;['Código','Procedimento','Lado','Via','Qtd.'].forEach((h,i)=>{d.text(h,x,y+5);x+=cw[i]});y+=7.5;
  procs.forEach((p,i)=>{fn('normal',10);const nl=d.splitTextToSize(String(p.descricao||''),cw[1]-3),h=Math.max(7,nl.length*4.6+2.6);need(h);if(i%2){d.setFillColor('#D8E8E3');d.rect(M,y,CW,h,'F')}tc('#222222');let x=M+2;[codF(p.codigo),nl,p.lado&&p.lado!=='Não se aplica'?p.lado:'—',papelTxt(p)||'—',String(p.quantidade||1)].forEach((t,j)=>{d.text(t,x,y+4.8);x+=cw[j]});y+=h});
  y+=6;
  const om=(o&&urgR?o.opme:r.opme)||'Não';if(om!=='Não')par(`Materiais (OPME) solicitados: ${om}.`);
  if(o){const eq=auxList(o);if(eq.length)par('Equipe cirúrgica: Cirurgião: '+(r.medico?.nome||'')+'; '+eq.map(a=>a.f+': '+(a.nome||'sem nome')+(a.crm?' (CRM '+a.crm+')':'')).join('; ')+(o.instrumentador?.teve?'; Instrumentador: '+o.instrumentador.nome:'')+'.')}
  if(r.observacoes)par('Observações: '+r.observacoes);
  if(!pt&&!urgR&&r.carater!=='Urgência')par(r.regime==='Internação'?'Solicito resposta conclusiva sobre a autorização em até 10 (dez) dias úteis, conforme a Resolução Normativa nº 623/2024 da ANS.':'Solicito resposta conclusiva sobre a autorização no prazo previsto na Resolução Normativa nº 623/2024 da ANS.');
  par('Honorários da equipe médica cobrados via Coopercolo'+(rb?', por reembolso':'')+(r.codPrestador?` — código do prestador: ${r.codPrestador}.`:'.'));
  par(`Salvador, ${new Date(r.criadoEm||Date.now()).toLocaleDateString('pt-BR')}.`);
  need(28);y+=14;d.setDrawColor('#222222');d.setLineWidth(.3);d.line(105-40,y,105+40,y);y+=5;
  fn('bold',11);tc('#222222');d.text(`${r.medico?.nome||''} — CRM-BA ${r.medico?.crm||''}`,105,y,{align:'center'});y+=5;
  fn('normal',9);tc('#5C887C');d.text('Cirurgião(ã) responsável',105,y,{align:'center'});
  const n=d.getNumberOfPages();
  for(let i=1;i<=n;i++){d.setPage(i);d.setFillColor('#D1EAE3');d.rect(0,H-10,210,10,'F');fn('normal',8.5);tc('#3F6891');d.text('Coopercolo · CNPJ 15.315.871/0001-71 · protocolo '+(r.protocolo||''),M,H-4);d.text(`Página ${i} de ${n}`,210-M,H-4,{align:'right'})}
  return d.output('blob');
}

/* ---------- texto do e-mail ---------- */
const assunto=r=>{const tipo=r.realizada?(r.tipo==='urgencia'?'Cirurgia de urgência realizada':'Cirurgia realizada'):'Pedido de autorização';
  return `[App Coopercolo] ${tipo} – ${r.medico?.nome||''} – ${r.paciente?.nome||''} – ${r.convenio||''} – protocolo ${r.protocolo||''}`};

/* ---------- envio pelo celular ---------- */
async function copiar(t){try{await navigator.clipboard.writeText(t);return true}catch{return false}}
async function montaArquivos(r){
  // pedido: só o relatório médico; cirurgia realizada: o relatório cirúrgico; urgência: os dois
  const pos=!!r.realizada,urg=r.tipo==='urgencia',pdfs=[];
  if(!pos||urg)pdfs.push(new File([await pdfAut(r)],autNome(r),{type:'application/pdf'}));
  if(pos)pdfs.push(new File([await pdfBlob(r)],pdfNome(r),{type:'application/pdf'}));
  if(pos)pdfs.push(new File([await pdfFolha(r)],`Ficha para a folha ${String(r.protocolo||'').replace(/[^\w-]/g,'')}.pdf`,{type:'application/pdf'}));
  return [...pdfs,...(anexosMem[r.protocolo]||[])];
}
function baixar(f){const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
const corpo=r=>{const pos=!!r.realizada;
  return `Prezados,\n\n${pos?'Segue em anexo o relatório da cirurgia realizada':'Segue em anexo o relatório médico com a solicitação de autorização'} do(a) paciente ${r.paciente?.nome||''}, convênio ${r.convenio||''}, ${r.realizada?.hospital||r.hospital||''}.\n\nProtocolo ${r.protocolo}.${avisos(r).length?'\n\n'+avisos(r).join('\n'):''}\n\n${r.medico?.nome||''} – CRM ${r.medico?.crm||''}`};
/* ---------- registro central (com login) ---------- */
const meuCrm=r=>Nuvem.sessao&&crmKey(r.medico?.crm)===Nuvem.sessao.crm;
const gravando=new Set();
/* Durante a validação do app, o relatório só vai por e-mail: nada de paciente fica no banco de dados. */
async function mandarAuto(r,st){
  if(!meuCrm(r)||gravando.has(r.protocolo))return false;
  gravando.add(r.protocolo);
  const x=DB.envios.find(y=>y.r.protocolo===r.protocolo),v=r.realizada?.registradoEm||r.criadoEm;
  const naTela=st?.id==='nuvem-st'&&ultimo?.protocolo===r.protocolo;let ok=false;
  if(st)st.textContent='Enviando à cooperativa…';
  try{
    const av=avisos(r),g=Math.ceil(av.length/8)||1,av8=[];for(let i=0;i<av.length;i+=g)av8.push(av.slice(i,i+g).join(' '));
    await Nuvem.mandar({...JSON.parse(JSON.stringify(r)),hospital:r.realizada?.hospital||r.hospital},await montaArquivos(r),av8);ok=true;
    if(x&&(x.r.realizada?.registradoEm||x.r.criadoEm)===v){delete x.r.autoFalhou;marcar(r,'automatico')}
    if(st)st.textContent=naTela?'':'Enviado com sucesso.';
    if(naTela){$('ok-box').hidden=false;$('manual').hidden=true}
  }catch(e){
    if(x){x.r.autoFalhou=true;save()}
    if(st)st.textContent='Não foi automático: '+(e?.message||e)+'. '+(naTela?'Mande pelo botão abaixo.':'Toque em “Enviar” para mandar pelo seu e-mail.');
    if(naTela)$('manual').hidden=false;
  }finally{gravando.delete(r.protocolo);renderConta()}
  return ok;
}
async function sincModelos(){
  if(!Nuvem.sessao)return;
  try{
    for(const m of DB.modelos.filter(m=>!m.nv)){m.id=await Nuvem.salvarModelo(m.nome,m.dados);m.nv=true}
    const l=await Nuvem.modelos();if(!Nuvem.sessao)return;
    DB.modelos=[...l.map(m=>({...m,nv:true})),...DB.modelos.filter(m=>!m.nv)];save();renderMods();
  }catch{/* sem internet: ficam neste celular e sobem na próxima vez */}
}
function renderConta(){
  const u=Nuvem.sessao;$('conta-in').hidden=!!u;$('conta-ok').hidden=!u;
  if(u)$('conta-nome').textContent=u.nome+' · CRM '+u.crm;
  for(const i of ['med-crm','med-nome'])$(i).readOnly=!!u;
  document.querySelectorAll('[data-com]').forEach(e=>e.hidden=!u);document.querySelectorAll('[data-sem]').forEach(e=>e.hidden=!!u);
}
function usaLogin(){const u=Nuvem.sessao;if(u){S.med={nome:u.nome,crm:u.crm};fill()}renderConta();crmCheck()}
$('conta-abrir').onclick=()=>{$('conta-f').hidden=!$('conta-f').hidden;if(!$('conta-f').hidden)$('conta-email').focus()};
$('conta-f').addEventListener('submit',async e=>{
  e.preventDefault();const b=$('conta-go'),m=$('conta-msg');b.disabled=true;m.textContent='Entrando…';
  try{await Nuvem.entrar($('conta-email').value,$('conta-senha').value);$('conta-senha').value='';$('conta-f').hidden=true;m.textContent='';usaLogin();renderMeus();sincModelos()}
  catch(err){m.textContent=err?.message||String(err)}finally{b.disabled=false}
});
$('conta-sair').onclick=async()=>{await Nuvem.sair();DB.modelos=DB.modelos.filter(m=>!m.nv);save();renderMods();renderConta();crmCheck();renderMeus()};
addEventListener('online',()=>sincModelos());

async function enviar(r,st){
  st.textContent='Gerando os PDFs…';
  const arqs=await montaArquivos(r),texto=corpo(r);
  await copiar(CAD);
  if(navigator.canShare&&navigator.canShare({files:arqs})){
    st.textContent='Escolha o app de e-mail e cole o endereço cadastro@coopercolo.com.br no destinatário.';
    try{await navigator.share({files:arqs,title:assunto(r),text:texto});marcar(r,'compartilhado');st.textContent='Pronto. Confira na saída do seu e-mail se a mensagem foi para cadastro@coopercolo.com.br.';return}
    catch(e){if(e?.name==='AbortError'){st.textContent='Envio cancelado. Toque em “Enviar” quando quiser.';return}if(e?.name==='NotAllowedError'){st.textContent='Toque em “Enviar” para escolher o seu e-mail.';return}}
  }
  arqs.forEach(baixar);
  location.href=`mailto:${CAD}?subject=${encodeURIComponent(assunto(r))}&body=${encodeURIComponent(corpo(r)+'\n\n(Os PDFs foram baixados no aparelho: anexe-os a este e-mail.)')}`;
  marcar(r,'baixado');
  st.textContent='Os PDFs foram baixados e o e-mail foi aberto com o texto. Anexe os PDFs antes de enviar.';
}
function marcar(r,como){const x=DB.envios.find(y=>y.r.protocolo===r.protocolo);if(x){x.r.enviadoEm=new Date().toISOString();x.r.enviadoComo=como;save();renderMeus()}}

/* ---------- validação e geração ---------- */
function problems(){
  const p=[],cpf=S.pac.cpf.replace(/\D/g,''),u=S.modo==='urgencia';
  if(!S.med.nome.trim())p.push('Seu nome');
  if(!S.med.crm.trim())p.push('CRM');
  if(!recAtual('n'))p.push('Se você recebe como pessoa física ou por qual empresa');
  if(!S.pac.nome.trim())p.push('Nome do paciente');
  if(!cpfOk(cpf)&&!(u&&!cpf&&NAO.n.cpf))p.push('CPF válido do paciente');
  if(!telOk(S.pac.tel)&&!(u&&!telDig(S.pac.tel)&&NAO.n.tel))p.push('Telefone do paciente, com DDD');
  if(!S.conv)p.push('Convênio');
  p.push(...docFaltaErro('n'));
  if(!S.hosp)p.push('Hospital');
  if(!S.cid)p.push('CID principal');
  if(!S.procs.some(x=>x.cod))p.push('Pelo menos um procedimento');
  if(S.procs.some(x=>x.livre&&!x.desc.trim()))p.push('Descrição do procedimento com código digitado');
  p.push(...faltaProc('procs'));
  if(ehCassi()&&!S.cassi)p.push('Se é Cassi ou Cassi Vida');
  if(/^reembolso/.test(norm(S.conv))&&!S.plano.trim())p.push('Qual é o convênio do paciente (reembolso)');
  p.push(...honFalta('n'));if(livre(S.conv)&&!u)p.push(...auxFalta(S.eq));
  if(ehEndo()&&!S.grauEndo)p.push('Grau da endometriose');
  if(!u&&!S.indic.trim())p.push('Indicação clínica');
  if(u&&!S.urg.data)p.push('Data em que a cirurgia foi realizada');else if(u&&S.urg.data>hoje())p.push('Data da cirurgia: não pode ser depois de hoje');
  if(u&&!S.urg.declaro)p.push('Declaração de que a cirurgia foi realizada');
  if(u)p.push(...auxFalta(S.urg,true),...eqFalta('urg'),...rateioFalta(S.urg));
  return p;
}
function protocolo(d){return `${String(d.getFullYear()).slice(2)}${pad(d.getMonth()+1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}-${Math.random().toString(36).slice(2,5).toUpperCase()}`}
let ultimo=null;
$('f').addEventListener('submit',async e=>{
  e.preventDefault();
  const p=problems(),box=$('errs');if(S.modo==='urgencia'&&perguntaAux('urg',p,box))return;
  if(p.length){box.hidden=false;box.innerHTML='<strong>Falta preencher:</strong><ul>'+p.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';box.scrollIntoView({behavior:'smooth',block:'start'});return}
  box.hidden=true;const btn=$('enviar');btn.disabled=true;
  try{
    const now=new Date(),prot=protocolo(now),sp=saiProcs('procs'),u9=S.modo==='urgencia';
    const doc={protocolo:prot,criadoEm:now.toISOString(),versao:VERSAO,
      medico:{nome:S.med.nome.trim(),crm:S.med.crm.trim(),...recSai('n')},
      paciente:{nome:S.pac.nome.trim(),cpf:S.pac.cpf,nascimento:S.pac.nasc,telefone:S.pac.tel,carteirinha:S.pac.cart.trim(),...(D.n.cart?.length&&docAtivo('n','cart')?{carteirinhaFoto:true}:{})},
      convenio:ehCassi()?S.cassi:/^reembolso/.test(norm(S.conv))?`Reembolso (${S.plano.trim()})`:S.conv,codPrestador:String(S.prest||'').trim(),hospital:S.hosp,dataCirurgia:S.data,regime:S.regime,carater:S.carater,cid:S.cid,cid2:S.cid2||null,
      ...sp,robotica:!!S.robotica,...(ehEndo()?{grauEndometriose:S.grauEndo}:{}),...honSai('n'),...(livre(S.conv)&&!u9?{equipePrevista:auxOut(S.eq)}:{}),
      opme:S.opme==='Sim'?(S.opmeDesc.trim()||'Sim, sem descrição'):'Não',
      indicacao:S.indic.trim(),observacoes:S.obs.trim(),anexosNomes:files.map(x=>x.f.name),status:'Pedido',tipo:u9&&!S.eletiva?'urgencia':'pedido',...(u9&&S.eletiva?{semPedido:true}:{})};
    if(S.modo==='urgencia'){const g=S.urg,ca=S.eletiva?'Eletiva':'Urgência';
      Object.assign(doc,{carater:ca,dataCirurgia:g.data,status:'Cirurgia realizada',
        realizada:{hospital:S.hosp,cid:S.cid,cid2:S.cid2||null,docs:docSit('n'),faltam:[...(S.pac.cpf?[]:['CPF do paciente']),...(S.pac.tel?[]:['telefone do paciente']),...docFaltam('n')],data:g.data,inicio:g.inicio,fim:g.fim,carater:ca,...sp,robotica:doc.robotica,
          ...auxOut(g),...eqSai('urg'),...honSai('n'),rateio:!!g.rateio,opme:doc.opme,destino:g.destino,declaracao:true,obs:'',...recSai('n'),registradoEm:now.toISOString()}})}
    anexosMem[prot]=[...await docArquivos('n',prot,$('prog')),...await prepArquivos(files,$('prog'))];
    DB.perfil={nome:doc.medico.nome,crm:doc.medico.crm};
    DB.envios.unshift({r:doc});
    if(!save()){DB.envios.shift();throw new Error('a memória do navegador está cheia; apague envios antigos em “Meus envios”')}
    const med={...S.med};files.forEach(x=>x.u&&URL.revokeObjectURL(x.u));files=[];renderFiles();docLimpa('n');
    S=blank();S.med=med;fill();renderMeus();
    ultimo=doc;$('done-t').textContent=doc.tipo==='urgencia'?'Cirurgia de urgência pronta':doc.realizada?'Cirurgia realizada pronta':'Relatório pronto';
    $('prot').textContent=prot;$('f').hidden=true;$('done').hidden=false;$('prog').textContent='';$('share-st').textContent='';scrollTo(0,0);
    enviarJa(doc);
  }catch(err){$('prog').textContent='';box.hidden=false;box.textContent='Não foi possível gerar: '+(err?.message||err)+'. Nada foi perdido; tente de novo.';box.scrollIntoView({behavior:'smooth'})}
  finally{btn.disabled=false}
});
function enviarJa(r){const st=$('share-st');$('nuvem-st').textContent='';$('ok-box').hidden=true;$('dm-msg').textContent='';const auto=!!meuCrm(r);$('manual').hidden=auto;if(auto){st.textContent='';mandarAuto(r,$('nuvem-st'));return}enviar(r,st).catch(e=>{st.textContent=e?.name==='NotAllowedError'?'Toque em “Enviar” para escolher o seu e-mail.':'Não foi possível: '+(e?.message||e)})}
loadJs().catch(()=>{});loadLogo();
$('done-share').onclick=async()=>{const b=$('done-share');b.disabled=true;try{await enviar(ultimo,$('share-st'))}catch(e){$('share-st').textContent='Não foi possível: '+(e?.message||e)}finally{b.disabled=false}};
$('outro').onclick=()=>{$('done').hidden=true;$('f').hidden=false;scrollTo(0,0)};

/* ---------- cirurgia realizada ---------- */
function fillOp(){
  document.querySelectorAll('[data-r]').forEach(e=>{if(e.type==='checkbox')e.checked=!!R[e.dataset.r];else e.value=R[e.dataset.r]??''});
  document.querySelectorAll('[data-rseg]').forEach(g=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(R[g.dataset.rseg]===b.dataset.v))));
  $('op-opme-wrap').hidden=R.opme!=='Sim';
  $('op-resumo').innerHTML=`<strong>${esc(R.paciente)}</strong><br>${esc(R.convenio)} · protocolo ${esc(R.prot)}`;
  $('p-ophosp').innerHTML=R.hospital?esc(R.hospital):'<em>Toque para escolher o hospital</em>';
  const cidT=c=>c?`<strong>${esc(c.c)}</strong> ${esc(c.d)}`:'';
  $('op-cid-q').hidden=R.direto;$('op-cid-ped').innerHTML=[cidT(R.pedCid),cidT(R.pedCid2)].filter(Boolean).join('<br>');$('op-cid-ed').hidden=!R.direto&&R.cidOk!=='Mudou';
  $('p-opcid').innerHTML=cidT(R.cid)||'<em>Busque pelo código ou pelo nome da doença</em>';$('p-opcid2').innerHTML=cidT(R.cid2)||'<em>Opcional</em>';$('op-cid2-x').hidden=!R.cid2;
  $('op-proc-q').hidden=R.direto;$('op-proc-ped').innerHTML=R.pedProcs.map(p=>`<li><strong>${esc(p.cod)}</strong> ${esc(p.desc)}${p.qtd>1?' ('+esc(p.qtd)+'x)':''}${p.lado&&p.lado!=='Não se aplica'?' – '+esc(p.lado):''}</li>`).join('');
  $('op-proc-ed').hidden=!R.direto&&R.procOk!=='Mudou'&&!(R.procOk&&faltaProc('op-procs').length);docTela('op');
  renderProcs('op-procs');renderAux('op');eqTela('op');recTela('op');ratTela('op');honTela('op',true);
}
const rv=e=>{const k=e.target.dataset?.r;if(k)R[k]=e.target.type==='checkbox'?e.target.checked:e.target.value};
document.addEventListener('input',rv);document.addEventListener('change',rv);
document.querySelectorAll('[data-rseg]').forEach(g=>g.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const k=g.dataset.rseg;R[k]=b.dataset.v;
  if(k==='cidOk'&&R.cidOk==='Confirmo'){R.cid=R.pedCid;R.cid2=R.pedCid2}
  if(k==='procOk'&&R.procOk==='Confirmo'){R.procs=JSON.parse(JSON.stringify(R.pedProcs));R.princMan=R.pedPrinc}
  fillOp()}));
const novosCods=()=>[...new Set(comCod(R.procs).map(p=>p.cod))].filter(c=>!(R.pedProcs||[]).some(p=>p.cod===c));
const tiradosCods=()=>(R.pedProcs||[]).map(p=>p.cod).filter(c=>!comCod(R.procs).some(p=>p.cod===c));
$('p-ophosp').onclick=()=>openSheet('hosp',v=>{R.hospital=v;fillOp()});
$('p-opcid').onclick=()=>openSheet('cid',v=>{R.cid=v;fillOp()});
$('p-opcid2').onclick=()=>openSheet('cid2',v=>{R.cid2=v;fillOp()});
$('op-cid2-x').onclick=()=>{R.cid2=null;fillOp()};
const mapProc=p=>({cod:p.codigo,desc:p.descricao,qtd:p.quantidade||1,lado:p.lado||'Não se aplica',livre:!!p.digitado,princ:p.papel==='Principal',via:p.via||''});
const honDe=h=>h?{...novoHon(),valor:brl(h.valor).slice(3),base:h.base,instr:h.instrumentador!==false}:novoHon();
function openOp(x){
  const r=x.r,o=r.realizada||{};
  const pc=r.paciente||{},guardado=!!r.enviadoEm||!!anexosMem[r.protocolo]?.length;
  const rq=o.recebePor||r.medico?.recebePor;
  R={crm:r.medico?.crm||'',medNome:r.medico?.nome||'',rec:rq&&!recIgual(rq,recPadrao(r.medico?.crm))?rq:null,recPerg:null,direto:r.tipo==='urgencia'||!!r.semPedido,cid:o.cid||r.cid||null,cid2:(o.cid?o.cid2:r.cid2)||null,pedCid:r.cid||null,pedCid2:r.cid2||null,cidOk:o.cid?(o.cidMudou?'Mudou':'Confirmo'):'',
    pedProcs:(r.procedimentos||[]).map(mapProc),pedPrinc:!!r.principalEscolhido,procOk:o.codigosNovos?(o.procMudou?'Mudou':'Confirmo'):'',
    semCart:!pc.carteirinha&&!(pc.carteirinhaFoto&&guardado),semCpf:!pc.cpf,semTel:!telOk(pc.telefone),cpf:pc.cpf||'',
    jaDocs:guardado?Object.fromEntries(Object.entries(o.docs||{}).filter(([,v])=>v==='enviado')):{},tel:r.paciente?.telefone||'',cart:r.paciente?.carteirinha||'',instr:o.instrumentador?(o.instrumentador.teve?'Sim':'Não'):'',instrNome:o.instrumentador?.nome||'',menos:'',perg:false,prot:r.protocolo,paciente:r.paciente?.nome||'',convenio:r.convenio||'',hospital:o.hospital||r.hospital||'',
    data:o.data||'',inicio:o.inicio||'',fim:o.fim||'',carater:o.carater||r.carater||'Eletiva',
    procs:(o.procedimentos||r.procedimentos||[]).map(mapProc),
    princMan:!!(o.procedimentos?o:r).principalEscolhido,robotica:!!(o.procedimentos?o:r).robotica,
    ...auxIn(r.realizada?o:r.equipePrevista||{}),hon:honDe(o.honorarios||r.honorarios),rateio:!!o.rateio,
    opme:o.opme?(o.opme==='Não'?'Não':'Sim'):(r.opme&&r.opme!=='Não'?'Sim':'Não'),
    opmeDesc:o.opme&&o.opme!=='Não'?o.opme:(r.opme&&r.opme!=='Não'&&!/^Sim, sem/.test(r.opme)?r.opme:''),
    destino:o.destino||'Enfermaria / apartamento',declaro:!!o.declaracao,obs:o.obs||''};
  if(!R.procs.length)R.procs=[newProc()];
  if(o.auxiliares?.deixouDeCobrar)R.menos=eqCalc('op').sm;
  docLimpa('op');NAO.op={};for(const k in o.docs||{})if(o.docs[k]==='falta')NAO.op[k]=false;
  $('op-cpf-w').hidden=!R.semCpf;$('op-tel-w').hidden=!R.semTel;$('op-cart-w').hidden=!(pedeCart(R.convenio)&&R.semCart);
  $('op-pac').hidden=$('op-cpf-w').hidden&&$('op-tel-w').hidden&&$('op-cart-w').hidden;for(const k of ['cpf','tel'])$('op-nao-'+k).checked=false;
  opFiles.forEach(f=>f.u&&URL.revokeObjectURL(f.u));opFiles=[];renderFiles('op-files');
  $('op-errs').hidden=true;showView('op');fillOp();
}
function opProblems(){
  const p=[],n=R.procs.filter(x=>x.cod).length;
  if(!cpfOk(String(R.cpf||'').replace(/\D/g,''))&&!(!R.cpf&&NAO.op.cpf))p.push('CPF válido do paciente');
  if(!telOk(R.tel)&&!(!telDig(R.tel)&&NAO.op.tel))p.push('Telefone do paciente, com DDD');
  if(!R.data)p.push('Data em que a cirurgia foi realizada');else if(R.data>hoje())p.push('Data da cirurgia: não pode ser depois de hoje');
  if(!recAtual('op'))p.push('Se você recebe como pessoa física ou por qual empresa');
  if(!R.hospital)p.push('Hospital onde a cirurgia foi realizada');
  if(!R.direto&&!R.cidOk)p.push('Se confirma ou muda o CID');
  if(!R.cid)p.push('CID principal');
  if(!R.direto&&!R.procOk)p.push('Se confirma ou muda os procedimentos');
  p.push(...docFaltaErro('op'));
  if(!n)p.push('Pelo menos um procedimento realizado');
  if(R.procs.some(x=>x.livre&&!String(x.desc).trim()))p.push('Descrição do procedimento com código digitado');
  if(R.direto||R.procOk)p.push(...faltaProc('op-procs'));
  if(!R.declaro)p.push('Declaração de que a cirurgia foi realizada');
  p.push(...auxFalta(R,true),...eqFalta('op'),...rateioFalta(R),...honFalta('op'));
  return p;
}
$('fo').addEventListener('submit',async e=>{
  e.preventDefault();
  const p=opProblems(),box=$('op-errs');if(perguntaAux('op',p,box))return;
  if(p.length){box.hidden=false;box.innerHTML='<strong>Falta preencher:</strong><ul>'+p.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';box.scrollIntoView({behavior:'smooth',block:'start'});return}
  box.hidden=true;const btn=$('op-enviar');btn.disabled=true;
  try{
    const em=new Date().toISOString();
    const x=DB.envios.find(y=>y.r.protocolo===R.prot);if(!x)throw new Error('relatório não encontrado neste celular');
    const cs=c=>c?.c||'',nv=novosCods(),tr=tiradosCods(),foto=docAtivo('op','cart')&&!!(D.op.cart?.length||R.jaDocs.cart);
    const realizada={hospital:R.hospital,cid:R.cid,cid2:R.cid2,cidMudou:!R.direto&&(cs(R.cid)!==cs(R.pedCid)||cs(R.cid2)!==cs(R.pedCid2)),
      codigosNovos:R.direto?[]:nv,codigosRetirados:R.direto?[]:tr,procMudou:!R.direto&&R.procOk==='Mudou',docs:docSit('op'),
      faltam:[...(R.cpf?[]:['CPF do paciente']),...(R.tel?[]:['telefone do paciente']),...docFaltam('op')],data:R.data,inicio:R.inicio,fim:R.fim,carater:R.carater,
      ...saiProcs('op-procs'),
      robotica:!!R.robotica,...auxOut(R),...eqSai('op'),...honSai('op'),rateio:!!R.rateio,
      opme:R.opme==='Sim'?(R.opmeDesc.trim()||'Sim, sem descrição'):'Não',destino:R.destino,declaracao:true,obs:R.obs.trim(),...recSai('op'),registradoEm:em};
    const naoFoi=x.r.enviadoEm?[]:anexosMem[R.prot]||[],novos=[...await docArquivos('op',R.prot,$('op-prog')),...await prepArquivos(opFiles,$('op-prog'))];
    x.r.realizada=realizada;x.r.paciente={...x.r.paciente,cpf:R.cpf,telefone:R.tel,carteirinha:R.cart.trim(),...(foto?{carteirinhaFoto:true}:{})};
    if(R.direto)Object.assign(x.r,{hospital:R.hospital,cid:R.cid,cid2:R.cid2,dataCirurgia:R.data,procedimentos:realizada.procedimentos});
   x.r.status='Cirurgia realizada';delete x.r.enviadoEm;delete x.r.nuvem;delete x.r.autoFalhou;save();
    anexosMem[R.prot]=[...naoFoi,...novos];docLimpa('op');
    opFiles.forEach(f=>f.u&&URL.revokeObjectURL(f.u));opFiles=[];renderFiles('op-files');$('op-prog').textContent='';
    ultimo=x.r;$('done-t').textContent='Cirurgia realizada pronta';$('prot').textContent=x.r.protocolo;
    showView('novo');$('f').hidden=true;$('done').hidden=false;$('share-st').textContent='';scrollTo(0,0);enviarJa(x.r);
  }catch(err){$('op-prog').textContent='';box.hidden=false;box.textContent='Não foi possível salvar: '+(err?.message||err)+'.';box.scrollIntoView({behavior:'smooth'})}
  finally{btn.disabled=false}
});
$('op-back').onclick=()=>showView('meus');

/* ---------- meus envios ---------- */
const match=(r,q)=>!q||(/^[\d.\-\s]{3,}$/.test(q)&&String(r.paciente?.cpf||'').replace(/\D/g,'').includes(q.replace(/\D/g,'')))||norm([r.paciente?.nome,r.convenio,r.hospital,r.protocolo].join(' ')).includes(norm(q));
function cardHTML(r){
  const pr=(r.realizada?.procedimentos||r.procedimentos||[]).map(x=>`<li><strong>${esc(x.codigo)}</strong> ${esc(x.descricao)}${x.quantidade>1?' ('+esc(x.quantidade)+'x)':''}</li>`).join('');
  const dt=new Date(r.criadoEm).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const env=r.enviadoEm?`<span class="tag okk">Enviado ${esc(new Date(r.enviadoEm).toLocaleDateString('pt-BR'))}</span>`:'<span class="tag pend">Falta enviar</span>',fl=r.realizada?.faltam||[];
  return `<article class="card" data-key="${esc(r.protocolo)}">
<div class="top2"><h3>${esc(r.paciente?.nome)}</h3>${env}</div>
<div class="meta">${r.realizada?'<strong>Cirurgia realizada</strong> · ':'Pedido · '}${esc(r.convenio)} · ${esc(r.hospital)} · ${esc(dt)} · protocolo ${esc(r.protocolo)}</div>
<ul>${pr}</ul>${fl.length?`<p class="small"><strong>Falta mandar:</strong> ${esc(fl.join('; '))}.</p>`:''}
<div class="toolbar">${r.tipo!=='urgencia'||r.realizada?`<button type="button" class="btn" data-op>${fl.length?'Completar o que falta':r.realizada?'Editar cirurgia realizada':'Informar cirurgia realizada'}</button>`:''}<button type="button" class="btn ghost" style="width:auto" data-send>${r.enviadoEm?'Enviar de novo':'Enviar'}</button><button type="button" class="lnk" data-del>Apagar</button></div>
<p class="small" data-msg aria-live="polite">${anexosMem[r.protocolo]?.length?'':(r.anexosNomes?.length?'As fotos de exames não ficam guardadas: num novo envio, vão só os PDFs.':'')}</p>
</article>`;
}
function renderMeus(){
  const q=$('q-meus').value,list=DB.envios.filter(x=>match(x.r,q));
  $('meus-list').innerHTML=list.length?list.map(x=>cardHTML(x.r)).join(''):'<p class="empty">'+(DB.envios.length?'Nada encontrado.':'Você ainda não fez relatórios neste celular.')+'</p>';
}
$('q-meus').addEventListener('input',renderMeus);
$('meus-list').addEventListener('click',async e=>{
  const c=e.target.closest('.card');if(!c)return;const x=DB.envios.find(y=>y.r.protocolo===c.dataset.key);if(!x)return;const m=c.querySelector('[data-msg]');
  if(e.target.closest('[data-op]')){openOp(x);return}
  if(e.target.closest('[data-send]')){const b=e.target.closest('[data-send]');b.disabled=true;try{if(meuCrm(x.r)&&!x.r.autoFalhou){const k=x.r.protocolo;await mandarAuto(x.r,m);const c2=[...document.querySelectorAll('#meus-list .card')].find(c=>c.dataset.key===k)?.querySelector('[data-msg]');if(c2)c2.textContent=m.textContent}else await enviar(x.r,m)}catch(err){m.textContent='Não foi possível: '+(err?.message||err)}finally{b.disabled=false}return}
  const d=e.target.closest('[data-del]');if(d){if(!d.dataset.ok){d.dataset.ok='1';d.textContent='Confirmar: apagar deste celular';return}
    DB.envios=DB.envios.filter(y=>y!==x);delete anexosMem[x.r.protocolo];save();renderMeus()}
});
$('wipe').onclick=()=>{const b=$('wipe');if(!b.dataset.ok){b.dataset.ok='1';b.textContent='Confirmar: apagar tudo';$('wipe-msg').textContent='Apaga relatórios, modelos e seus dados deste celular. O que já foi enviado por e-mail continua com a Coopercolo.';return}
  try{localStorage.removeItem(KEY)}catch{}Nuvem.sair();DB={perfil:{},envios:[],modelos:[]};S=blank();fill();renderMeus();renderMods();b.dataset.ok='';b.textContent='Apagar todos os dados deste celular';renderConta();crmCheck();$('wipe-msg').textContent='Dados apagados.'};

/* ---------- modelos ---------- */
let modDel=false;
const MODKEYS=['regime','carater','cid','cid2','procs','princMan','robotica','opme','opmeDesc','indic','obs'];
function renderMods(){
  const M=DB.modelos;
  $('mod-list').innerHTML=M.map(m=>`<button type="button" data-mod="${esc(m.id)}"${modDel?' style="border-color:var(--bad);color:var(--bad)"':''}>${modDel?'× ':''}${esc(m.nome)}</button>`).join('');
  $('mod-hint').hidden=!!M.length;$('mod-edit').hidden=!M.length;$('mod-edit').textContent=modDel?'Pronto':'Excluir modelos';
}
$('mod-edit').onclick=()=>{modDel=!modDel;renderMods()};
$('mod-list').addEventListener('click',async e=>{
  const b=e.target.closest('[data-mod]');if(!b)return;const m=DB.modelos.find(x=>x.id===b.dataset.mod);if(!m)return;
  if(modDel){if(m.nv&&Nuvem.sessao)try{await Nuvem.apagarModelo(m.id)}catch(er){$('mod-applied').hidden=false;$('mod-applied').textContent='Não foi possível excluir: '+(er?.message||er)+'.';return}
    DB.modelos=DB.modelos.filter(x=>x!==m);save();renderMods();return}
  const d=JSON.parse(JSON.stringify(m.dados||{}));for(const k of MODKEYS)if(k in d)S[k]=d[k];
  if(!Array.isArray(S.procs)||!S.procs.length)S.procs=[newProc()];S.princMan=!!d.princMan;S.robotica='robotica' in d?!!d.robotica:/rob/i.test(d.tecnica||'');
  fill();$('mod-msg').textContent='';$('mod-applied').hidden=false;$('mod-applied').textContent=`Modelo “${m.nome}” aplicado. Confira e preencha os dados do paciente e o convênio.`;
});
$('mod-save').onclick=()=>{$('mod-box').hidden=false;$('mod-msg').textContent='';$('mod-nome').focus()};
$('mod-cancel').onclick=()=>{$('mod-box').hidden=true};
function guardaModelo(nome,dados){
  const ex=DB.modelos.find(m=>norm(m.nome)===norm(nome));
  if(ex){ex.dados=dados;ex.nv=false}else DB.modelos.push({id:'m'+Date.now(),nome,dados});
  DB.modelos.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));save();renderMods();sincModelos();
  return ex;
}
/* modelo a partir do relatório que acabou de ser feito (sem dados do paciente nem convênio) */
$('dm-ok').onclick=()=>{
  const nome=$('dm-nome').value.trim(),r=ultimo;if(!nome||!r){$('dm-msg').textContent='Dê um nome ao modelo.';return}
  const ex=guardaModelo(nome,JSON.parse(JSON.stringify({regime:r.regime,carater:r.carater,cid:r.cid,cid2:r.cid2||null,
    procs:r.procedimentos.map(p=>({cod:p.codigo,desc:p.descricao,qtd:p.quantidade,lado:p.lado,livre:!!p.digitado,princ:p.papel==='Principal',via:p.via||''})),
    princMan:!!r.principalEscolhido,robotica:!!r.robotica,opme:r.opme==='Não'?'Não':'Sim',opmeDesc:r.opme==='Não'||/^Sim, sem/.test(r.opme)?'':r.opme,indic:r.indicacao,obs:r.observacoes})));
  $('dm-nome').value='';$('dm-msg').textContent=(ex?'Modelo atualizado: ':'Modelo salvo: ')+nome+'.';
};
$('mod-ok').onclick=()=>{
  const nome=$('mod-nome').value.trim();
  if(!nome){$('mod-msg').textContent='Dê um nome ao modelo.';return}
  if(!S.cid&&!S.procs.some(x=>x.cod)){$('mod-msg').textContent='Preencha pelo menos o CID ou um procedimento antes de salvar o modelo.';return}
  const dados={};for(const k of MODKEYS)dados[k]=JSON.parse(JSON.stringify(S[k]??null));
  const ex=guardaModelo(nome,dados);
  $('mod-box').hidden=true;$('mod-nome').value='';$('mod-msg').textContent=(ex?'Modelo atualizado: ':'Modelo salvo: ')+nome+'. Ele aparece no topo do formulário.';
};

/* ---------- abas ---------- */
const TT={novo:['Novo relatório cirúrgico','Preencha no consultório e envie pelo seu celular para a Coopercolo.'],meus:['Meus envios','Os relatórios feitos neste celular.'],op:['Cirurgia realizada','Informe que operou e quais códigos fez. Os dados do pedido já vêm preenchidos.']};
function showView(t){
  cur=t;const tab=t==='op'?'meus':t;
  document.querySelectorAll('[data-tab]').forEach(x=>x.dataset.tab===tab?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'));
  ['novo','meus','op'].forEach(v=>$('v-'+v).hidden=v!==t);
  $('ttl').textContent=TT[t][0];$('sub').textContent=TT[t][1];scrollTo(0,0);
  if(t==='meus')renderMeus();
}
document.querySelector('nav.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;if(b.dataset.tab==='novo'){$('done').hidden=true;$('f').hidden=false}showView(b.dataset.tab)});

fill();renderMods();usaLogin();renderMeus();sincModelos();
}
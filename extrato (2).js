// Leitura do extrato do banco (OFX ou CSV). Tudo acontece no navegador: o arquivo não é enviado a lugar nenhum.
const Extrato = (() => {
  const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function texto(buf) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\ufeff/, ''); }
    catch { return new TextDecoder('windows-1252').decode(buf); }
  }
  // "1.234,56", "-1234.56", "1.234,56-" ou "(10,00)" viram centavos
  function centavos(s) {
    s = String(s ?? '').replace(/[R$\s"\u00a0]/g, '');
    if (!s) return null;
    const neg = /^-|-$|^\(.*\)$|D$/i.test(s);
    s = s.replace(/[-+()CD]/gi, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return Math.round(Number(s) * 100) * (neg ? -1 : 1);
  }
  function dataISO(s) {
    const m = /^\s*(\d{2})\/(\d{2})\/(\d{4}|\d{2})\s*$/.exec(s || '');
    if (!m) return null;
    const a = m[3].length === 2 ? '20' + m[3] : m[3], d = new Date(+a, m[2] - 1, +m[1]);
    return d.getMonth() === m[2] - 1 && d.getDate() === +m[1] ? `${a}-${m[2]}-${m[1]}` : null;
  }
  function ofx(t) {
    const r = [];
    for (const b of t.split(/<STMTTRN>/i).slice(1)) {
      const p = b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0];
      const g = k => ((new RegExp('<' + k + '>([^<\\r\\n]*)', 'i').exec(p) || [])[1] || '').trim();
      const d = /^(\d{4})(\d{2})(\d{2})/.exec(g('DTPOSTED')), v = centavos(g('TRNAMT'));
      const nome = g('NAME'), memo = g('MEMO');
      const desc = (nome && memo && !memo.includes(nome) ? nome + ' ' + memo : memo || nome).replace(/&amp;/g, '&');
      if (d && v) r.push({ data: `${d[1]}-${d[2]}-${d[3]}`, valor: v, desc: desc || 'Sem descrição' });
    }
    return r;
  }
  function campos(l) {
    const r = []; let c = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const x = l[i];
      if (q) { if (x === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
      else if (x === '"') q = true; else if (x === ';') { r.push(c.trim()); c = ''; } else c += x;
    }
    r.push(c.trim()); return r;
  }
  // CSV do Bradesco: linhas separadas só por \r, seção "Últimos Lançamentos" repetida e, no fim, saldos da aplicação (ignorados)
  function csv(t) {
    let col = null, saldo = null, ok = true, ini = null, fim = null, ultimos = false, corte = null; const r = [];
    for (const l of t.split(/\r\n|\r|\n/)) {
      const f = campos(l), n = f.map(x => semAcento(x).toLowerCase()), a = re => n.findIndex(x => re.test(x));
      const tit = semAcento(f.join(' ')).toLowerCase().trim();
      if (/^lancamentos futuros/.test(tit)) break; // ainda não aconteceram
      if (/^ultimos lancamentos/.test(tit)) { ultimos = true; continue; }
      if (a(/^data/) >= 0 && a(/^credito|^valor/) >= 0) {
        const novo = { d: a(/^data/), h: a(/^historico|^lancamento|^descricao/), c: a(/^credito/), b: a(/^debito/), v: a(/^valor/), s: a(/^saldo/) };
        if (col === false || (col && col.c >= 0 && novo.c < 0)) { col = false; continue; } // tabela de saldos, não de movimentos
        col = novo; continue;
      }
      if (!col) continue;
      const d = dataISO(f[col.d]); if (!d) continue;
      const s = col.s >= 0 ? centavos(f[col.s]) : null;
      if (/^SALDO (ANTERIOR|INICIAL)/i.test(f[col.h] || '')) { if (s !== null) {
        if (saldo !== null && saldo !== s) { if (ultimos) corte = { n: r.length, fim: saldo, ult: fim }; else ok = false; }
        saldo = s; ini ??= { data: d, valor: s };
      } continue; }
      const cr = col.c >= 0 ? centavos(f[col.c]) : null, db = col.b >= 0 ? centavos(f[col.b]) : null;
      const v = col.v >= 0 ? centavos(f[col.v]) : cr ? Math.abs(cr) : db ? -Math.abs(db) : null;
      if (!v) continue;
      r.push({ data: d, valor: v, desc: (f[col.h] || 'Sem descrição').replace(/\s+/g, ' ') });
      if (s !== null) { if (saldo !== null && saldo + v !== s) ok = false; saldo = s; fim = { data: d, valor: s }; }
    }
    if (corte) { // "Últimos Lançamentos" repetiu linhas da lista principal: tira as repetidas e confere se o saldo final fecha
      const ch = x => x.data + '|' + x.valor + '|' + x.desc, tem = {}; r.slice(0, corte.n).forEach(x => tem[ch(x)] = (tem[ch(x)] || 0) + 1);
      const novas = r.splice(corte.n).filter(x => !(tem[ch(x)] > 0 && tem[ch(x)]--)); r.push(...novas);
      if (corte.fim + novas.reduce((t, x) => t + x.valor, 0) !== saldo) {
        if (corte.ult && novas.length && novas.every(x => x.data > corte.ult.data)) { r.length = corte.n; fim = corte.ult; } // extrato de meses antigos: o banco junta os lançamentos de hoje, que não são do período
        else ok = false;
      }
    }
    r.saldo = fim ? { ini, fim, ok } : null; return r;
  }
  function chave(s) { // resumo do texto original: reconhece linha repetida
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function ler(buf) {
    const t = texto(buf), l = /<STMTTRN>/i.test(t) ? ofx(t) : csv(t), rep = {};
    const o = l.map(x => {
      const b = `${x.data}|${x.valor}|${semAcento(x.desc).toUpperCase().replace(/\s+/g, ' ').trim()}`;
      rep[b] = (rep[b] || 0) + 1; return { ...x, k: chave(b + '|' + rep[b]) };
    });
    o.saldo = l.saldo || null; return o;
  }
  // Cruza o extrato com lançamentos já feitos: mesmo dia e valor; mesmo valor em até 10 dias; um pagamento = soma de vários
  function cruza(banco, sis) {
    const usado = new Set(), r = { iguais: 0, data: [], soma: [], banco: [], sis: [] }, difd = (a, b) => Math.abs(new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5;
    const idx = {}; sis.forEach((l, i) => (idx[l.data + '|' + l.valor] ??= []).push(i));
    const w = x => new Set(semAcento(x).toUpperCase().match(/[A-Z]{3,}/g) || []), pts = (a, b) => { const y = w(b); return [...w(a)].filter(k => y.has(k)).length; };
    let resta = banco.filter(b => { const c = (idx[b.data + '|' + b.valor] || []).filter(i => !usado.has(i)).sort((x, y) => pts(b.desc, sis[y].desc) - pts(b.desc, sis[x].desc)); if (!c.length) return true; usado.add(c[0]); r.iguais++; return false; });
    const livres = () => sis.map((l, i) => i).filter(i => !usado.has(i));
    resta = resta.filter(b => { const c = livres().filter(i => sis[i].valor === b.valor && difd(sis[i].data, b.data) <= 10).sort((x, y) => difd(sis[x].data, b.data) - difd(sis[y].data, b.data)); if (!c.length) return true; usado.add(c[0]); r.data.push([b, sis[c[0]]]); return false; });
    resta = resta.filter(b => {
      const c = livres().filter(i => Math.sign(sis[i].valor) === Math.sign(b.valor) && Math.abs(sis[i].valor) < Math.abs(b.valor) && difd(sis[i].data, b.data) <= 20).slice(0, 18);
      if (Math.abs(b.valor) < 10000) return true;
      const achados = []; for (let m = 1; m < 1 << c.length && achados.length < 2; m++) { let t = 0; for (let j = 0; j < c.length; j++) if (m >> j & 1) t += sis[c[j]].valor; if (t === b.valor) achados.push(m); }
      if (achados.length !== 1) return true; // só aceita se houver uma combinação única
      const g = c.filter((_, j) => achados[0] >> j & 1); g.forEach(i => usado.add(i)); r.soma.push([b, g.map(i => sis[i])]); return false;
    });
    r.banco = resta; r.sis = livres().map(i => ({ ...sis[i], rep: sis.some((o, j) => j !== i && o.valor === sis[i].valor && Math.abs(o.valor) > 1000 && difd(o.data, sis[i].data) <= 3 && pts(o.desc, sis[i].desc) >= 3) })); return r;
  }
  return { ler, cruza, centavos, semAcento };
})();

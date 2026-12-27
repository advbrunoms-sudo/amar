// a.MAR - app da lojinha
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, increment } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDYtPpL5WOMv5VwskcaD_K8d-lQ-8aioH0',
  authDomain: 'amar-lojinha.firebaseapp.com',
  projectId: 'amar-lojinha',
  storageBucket: 'amar-lojinha.firebasestorage.app',
  messagingSenderId: '4297618321',
  appId: '1:4297618321:web:3ebccbe72bf3d910672030'
};
const PAIS = { k6XEfxPnS2MHlbsR6yDHFHUX1I33: 'Pai', '9hKNvzNCr2bk4vWOMVMoNqxk6JL2': 'Mãe' };
const FILHA = 'BnIvAEWfn4eTG7SpzrLwIWQNNeX2';

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

// ---------- estado ----------
const PADRAO = { crianca: '', irmao: '', tio: '', meta: 150, taxaDebito: 1.37, taxaCredito: 3.15, recado: '' };
let user = null, pai = false, aba = 'inicio', unsubs = [];
let dados = { produtos: [], vendas: [], figurinhas: [], encomendas: [], acertos: [] }, cfg = { ...PADRAO };
let f = {}; // campos digitados
let cat = 'camisa', sacola = {}, desc = 0, formas = ['Pix'], misto = false, editando = null, aviso = '';
let som = localStorage.getItem('som') !== 'nao';

let esperando = 0; // vendas guardadas no celular que ainda não subiram
let pendente = null; // cobrança no cartão esperando a confirmação dela
const CHAVE = 'cobranca';
const guardada = () => { try { return JSON.parse(localStorage.getItem(CHAVE)); } catch { return null; } };
const guardar = () => { try { pendente ? localStorage.setItem(CHAVE, JSON.stringify(pendente)) : localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } };

// ---------- utilidades ----------
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = (v) => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
const num = (t) => Number(String(t ?? '').trim().replace(',', '.'));
const cent = (v) => Math.round(v * 100) / 100;
const dia = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const br = (s) => s ? s.split('-').reverse().slice(0, 2).join('/') : '';
const zap = (t) => 'https://wa.me/?text=' + encodeURIComponent(t);
const soma = (l, fn) => cent(l.reduce((t, x) => t + fn(x), 0));
const FORMAS = ['Dinheiro', 'Pix', 'Débito', 'Crédito', 'Fiado'];
// vendas antigas (um item, uma forma) são lidas no mesmo formato das novas
const itensDe = (v) => v.itens || [{ produtoId: v.produtoId, nome: v.nome, tipo: v.tipo, custo: v.custo, preco: cent(v.total + (v.desconto || 0)), qtd: 1 }];
const pagsDe = (v) => v.pagamentos || [{ como: v.pag, valor: v.total }];
const devendo = (v) => soma(pagsDe(v).filter((x) => x.como === 'Fiado'), (x) => x.valor);
const listaItens = (v) => itensDe(v).map((i) => `${i.qtd}x ${i.nome}`).join(', ');
const taxaDe = (como, valor) => cent(valor * (como === 'Débito' ? cfg.taxaDebito : como === 'Crédito' ? cfg.taxaCredito : 0) / 100);
const lucroDe = (v) => v.total - v.taxa - soma(itensDe(v), (i) => i.custo * i.qtd);
// lucro de um tipo: desconto e taxa são divididos pelo valor de cada item
function lucroTipo(v, tipo) {
  const itens = itensDe(v), bruto = soma(itens, (i) => i.preco * i.qtd) || 1;
  return itens.filter((i) => i.tipo === tipo).reduce((t, i) => t + (v.total - v.taxa) * (i.preco * i.qtd / bruto) - i.custo * i.qtd, 0);
}
const nomeTio = () => cfg.tio ? 'tio ' + cfg.tio : 'fornecedor';
const falha = (e) => { console.error(e); alert('Não consegui salvar. Confira a internet e as regras do Firebase.'); };
const gravar = (p) => { p.catch(falha); }; // sem await: funciona sem sinal

// ---------- login ----------
onAuthStateChanged(auth, (u) => {
  unsubs.forEach((x) => x()); unsubs = [];
  dados = { produtos: [], vendas: [], figurinhas: [], encomendas: [], acertos: [] }; cfg = { ...PADRAO }; f = {}; aba = 'inicio';
  $('#festa').innerHTML = '';
  sacola = {}; desc = 0; formas = ['Pix']; misto = false;
  user = u;
  pai = !!u && Object.hasOwn(PAIS, u.uid);
  if (u && (pai || u.uid === FILHA)) ouvir();
  const g = u && guardada();
  pendente = g && g.uid === u.uid ? g : null;
  if (pendente) { ({ sacola, desc, formas, misto } = pendente); f = { ...pendente.f }; aba = 'vender'; }
  if (location.search) history.replaceState(null, '', location.pathname);
  render();
});
function ouvir() {
  const erro = (e) => { console.error(e); aviso = 'Sem permissão para ler os dados. Confira as regras no Firebase.'; render(); };
  for (const nome of Object.keys(dados)) {
    unsubs.push(onSnapshot(collection(db, nome), { includeMetadataChanges: true }, (s) => {
      dados[nome] = s.docs.map((d) => ({ ...d.data(), id: d.id }));
      if (nome === 'vendas') esperando = s.docs.filter((d) => d.metadata?.hasPendingWrites).length;
      render();
    }, erro));
  }
  unsubs.push(onSnapshot(doc(db, 'config', 'geral'), (s) => { cfg = { ...PADRAO, ...(s.data() || {}) }; render(); }, erro));
}

// ---------- telas ----------
const campo = (id, rotulo, tipo = 'text', extra = '') => `<label>${rotulo}<input data-f="${id}" type="${tipo}" value="${esc(f[id])}" ${extra}></label>`;
const botao = (acao, texto, classe = '', id = '') => `<button data-a="${acao}" data-id="${esc(id)}" class="${classe}">${texto}</button>`;
const foto = (p) => p.foto ? `<img class="mini-foto" src="${esc(p.foto)}" alt="">` : `<span class="mini-foto linha" style="justify-content:center">${p.tipo === 'camisa' ? '👕' : '🔑'}</span>`;
const vendasOrd = () => [...dados.vendas].sort((a, b) => b.criado - a.criado);
const produtosOrd = () => [...dados.produtos].sort((a, b) => a.nome.localeCompare(b.nome));

function frase() {
  const n = cfg.crianca || 'Você';
  const l = [
    `${n}, você é uma menina incrível e muito inteligente.`,
    'Empreendedora de verdade: você cria, pinta e vende!',
    'Guerreira é quem tenta de novo. Você consegue.',
    'Você é uma filha maravilhosa. Pai e Mãe te amam.',
    cfg.irmao ? `${cfg.irmao} tem sorte de ter uma irmã como você.` : 'Você é uma irmã muito especial.',
    'Cada pintura sua leva um pedacinho do seu coração.',
    'Dia fraco também conta. Seu esforço vale muito.'
  ];
  return l[Math.floor(Date.parse(dia()) / 86400000) % l.length];
}
function situacaoFiado(v) {
  const hoje = dia(), amanha = new Date(Date.parse(hoje) + 86400000).toISOString().slice(0, 10);
  return v.quando < hoje ? 'atrasado' : v.quando === hoje ? 'hoje' : v.quando === amanha ? 'amanha' : 'depois';
}
function msgFiado(v) {
  const s = situacaoFiado(v), falta = devendo(v), pago = cent(v.total - falta);
  const itens = itensDe(v).map((i) => `• ${i.qtd}x ${i.nome}: ${R(i.preco * i.qtd)}${i.qtd > 1 ? ` (${R(i.preco)} cada)` : ''}`).join('\n');
  const conta = [v.desconto > 0 ? `Desconto: ${R(v.desconto)}` : '', `Total: ${R(v.total)}`, pago > 0 ? `Já pago: ${R(pago)}\nFalta: ${R(falta)}` : ''].filter(Boolean).join('\n');
  const oi = `Oi, ${v.quem}! Aqui é a ${cfg.crianca || 'dona da lojinha'}, da A.MAR 🐢\n\nSua compra do dia ${br(v.data)}:\n${itens}\n${conta}\n\n`;
  if (s === 'atrasado') return oi + `Passando com carinho pra lembrar que o pagamento de ${R(falta)} era no dia ${br(v.quando)}. Você consegue me pagar hoje, por favor? 🥰 Muito obrigada! 💖`;
  if (s === 'hoje') return oi + `Hoje é o dia que a gente combinou, de ${R(falta)}. Pode me mandar, por favor? Obrigada! 💖`;
  return oi + `Só pra lembrar: a gente combinou ${R(falta)} no dia ${br(v.quando)}. Obrigada por comprar comigo! ⭐`;
}
const fiados = () => dados.vendas.filter((v) => v.pag === 'Fiado').sort((a, b) => a.quando.localeCompare(b.quando));

const telas = {
  inicio() {
    const hoje = soma(dados.vendas.filter((v) => v.data === dia()), (v) => v.total);
    const lembretes = fiados().filter((v) => situacaoFiado(v) !== 'depois');
    const rot = { atrasado: 'Atrasado: cobrar', hoje: 'Hoje: cobrar', amanha: 'Amanhã: lembrar' };
    return `<div class="card destaque"><b style="font-size:19px">⭐ ${esc(frase())}</b></div>
    ${cfg.recado ? `<div class="card azul"><b class="pequeno">Recadinho do Pai e da Mãe</b><b>${esc(cfg.recado)}</b></div>` : ''}
    <div class="card"><div class="linha"><b>Meta de hoje</b><b>${R(hoje)} de ${R(cfg.meta)}</b></div><div class="barra"><div style="width:${Math.min(100, hoje / (cfg.meta || 1) * 100)}%"></div></div></div>
    ${botao('ir', 'Fazer uma venda', 'grande', 'vender')}
    <div class="surpresa"><b>?</b>Venda pra descobrir a próxima surpresa!</div>
    ${lembretes.map((v) => `<button class="lembrete" data-a="ir" data-id="cofrinho"><span>${rot[situacaoFiado(v)]} ${esc(v.quem)} (${R(devendo(v))})</span><span class="alerta">Ver</span></button>`).join('')}`;
  },

  vender() {
    if (pendente) return telaCobranca();
    for (const id of Object.keys(sacola)) {
      const p = dados.produtos.find((x) => x.id === id);
      sacola[id] = Math.min(sacola[id], p?.qtd ?? 0);
      if (sacola[id] < 1) delete sacola[id];
    }
    const vit = produtosOrd().filter((p) => p.tipo === cat && p.qtd > 0);
    const itens = itensSacola();
    return `<h2>1. O que vendeu?</h2>
    <div class="opcoes">${botao('cat', 'Camisas', cat === 'camisa' ? 'on' : '', 'camisa')}${botao('cat', 'Chaveiros', cat === 'chaveiro' ? 'on' : '', 'chaveiro')}</div>
    ${vit.map((p) => `<div class="item ${sacola[p.id] ? 'on' : ''}">${foto(p)}<span class="cresce">${esc(p.nome)}<br><small>${R(p.preco)} · tem ${p.qtd}</small></span>
      ${sacola[p.id] ? `<button data-a="tira" data-id="${p.id}" aria-label="Tirar um">−</button><b>${sacola[p.id]}</b>` : ''}<button data-a="poe" data-id="${p.id}" aria-label="Colocar um">+</button></div>`).join('') || '<p>Nada no estoque aqui. Veja a aba Produtos.</p>'}
    ${itens.length ? `<div class="card azul"><b>🛍️ Sacola</b>${itens.map((i) => `<div class="linha"><span class="cresce">${i.qtd}x ${esc(i.nome)}</span><b>${R(i.preco * i.qtd)}</b></div>`).join('')}${botao('esvaziar', 'Limpar sacola', 'mini')}</div>` : ''}
    <h2>2. Teve desconto?</h2>
    <div class="opcoes">${[0, 2, 5, 10].map((d) => botao('desc', d ? '-R$ ' + d : 'Não', !f.outro && desc === d ? 'on' : '', d)).join('')}</div>
    ${campo('outro', 'Outro desconto (R$)', 'text', 'inputmode="decimal"')}
    <h2>3. Como pagou?</h2>
    ${botao('misto', misto ? '✔ Pagando de várias formas' : 'Pagar de duas formas ou mais', misto ? 'roxo' : '')}
    ${misto ? '<span class="pequeno">Toque nas formas usadas. Deixe um valor em branco que o app completa o resto.</span>' : ''}
    <div class="opcoes">${FORMAS.map((g) => botao('pag', g, formas.includes(g) ? 'on' : '', g)).join('')}</div>
    ${misto ? FORMAS.filter((g) => formas.includes(g)).map((g) => campo('v_' + g, g + ' (R$)', 'text', `inputmode="decimal" placeholder="${esc(dica(g))}"`)).join('') : ''}
    ${formas.includes('Fiado') ? campo('quem', 'Quem vai pagar depois? (só conhecidos)') + campo('quando', 'Vai pagar em que dia?', 'date') : ''}
    <div class="alerta centro" style="padding:0">${esc(aviso)}</div>
    <b class="centro" style="padding:0" id="resumo">${resumo()}</b>
    ${temCartao() ? `${botao('cobrar', 'Cobrar na InfinitePay', 'grande')}${botao('vender', 'Registrar sem abrir a InfinitePay', 'mini')}` : botao('vender', 'Vendi!', 'grande')}`;
  },

  produtos() {
    const lista = produtosOrd();
    const fazer = lista.filter((p) => p.tipo === 'camisa' && p.qtd <= 2);
    const pedir = lista.filter((p) => p.tipo === 'chaveiro' && p.qtd <= 0);
    const tipo = f.tipo || 'camisa';
    const resto = (q) => q <= 0 ? 'acabou' : q === 1 ? 'resta 1' : 'restam ' + q;
    return `${botao('novo', editando === null ? '+ Novo produto' : 'Fechar', 'grande')}
    ${editando === null ? '' : `<div class="card">
      <div class="opcoes">${botao('tipo', 'Camisa', tipo === 'camisa' ? 'on' : '', 'camisa')}${botao('tipo', 'Chaveiro', tipo === 'chaveiro' ? 'on' : '', 'chaveiro')}</div>
      ${campo('nome', 'Nome (ex.: Camisa polvo)', 'text', 'maxlength="60"')}
      ${tipo === 'camisa' ? `<div class="opcoes">${['P', 'M', 'G', 'GG'].map((t) => botao('tam', t, (f.tam || 'M') === t ? 'on' : '', t)).join('')}</div>` : ''}
      ${campo('custo', tipo === 'camisa' ? 'Custo: camisa + tinta (R$)' : 'Quanto pagar ao ' + esc(nomeTio()) + ' (R$)', 'text', 'inputmode="decimal"')}
      <div id="sugestao">${sugestao()}</div>
      ${campo('preco', 'Preço de venda (R$)', 'text', 'inputmode="decimal"')}
      ${campo('qtd', 'Quantidade', 'text', 'inputmode="numeric"')}
      <label>Foto do produto<input type="file" accept="image/*" data-up="fotoProduto"></label>
      ${f.foto ? `<img class="mini-foto" style="width:90px;height:90px" src="${esc(f.foto)}" alt="Foto escolhida">` : ''}
      <div class="alerta">${esc(aviso)}</div>${botao('salvarProduto', 'Salvar produto', 'roxo')}
    </div>`}
    ${fazer.length ? `<div class="card amarelo"><b>Pra confeccionar (comprar e pintar)</b>${fazer.map((p) => `<span>${esc(p.nome)} · ${resto(p.qtd)}</span>`).join('')}</div>` : ''}
    ${pedir.length ? `<div class="card azul"><b>Pra pedir ao ${esc(nomeTio())}</b>${pedir.map((p) => `<span>${esc(p.nome)}</span>`).join('')}<a class="zap" target="_blank" rel="noopener" href="${esc(zap(`Oi${cfg.tio ? ', tio ' + cfg.tio : ''}! Acabaram estes chaveiros: ${pedir.map((p) => p.nome).join(', ')}. Pode fazer mais pra mim? Obrigada! 💖`))}">Pedir pelo WhatsApp</a></div>` : ''}
    ${lista.map((p) => `<div class="card"><div class="linha">${foto(p)}<div class="cresce"><b>${esc(p.nome)}</b><div class="pequeno">Custo ${R(p.custo)} · Venda ${R(p.preco)}</div></div>
      <button data-a="menos" data-id="${p.id}" aria-label="Tirar um">−</button><b>${p.qtd}</b><button data-a="mais" data-id="${p.id}" aria-label="Colocar um">+</button></div>
      <div class="linha">${botao('editar', 'Editar', 'mini', p.id)}${pai ? botao('apagarProduto', 'Apagar', 'mini', p.id) : ''}</div></div>`).join('') || '<p class="centro">Cadastre o primeiro produto!</p>'}
    <h2>Encomendas</h2>
    <div class="card">${campo('eCliente', 'Quem pediu?')}${campo('eItem', 'O que pediu?')}${campo('eData', 'Entregar quando?', 'date')}${campo('eSinal', 'Sinal pago (R$)', 'text', 'inputmode="decimal"')}${botao('salvarEncomenda', 'Guardar encomenda', 'roxo')}</div>
    ${dados.encomendas.filter((e) => !e.feito).sort((a, b) => (a.data || '').localeCompare(b.data || '')).map((e) => `<div class="card"><b>${esc(e.cliente)}: ${esc(e.item)}</b><span class="pequeno">${e.data ? 'Entregar ' + br(e.data) + ' · ' : ''}Sinal ${R(e.sinal)}</span><div class="linha">${botao('entregue', 'Entregue ✔', 'mini', e.id)}${pai ? botao('apagarEncomenda', 'Apagar', 'mini', e.id) : ''}</div></div>`).join('')}`;
  },

  cofrinho() {
    const mes = dia().slice(0, 7);
    const doMes = dados.vendas.filter((v) => v.data.startsWith(mes));
    const lucro = soma(dados.vendas, lucroDe);
    // o que entrou no mês conta pela data em que o dinheiro chegou
    const entradas = dados.vendas.flatMap((v) => pagsDe(v).map((x) => ({ ...x, taxa: x.taxa ?? (v.pagamentos ? 0 : v.taxa), dia: x.recebidoEm || (v.pagamentos ? v.data : v.recebidoEm || v.data) }))).filter((x) => x.dia.startsWith(mes));
    const pote = (n, p, c) => `<div class="card ${c}" style="padding:12px 4px"><b>${n}</b><small>${p * 100}%</small><b>${R(Math.max(0, lucro) * p)}</b></div>`;
    return `<h2>Quem vai me pagar</h2>
    ${fiados().map((v) => `<div class="card"><div class="linha"><b>${esc(v.quem)}</b><b>${R(devendo(v))}</b></div>
      <div class="alerta">${situacaoFiado(v) === 'atrasado' ? 'Passou do dia (' + br(v.quando) + ')' : situacaoFiado(v) === 'hoje' ? 'É hoje!' : 'Combinado pra ' + br(v.quando)}</div>
      <div class="msg">${esc(msgFiado(v))}</div><a class="zap" target="_blank" rel="noopener" href="${esc(zap(msgFiado(v)))}">Mandar no WhatsApp</a>
      ${campo('r_' + v.id, 'Quanto recebi? (em branco = tudo)', 'text', `inputmode="decimal" placeholder="${R(devendo(v))}"`)}
      <div class="opcoes">${FORMAS.slice(0, 4).map((g) => botao('receber', g, '', g + '|' + v.id)).join('')}</div></div>`).join('') || '<p>Ninguém está devendo. 🎉</p>'}
    <div class="card destaque"><b>Meu lucro de verdade</b><b style="font-size:38px">${R(lucro)}</b><span class="pequeno">Camisas ${R(soma(dados.vendas, (v) => lucroTipo(v, 'camisa')))} · Chaveiros ${R(soma(dados.vendas, (v) => lucroTipo(v, 'chaveiro')))}<br>Neste mês: ${R(soma(doMes, lucroDe))}</span></div>
    <div class="potes">${pote('Guardar', 0.5, 'azul')}${pote('Reinvestir', 0.3, '')}${pote('Gastar', 0.2, 'amarelo')}</div>
    <div class="card"><b>Entrou neste mês</b>${['Dinheiro', 'Pix', 'Débito', 'Crédito'].map((g) => `<div class="linha"><span>${g}</span><b>${R(soma(entradas.filter((x) => x.como === g), (x) => x.valor - (x.taxa ?? 0)))}</b></div>`).join('')}<div class="linha"><span>Fiado a receber (total)</span><b>${R(soma(fiados(), devendo))}</b></div></div>
    ${acerto()}`;
  },

  pais() {
    const figs = dados.figurinhas;
    return `<h2>Área dos pais</h2>
    <div class="card">${campo('recado', 'Recadinho', 'text', `maxlength="200" placeholder="${esc(cfg.recado)}"`)}${botao('salvarRecado', 'Enviar recadinho', 'roxo')}${cfg.recado ? botao('limparRecado', 'Tirar recadinho', 'mini') : ''}</div>
    <div class="card"><b>Figurinhas surpresa (${figs.length})</b>${campo('legenda', 'Nome ou frase (opcional)', 'text', 'maxlength="60"')}<label>Escolher imagens<input type="file" accept="image/*" multiple data-up="figurinhas"></label>
      ${figs.map((x) => `<div class="linha"><img class="mini-foto" src="${esc(x.foto)}" alt=""><span class="cresce">${esc(x.legenda)}</span>${botao('apagarFigurinha', 'Tirar', 'mini', x.id)}</div>`).join('')}</div>
    <div class="card"><b>Vendas</b>${vendasOrd().slice(0, 40).map((v) => `<div class="linha"><span class="cresce pequeno">${br(v.data)} · ${esc(listaItens(v))} · ${esc(pagsDe(v).map((x) => pagsDe(v).length > 1 ? `${x.como} ${R(x.valor)}` : x.como).join(' + '))}${v.quem ? ' (' + esc(v.quem) + ')' : ''}</span><b>${R(v.total)}</b>${botao('apagarVenda', '✕', 'mini', v.id)}</div>`).join('') || '<span>Nenhuma venda ainda.</span>'}</div>
    <div class="card"><b>Ajustes</b>
      ${[['crianca', 'Nome dela'], ['irmao', 'Nome do irmão'], ['tio', 'Nome do tio dos chaveiros'], ['meta', 'Meta do dia (R$)'], ['taxaDebito', 'Taxa do débito (%)'], ['taxaCredito', 'Taxa do crédito (%)']].map(([k, r]) => `<label>${r}<input data-f="cfg_${k}" value="${esc(f['cfg_' + k] ?? cfg[k])}"></label>`).join('')}
      ${botao('salvarAjustes', 'Salvar ajustes', 'roxo')}</div>`;
  }
};

function acerto() {
  const meses = {};
  dados.vendas.forEach((v) => itensDe(v).filter((i) => i.tipo === 'chaveiro').forEach((i) => { const m = v.data.slice(0, 7); meses[m] ??= { n: 0, total: 0 }; meses[m].n += i.qtd; meses[m].total = cent(meses[m].total + i.custo * i.qtd); }));
  const linhas = Object.keys(meses).sort().map((m) => {
    const pago = dados.acertos.find((a) => a.id === m)?.valor || 0, falta = cent(meses[m].total - pago);
    if (falta <= 0 && m !== dia().slice(0, 7)) return '';
    const nomeMes = m.split('-').reverse().join('/');
    const msg = `Oi${cfg.tio ? ', tio ' + cfg.tio : ''}!\nChaveiros vendidos em ${nomeMes}: ${meses[m].n}\nFalta te pagar: ${R(Math.max(0, falta))}`;
    return `<div class="linha"><span>${nomeMes}: falta</span><b>${R(Math.max(0, falta))}</b></div>
      ${falta > 0 ? `<a class="zap" target="_blank" rel="noopener" href="${esc(zap(msg))}">Mandar resumo</a>${pai ? botao('pagarAcerto', 'Marcar como pago', 'mini', m) : ''}` : '<span class="pequeno">Tudo certo ✔</span>'}`;
  }).join('');
  return `<div class="card amarelo"><b>Acerto com o ${esc(nomeTio())}</b>${linhas || '<span>Nada a pagar.</span>'}</div>`;
}
function itensSacola() {
  return produtosOrd().filter((p) => sacola[p.id]).map((p) => ({ produtoId: p.id, nome: p.nome, tipo: p.tipo, custo: p.custo, preco: p.preco, qtd: sacola[p.id] }));
}
function conta() {
  const itens = itensSacola(), bruto = soma(itens, (i) => i.preco * i.qtd);
  const d = f.outro?.trim() ? num(f.outro) : desc;
  const desconto = d > 0 ? cent(Math.min(d, bruto)) : 0;
  return { itens, bruto, desconto, total: cent(bruto - desconto) };
}
// divide o total entre as formas escolhidas; um campo em branco recebe o resto
function divisao() {
  const { total } = conta(), escolhidas = FORMAS.filter((g) => formas.includes(g));
  if (escolhidas.length === 1) return { pags: [{ como: escolhidas[0], valor: total }], falta: 0, ok: true };
  const brancos = escolhidas.filter((g) => !f['v_' + g]?.trim());
  const digitado = soma(escolhidas.filter((g) => !brancos.includes(g)), (g) => num(f['v_' + g]) || 0);
  const resto = cent(total - digitado);
  const pags = escolhidas.map((g) => ({ como: g, valor: brancos.includes(g) ? (brancos.length === 1 ? resto : 0) : cent(num(f['v_' + g])) }));
  const falta = cent(total - soma(pags, (x) => x.valor || 0));
  return { pags, falta, ok: falta === 0 && pags.every((x) => x.valor > 0) };
}
function dica(g) {
  const x = divisao().pags.find((p) => p.como === g);
  return !f['v_' + g]?.trim() && x?.valor > 0 ? R(x.valor) : '';
}
const temCartao = () => formas.includes('Débito') || formas.includes('Crédito');
const partesCartao = () => divisao().pags.filter((x) => x.como === 'Débito' || x.como === 'Crédito');
function telaCobranca() {
  return `<h2>Cobrança no cartão</h2>
  <div class="card azul"><b>${esc(listaItens({ itens: conta().itens }))}</b><span>Total da venda: ${R(conta().total)}</span></div>
  ${partesCartao().map((x) => `<div class="card"><div class="linha"><b>${x.como}</b><b style="font-size:24px">${R(x.valor)}</b></div>${botao('abrirTap', 'Abrir InfinitePay', 'roxo', x.como)}</div>`).join('')}
  <h2>Passou no cartão?</h2>
  ${botao('passou', 'Passou! Registrar venda', 'grande')}
  ${botao('naoPassou', 'Não passou / voltar', '')}
  <div class="alerta centro" style="padding:0">${esc(aviso)}</div>`;
}
// link oficial do InfiniteTap: o valor vai em centavos
function abrirInfinitePay(como, valor) {
  const q = new URLSearchParams({ amount: Math.round(valor * 100), payment_method: como === 'Débito' ? 'debit' : 'credit', order_id: pendente.id, result_url: location.origin + location.pathname, app_client_referrer: 'amar' });
  if (como === 'Crédito') q.set('installments', 1);
  if (/iPhone|iPad/.test(navigator.userAgent)) q.set('af_force_deeplink', 'true');
  location.href = 'infinitepaydash://infinitetap-app?' + q;
}
// confere sacola, valores e fiado antes de cobrar ou registrar
function conferir() {
  const c = conta(), d = divisao();
  if (!c.itens.length) return 'Coloque algum item na sacola.';
  if (misto && formas.length < 2) return 'Escolha pelo menos duas formas.';
  if (!d.ok) return 'Os valores precisam somar ' + R(c.total) + '.';
  if (formas.includes('Fiado') && (!f.quem?.trim() || !f.quando)) return 'Escreva o nome e escolha o dia do pagamento.';
  return '';
}
function resumo() {
  const c = conta();
  if (!c.itens.length) return 'Toque no + pra colocar na sacola.';
  const d = divisao(), n = c.itens.reduce((t, i) => t + i.qtd, 0);
  const falta = !misto || d.ok ? '' : d.falta > 0 ? `<br>Falta dividir ${R(d.falta)}` : d.falta < 0 ? `<br>Passou ${R(-d.falta)}` : '<br>Coloque o valor de cada forma';
  return `${n} ${n === 1 ? 'item' : 'itens'} · ${c.desconto ? `desconto ${R(c.desconto)} · ` : ''}Total ${R(c.total)}<span class="alerta">${falta}</span>`;
}
function precoSugerido() {
  const c = num(f.custo), passo = (f.tipo || 'camisa') === 'camisa' ? 5 : 1;
  return c > 0 ? Math.ceil(c * 2 / passo) * passo : 0;
}
function sugestao() {
  const s = precoSugerido();
  return s ? `<div class="card" style="background:#efe4fb"><b>Sugestão: vender por ${R(s)}</b><span class="pequeno">Você ganha ${R(s - num(f.custo))} em cada um.</span>${botao('usarSugestao', 'Usar esse preço', 'roxo')}</div>` : '';
}

function render() {
  const app = $('#app');
  if (!user) {
    app.innerHTML = `<main><div class="centro"><img src="icon-192.png" alt="a.MAR" style="width:150px;border-radius:50%"></div>${campo('email', 'E-mail', 'email', 'autocomplete="username"')}${campo('senha', 'Senha', 'password', 'autocomplete="current-password"')}<div class="alerta">${esc(aviso)}</div>${botao('entrar', 'Entrar', 'grande')}</main>`;
    return;
  }
  if (!pai && user.uid !== FILHA) { app.innerHTML = `<main><p>Esta conta não tem acesso.</p>${botao('sair', 'Sair')}</main>`; return; }
  const ativo = document.activeElement, id = ativo?.dataset?.f, pos = ativo?.selectionStart;
  const abas = [['inicio', 'Início'], ['vender', 'Vender'], ['produtos', 'Produtos'], ['cofrinho', 'Cofrinho'], ...(pai ? [['pais', 'Pais']] : [])];
  const ola = pai ? 'Olá, ' + PAIS[user.uid] + '!' : 'Olá' + (cfg.crianca ? ', ' + esc(cfg.crianca) : '') + '!';
  app.innerHTML = `<header><img src="icon-192.png" alt="a.MAR"><div><h1>${ola}</h1><small>${esperando ? `☁️ ${esperando} ${esperando === 1 ? 'venda esperando' : 'vendas esperando'} internet` : navigator.onLine ? 'Sua lojinha na praia' : 'Sem sinal: guardando no celular'}</small></div>
    <button class="mini" data-a="som" aria-label="${som ? 'Desligar som' : 'Ligar som'}">${som ? '🔊' : '🔇'}</button><button class="mini" data-a="sair">Sair</button></header>
    <main>${aviso && aba !== 'vender' && editando === null ? `<div class="alerta">${esc(aviso)}</div>` : ''}${telas[aba]()}</main>
    <nav aria-label="Telas">${abas.map(([k, n]) => botao('ir', n, aba === k ? 'on' : '', k)).join('')}</nav>`;
  if (id) { const el = app.querySelector(`[data-f="${id}"]`); if (el && el.type !== 'date') { el.focus(); if (pos != null) try { el.setSelectionRange(pos, pos); } catch { /* campo sem cursor */ } } }
}

// ---------- som e festa ----------
let audio;
function tocar(tipo) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !som) return;
  audio ??= new AC(); audio.resume();
  const c = audio, t = c.currentTime;
  const ganho = (ini, pico, dur) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, ini); g.gain.exponentialRampToValueAtTime(pico, ini + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ini + dur); g.connect(c.destination); return g; };
  const nota = (forma, de, ate, ini, dur, pico) => { const o = c.createOscillator(); o.type = forma; o.frequency.setValueAtTime(de, ini); o.frequency.exponentialRampToValueAtTime(ate, ini + dur); o.connect(ganho(ini, pico, dur)); o.start(ini); o.stop(ini + dur); };
  const chiado = (ini, dur, freq, pico) => { const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = c.createBufferSource(), fi = c.createBiquadFilter(); n.buffer = b; fi.type = 'bandpass'; fi.frequency.value = freq; n.connect(fi); fi.connect(ganho(ini, pico, dur)); n.start(ini); };
  if (tipo === 0) { chiado(t, 0.08, 3000, 0.5); nota('triangle', 1318, 1318, t + 0.1, 0.5, 0.3); nota('triangle', 2093, 2093, t + 0.18, 0.7, 0.3); }
  else if (tipo === 1) { for (let i = 0; i < 90; i++) chiado(t + Math.random() * 1.4, 0.04, 900 + Math.random() * 1600, 0.35); }
  else { nota('sawtooth', 330, 520, t, 0.18, 0.15); nota('sawtooth', 440, 990, t + 0.2, 0.6, 0.18); }
}
function festejar(texto) {
  const n = dados.vendas.length;
  const figs = [...dados.figurinhas].sort((a, b) => a.criado - b.criado);
  const emojis = ['🎉', '🤩', '🥳', '👏', '🐢', '⭐', '🚀', '🌊'];
  // intercala figurinhas dos pais com emojis
  const lista = [];
  for (let i = 0; i < Math.max(figs.length, emojis.length); i++) { if (figs.length) lista.push(figs[i % figs.length]); lista.push(emojis[i % emojis.length]); }
  const x = lista[Math.max(0, n - 1) % lista.length];
  $('#festa').innerHTML = `<div class="coracao">💖</div>${typeof x === 'string' ? `<div class="emoji">${x}</div>` : `<img src="${esc(x.foto)}" alt="Figurinha surpresa"><b style="font-size:20px">${esc(x.legenda)}</b>`}
    <b style="font-size:32px">Arrasou${cfg.crianca ? ', ' + esc(cfg.crianca) : ''}!</b><b>${esc(texto)}</b>${botao('fechar', 'Continuar')}`;
}

// ---------- imagens ----------
async function reduzir(arquivo, lado) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  } finally { URL.revokeObjectURL(url); }
}

// ---------- ações ----------
const limparValores = () => { for (const g of FORMAS) delete f['v_' + g]; };
const limparProduto = () => { for (const k of ['tipo', 'tam', 'nome', 'custo', 'preco', 'qtd', 'foto']) delete f[k]; };
const acoes = {
  async entrar() {
    try { aviso = ''; await signInWithEmailAndPassword(auth, (f.email || '').trim(), f.senha || ''); f = {}; }
    catch { aviso = 'E-mail ou senha não conferem (ou sem internet).'; render(); }
  },
  sair() {
    if (!navigator.onLine) { alert('Sem internet não dá pra sair, senão você não consegue entrar de novo.'); return; }
    if (confirm('Sair da conta?')) { aviso = ''; signOut(auth); }
  },
  ir(id) { aba = id; aviso = ''; editando = null; limparProduto(); window.scrollTo(0, 0); },
  som() { som = !som; localStorage.setItem('som', som ? 'sim' : 'nao'); },
  cat(id) { cat = id; },
  poe(id) { const p = dados.produtos.find((x) => x.id === id); if (p && (sacola[id] || 0) < p.qtd) sacola[id] = (sacola[id] || 0) + 1; aviso = ''; },
  tira(id) { if (--sacola[id] < 1) delete sacola[id]; },
  esvaziar() { sacola = {}; },
  desc(id) { desc = Number(id); f.outro = ''; },
  misto() { misto = !misto; if (!misto) formas = formas.slice(0, 1); limparValores(); aviso = ''; },
  pag(id) {
    aviso = '';
    if (!misto) formas = [id];
    else if (!formas.includes(id)) formas = [...formas, id];
    else if (formas.length > 1) { formas = formas.filter((g) => g !== id); delete f['v_' + id]; }
  },
  cobrar() {
    aviso = conferir();
    if (aviso) return;
    if (!navigator.onLine) { aviso = 'Sem internet o cartão não passa. Receba em Dinheiro ou Fiado.'; return; }
    const partes = partesCartao();
    if (partes.some((x) => x.valor < 1)) { aviso = 'No cartão o mínimo é R$ 1,00.'; return; }
    pendente = { id: String(Date.now()), uid: user.uid, sacola: { ...sacola }, desc, formas: [...formas], misto, f: Object.fromEntries(Object.entries(f).filter(([k]) => ['outro', 'quem', 'quando'].includes(k) || k.startsWith('v_'))) };
    guardar(); window.scrollTo(0, 0);
    if (partes.length === 1) abrirInfinitePay(partes[0].como, partes[0].valor);
  },
  abrirTap(como) { abrirInfinitePay(como, partesCartao().find((x) => x.como === como).valor); },
  passou() {
    // se outra janela já registrou esta cobrança, não lança de novo
    const g = guardada();
    if (g === null || g.id !== pendente.id) { pendente = null; sacola = {}; aviso = ''; aba = 'inicio'; alert('Essa venda já foi registrada.'); return; }
    acoes.vender();
  },
  naoPassou() { pendente = null; guardar(); aviso = ''; },
  vender() {
    aviso = conferir();
    if (aviso) return;
    const c = conta(), d = divisao(), fiado = formas.includes('Fiado');
    if (pendente) { pendente = null; guardar(); }
    const pagamentos = d.pags.map((x) => ({ ...x, taxa: taxaDe(x.como, x.valor) }));
    const venda = { itens: c.itens, nome: listaItens({ itens: c.itens }), custo: soma(c.itens, (i) => i.custo * i.qtd), total: c.total, desconto: c.desconto, taxa: soma(pagamentos, (x) => x.taxa), pagamentos,
      pag: fiado ? 'Fiado' : pagamentos.length > 1 ? 'Misto' : pagamentos[0].como, quem: fiado ? f.quem.trim() : '', quando: fiado ? f.quando : '', data: dia(), criado: Date.now(), por: user.uid };
    const lote = writeBatch(db);
    lote.set(doc(collection(db, 'vendas')), venda);
    c.itens.forEach((i) => lote.update(doc(db, 'produtos', i.produtoId), { qtd: increment(-i.qtd) }));
    tocar(dados.vendas.length % 3);
    gravar(lote.commit());
    const n = c.itens.reduce((t, i) => t + i.qtd, 0);
    sacola = {}; desc = 0; formas = ['Pix']; misto = false; aviso = ''; limparValores(); delete f.outro; delete f.quem; delete f.quando;
    festejar(`${n === 1 ? c.itens[0].nome : n + ' itens'} por ${R(c.total)}`);
  },
  fechar() { $('#festa').innerHTML = ''; aba = 'inicio'; window.scrollTo(0, 0); },
  novo() { editando = editando === null ? '' : null; aviso = ''; limparProduto(); },
  editar(id) {
    const p = dados.produtos.find((x) => x.id === id);
    editando = id; aviso = '';
    f = { ...f, tipo: p.tipo, tam: p.tam || 'M', nome: p.base, custo: String(p.custo).replace('.', ','), preco: String(p.preco).replace('.', ','), qtd: String(p.qtd), foto: p.foto || '' };
    window.scrollTo(0, 0);
  },
  tipo(id) { f.tipo = id; },
  tam(id) { f.tam = id; },
  usarSugestao() { f.preco = String(precoSugerido()); },
  salvarProduto() {
    const tipo = f.tipo || 'camisa', tam = tipo === 'camisa' ? f.tam || 'M' : '', base = (f.nome || '').trim();
    const custo = num(f.custo), preco = num(f.preco), qtd = num(f.qtd);
    if (!base || !f.custo?.trim() || !(custo >= 0) || !(preco > 0) || !f.qtd?.trim() || !Number.isInteger(qtd) || qtd < 0) { aviso = 'Preencha tudo com números certinhos.'; return; }
    const ref = editando ? doc(db, 'produtos', editando) : doc(collection(db, 'produtos'));
    gravar(setDoc(ref, { tipo, tam, base, nome: tam ? `${base} ${tam}` : base, custo, preco, qtd, foto: f.foto || '' }));
    editando = null; aviso = ''; limparProduto();
  },
  mais(id) { gravar(updateDoc(doc(db, 'produtos', id), { qtd: increment(1) })); },
  menos(id) { if (dados.produtos.find((p) => p.id === id)?.qtd > 0) gravar(updateDoc(doc(db, 'produtos', id), { qtd: increment(-1) })); },
  apagarProduto(id) { if (confirm('Apagar este produto?')) gravar(deleteDoc(doc(db, 'produtos', id))); },
  salvarEncomenda() {
    if (!f.eCliente?.trim() || !f.eItem?.trim()) { alert('Escreva quem pediu e o que pediu.'); return; }
    gravar(setDoc(doc(collection(db, 'encomendas')), { cliente: f.eCliente.trim(), item: f.eItem.trim(), data: f.eData || '', sinal: num(f.eSinal) || 0, feito: false }));
    for (const k of ['eCliente', 'eItem', 'eData', 'eSinal']) delete f[k];
  },
  entregue(id) { if (confirm('Marcar como entregue? Lembre de lançar a venda em Vender.')) gravar(updateDoc(doc(db, 'encomendas', id), { feito: true })); },
  apagarEncomenda(id) { if (confirm('Apagar encomenda?')) gravar(deleteDoc(doc(db, 'encomendas', id))); },
  receber(chave) { const [como, id] = chave.split('|'); receber(id, como); },
  pagarAcerto(m) {
    if (!pai || !confirm('Marcar este mês como pago?')) return;
    const total = soma(dados.vendas.filter((v) => v.tipo === 'chaveiro' && v.data.startsWith(m)), (v) => v.custo);
    gravar(setDoc(doc(db, 'acertos', m), { valor: total, em: dia() }));
  },
  salvarRecado() { if (f.recado?.trim()) { gravar(setDoc(doc(db, 'config', 'geral'), { recado: f.recado.trim() }, { merge: true })); delete f.recado; } },
  limparRecado() { gravar(setDoc(doc(db, 'config', 'geral'), { recado: '' }, { merge: true })); },
  salvarAjustes() {
    const n = {};
    for (const k of ['crianca', 'irmao', 'tio']) n[k] = String(f['cfg_' + k] ?? cfg[k]).trim();
    for (const k of ['meta', 'taxaDebito', 'taxaCredito']) { const v = num(f['cfg_' + k] ?? cfg[k]); n[k] = v >= 0 ? v : cfg[k]; }
    gravar(setDoc(doc(db, 'config', 'geral'), n, { merge: true }));
    Object.keys(f).filter((k) => k.startsWith('cfg_')).forEach((k) => delete f[k]);
    alert('Ajustes salvos!');
  },
  apagarFigurinha(id) { if (confirm('Tirar esta figurinha?')) gravar(deleteDoc(doc(db, 'figurinhas', id))); },
  apagarVenda(id) {
    const v = dados.vendas.find((x) => x.id === id);
    if (!v || !confirm(`Apagar a venda de ${v.nome}? O produto volta pro estoque.`)) return;
    const lote = writeBatch(db);
    lote.delete(doc(db, 'vendas', id));
    itensDe(v).filter((i) => dados.produtos.some((p) => p.id === i.produtoId)).forEach((i) => lote.update(doc(db, 'produtos', i.produtoId), { qtd: increment(i.qtd) }));
    gravar(lote.commit());
  }
};
function receber(id, como) {
  const v = dados.vendas.find((x) => x.id === id);
  if (!v) return;
  const falta = devendo(v), digitado = f['r_' + id]?.trim();
  const valor = digitado ? cent(num(digitado)) : falta;
  if (!(valor > 0) || valor > falta) { alert('Escreva um valor até ' + R(falta) + '.'); return; }
  if (!confirm(`Recebeu ${R(valor)} em ${como}?`)) return;
  const antes = v.pagamentos || [{ como: 'Fiado', valor: v.total, taxa: 0 }];
  const pagamentos = antes.filter((x) => x.como !== 'Fiado').concat({ como, valor, taxa: taxaDe(como, valor), recebidoEm: dia() });
  const resta = cent(falta - valor);
  if (resta > 0) pagamentos.push({ como: 'Fiado', valor: resta, taxa: 0 });
  gravar(updateDoc(doc(db, 'vendas', id), { pagamentos, taxa: soma(pagamentos, (x) => x.taxa || 0), pag: resta > 0 ? 'Fiado' : pagamentos.length > 1 ? 'Misto' : como, recebidoEm: dia() }));
  delete f['r_' + id];
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  await acoes[b.dataset.a](b.dataset.id);
  if (b.dataset.a !== 'entrar') render();
});
document.addEventListener('input', (e) => {
  const k = e.target.dataset.f;
  if (!k) return;
  f[k] = e.target.value;
  if (k === 'custo') $('#sugestao').innerHTML = sugestao();
  if (k === 'outro' || k.startsWith('v_')) {
    $('#resumo').innerHTML = resumo();
    for (const g of FORMAS) { const el = $(`[data-f="v_${g}"]`); if (el) el.placeholder = dica(g); }
  }
});
document.addEventListener('change', async (e) => {
  const tipo = e.target.dataset.up;
  if (!tipo) return;
  const arquivos = [...e.target.files];
  try {
    for (const [i, a] of arquivos.entries()) {
      if (tipo === 'fotoProduto') f.foto = await reduzir(a, 320);
      else if (pai) gravar(setDoc(doc(collection(db, 'figurinhas')), { foto: await reduzir(a, 420), legenda: (f.legenda || '').trim() || 'Surpresa!', criado: Date.now() + i }));
    }
    if (tipo === 'figurinhas') delete f.legenda;
  } catch { alert('Não consegui abrir essa imagem. Tente outra (foto ou print).'); }
  render();
});
window.addEventListener('online', render);
window.addEventListener('offline', render);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.(); // pede pro celular não apagar o que está guardado

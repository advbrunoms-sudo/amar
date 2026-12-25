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
let cat = 'camisa', sel = null, desc = 0, pag = 'Pix', editando = null, aviso = '';
let som = localStorage.getItem('som') !== 'nao';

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
const lucroDe = (v) => v.total - v.taxa - v.custo;
const nomeTio = () => cfg.tio ? 'tio ' + cfg.tio : 'fornecedor';
const falha = (e) => { console.error(e); alert('Não consegui salvar. Confira a internet e as regras do Firebase.'); };
const gravar = (p) => { p.catch(falha); }; // sem await: funciona sem sinal

// ---------- login ----------
onAuthStateChanged(auth, (u) => {
  unsubs.forEach((x) => x()); unsubs = [];
  dados = { produtos: [], vendas: [], figurinhas: [], encomendas: [], acertos: [] }; cfg = { ...PADRAO }; f = {}; aba = 'inicio';
  $('#festa').innerHTML = '';
  user = u;
  pai = !!u && Object.hasOwn(PAIS, u.uid);
  if (u && (pai || u.uid === FILHA)) ouvir();
  render();
});
function ouvir() {
  const erro = (e) => { console.error(e); aviso = 'Sem permissão para ler os dados. Confira as regras no Firebase.'; render(); };
  for (const nome of Object.keys(dados)) {
    unsubs.push(onSnapshot(collection(db, nome), (s) => { dados[nome] = s.docs.map((d) => ({ ...d.data(), id: d.id })); render(); }, erro));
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
  const s = situacaoFiado(v);
  const oi = `Oi, ${v.quem}! Aqui é a ${cfg.crianca || 'dona da lojinha'}, da A.MAR 🐢 `;
  if (s === 'atrasado') return oi + `Passando com carinho pra lembrar que o pagamento de ${R(v.total)} era no dia ${br(v.quando)}. Você consegue me pagar hoje, por favor? 🥰 Muito obrigada! 💖`;
  if (s === 'hoje') return oi + `Hoje é o dia que a gente combinou, de ${R(v.total)}. Pode me mandar, por favor? Obrigada! 💖`;
  return oi + `Só pra lembrar: a gente combinou ${R(v.total)} no dia ${br(v.quando)}. Obrigada por comprar comigo! ⭐`;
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
    ${lembretes.map((v) => `<button class="lembrete" data-a="ir" data-id="cofrinho"><span>${rot[situacaoFiado(v)]} ${esc(v.quem)} (${R(v.total)})</span><span class="alerta">Ver</span></button>`).join('')}`;
  },

  vender() {
    const vit = produtosOrd().filter((p) => p.tipo === cat && p.qtd > 0);
    if (!vit.some((p) => p.id === sel)) sel = vit[0]?.id ?? null;
    return `<h2>1. O que vendeu?</h2>
    <div class="opcoes">${botao('cat', 'Camisas', cat === 'camisa' ? 'on' : '', 'camisa')}${botao('cat', 'Chaveiros', cat === 'chaveiro' ? 'on' : '', 'chaveiro')}</div>
    ${vit.map((p) => `<button class="item ${p.id === sel ? 'on' : ''}" data-a="sel" data-id="${p.id}">${foto(p)}<span class="cresce">${esc(p.nome)}<br><small>tem ${p.qtd}</small></span><b>${R(p.preco)}</b></button>`).join('') || '<p>Nada no estoque aqui. Veja a aba Produtos.</p>'}
    <h2>2. Teve desconto?</h2>
    <div class="opcoes">${[0, 2, 5, 10].map((d) => botao('desc', d ? '-R$ ' + d : 'Não', !f.outro && desc === d ? 'on' : '', d)).join('')}</div>
    ${campo('outro', 'Outro desconto (R$)', 'text', 'inputmode="decimal"')}
    <h2>3. Como pagou?</h2>
    <div class="opcoes">${['Dinheiro', 'Pix', 'Débito', 'Crédito', 'Fiado'].map((g) => botao('pag', g, pag === g ? 'on' : '', g)).join('')}</div>
    ${pag === 'Fiado' ? campo('quem', 'Quem vai pagar depois? (só conhecidos)') + campo('quando', 'Vai pagar em que dia?', 'date') : ''}
    <div class="alerta centro" style="padding:0">${esc(aviso)}</div>
    <b class="centro" style="padding:0" id="resumo">${resumo()}</b>
    ${botao('vender', 'Vendi!', 'grande')}`;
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
      ${tipo === 'camisa' ? `<div class="opcoes">${['P', 'M', 'G'].map((t) => botao('tam', t, (f.tam || 'M') === t ? 'on' : '', t)).join('')}</div>` : ''}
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
    const pote = (n, p, c) => `<div class="card ${c}" style="padding:12px 4px"><b>${n}</b><small>${p * 100}%</small><b>${R(Math.max(0, lucro) * p)}</b></div>`;
    return `<h2>Quem vai me pagar</h2>
    ${fiados().map((v) => `<div class="card"><div class="linha"><b>${esc(v.quem)}</b><b>${R(v.total)}</b></div>
      <div class="alerta">${situacaoFiado(v) === 'atrasado' ? 'Passou do dia (' + br(v.quando) + ')' : situacaoFiado(v) === 'hoje' ? 'É hoje!' : 'Combinado pra ' + br(v.quando)}</div>
      <div class="msg">${esc(msgFiado(v))}</div><a class="zap" target="_blank" rel="noopener" href="${esc(zap(msgFiado(v)))}">Mandar no WhatsApp</a>
      <div class="opcoes">${botao('receberD', 'Recebi em dinheiro', '', v.id)}${botao('receberP', 'Recebi no Pix', '', v.id)}</div></div>`).join('') || '<p>Ninguém está devendo. 🎉</p>'}
    <div class="card destaque"><b>Meu lucro de verdade</b><b style="font-size:38px">${R(lucro)}</b><span class="pequeno">Camisas ${R(soma(dados.vendas.filter((v) => v.tipo === 'camisa'), lucroDe))} · Chaveiros ${R(soma(dados.vendas.filter((v) => v.tipo === 'chaveiro'), lucroDe))}<br>Neste mês: ${R(soma(doMes, lucroDe))}</span></div>
    <div class="potes">${pote('Guardar', 0.5, 'azul')}${pote('Reinvestir', 0.3, '')}${pote('Gastar', 0.2, 'amarelo')}</div>
    <div class="card"><b>Entrou neste mês</b>${['Dinheiro', 'Pix', 'Débito', 'Crédito'].map((g) => `<div class="linha"><span>${g}</span><b>${R(soma(doMes.filter((v) => v.pag === g), (v) => v.total - v.taxa))}</b></div>`).join('')}<div class="linha"><span>Fiado a receber (total)</span><b>${R(soma(fiados(), (v) => v.total))}</b></div></div>
    ${acerto()}`;
  },

  pais() {
    const figs = dados.figurinhas;
    return `<h2>Área dos pais</h2>
    <div class="card">${campo('recado', 'Recadinho', 'text', `maxlength="200" placeholder="${esc(cfg.recado)}"`)}${botao('salvarRecado', 'Enviar recadinho', 'roxo')}${cfg.recado ? botao('limparRecado', 'Tirar recadinho', 'mini') : ''}</div>
    <div class="card"><b>Figurinhas surpresa (${figs.length})</b>${campo('legenda', 'Nome ou frase (opcional)', 'text', 'maxlength="60"')}<label>Escolher imagens<input type="file" accept="image/*" multiple data-up="figurinhas"></label>
      ${figs.map((x) => `<div class="linha"><img class="mini-foto" src="${esc(x.foto)}" alt=""><span class="cresce">${esc(x.legenda)}</span>${botao('apagarFigurinha', 'Tirar', 'mini', x.id)}</div>`).join('')}</div>
    <div class="card"><b>Vendas</b>${vendasOrd().slice(0, 40).map((v) => `<div class="linha"><span class="cresce pequeno">${br(v.data)} · ${esc(v.nome)} · ${v.pag}${v.quem ? ' (' + esc(v.quem) + ')' : ''}</span><b>${R(v.total)}</b>${botao('apagarVenda', '✕', 'mini', v.id)}</div>`).join('') || '<span>Nenhuma venda ainda.</span>'}</div>
    <div class="card"><b>Ajustes</b>
      ${[['crianca', 'Nome dela'], ['irmao', 'Nome do irmão'], ['tio', 'Nome do tio dos chaveiros'], ['meta', 'Meta do dia (R$)'], ['taxaDebito', 'Taxa do débito (%)'], ['taxaCredito', 'Taxa do crédito (%)']].map(([k, r]) => `<label>${r}<input data-f="cfg_${k}" value="${esc(f['cfg_' + k] ?? cfg[k])}"></label>`).join('')}
      ${botao('salvarAjustes', 'Salvar ajustes', 'roxo')}</div>`;
  }
};

function acerto() {
  const meses = {};
  dados.vendas.filter((v) => v.tipo === 'chaveiro').forEach((v) => { const m = v.data.slice(0, 7); meses[m] ??= { n: 0, total: 0 }; meses[m].n++; meses[m].total = cent(meses[m].total + v.custo); });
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
function resumo() {
  const p = dados.produtos.find((x) => x.id === sel);
  if (!p) return '';
  return `${esc(p.nome)}: ${R(p.preco - descontoAtual(p))} no ${pag}`;
}
function descontoAtual(p) {
  const d = f.outro?.trim() ? num(f.outro) : desc;
  return d > 0 ? Math.min(d, p.preco) : 0;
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
  const ola = pai ? 'Olá, ' + PAIS[user.uid] + '!' : 'Oi' + (cfg.crianca ? ', ' + esc(cfg.crianca) : '') + '!';
  app.innerHTML = `<header><img src="icon-192.png" alt="a.MAR"><div><h1>${ola}</h1><small>${navigator.onLine ? 'Sua lojinha na praia' : 'Sem sinal: guardando no celular'}</small></div>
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
const limparProduto = () => { for (const k of ['tipo', 'tam', 'nome', 'custo', 'preco', 'qtd', 'foto']) delete f[k]; };
const acoes = {
  async entrar() {
    try { aviso = ''; await signInWithEmailAndPassword(auth, (f.email || '').trim(), f.senha || ''); f = {}; }
    catch { aviso = 'E-mail ou senha não conferem (ou sem internet).'; render(); }
  },
  sair() { if (confirm('Sair da conta?')) { aviso = ''; signOut(auth); } },
  ir(id) { aba = id; aviso = ''; editando = null; limparProduto(); window.scrollTo(0, 0); },
  som() { som = !som; localStorage.setItem('som', som ? 'sim' : 'nao'); },
  cat(id) { cat = id; },
  sel(id) { sel = id; },
  desc(id) { desc = Number(id); f.outro = ''; },
  pag(id) { pag = id; aviso = ''; },
  vender() {
    const p = dados.produtos.find((x) => x.id === sel);
    if (!p || p.qtd < 1) return;
    if (pag === 'Fiado' && (!f.quem?.trim() || !f.quando)) { aviso = 'Escreva o nome e escolha o dia do pagamento.'; return; }
    const total = cent(p.preco - descontoAtual(p));
    const taxa = cent(total * (pag === 'Débito' ? cfg.taxaDebito : pag === 'Crédito' ? cfg.taxaCredito : 0) / 100);
    const venda = { produtoId: p.id, nome: p.nome, tipo: p.tipo, custo: p.custo, total, taxa, desconto: cent(p.preco - total), pag, quem: pag === 'Fiado' ? f.quem.trim() : '', quando: pag === 'Fiado' ? f.quando : '', data: dia(), criado: Date.now(), por: user.uid };
    const lote = writeBatch(db);
    const ref = doc(collection(db, 'vendas'));
    lote.set(ref, venda);
    lote.update(doc(db, 'produtos', p.id), { qtd: increment(-1) });
    tocar(dados.vendas.length % 3);
    gravar(lote.commit());
    desc = 0; aviso = ''; delete f.outro; delete f.quem; delete f.quando;
    festejar(`${p.nome} por ${R(total)}`);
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
  receberD(id) { receber(id, 'Dinheiro'); },
  receberP(id) { receber(id, 'Pix'); },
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
    if (dados.produtos.some((p) => p.id === v.produtoId)) lote.update(doc(db, 'produtos', v.produtoId), { qtd: increment(1) });
    gravar(lote.commit());
  }
};
function receber(id, como) {
  if (confirm(`Já recebeu em ${como}?`)) gravar(updateDoc(doc(db, 'vendas', id), { pag: como, recebidoEm: dia() }));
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
  if (k === 'outro') $('#resumo').innerHTML = resumo();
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

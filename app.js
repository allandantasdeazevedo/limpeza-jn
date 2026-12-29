const $ = i => document.getElementById(i), app = $('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const guarda = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };
const uid = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
const dBR = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + (d.slice(0, 4) === D.hoje.slice(0, 4) ? '' : '/' + d.slice(0, 4)) : '';
const maisDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const pl = (n, s, p) => n + ' ' + (n === 1 ? s : p), nBR = n => Number(n).toLocaleString('pt-BR');
const SERV = ['Capina', 'Roçagem', 'Raspagem de terra'], BAI = Object.fromEntries(GEO.bairros.map(b => [b.id, b])), RUA = Object.fromEntries(GEO.ruas.map(r => [r.id, r])), ruasDe = b => GEO.ruas.filter(r => r.b === b);
const ORD = [...GEO.bairros].sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
const nomeB = b => BAI[b] ? BAI[b].nome : b;
let D = { hoje: new Date(Date.now() - 108e5).toISOString().slice(0, 10) }, E = {}, tela = 'mapa', sel = null, filtro = null, M = null;

async function chama(a, p = {}) {
  let r;
  try { r = await (await fetch(API, { method: 'POST', body: JSON.stringify({ a, t: guarda.get('lj_t'), ...p }) })).json(); }
  catch { throw Object.assign(new Error('Sem conexão. O que você preencheu continua aqui: tente de novo.'), { rede: true }); }
  if (r.ok) return r.d;
  const e = new Error(r.erro); if (r.sair) { guarda.set('lj_t', null); e.sair = true; } throw e;
}
const posso = (...ps) => ps.includes(D.eu.papel);
function avisa(t) { $('aviso').textContent = t; $('aviso').hidden = !t; clearTimeout(avisa.t); if (t) avisa.t = setTimeout(() => $('aviso').hidden = true, 5000); }

/* ----- situação de cada bairro ----- */
const SIT = { verde: ['Feito', '#2e9e4f'], amarelo: ['Em andamento', '#f0b400'], vermelho: ['Pendente', '#d63a2f'], azul: ['Programado', '#2f6fde'], cinza: ['Sem programação', '#8b9791'] };
function calcula() {
  for (const b of GEO.bairros) {
    const cs = D.ciclos.filter(c => c.bairro === b.id).sort((x, y) => y.n - x.n), ult = cs[0], n = ult ? +ult.n + 1 : 1;
    const rs = D.registros.filter(r => r.bairro === b.id).sort((x, y) => y.data.localeCompare(x.data) || y.criado.localeCompare(x.criado)), ab = rs.filter(r => +r.ciclo === n && r.st !== 'Devolvido');
    const pg = D.programacao.filter(p => p.bairro === b.id && (!ult || p.data > ult.fim)).sort((x, y) => x.data.localeCompare(y.data)), venc = pg.filter(p => p.data < D.hoje), fut = pg.filter(p => p.data >= D.hoje);
    const dias = ult ? entre(ult.fim, D.hoje) : null, pz = D.prazos[b.id], base = ab.length ? ab : ult ? rs.filter(r => r.ciclo === ult.n && r.st !== 'Devolvido') : [];
    const feitas = {}; let inteiro = '';
    for (const r of base) { if (r.inteiro) inteiro = inteiro === 'Conferido' ? inteiro : r.st; for (const i of r.ruas ? r.ruas.split('|') : []) if (feitas[i] !== 'Conferido') feitas[i] = r.st; }
    const todas = ruasDe(b.id); if (inteiro) for (const r of todas) if (feitas[r.id] !== 'Conferido') feitas[r.id] = inteiro;
    let s, tx;
    if (ab.length) { s = 'amarelo'; tx = ab.every(r => r.st === 'Conferido') ? 'Em andamento' : 'Em andamento, falta conferir'; }
    else if (ult && !(pz && dias > pz)) { s = 'verde'; tx = 'Feito em ' + dBR(ult.fim); }
    else if (ult) { s = 'vermelho'; tx = `Passou do prazo: ${pl(dias, 'dia', 'dias')} desde o último`; }
    else if (venc.length) { s = 'vermelho'; tx = 'Previsto e sem registro'; }
    else if (fut.length) { s = 'azul'; tx = 'Programado para ' + dBR(fut[0].data); }
    else { s = 'cinza'; tx = 'Sem registro nem programação'; }
    E[b.id] = { s, tx, n, ult, cs, rs, ab, venc, fut, dias, pz, feitas, todas, nf: todas.filter(r => feitas[r.id]).length, pend: rs.filter(r => r.st === 'Lançado') };
  }
}
const pendentes = () => D.registros.filter(r => r.st === 'Lançado').sort((a, b) => a.data.localeCompare(b.data));

/* ----- mapa ----- */
const SAT = () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Imagem: Esri · Limites: IBGE · Ruas: OpenStreetMap' });
const contorno = b => b.poly.length ? L.latLngBounds(b.poly.flat()) : null;
const SEDE = [[-19.7655, -40.3945], [-19.7465, -40.3705]];
function abreMapa() {
  const c = Object.fromEntries(Object.keys(SIT).map(k => [k, 0])); for (const b of GEO.bairros) c[E[b.id].s]++;
  app.innerHTML = `<div class="tela"><div class="leg" role="group" aria-label="Situação dos bairros">${Object.entries(SIT).map(([k, [n, cor]]) => `<button data-filtro="${k}" aria-pressed="${filtro === k}" style="--c:${cor}"><b>${c[k]}</b>${n}</button>`).join('')}</div><div class="mw"><div id="mapa" class="mapa"></div>${botaoEquipe()}</div><div id="folha" class="folha" hidden></div></div>`;
  const vista = M && M.v; M = { v: vista, areas: {}, ruas: L.layerGroup(), pts: L.layerGroup() }; diaEq = '';
  const m = M.m = L.map('mapa', { zoomControl: false, zoomSnap: .5 }); m.attributionControl.setPrefix('Leaflet'); SAT().addTo(m); if (innerWidth > 899) L.control.zoom({ position: 'topleft' }).addTo(m);
  vista ? m.setView(vista[0], vista[1]) : m.fitBounds(SEDE);
  for (const b of GEO.bairros) if (b.poly.length) {
    const p = M.areas[b.id] = L.polygon(b.poly.map(q => [q]), { weight: 2, dashArray: b.ap ? '6 6' : null }).addTo(m).on('click', () => escolhe(b.id));
    p.bindTooltip(b.nome, { permanent: true, direction: 'center', className: 'nb' });
  }
  M.ruas.addTo(m); M.pts.addTo(m); pintaEquipe(); m.on('moveend', () => { M.v = [m.getCenter(), m.getZoom()]; }); m.on('zoomend', pinta); pinta(); if (sel) folha(false);
}
/* O nome só aparece quando cabe dentro do bairro. */
const cabe = (b, z) => { const q = contorno(b), l = M.m.project(q.getNorthEast(), z).x - M.m.project(q.getSouthWest(), z).x; return l > b.nome.length * 5.2; };
function pinta() {
  const z = M.m.getZoom();
  for (const [i, p] of Object.entries(M.areas)) {
    const e = E[i], cor = SIT[e.s][1], some = filtro && filtro !== e.s;
    p.setStyle({ color: i === sel ? '#fff' : cor, weight: i === sel ? 3.5 : 2, fillColor: cor, opacity: some ? .25 : 1, fillOpacity: some ? .05 : i === sel ? .18 : .5 });
    const t = p.getTooltip().getElement(); if (t) t.style.display = some || (i !== sel && !cabe(BAI[i], z)) ? 'none' : '';
  }
  M.ruas.clearLayers();
  for (const r of GEO.ruas) if (r.b === sel) { const f = E[sel].feitas[r.id]; L.polyline(r.l, { color: f === 'Conferido' ? '#38d96a' : f ? '#ffc928' : '#ff5a4d', weight: 5, opacity: .95 }).addTo(M.ruas).bindTooltip(`${esc(r.n)}: ${f === 'Conferido' ? 'feita' : f ? 'lançada, falta conferir' : 'sem registro'}`); }
}
function escolhe(b) { sel = b; pinta(); folha(true); }
const linhaReg = r => `<div class="reg"><h3>${dBR(r.data)} · ${esc(r.servicos.split('|').join(', '))}</h3><p>${onde(r)}</p>${[r.equipe && pl(+r.equipe, 'pessoa', 'pessoas'), r.m2 && nBR(r.m2) + ' m²', r.horas && nBR(r.horas) + ' h de capina'].filter(Boolean).length ? `<p class="m">${[r.equipe && pl(+r.equipe, 'pessoa', 'pessoas'), r.m2 && nBR(r.m2) + ' m² roçados', r.horas && nBR(r.horas) + ' h de capina'].filter(Boolean).join(' · ')}</p>` : ''}${r.obs ? `<p>${esc(r.obs)}</p>` : ''}
<span class="st" style="--c:${{ Conferido: '#2e9e4f', Lançado: '#f0b400', Devolvido: '#d63a2f' }[r.st]}">${{ Conferido: 'Conferido por ' + esc(r.conferiu), Lançado: 'Falta conferir', Devolvido: 'Devolvido: ' + esc(r.motivo) }[r.st]}</span><p class="m">Lançado por ${esc(r.quem)}</p>${fotosDe(r)}${acoesReg(r)}</div>`;
const onde = r => r.inteiro ? 'Bairro inteiro' + (r.local ? ' · ' + esc(r.local) : '') : [...(r.ruas ? r.ruas.split('|') : []).map(i => RUA[i] ? RUA[i].n : i), r.local].filter(Boolean).map(esc).join(', ');
const fotosDe = r => { const f = (l, n) => (l ? l.split(',') : []).map(i => `<figure><img data-foto="${esc(i)}" alt="${n}: ${esc(nomeB(r.bairro))}, ${dBR(r.data)}"><figcaption>${n}</figcaption></figure>`).join(''), h = f(r.antes, 'Antes') + f(r.depois, 'Depois'); return h ? `<div class="fotos">${h}</div>` : ''; };
const acoesReg = r => { const l = []; if (r.st === 'Lançado' && posso('gestor', 'fiscal')) l.push(`<button class="b p" data-confere="${r.id}">Conferido</button><button class="b" data-devolve="${r.id}">Devolver</button>`); if (r.st !== 'Conferido' && (r.meu || posso('gestor')) && posso('gestor', 'encarregada')) l.push(`<button class="b" data-corrige="${r.id}">Corrigir</button><button class="b r" data-apaga="${r.id}">Apagar</button>`); return l.length ? `<div class="lin">${l.join('')}</div><p class="er" role="alert"></p>` : ''; };
function folha(move) {
  const b = BAI[sel], e = E[sel], cont = e.todas.filter(r => e.feitas[r.id] === 'Conferido').length, f = $('folha'), tot = e.todas.length; f.hidden = false;
  const pg = [...e.venc, ...e.fut].filter(p => p.data >= maisDias(D.hoje, -30));
  f.innerHTML = `<div class="topo"><div><h1>${esc(b.nome)}</h1><span class="st" style="--c:${SIT[e.s][1]}">${e.tx}</span></div><button class="x" data-fecha aria-label="Fechar">×</button></div>
${b.ap ? '<p class="m">O contorno deste bairro é aproximado.</p>' : ''}${b.poly.length ? '' : '<p class="m">Ainda não tem a área no mapa.</p>'}
${tot ? `<div class="bar" aria-hidden="true"><i style="width:${cont / tot * 100}%;background:var(--verde)"></i><i style="width:${(e.nf - cont) / tot * 100}%;background:var(--amarelo)"></i></div><p><b>${e.nf} de ${tot} ruas</b> ${e.ab.length || !e.ult ? 'no ciclo ' + e.n : 'no ciclo ' + e.ult.n + ', já fechado'}${e.nf > cont ? `, ${e.nf - cont} sem conferir` : ''}</p>` : ''}
${e.ult ? `<p class="m">Último ciclo fechado em ${dBR(e.ult.fim)}, há ${pl(e.dias, 'dia', 'dias')}.${e.pz ? ` Prazo: ${e.pz} dias.` : ''}</p>` : '<p class="m">Nenhum ciclo fechado ainda.</p>'}
<div class="lin">${posso('gestor', 'encarregada') ? '<button class="b p" data-lanca>Lançar serviço</button>' : ''}${posso('gestor', 'fiscal') && e.ab.length ? '<button class="b" data-ciclo>Fechar ciclo</button>' : ''}</div><div id="ciclo"></div>
${pg.length ? `<h2>Programação</h2>${Object.entries(pg.reduce((o, p) => { (o[p.local] = o[p.local] || []).push(dBR(p.data)); return o; }, {})).map(([l, ds]) => `<p><b>${ds.join(', ')}</b>${l ? '<br>' + esc(l) : ''}</p>`).join('')}<p class="m">Fonte: ${[...new Set(pg.map(p => esc(p.fonte)))].join('; ')}</p>` : ''}
<h2>O que foi feito</h2>${e.rs.length ? e.rs.slice(0, 40).map(linhaReg).join('') : '<p class="m">Nada registrado ainda.</p>'}
${e.cs.length ? `<h2>Ciclos fechados</h2>${e.cs.map(c => `<p>${c.n}º ciclo: ${dBR(c.inicio)} a ${dBR(c.fim)}${c.obs ? ' · ' + esc(c.obs) : ''}</p>`).join('')}${posso('gestor') && !e.ab.length ? '<button class="b" data-reabre>Reabrir o último ciclo</button><p class="er" role="alert"></p>' : ''}` : ''}`;
  f.scrollTop = 0; fotos(); if (move && contorno(b)) M.m.fitBounds(contorno(b), { paddingTopLeft: [20, 20], paddingBottomRight: innerWidth > 899 ? [440, 20] : [20, M.m.getSize().y * .62], maxZoom: 17 });
}

/* ----- fotos ----- */
const cache = {};
async function fotos() { for (const el of document.querySelectorAll('img[data-foto]:not([src])')) { const i = el.dataset.foto; try { if (!cache[i]) { const r = await chama('midia', { id: i }); cache[i] = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.b64), c => c.charCodeAt())], { type: r.mime })); } el.src = cache[i]; } catch { el.alt = 'Não consegui abrir esta foto.'; } } }
/* Redesenhar deixa leve e tira a localização escondida no arquivo. */
async function reduz(f) {
  const u = URL.createObjectURL(f), im = new Image(); await new Promise((ok, nao) => { im.onload = ok; im.onerror = nao; im.src = u; });
  const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = im.naturalWidth * k; c.height = im.naturalHeight * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .8));
}
const b64 = b => new Promise((r, x) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.onerror = x; f.readAsDataURL(b); });

/* ----- lançar o serviço do dia ----- */
let F = null, abrindo = 0;
function novoForm(b, r) { F = r ? { id: r.id, bairro: r.bairro, data: r.data, inteiro: !!r.inteiro, ruas: new Set(r.ruas ? r.ruas.split('|') : []), local: r.local, servicos: r.servicos.split('|'), equipe: r.equipe, m2: r.m2, horas: r.horas, obs: r.obs, antes: [], depois: [], envio: uid(), tinha: r.antes || r.depois } : { bairro: b || '', data: D.hoje, inteiro: false, ruas: new Set(), local: '', servicos: [], equipe: '', m2: '', horas: '', obs: '', antes: [], depois: [], envio: uid() }; }
function lerForm() { if (!$('f-data')) return; F.data = $('f-data').value; F.local = $('f-local').value; F.equipe = $('f-equipe').value; F.m2 = $('f-m2').value; F.horas = $('f-horas').value; F.obs = $('f-obs').value; F.servicos = SERV.filter((s, i) => $('s' + i).checked); F.inteiro = $('f-int') ? $('f-int').checked : F.inteiro; }
const lista = v => `<option value="">Escolha o bairro</option>${ORD.map(b => `<option value="${b.id}" ${v === b.id ? 'selected' : ''}>${esc(b.nome)}</option>`).join('')}`;
const caixas = (v, p) => `<div class="chips">${SERV.map((s, i) => `<label><input type="checkbox" id="${p}${i}" ${v.includes(s) ? 'checked' : ''}>${s}</label>`).join('')}</div>`;
function abreLancar() {
  if (!F) novoForm(); const rs = F.bairro ? ruasDe(F.bairro) : [], ja = F.bairro ? E[F.bairro].feitas : {}, novo = F.bairro && E[F.bairro].ab.length;
  const fts = k => `<div><label>Foto de ${k}<input type="file" accept="image/*" multiple data-f="${k}"></label>${F[k].map((f, i) => `<img src="${f.u}" alt="Foto de ${k} ${i + 1}"><button type="button" data-tira="${k},${i}">Remover foto ${i + 1}</button>`).join('')}</div>`;
  app.innerHTML = `<div class="pag"><h1>${F.id ? 'Corrigir registro' : 'Serviço do dia'}</h1>
<label for="f-data">Data</label><input type="date" id="f-data" value="${F.data}" max="${D.hoje}">
<label for="f-bairro">Bairro</label><select id="f-bairro">${lista(F.bairro)}</select>
<fieldset><legend>O que foi feito</legend>${caixas(F.servicos, 's')}</fieldset>
${F.bairro ? `<fieldset><legend>Onde foi feito</legend><div class="chips"><label><input type="checkbox" id="f-int" ${F.inteiro ? 'checked' : ''}>Bairro inteiro</label></div>
${rs.length && !F.inteiro ? `<p class="m">Toque nas ruas no mapa ou marque na lista.</p><div id="mini" class="mini"></div><p id="conta" aria-live="polite"></p><div class="ruas">${rs.map(r => `<label><input type="checkbox" data-rua="${r.id}" ${F.ruas.has(r.id) ? 'checked' : ''}>${esc(r.n)}${novo && ja[r.id] ? '<small>já lançada</small>' : ''}</label>`).join('')}</div>` : ''}</fieldset>` : ''}
<label for="f-local">Outro local <span class="op">(praça, pátio, beira de rio)</span></label><input id="f-local" maxlength="160" value="${esc(F.local)}">
<fieldset><legend>Fotos</legend>${F.tinha ? '<p class="m">As fotos já enviadas continuam. Coloque outras só para trocar.</p>' : ''}<div class="ft">${fts('antes')}${fts('depois')}</div></fieldset>
<label for="f-equipe">Pessoas na equipe <span class="op">(se souber)</span></label><input id="f-equipe" inputmode="numeric" value="${esc(F.equipe)}">
<div class="dois" style="margin-top:18px"><div><label for="f-m2">Roçagem em m²</label><input id="f-m2" inputmode="decimal" value="${esc(F.m2)}"></div><div><label for="f-horas">Horas de capina</label><input id="f-horas" inputmode="decimal" value="${esc(F.horas)}"></div></div>
<label for="f-obs">Observação</label><textarea id="f-obs" maxlength="600">${esc(F.obs)}</textarea>
<p class="er" id="er" role="alert"></p><button class="b p g" id="salva">Salvar serviço</button>${F.id ? '<div class="lin"><button class="b" id="larga">Cancelar correção</button></div>' : ''}</div>`;
  if ($('mini')) miniMapa(rs, ja, novo); conta();
}
function conta() { if ($('conta')) $('conta').innerHTML = `<b>${pl(F.ruas.size, 'rua marcada', 'ruas marcadas')}</b>`; }
let mini = null;
function miniMapa(rs, ja, novo) {
  const m = L.map('mini', { zoomSnap: .5 }); m.attributionControl.setPrefix('Leaflet'); SAT().addTo(m); mini = {}; const cor = r => F.ruas.has(r.id) ? '#38d96a' : novo && ja[r.id] ? '#ffc928' : '#fff';
  for (const r of rs) { const v = L.polyline(r.l, { weight: 6, color: cor(r) }).addTo(m); L.polyline(r.l, { weight: 24, opacity: 0 }).addTo(m).bindTooltip(esc(r.n)).on('click', () => { marca(r.id, !F.ruas.has(r.id)); document.querySelector(`[data-rua="${r.id}"]`).checked = F.ruas.has(r.id); }); mini[r.id] = () => v.setStyle({ color: cor(r), weight: F.ruas.has(r.id) ? 9 : 6 }); mini[r.id](); }
  m.fitBounds(L.latLngBounds(rs.flatMap(r => r.l.flat())), { padding: [12, 12] });
}
function marca(i, sim) { sim ? F.ruas.add(i) : F.ruas.delete(i); if (mini && mini[i]) mini[i](); conta(); }
async function salvar(diz) {
  lerForm(); if (abrindo) throw new Error('A foto ainda está carregando. Espere um instante.');
  if (!F.bairro) throw new Error('Escolha o bairro.'); if (!F.servicos.length) throw new Error('Marque o serviço: capina, roçagem ou raspagem.');
  if (!F.inteiro && !F.ruas.size && !F.local.trim()) throw new Error('Marque as ruas, o bairro inteiro ou escreva o local.');
  const n = F.antes.length + F.depois.length; let i = 0;
  for (const k of ['antes', 'depois']) for (const f of F[k]) { i++; if (!f.id) { diz(`Enviando foto ${i} de ${n}…`); f.id = (await chama('subir', { mime: 'image/jpeg', b64: await b64(f.b) })).id; } }
  diz('Salvando…'); await chama('lancar', { ...F, ruas: [...F.ruas], antes: F.antes.map(f => f.id), depois: F.depois.map(f => f.id) });
  sel = F.bairro; F = null; tela = 'mapa'; await carrega(); avisa('Serviço salvo. Falta o fiscal conferir.');
}

/* ----- conferir ----- */
function abreConferir() { const l = pendentes(), ps = pontosPend(), n = l.length + ps.length; app.innerHTML = `<div class="pag"><h1>${n ? pl(n, 'serviço para conferir', 'serviços para conferir') : 'Nada para conferir'}</h1>${n ? '' : '<p class="m">Quando a encarregada lançar um serviço ou um roçador terminar, ele aparece aqui.</p>'}${ps.map(p => `<h2>Roçador · ${dBR(p.data)}</h2>${pontoHTML(p)}`).join('')}${l.map(r => `<h2>${esc(nomeB(r.bairro))}</h2>${linhaReg(r)}`).join('')}</div>`; fotos(); }

/* ----- semana ----- */
let sem = 0;
function abreSemana() {
  const seg = maisDias(D.hoje, -((new Date(D.hoje + 'T12:00:00Z').getUTCDay() + 6) % 7) + sem * 7), dom = maisDias(seg, 6), dentro = d => d >= seg && d <= dom, ps = maisDias(seg, 7), pd = maisDias(seg, 13);
  const rs = D.registros.filter(r => dentro(r.data) && r.st !== 'Devolvido'), fe = D.ciclos.filter(c => dentro(c.fim)), soma = k => rs.reduce((t, r) => t + (+r[k] || 0), 0);
  const grupo = l => { const o = {}; for (const x of l) (o[x.bairro] = o[x.bairro] || []).push(x); return Object.entries(o).sort((a, b) => nomeB(a[0]).localeCompare(nomeB(b[0]), 'pt')); }, dias = l => [...new Set(l.map(x => dBR(x.data)))].join(', ');
  const prev = grupo(D.programacao.filter(p => dentro(p.data))), falta = prev.map(([b, l]) => [b, l.filter(p => p.data < D.hoje)]).filter(([b, l]) => l.length && !rs.some(r => r.bairro === b)), prox = grupo(D.programacao.filter(p => p.data >= ps && p.data <= pd)), feito = grupo(rs);
  const T = [`*Limpeza JN · ${dBR(seg)} a ${dBR(dom)}*`, '', '✅ *Registrado*', ...(feito.length ? feito.map(([b, l]) => `• ${nomeB(b)}: ${dias(l)}${l.some(r => r.st === 'Lançado') ? ' (falta conferir)' : ''}`) : ['• Nada registrado']), ...(fe.length ? ['', '🔁 *Ciclo fechado*', ...fe.map(c => `• ${nomeB(c.bairro)}, em ${dBR(c.fim)}`)] : []), ...(falta.length ? ['', '⚠️ *Previsto e sem registro*', ...falta.map(([b, l]) => `• ${nomeB(b)}: ${dias(l)}`)] : []), ...(prox.length ? ['', '📅 *Próxima semana*', ...prox.map(([b, l]) => `• ${nomeB(b)}: ${dias(l)}`)] : [])].join('\n'); abreSemana.T = T;
  const bl = (t, l, v) => `<h2>${t}</h2>${l.length ? l.join('') : `<p class="m">${v}</p>`}`, li = (b, x) => `<div class="it"><div><b>${esc(nomeB(b))}</b><br><span class="m">${x}</span></div><button class="b" data-ver="${b}">Ver no mapa</button></div>`;
  app.innerHTML = `<div class="pag"><h1>Semana de ${dBR(seg)} a ${dBR(dom)}</h1><div class="lin"><button class="b" data-sem="-1">Semana anterior</button><button class="b" data-sem="1">Próxima semana</button></div>
<div class="num"><div><b>${feito.length}</b>${feito.length === 1 ? 'bairro com serviço' : 'bairros com serviço'}</div><div><b>${nBR(soma('m2'))}</b>m² de roçagem</div><div><b>${nBR(soma('horas'))}</b>horas de capina</div></div>
${bl('O que foi registrado', feito.map(([b, l]) => li(b, dias(l) + (l.some(r => r.st === 'Lançado') ? ', falta conferir' : ', conferido'))), 'Nada registrado nesta semana.')}${fe.length ? bl('Ciclos fechados', fe.map(c => li(c.bairro, 'em ' + dBR(c.fim))), '') : ''}
${falta.length ? bl('Previsto e sem registro', falta.map(([b, l]) => li(b, dias(l))), '') : ''}${bl('Semana seguinte', prox.map(([b, l]) => li(b, dias(l))), 'Nada programado.')}
<h2>Resumo para o WhatsApp</h2><button class="b p" id="copia">Copiar resumo</button></div>`;
}

/* ----- programação e ajustes ----- */
const PAP = { gestor: 'Gestor', fiscal: 'Fiscal, confere', encarregada: 'Encarregada, lança', consulta: 'Só consulta', rocador: 'Roçador, foto ao começar e terminar' };
function abreMais(cod) {
  const fut = D.programacao.filter(p => p.data >= D.hoje).sort((a, b) => a.data.localeCompare(b.data));
  app.innerHTML = `<div class="pag"><h1>${posso('consulta') ? 'Programação' : 'Programar serviço'}</h1>
${posso('consulta') ? '' : `<label for="p-bairro">Bairro</label><select id="p-bairro">${lista('')}</select><div class="dois" style="margin-top:18px"><div><label for="p-de">De</label><input type="date" id="p-de" value="${D.hoje}"></div><div><label for="p-ate">Até</label><input type="date" id="p-ate" value="${D.hoje}"></div></div>
<fieldset><legend>Serviço</legend>${caixas(['Capina', 'Roçagem'], 'q')}</fieldset><label for="p-local">Local <span class="op">(se não for o bairro todo)</span></label><input id="p-local" maxlength="160"><p class="m">Sábado e domingo ficam de fora. Para incluir, programe só aquele dia.</p><p class="er" role="alert"></p><button class="b p" id="programa">Programar</button>`}
<h2>Próximos dias</h2>${fut.length ? fut.map(p => `<div class="it"><div><b>${dBR(p.data)} · ${esc(nomeB(p.bairro))}</b><br><span class="m">${esc(p.servicos.split('|').join(', '))}${p.local ? ' · ' + esc(p.local) : ''}</span></div>${posso('consulta') ? '' : `<button class="b r" data-desprog="${p.id}">Remover</button>`}</div>`).join('') : '<p class="m">Nada programado.</p>'}
${posso('gestor') ? `<h2>Prazo do ciclo</h2><p>Quantos dias o bairro pode ficar sem capina e roçagem. Passou disso, ele fica vermelho.</p><p class="m">${Object.keys(D.prazos).length ? ORD.filter(b => D.prazos[b.id]).map(b => `${esc(b.nome)}: ${D.prazos[b.id]} dias`).join(' · ') : 'Nenhum prazo definido.'}</p><div class="dois"><div><label for="z-b">Bairro</label><select id="z-b"><option value="*">Todos</option>${ORD.map(b => `<option value="${b.id}">${esc(b.nome)}</option>`).join('')}</select></div><div><label for="z-d">Dias</label><input id="z-d" inputmode="numeric"></div></div><p class="er" role="alert"></p><button class="b" id="prazo">Salvar prazo</button>
<h2>Quem usa</h2>${cod ? `<p>Código de <b>${esc(cod.nome)}</b>. Vale por 3 dias e só uma vez.</p><div class="cod">${esc(cod.codigo)}</div><button class="b" id="copiacod" data-c="${esc(cod.codigo)}">Copiar código</button>` : ''}${D.pessoas.map(q => `<div class="it"><div><b>${esc(q.nome)}</b><br><span class="m">${PAP[q.papel]}${q.entrou ? '' : ' · ainda não entrou'}</span></div>${q.eu ? '' : `<button class="b" data-cod="${q.id}">Novo código</button><button class="b r" data-desliga="${q.id}">Desligar</button>`}</div>`).join('')}
<details><summary>Dar acesso a outra pessoa</summary><label for="n-nome">Nome</label><input id="n-nome" maxlength="60"><label for="n-papel">O que faz</label><select id="n-papel">${['rocador', 'encarregada', 'fiscal', 'consulta'].map(k => `<option value="${k}">${PAP[k]}</option>`).join('')}</select><p class="er" role="alert"></p><button class="b p" id="pessoa">Criar acesso</button></details>` : ''}
<h2>Seu acesso</h2><p>${esc(D.eu.nome)} · ${PAP[D.eu.papel]}</p><button class="b" id="sai">Sair deste celular</button><p class="er" role="alert"></p></div>`;
}

/* ----- navegação ----- */
const IC = { mapa: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>', lancar: '<path d="M12 5v14M5 12h14"/>', conferir: '<path d="M4 12l5 5L20 6"/>', semana: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', mais: '<path d="M4 7h16M4 12h16M4 17h16"/>' };
const TELAS = { mapa: ['Mapa', abreMapa], lancar: ['Lançar', abreLancar], conferir: ['Conferir', abreConferir], semana: ['Semana', abreSemana], mais: ['Programar', () => abreMais()] };
function mostra() {
  const ps = Object.keys(TELAS).filter(k => k === 'lancar' ? posso('gestor', 'encarregada') : k === 'conferir' ? posso('gestor', 'fiscal') : 1), n = pendentes().length + pontosPend().length; if (!ps.includes(tela)) tela = 'mapa';
  $('nav').hidden = $('atualiza').hidden = false; $('quem').textContent = D.eu.nome;
  $('nav').innerHTML = ps.map(k => `<button data-tela="${k}" ${k === tela ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>${TELAS[k][0]}${k === 'conferir' && n ? `<i>${n}</i>` : ''}</button>`).join('');
  app.scrollTop = 0; TELAS[tela][1]();
}
async function carrega() { D = await chama('dados'); if (D.eu.papel === 'rocador') return abreRoc(); guarda.set('lj_eu', null); guarda.set('lj_meus', null); if (F && F.ponto) F = null; calcula(); mostra(); }
function entrada(msg) {
  guarda.set('lj_eu', null); $('nav').hidden = $('atualiza').hidden = true; $('quem').textContent = '';
  app.innerHTML = `<div class="pag"><h1>Capina e roçagem de João Neiva, rua por rua</h1><form id="ent"><label for="cod">Código de acesso</label><input id="cod" autocomplete="off" inputmode="numeric" maxlength="12" style="font-size:26px;letter-spacing:.12em"><p class="m">São 8 números. O código serve uma vez. Depois, este celular entra direto.</p><p class="er" role="alert">${esc(msg || '')}</p><button class="b p g">Entrar</button></form></div>`;
}
async function inicia() { if (!guarda.get('lj_t')) return entrada(); app.innerHTML = '<p class="car">Carregando…</p>'; try { await carrega(); } catch (e) { if (e.sair) return entrada(e.message); if (e.rede && rocSemRede()) return; app.innerHTML = `<div class="pag"><p class="er">${esc(e.message)}</p><button class="b p" id="denovo">Tentar de novo</button></div>`; } }
/* Desliga o botão enquanto trabalha e mostra o erro perto dele. */
async function faz(b, f) {
  const t = b.textContent, ers = [...app.querySelectorAll('.er')], er = $('er') && app.contains($('er')) ? $('er') : ers.find(x => b.compareDocumentPosition(x) & 4 && (b.parentNode === x.previousElementSibling || b.nextElementSibling === x)) || ers.filter(x => x.compareDocumentPosition(b) & 4).pop() || ers[0];
  b.disabled = true; if (er) er.textContent = '';
  try { await f(x => b.textContent = x); } catch (e) { if (e.sair) return entrada(e.message); if (er && er.isConnected) er.textContent = e.message; else avisa(e.message); } finally { b.disabled = false; if (b.isConnected) b.textContent = t; }
}
const duasVezes = (b, t) => { if (b.dataset.certo) return true; b.dataset.certo = 1; b.textContent = t; setTimeout(() => { if (b.isConnected) { delete b.dataset.certo; b.textContent = b.dataset.t; } }, 4000); return false; };
async function copia(t) { try { await navigator.clipboard.writeText(t); avisa('Copiado.'); } catch { avisa('Não consegui copiar neste aparelho.'); } }
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'ent') faz(e.target.querySelector('button'), async () => { guarda.set('lj_t', (await chama('entrar', { codigo: $('cod').value })).t); await carrega(); }); });
document.addEventListener('change', async e => {
  const x = e.target;
  if (x.id === 'f-bairro') { lerForm(); F.bairro = x.value; F.ruas = new Set(); F.inteiro = false; abreLancar(); }
  else if (x.id === 'f-int') { lerForm(); const y = app.scrollTop; abreLancar(); app.scrollTop = y; }
  else if (x.dataset.rua) marca(x.dataset.rua, x.checked);
  else if (x.dataset.f) {
    lerForm(); const k = x.dataset.f, fs = [...x.files], G = F; abrindo++;
    for (const f of fs) { if (G[k].length > 3) { avisa('No máximo 4 fotos de cada.'); break; } try { const b = await reduz(f); G[k].push({ b, u: URL.createObjectURL(b) }); } catch { avisa('Não consegui abrir essa foto. Tente outra.'); } }
    abrindo--; if (F === G && tela === 'lancar') { lerForm(); const y = app.scrollTop; abreLancar(); app.scrollTop = y; }
  }
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.form) return; const d = b.dataset, faca = (a, p, ok) => faz(b, async () => { const r = await chama(a, p); await carrega(); avisa(ok); return r; }); if (!d.t) d.t = b.textContent;
  if (d.tela) { avisa(''); if (tela === 'lancar') lerForm(); if (F && F.ponto) F = null; tela = d.tela; if (tela !== 'mapa') sel = null; mostra(); }
  else if (d.filtro) { filtro = filtro === d.filtro ? null : d.filtro; document.querySelectorAll('[data-filtro]').forEach(q => q.setAttribute('aria-pressed', q.dataset.filtro === filtro)); sel = null; $('folha').hidden = !filtro; if (filtro) listaSit(); pinta(); }
  else if ('fecha' in d) { sel = null; diaEq = ''; pintaEquipe(); $('folha').hidden = true; pinta(); }
  else if (d.ver) { tela = 'mapa'; filtro = null; sel = d.ver; mostra(); folha(true); pinta(); }
  else if ('lanca' in d) { novoForm(sel); tela = 'lancar'; mostra(); }
  else if (d.corrige) { novoForm('', D.registros.find(r => r.id === d.corrige)); tela = 'lancar'; mostra(); }
  else if (b.id === 'larga') { F = null; tela = 'mapa'; mostra(); }
  else if (d.apaga) { if (duasVezes(b, 'Apagar mesmo?')) faca('apagar', { id: d.apaga }, 'Registro apagado.'); }
  else if (d.confere) faca('conferir', { id: d.confere, ok: 1 }, 'Conferido.');
  else if (d.devolve) { const l = b.closest('.lin'); l.outerHTML = `<label for="mot">O que precisa corrigir?</label><textarea id="mot" maxlength="400"></textarea><div class="lin"><button class="b p" data-devolver="${d.devolve}">Devolver</button></div>`; $('mot').focus(); }
  else if (d.devolver) faca('conferir', { id: d.devolver, ok: 0, motivo: $('mot').value }, 'Devolvido para a encarregada.');
  else if ('ciclo' in d) { const q = E[sel], falta = q.todas.length - q.nf; $('ciclo').innerHTML = `<p>${falta ? `<b>${pl(falta, 'rua está sem registro', 'ruas estão sem registro')}.</b> Feche só se o bairro estiver pronto.` : 'Todas as ruas têm registro.'}</p><label for="c-fim">Data em que terminou</label><input type="date" id="c-fim" max="${D.hoje}" value="${q.ab[0].data}"><label for="c-obs">Observação</label><input id="c-obs" maxlength="400"><p class="er" role="alert"></p><button class="b p" id="fechar">Fechar o ciclo ${q.n}</button>`; }
  else if (b.id === 'fechar') faca('fechar', { bairro: sel, fim: $('c-fim').value, obs: $('c-obs').value }, 'Ciclo fechado.');
  else if ('reabre' in d) { if (duasVezes(b, 'Reabrir mesmo?')) faca('reabrir', { bairro: sel }, 'Ciclo reaberto.'); }
  else if (b.id === 'salva') faz(b, salvar);
  else if (d.tira) { lerForm(); const [k, i] = d.tira.split(','); F[k].splice(+i, 1); const y = app.scrollTop; abreLancar(); app.scrollTop = y; }
  else if (d.sem) { sem += +d.sem; abreSemana(); }
  else if (b.id === 'copia') copia(abreSemana.T);
  else if (b.id === 'programa') faca('programar', { bairro: $('p-bairro').value, de: $('p-de').value, ate: $('p-ate').value, servicos: SERV.filter((s, i) => $('q' + i).checked), local: $('p-local').value }, 'Programado.');
  else if (d.desprog) faca('desprogramar', { id: d.desprog }, 'Removido da programação.');
  else if (b.id === 'prazo') faca('prazo', { bairros: $('z-b').value === '*' ? GEO.bairros.map(q => q.id) : [$('z-b').value], dias: $('z-d').value }, 'Prazo salvo.');
  else if (b.id === 'pessoa') faz(b, async () => { const nome = $('n-nome').value, r = await chama('novaPessoa', { nome, papel: $('n-papel').value }); await carrega(); abreMais({ nome, codigo: r.codigo }); app.querySelector('.cod').scrollIntoView({ block: 'center' }); });
  else if (d.cod) faz(b, async () => { const r = await chama('novoCodigo', { id: d.cod }); abreMais({ nome: D.pessoas.find(q => q.id === d.cod).nome, codigo: r.codigo }); app.querySelector('.cod').scrollIntoView({ block: 'center' }); });
  else if (b.id === 'copiacod') copia(d.c);
  else if (d.desliga) { if (duasVezes(b, 'Desligar mesmo?')) faca('desligar', { id: d.desliga }, 'Acesso desligado.'); }
  else if (b.id === 'sai') faz(b, async () => { if (R.fila.length) throw new Error('Ainda há foto esperando para ser enviada. Envie antes de sair.'); await chama('sair'); ['lj_t', 'lj_eu', 'lj_meus'].forEach(k => guarda.set(k, null)); entrada(); });
  else if (b.id === 'atualiza') { if (tela === 'lancar') lerForm(); faz(b, async () => { await carrega(); avisa('Atualizado.'); }); }
  else if (b.id === 'denovo') inicia();
});
function listaSit() { const l = ORD.filter(b => E[b.id].s === filtro), f = $('folha'); f.innerHTML = `<div class="topo"><h1>${SIT[filtro][0]}: ${pl(l.length, 'bairro', 'bairros')}</h1><button class="x" data-fecha aria-label="Fechar">×</button></div>${l.map(b => `<div class="it"><div><b>${esc(b.nome)}</b><br><span class="m">${E[b.id].tx}</span></div><button class="b" data-ver="${b.id}">Abrir</button></div>`).join('')}`; f.scrollTop = 0; }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
inicia();

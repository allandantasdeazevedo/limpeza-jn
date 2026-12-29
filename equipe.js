/* ----- lugar a partir da localização ----- */
const dentroDe = (la, lo, q) => { let d = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][0] > la) !== (q[j][0] > la) && lo < (q[j][1] - q[i][1]) * (la - q[i][0]) / (q[j][0] - q[i][0]) + q[i][1]) d = !d; return d; };
const metros = (la, lo, a, b) => { const k = 111320, c = Math.cos(la * Math.PI / 180), x = (a[1] - lo) * k * c, y = (a[0] - la) * k, dx = (b[1] - a[1]) * k * c, dy = (b[0] - a[0]) * k, t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x + t * dx, y + t * dy); };
function lugar(la, lo) {
  if (la === '' || la == null) return null; la = +la; lo = +lo;
  const b = GEO.bairros.find(b => b.poly.some(q => dentroDe(la, lo, q))); let rua = null, d = 1e9;
  for (const r of GEO.ruas) { if (b && r.b !== b.id) continue; for (const l of r.l) for (let i = 1; i < l.length; i++) { const m = metros(la, lo, l[i - 1], l[i]); if (m < d) { d = m; rua = r; } } }
  return { b: b ? b.id : rua && d < 300 ? rua.b : '', rua: d < 120 ? rua : null };
}
const perto = n => /^Trecho/.test(n) ? 'Em rua sem nome no mapa' : (/^(Rua|Avenida|Travessa|Rodovia|Praça|Escadaria|Ladeira|Estrada|Servidão|Alameda)/.test(n) ? 'Perto da ' : 'Perto de ') + esc(n);
const horaDe = h => h ? h.slice(11, 16) : '', duracao = (a, b) => { const m = Math.round((Date.parse(b) - Date.parse(a)) / 6e4); return m < 0 ? '' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };

/* ----- roçador: fila que espera a internet ----- */
const agoraJN = () => new Date(Date.now() - 108e5).toISOString().slice(0, 19), hojeJN = () => agoraJN().slice(0, 10);
const banco = () => new Promise((ok, nao) => { const r = indexedDB.open('limpeza-jn', 1); r.onupgradeneeded = () => r.result.createObjectStore('fila', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => nao(r.error); });
async function noBanco(modo, f) { const b = await banco(); try { return await new Promise((ok, nao) => { const t = b.transaction('fila', modo), q = f(t.objectStore('fila')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => nao(t.error); }); } finally { b.close(); } }
const naFila = async () => (await noBanco('readonly', s => s.getAll())).filter(q => q.dono === D.eu.id).sort((a, b) => a.hora.localeCompare(b.hora));
const poeFila = q => noBanco('readwrite', s => s.put(q)), tiraFila = k => noBanco('readwrite', s => s.delete(k));
let R = { fila: [], ocupado: '', erro: '' }, enviando = false;
function meus() {
  const l = D.meus.map(r => ({ ...r }));
  for (const q of R.fila) { let r = l.find(x => x.id === q.id); if (!r) l.push(r = { id: q.id, data: q.hora.slice(0, 10), ini: '', fim: '', st: 'Aberto', motivo: '' }); r[q.tipo] = r[q.tipo] || q.hora; r.espera = 1; }
  return l.sort((a, b) => (b.ini || b.fim).localeCompare(a.ini || a.fim));
}
function telaRoc() {
  $('nav').hidden = true; $('atualiza').hidden = false; $('quem').textContent = D.eu.nome;
  const l = meus(), hj = hojeJN(), ab = l.find(r => r.data === hj && r.ini && !r.fim), n = R.fila.length, oc = R.ocupado;
  const st = r => r.espera ? ['Esperando internet', '#f0b400'] : r.st === 'Conferido' ? ['Conferido', '#2e9e4f'] : r.st === 'Devolvido' ? ['Não aceito: ' + esc(r.motivo), '#d63a2f'] : r.fim ? ['Enviado', '#2f6fde'] : r.data === hj ? ['Em serviço', '#2f6fde'] : ['Faltou a foto do fim', '#d63a2f'];
  app.innerHTML = `<div class="pag roc"><h1>${ab ? 'Em serviço desde ' + horaDe(ab.ini) : 'Vai começar a roçar?'}</h1>
<label class="cam ${ab ? 'fim' : ''}" ${oc ? 'aria-disabled="true"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3.5L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.600"/></svg><b>${oc || (ab ? 'TERMINAR' : 'COMEÇAR')}</b><span>${oc ? 'Espere um instante' : 'Toque e tire a foto do local'}</span><input type="file" accept="image/*" capture="environment" id="foto-roc" data-tipo="${ab ? 'fim' : 'ini'}" data-id="${ab ? ab.id : ''}" ${oc ? 'disabled' : ''}></label>
<p class="er" role="alert">${esc(R.erro)}</p>
${n ? `<div class="esp"><b>${pl(n, 'foto guardada', 'fotos guardadas')} neste celular.</b> ${n === 1 ? 'Ela vai sozinha' : 'Elas vão sozinhas'} quando a internet voltar. Deixe o aplicativo aberto ou abra de novo mais tarde.<div class="lin"><button class="b" id="envia-roc">Enviar agora</button></div></div>` : ''}
${l.length ? `<h2>Seus serviços</h2>${l.slice(0, 10).map(r => `<div class="it"><div><b>${r.data === hj ? 'Hoje' : dBR(r.data)} · ${horaDe(r.ini)}${r.fim ? ' às ' + horaDe(r.fim) : ''}</b><br><span class="st" style="--c:${st(r)[1]}">${st(r)[0]}</span></div></div>`).join('')}` : ''}
<h2>Sua localização</h2><p>Quando o celular perguntar, toque em <b>Permitir</b>. O aplicativo grava onde você está só na hora dessas duas fotos, e não acompanha você durante o dia. Quem vê: a Secretaria e a encarregada.</p>
<details><summary>Sair deste celular</summary><button class="b" id="sai">Sair</button><p class="er" role="alert"></p></details></div>`;
}
const ondeEstou = () => new Promise(ok => { if (!navigator.geolocation) return ok({ erro: 1 }); const f = setTimeout(() => ok({ erro: 3 }), 25000), fim = v => { clearTimeout(f); ok(v); }; navigator.geolocation.getCurrentPosition(p => fim({ lat: p.coords.latitude, lon: p.coords.longitude, prec: p.coords.accuracy }), e => fim({ erro: e.code }), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }); });
/* Escreve nome, data e hora na própria foto. */
async function carimba(f, linhas) {
  const b = await reduz(f), im = await createImageBitmap(b), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0);
  const t = Math.max(18, Math.round(c.width / 32)), h = t * 1.35 * linhas.length + t * .8; x.fillStyle = '#000a'; x.fillRect(0, c.height - h, c.width, h); x.fillStyle = '#fff'; x.font = `700 ${t}px system-ui,sans-serif`; x.textBaseline = 'top';
  linhas.forEach((l, i) => x.fillText(l, t * .7, c.height - h + t * .5 + i * t * 1.35, c.width - t * 1.4)); return new Promise(r => c.toBlob(r, 'image/jpeg', .8));
}
async function fotoRoc(el) {
  const f = el.files[0]; if (!f || R.ocupado) return; const tipo = el.dataset.tipo, id = el.dataset.id || uid(), hora = agoraJN(); R.erro = '';
  if (f.lastModified && Date.now() - f.lastModified > 9e5) { R.erro = 'Essa foto é antiga. Tire uma foto agora, no local.'; return telaRoc(); }
  try {
    R.ocupado = 'Vendo o local…'; telaRoc(); const g = await ondeEstou(); R.ocupado = 'Guardando…'; telaRoc();
    const b = await carimba(f, [`${D.eu.nome} · ${tipo === 'ini' ? 'COMEÇO' : 'TÉRMINO'}`, `${hora.slice(0, 10).split('-').reverse().join('/')} ${horaDe(hora)}${g.erro ? ' · sem localização' : ` · ${g.lat.toFixed(5)}, ${g.lon.toFixed(5)}`}`]);
    await poeFila({ k: id + tipo, id, tipo, hora, lat: g.lat ?? '', lon: g.lon ?? '', prec: g.prec ?? '', b, foto: '', dono: D.eu.id }); R.fila = await naFila();
    if (g.erro) R.erro = g.erro === 1 ? 'A foto foi guardada sem o local, porque a localização está bloqueada. Libere a localização do Limpeza JN no celular antes da próxima foto.' : 'A foto foi guardada sem o local, porque o celular não achou o sinal. Ligue a localização antes da próxima foto.';
    else avisa(tipo === 'ini' ? 'Começo registrado. Bom serviço!' : 'Término registrado. Obrigado!');
  } catch { R.erro = 'Não consegui guardar a foto. Tire de novo.'; }
  R.ocupado = ''; telaRoc(); enviaFila();
}
/* Uma por vez, na ordem. Só sai da fila depois que o servidor confirma. */
async function enviaFila() {
  if (enviando || !D.eu || D.eu.papel !== 'rocador') return; enviando = true; let mudou = false; const pula = new Set();
  try {
    R.fila = await naFila();
    for (const q of R.fila.slice()) {
      if (pula.has(q.id)) continue;
      try {
        if (!q.foto) { q.foto = (await chama('subir', { mime: 'image/jpeg', b64: await b64(q.b) })).id; await poeFila(q); }
        const r = await chama('ponto', { id: q.id, tipo: q.tipo, hora: q.hora, lat: q.lat, lon: q.lon, prec: q.prec, foto: q.foto });
        D.meus = [...D.meus.filter(m => m.id !== r.id), r]; guarda.set('lj_meus', JSON.stringify(D.meus)); await tiraFila(q.k); mudou = true;
      } catch (e) { if (e.sair) return entrada(e.message + ' Suas fotos continuam guardadas neste celular.'); if (e.rede) break; pula.add(q.id); R.erro = e.message; mudou = true; }
    }
    const antes = R.fila.length; R.fila = await naFila(); mudou = mudou || antes !== R.fila.length;
  } catch { } finally { enviando = false; }
  if (mudou && !R.ocupado && $('foto-roc')) telaRoc();
}
async function abreRoc() { guarda.set('lj_eu', JSON.stringify(D.eu)); guarda.set('lj_meus', JSON.stringify(D.meus)); try { R.fila = await naFila(); } catch { R.erro = 'Este navegador não deixa guardar fotos. Abra pelo Chrome, sem ser na janela anônima.'; } telaRoc(); enviaFila(); }
function rocSemRede() { try { const eu = JSON.parse(guarda.get('lj_eu')); if (!eu) return false; D = { eu, hoje: hojeJN(), meus: JSON.parse(guarda.get('lj_meus')) || [] }; abreRoc(); return true; } catch { return false; } }
addEventListener('online', enviaFila); setInterval(() => { if (R.fila.length) enviaFila(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('foto-roc') && !R.ocupado) { telaRoc(); enviaFila(); } });

/* ----- gestor, fiscal e encarregada: a equipe no mapa ----- */
const temEquipe = () => !posso('consulta') && (D.rocadores.length || D.pontos.length);
const pontosPend = () => D.pontos.filter(p => p.st === 'Lançado' || (p.st === 'Aberto' && p.data < D.hoje)).sort((a, b) => a.ini.localeCompare(b.ini));
let diaEq = '';
function botaoEquipe() { if (!temEquipe()) return ''; const n = new Set(D.pontos.filter(p => p.data === D.hoje).map(p => p.quem)).size, t = D.rocadores.length; return `<button class="eq" data-equipe>Equipe hoje: <b>${n} de ${Math.max(t, n)}</b></button>`; }
const COR_P = { ini: '#1c7ed6', fim: '#7b2cbf' };
function pintaEquipe() {
  M.pts.clearLayers(); if (!temEquipe()) return;
  for (const p of D.pontos.filter(p => p.data === (diaEq || D.hoje) && p.st !== 'Devolvido')) {
    const c = ['ini', 'fim'].filter(k => p[k + 'Lat'] !== '').map(k => [k, [+p[k + 'Lat'], +p[k + 'Lon']]]);
    if (c.length > 1) L.polyline(c.map(q => q[1]), { color: '#fff', weight: 3, dashArray: '4 7' }).addTo(M.pts);
    for (const [k, ll] of c) L.marker(ll, { icon: L.divIcon({ className: 'pin', html: `<i style="background:${COR_P[k]}">${k === 'ini' ? 'C' : 'T'}</i>`, iconSize: [30, 30] }), keyboard: true, title: `${p.quem}, ${k === 'ini' ? 'começou' : 'terminou'} às ${horaDe(p[k])}` }).addTo(M.pts).on('click', () => folhaEquipe(p.data, p.id));
  }
}
const SITP = p => p.st === 'Conferido' ? ['Conferido por ' + esc(p.conferiu), '#2e9e4f'] : p.st === 'Devolvido' ? ['Não aceito: ' + esc(p.motivo), '#d63a2f'] : p.st === 'Lançado' ? ['Falta conferir', '#f0b400'] : p.data < D.hoje ? ['Faltou a foto do término', '#d63a2f'] : ['Em serviço agora', '#2f6fde'];
function pontoHTML(p) {
  const atraso = k => p[k + 'Cheg'] && Date.parse(p[k + 'Cheg']) - Date.parse(p[k]) > 9e5 ? ` · foto enviada ${p[k + 'Cheg'].slice(0, 10) === p.data ? '' : 'em ' + dBR(p[k + 'Cheg'].slice(0, 10)) + ' '}às ${horaDe(p[k + 'Cheg'])}` : '';
  const li = (k, n) => { if (!p[k]) return ''; const g = lugar(p[k + 'Lat'], p[k + 'Lon']), pr = +p[k + 'Prec']; return `<p><b>${n} às ${horaDe(p[k])}</b>${atraso(k)}<br>${g ? `${g.rua ? perto(g.rua.n) : 'Fora das ruas do mapa'}${g.b ? ', ' + esc(nomeB(g.b)) : ''}${pr > 100 ? ` <span class="m">(local aproximado, ${nBR(pr)} m)</span>` : ''}` : '<span class="falta">Sem localização</span>'}</p>`; };
  const ve = posso('gestor', 'fiscal') && (p.st === 'Lançado' || (p.st === 'Aberto' && p.data < D.hoje));
  return `<div class="reg" id="pt-${esc(p.id)}"><h3>${esc(p.quem)}${p.fim && duracao(p.ini, p.fim) ? ' · ' + duracao(p.ini, p.fim) : ''}</h3><span class="st" style="--c:${SITP(p)[1]}">${SITP(p)[0]}</span>${li('ini', 'Começou')}${li('fim', 'Terminou')}
<div class="fotos">${[['ini', 'Começo'], ['fim', 'Término']].filter(([k]) => p[k + 'Foto']).map(([k, n]) => `<figure><img data-foto="${esc(p[k + 'Foto'])}" alt="${n}: ${esc(p.quem)}, ${dBR(p.data)}"><figcaption>${n}</figcaption></figure>`).join('')}</div>
${ve ? `<div class="lin"><button class="b p" data-confp="${esc(p.id)}">Conferir</button><button class="b" data-naop="${esc(p.id)}">Não aceitar</button></div><p class="er" role="alert"></p>` : ''}</div>`;
}
function folhaEquipe(dia, foco) {
  diaEq = dia || D.hoje; sel = null; filtro = null; document.querySelectorAll('[data-filtro]').forEach(q => q.setAttribute('aria-pressed', false)); pinta(); pintaEquipe();
  const ps = D.pontos.filter(p => p.data === diaEq).sort((a, b) => a.ini.localeCompare(b.ini)), sem = D.rocadores.filter(r => !ps.some(p => p.quem === r.nome)), f = $('folha'); f.hidden = false;
  f.innerHTML = `<div class="topo"><h1>Equipe ${diaEq === D.hoje ? 'hoje' : 'em ' + dBR(diaEq)}</h1><button class="x" data-fecha aria-label="Fechar">×</button></div><div class="lin"><button class="b" data-dia="-1">Dia anterior</button>${diaEq < D.hoje ? '<button class="b" data-dia="1">Dia seguinte</button>' : ''}</div>
<p class="m"><i class="bol" style="background:${COR_P.ini}">C</i> começo <i class="bol" style="background:${COR_P.fim}">T</i> término</p>${ps.length ? ps.map(pontoHTML).join('') : '<p class="m">Nenhuma foto neste dia.</p>'}
${sem.length ? `<h2>${diaEq === D.hoje ? 'Ainda não começaram' : 'Sem registro'}</h2>${sem.map(r => `<p>${esc(r.nome)}${r.entrou ? '' : ' <span class="m">(ainda não entrou no aplicativo)</span>'}</p>`).join('')}` : ''}`;
  f.scrollTop = 0; fotos(); if (foco && $('pt-' + foco)) $('pt-' + foco).scrollIntoView({ block: 'start' });
  const c = ps.flatMap(p => ['ini', 'fim'].filter(k => p[k + 'Lat'] !== '').map(k => [+p[k + 'Lat'], +p[k + 'Lon']])); if (c.length && !foco) M.m.fitBounds(L.latLngBounds(c), { paddingTopLeft: [30, 80], paddingBottomRight: innerWidth > 899 ? [440, 30] : [30, M.m.getSize().y * .62], maxZoom: 17 });
}
/* Conferir: o aplicativo sugere bairro e ruas pelas fotos; quem confere confirma. */
function abrePonto(id, bairro) {
  const p = D.pontos.find(q => q.id === id), a = lugar(p.iniLat, p.iniLon), z = lugar(p.fimLat, p.fimLon), b = bairro ?? ((a && a.b) || (z && z.b) || '');
  if (!F || F.ponto !== id) F = { ponto: id, servicos: ['Roçagem'], local: '', obs: '' };
  F.bairro = b; F.inteiro = false; F.ruas = new Set([a, z].filter(g => g && g.rua && g.rua.b === b).map(g => g.rua.id)); const rs = b ? ruasDe(b) : [], ja = b ? E[b].feitas : {}, novo = b && E[b].ab.length;
  app.innerHTML = `<div class="pag"><h1>Conferir serviço de ${dBR(p.data)}</h1>${pontoHTML(p).replace(/<div class="lin">[\s\S]*$/, '</div>')}
<label for="pt-bairro">Bairro</label><select id="pt-bairro">${lista(b)}</select><fieldset><legend>O que foi feito</legend>${caixas(F.servicos, 's')}</fieldset>
${rs.length ? `<fieldset><legend>Ruas feitas</legend><p class="m">${F.ruas.size ? 'Já marquei as ruas mais perto das fotos. Confirme ou corrija.' : 'Toque nas ruas no mapa ou marque na lista.'}</p><div id="mini" class="mini"></div><p id="conta" aria-live="polite"></p><div class="ruas">${rs.map(r => `<label><input type="checkbox" data-rua="${r.id}" ${F.ruas.has(r.id) ? 'checked' : ''}>${esc(r.n)}${novo && ja[r.id] ? '<small>já lançada</small>' : ''}</label>`).join('')}</div></fieldset>` : ''}
<label for="pt-local">Outro local <span class="op">(praça, pátio, beira de rio)</span></label><input id="pt-local" maxlength="160" value="${esc(F.local)}"><label for="pt-obs">Observação</label><textarea id="pt-obs" maxlength="600">${esc(F.obs)}</textarea>
<p class="er" id="er" role="alert"></p><button class="b p g" id="salva-pt">Confirmar serviço feito</button><div class="lin"><button class="b" id="volta-pt">Voltar</button></div></div>`;
  app.scrollTop = 0; if ($('mini')) miniMapa(rs, ja, novo); conta(); fotos();
}
const lerPonto = () => { F.servicos = SERV.filter((s, i) => $('s' + i).checked); F.local = $('pt-local').value; F.obs = $('pt-obs').value; };
document.addEventListener('change', e => { const x = e.target; if (x.id === 'foto-roc') fotoRoc(x); else if (x.id === 'pt-bairro') { lerPonto(); const y = app.scrollTop; abrePonto(F.ponto, x.value); app.scrollTop = y; } });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('equipe' in d) folhaEquipe();
  else if (d.dia) folhaEquipe(maisDias(diaEq, +d.dia));
  else if (d.confp) { tela = 'conferir'; mostra(); abrePonto(d.confp); }
  else if (d.naop) { const l = b.closest('.lin'); l.outerHTML = '<label for="motp">Por que não aceitar?</label><textarea id="motp" maxlength="400"></textarea><div class="lin"><button class="b p" data-naopt="' + esc(d.naop) + '">Não aceitar</button></div>'; $('motp').focus(); }
  else if (d.naopt) faz(b, async () => { await chama('conferirPonto', { id: d.naopt, ok: 0, motivo: $('motp').value }); await carrega(); avisa('Marcado como não aceito.'); });
  else if (b.id === 'salva-pt') faz(b, async () => { lerPonto(); if (!F.bairro) throw new Error('Escolha o bairro.'); await chama('conferirPonto', { id: F.ponto, ok: 1, bairro: F.bairro, ruas: [...F.ruas], servicos: F.servicos, local: F.local, obs: F.obs }); F = null; await carrega(); avisa('Conferido. O serviço já aparece no mapa.'); });
  else if (b.id === 'volta-pt') { F = null; mostra(); }
  else if (b.id === 'envia-roc') faz(b, async () => { R.erro = ''; await enviaFila(); if (R.fila.length && !R.erro) avisa('Ainda sem internet. As fotos continuam guardadas.'); });
});

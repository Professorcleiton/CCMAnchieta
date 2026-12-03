/* =====================================================================
 *  SIGA — Apontamento rápido
 *  Botão "+ Apontamento" ao lado da escolha do aluno (e botão flutuante no
 *  celular) que abre uma janela com os apontamentos prontos do setor,
 *  complementos e o campo livre. Salva pelo mesmo caminho de sempre
 *  (salvarPost, em script.js): online, offline e vários alunos.
 *
 *  Lista: dados/apontamentos-prontos.json, ou a aba "Apontamentos_Prontos"
 *  da planilha (A Setor | B Grupo | C Texto | D Só para (ex.: FD) | E Ativo),
 *  que tem prioridade quando existe. Setor: meivs, professores, pedagogico,
 *  adm ou complemento.
 * ===================================================================== */
(function (global) {
    'use strict';

    const NOMES_SETOR = { meivs: "MEIV'S", pedagogico: 'Pedagógico', adm: 'ADM', direcao: 'Professores' };
    const CORES = { meivs: '#0284c7', pedagogico: '#0d9488', adm: '#4f46e5', direcao: '#b91c1c' };
    let lista = null;           // { setores: {meivs:[...]...}, complementos: [...], aviso }
    let estado = { alunos: [], setor: '', marcados: [], comps: [], editado: false };

    // variáveis globais de script.js (declaradas com let: não ficam em window)
    const usuario = () => (typeof usuarioLogado !== 'undefined' ? usuarioLogado : null) || {};
    const turmaAtiva = () => (typeof turmaSelecionadaAtiva !== 'undefined' ? turmaSelecionadaAtiva : '') || '';
    const codigos = () => (typeof codigoDaTurma !== 'undefined' ? codigoDaTurma : {}) || {};
    const esc = s => (typeof global.escaparHTML === 'function' ? global.escaparHTML(s) : String(s == null ? '' : s));

    // ------------------------------------------------------------ lista
    function normalizarSetor(setor) {
        const s = String(setor || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
        if (s.startsWith('compl')) return 'complemento';
        if (s.startsWith('prof') || s === 'direcao') return 'direcao';
        if (s.startsWith('meiv')) return 'meivs';
        if (s.startsWith('pedag')) return 'pedagogico';
        if (s === 'adm' || s.startsWith('admin')) return 'adm';
        return '';
    }

    async function carregarLista() {
        if (lista) return lista;
        try { lista = await (await fetch('dados/apontamentos-prontos.json?v=1')).json(); }
        catch (e) { lista = { setores: {}, complementos: [], aviso: '' }; }
        // aba da planilha, se existir, substitui a lista padrão
        try {
            if (typeof global.lerAbaPlanilha === 'function') {
                const d = await global.lerAbaPlanilha('Apontamentos_Prontos');
                const linhas = (d && d.table && d.table.rows || []).map(r => (r.c || []).map(c => (c && c.v != null ? String(c.v).trim() : '')))
                    .filter(l => l[0] && l[2] && !/^n/i.test(l[4] || ''));
                if (linhas.length) {
                    const setores = {}, complementos = [];
                    linhas.forEach(([setor, grupo, texto, so]) => {
                        const s = normalizarSetor(setor);
                        if (!s) return;                       // cabeçalho ou linha inválida
                        if (s === 'complemento') { complementos.push({ texto, rotulo: grupo || texto }); return; }
                        (setores[s] = setores[s] || []).push({ grupo: grupo || 'Outros', texto, so: so || '' });
                    });
                    if (Object.keys(setores).length) lista = Object.assign({}, lista, { setores, complementos: complementos.length ? complementos : lista.complementos });
                }
            }
        } catch (e) { /* sem a aba: lista padrão */ }
        return lista;
    }

    // ------------------------------------------------------------ setores do usuário
    function setoresLiberados() {
        const u = usuario();
        const nivel = parseInt(u.nivel, 10) || 0, setor = (u.setor || '').toLowerCase();
        const todos = ['meivs', 'pedagogico', 'adm', 'direcao'];
        if (nivel >= 4 || (nivel >= 3 && ['adm', 'secretaria', 'direcao'].includes(setor))) return todos;
        if (setor === 'professores' || setor === 'direcao') return ['direcao'];
        return todos.filter(s => s === setor);
    }
    function setorPadrao() {
        const s = (usuario().setor || '').toLowerCase();
        const lib = setoresLiberados();
        const meu = s === 'professores' ? 'direcao' : s;
        return lib.includes(meu) ? meu : lib[0];
    }

    // ------------------------------------------------------------ botão
    function alunoAtual() {
        const sel = document.getElementById('select-alunos');
        return sel && sel.value ? sel.value : '';
    }
    function atualizarBotao() {
        const multi = document.getElementById('selecao-multipla');
        const emVarios = multi && multi.style.display !== 'none' && multi.style.display !== '';
        const tem = !!alunoAtual() && setoresLiberados().length > 0 && !emVarios;
        const b = document.getElementById('btn-apontamento-rapido');
        const f = document.getElementById('fab-apontamento');
        if (b) b.style.display = tem ? 'inline-flex' : 'none';
        if (f) f.style.display = tem ? 'flex' : 'none';
    }

    // ------------------------------------------------------------ janela
    function itensDoSetor(setor) {
        let itens = (lista.setores[setor] || []).slice();
        if (setor === 'pedagogico' && lista.pedagogicoUsaListaDe) itens = itens.concat(lista.setores[lista.pedagogicoUsaListaDe] || []);
        const turma = turmaAtiva();
        const codigo = codigos()[turma] || '';
        const alvo = (codigo + ' ' + turma).toUpperCase();
        return itens.filter(i => !i.so || i.so.split(/[,;\s]+/).filter(Boolean).some(x => alvo.includes(x.toUpperCase()) || (x.toUpperCase() === 'FD' && /FORMA|DOCENTE/.test(alvo))));
    }

    async function abrir(alunos) {
        await carregarLista();
        const lib = setoresLiberados();
        if (!lib.length) { alert('Seu perfil não registra apontamentos.'); return; }
        alunos = (alunos && alunos.length) ? alunos : [alunoAtual()].filter(Boolean);
        if (!alunos.length) { alert('Escolha o aluno primeiro.'); return; }
        estado = { alunos, setor: setorPadrao(), marcados: [], comps: [], editado: false };
        document.querySelector('#modal-apontamento-rapido .apr-corpo').style.display = '';
        document.querySelector('#modal-apontamento-rapido .apr-rodape').style.display = '';
        document.getElementById('apr-whats').style.display = 'none';
        document.getElementById('modal-apontamento-rapido').style.display = 'flex';
        desenhar();
        document.getElementById('apr-texto').value = '';
    }

    function desenhar() {
        const lib = setoresLiberados();
        const cor = CORES[estado.setor] || '#005088';
        document.getElementById('apr-cabecalho').style.background = cor;
        document.getElementById('apr-alunos').innerHTML = estado.alunos.length === 1
            ? '<b>' + esc(estado.alunos[0]) + '</b>' + (turmaAtiva() ? ' · ' + esc(turmaAtiva()) : '')
            : '<b>' + estado.alunos.length + ' alunos</b>: ' + esc(estado.alunos.slice(0, 4).join(', ')) + (estado.alunos.length > 4 ? '…' : '');
        document.getElementById('apr-setores').innerHTML = lib.length > 1
            ? lib.map(s => `<button type="button" class="apr-setor${s === estado.setor ? ' on' : ''}" style="--cor:${CORES[s]}" onclick="aprTrocarSetor('${s}')">${esc(NOMES_SETOR[s])}</button>`).join('')
            : `<span class="apr-setor on" style="--cor:${cor}">${esc(NOMES_SETOR[estado.setor])}</span>`;
        const itens = itensDoSetor(estado.setor);
        const grupos = {};
        itens.forEach(i => { (grupos[i.grupo] = grupos[i.grupo] || []).push(i.texto); });
        document.getElementById('apr-prontos').innerHTML = itens.length ? Object.keys(grupos).map(g =>
            `<div class="apr-grupo"><div class="apr-grupo-titulo">${esc(g)}</div>` +
            grupos[g].map(t => `<button type="button" class="apr-chip${estado.marcados.includes(t) ? ' on' : ''}" data-t="${esc(t)}" onclick="aprMarcar(this.dataset.t)">${esc(t)}</button>`).join('') + '</div>').join('')
            : '<p class="apr-vazio">Sem apontamentos prontos para este setor. Escreva no campo abaixo.</p>';
        document.getElementById('apr-comps').innerHTML = (lista.complementos || []).map(c =>
            `<button type="button" class="apr-chip apr-comp${estado.comps.includes(c.texto) ? ' on' : ''}" data-t="${esc(c.texto)}" onclick="aprComplemento(this.dataset.t)">${esc(c.rotulo || c.texto)}</button>`).join('');
        document.getElementById('apr-aviso').textContent = lista.aviso || '';
        const btn = document.getElementById('apr-salvar');
        btn.style.background = cor;
        btn.textContent = estado.alunos.length > 1 ? 'Salvar para ' + estado.alunos.length + ' alunos' : 'Salvar apontamento';
    }

    function montarTexto() {
        return estado.marcados.concat(estado.comps).join(' ');
    }
    function aplicarTexto(novo, removido) {
        const ta = document.getElementById('apr-texto');
        if (!estado.editado) { ta.value = montarTexto(); return; }
        // o usuário já mexeu no texto: só acrescenta ou tira a frase
        if (novo) ta.value = (ta.value.trim() + ' ' + novo).trim();
        if (removido) ta.value = ta.value.replace(removido, '').replace(/\s{2,}/g, ' ').trim();
    }
    function marcar(t) {
        const i = estado.marcados.indexOf(t);
        if (i >= 0) { estado.marcados.splice(i, 1); aplicarTexto('', t); } else { estado.marcados.push(t); aplicarTexto(t, ''); }
        desenhar();
    }
    function complemento(t) {
        const i = estado.comps.indexOf(t);
        if (i >= 0) { estado.comps.splice(i, 1); aplicarTexto('', t); } else { estado.comps.push(t); aplicarTexto(t, ''); }
        desenhar();
    }
    function trocarSetor(s) {
        if (estado.marcados.length && !confirm('Trocar de setor desmarca os apontamentos escolhidos. Continuar?')) return;
        estado.setor = s;
        estado.marcados.forEach(t => aplicarTexto('', t));
        estado.marcados = [];
        desenhar();
    }
    function fechar() { document.getElementById('modal-apontamento-rapido').style.display = 'none'; }

    async function salvar() {
        const texto = document.getElementById('apr-texto').value.trim();
        if (!texto) { alert('Escolha um apontamento pronto ou escreva no campo.'); return; }
        const ta = document.getElementById('text-' + estado.setor);
        if (!ta || typeof global.salvarPost !== 'function') { alert('Não foi possível salvar (setor indisponível).'); return; }
        const btn = document.getElementById('apr-salvar');
        btn.disabled = true; btn.textContent = 'Salvando...';
        ta.disabled = false;
        ta.value = texto;
        // vários alunos: salvarPost usa a lista alunosSelecionados
        if (typeof alunosSelecionados !== 'undefined') alunosSelecionados = estado.alunos.length > 1 ? estado.alunos.slice() : [];
        try { await global.salvarPost(estado.setor); }
        finally { btn.disabled = false; desenhar(); }
        if (!ta.value) {           // salvarPost limpa o campo quando salva
            const alunos = estado.alunos.slice();
            if (alunos.length > 1 && typeof global.fecharSelecaoMultipla === 'function') global.fecharSelecaoMultipla();
            if (!(await mostrarAvisoWhatsApp(alunos))) fechar();
        }
    }

    // ------------------------------------------------------------ aviso pelo WhatsApp
    const LINK_PORTAL = 'https://www.ccmanchieta.com.br/painel-responsavel.html';
    function primeiroNome(n) { const p = String(n || '').trim().split(/\s+/)[0] || ''; return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(); }
    /** Mensagem SEM o texto do apontamento: os detalhes ficam no portal, que exige login. */
    function mensagemWhatsApp(nomeResp, aluno, data) {
        const d = data || new Date();
        const dia = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
        return 'CCM Anchieta: olá' + (nomeResp ? ', ' + primeiroNome(nomeResp) : '') + '! Há um novo registro escolar de ' + primeiroNome(aluno) +
            ' em ' + dia + '. Veja os detalhes no app SIGA: ' + LINK_PORTAL;
    }
    function linkWhatsApp(celular, texto) { return 'https://wa.me/' + String(celular).replace(/\D/g, '') + '?text=' + encodeURIComponent(texto); }

    /** Depois de salvar: se algum responsável aceitou avisos, mostra os botões. Devolve true se mostrou. */
    async function mostrarAvisoWhatsApp(alunos) {
        if (typeof APPS_SCRIPT_URL === 'undefined' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
        let contatos = [];
        try {
            const r = await (await fetch(APPS_SCRIPT_URL + '?aba=wpp_contatos&alunos=' + encodeURIComponent(alunos.join(',')))).json();
            if (!r || r.status !== 'success') return false;          // whatsapp.gs ainda não instalado
            contatos = r.contatos || [];
        } catch (e) { return false; }
        if (!contatos.length) {
            // explica por que o botão "Avisar" não apareceu
            if (typeof global.mostrarToast === 'function') global.mostrarToast(alunos.length > 1
                ? '📲 Nenhum responsável destes alunos ativou os avisos pelo WhatsApp.'
                : '📲 Nenhum responsável deste aluno ativou os avisos pelo WhatsApp.', 'aviso', 6000);
            return false;
        }
        const area = document.getElementById('apr-whats');
        area.innerHTML = '<p style="font-size:15px;margin:0 0 6px;">✅ <b>Apontamento salvo.</b></p>' +
            '<p style="font-size:13px;color:#475569;margin:0 0 12px;">Estes responsáveis pediram aviso pelo WhatsApp. Toque para abrir a conversa com a mensagem pronta (sem o texto do apontamento) e envie.</p>' +
            contatos.map((c, i) => `<div class="apr-wpp-linha"><span><b>${esc(primeiroNome(c.nome))}</b> · responsável de ${esc(c.aluno)}</span>
                <a class="apr-wpp-btn" id="apr-wpp-${i}" target="_blank" rel="noopener" href="${esc(linkWhatsApp(c.celular, mensagemWhatsApp(c.nome, c.aluno)))}" onclick="this.classList.add('feito');this.textContent='✓ Aberto'">📲 Avisar</a></div>`).join('') +
            '<div style="text-align:right;margin-top:14px;"><button type="button" class="apr-cancelar" onclick="aprFechar()">Concluir</button></div>';
        document.querySelector('#modal-apontamento-rapido .apr-corpo').style.display = 'none';
        document.querySelector('#modal-apontamento-rapido .apr-rodape').style.display = 'none';
        area.style.display = 'block';
        return true;
    }

    /** Usado pelo modo "Selecionar vários": abre a janela com os alunos marcados. */
    function abrirParaMarcados() {
        const marcados = Array.from(document.querySelectorAll('.check-aluno:checked')).map(cb => cb.value);
        if (!marcados.length) { alert('Marque pelo menos um aluno.'); return; }
        abrir(marcados);
    }

    // ------------------------------------------------------------ montagem na página
    function montar() {
        const sel = document.getElementById('select-alunos');
        if (!sel || document.getElementById('btn-apontamento-rapido')) return;
        const b = document.createElement('button');
        b.id = 'btn-apontamento-rapido';
        b.type = 'button';
        b.className = 'btn-apontamento-rapido';
        b.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> + Apontamento';
        b.onclick = () => abrir();
        sel.insertAdjacentElement('afterend', b);

        const fab = document.createElement('button');
        fab.id = 'fab-apontamento';
        fab.type = 'button';
        fab.title = 'Novo apontamento';
        fab.innerHTML = '<i class="fa-solid fa-pen-to-square"></i>';
        fab.onclick = () => abrir();
        document.body.appendChild(fab);

        // botão "Escolher apontamento" no modo Selecionar Vários
        const multi = document.getElementById('btn-salvar-apontamento-multiplo');
        if (multi) {
            const bm = document.createElement('button');
            bm.type = 'button';
            bm.className = 'btn-apontamento-rapido';
            bm.style.flex = '1';
            bm.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Fazer apontamento para os marcados';
            bm.onclick = abrirParaMarcados;
            multi.insertAdjacentElement('beforebegin', bm);
        }

        const modal = document.createElement('div');
        modal.id = 'modal-apontamento-rapido';
        modal.className = 'apr-fundo';
        modal.onclick = e => { if (e.target === modal) fechar(); };
        modal.innerHTML = `<div class="apr-janela" role="dialog" aria-modal="true" aria-label="Novo apontamento">
            <div class="apr-cabecalho" id="apr-cabecalho"><span><i class="fa-solid fa-pen-to-square"></i> Novo apontamento</span><button type="button" onclick="aprFechar()" aria-label="Fechar">✕</button></div>
            <div class="apr-corpo">
                <div id="apr-alunos" class="apr-alunos"></div>
                <div id="apr-setores" class="apr-setores"></div>
                <div id="apr-prontos"></div>
                <div class="apr-grupo"><div class="apr-grupo-titulo">➕ Complementos</div><div id="apr-comps"></div></div>
                <label class="apr-grupo-titulo" for="apr-texto">✍️ Texto do apontamento (pode editar ou escrever à mão)</label>
                <textarea id="apr-texto" rows="3" placeholder="Escolha acima ou escreva aqui..." oninput="aprEditado()"></textarea>
                <div id="apr-aviso" class="apr-aviso"></div>
            </div>
            <div id="apr-whats" class="apr-whats" style="display:none"></div>
            <div class="apr-rodape"><button type="button" class="apr-cancelar" onclick="aprFechar()">Cancelar</button><button type="button" id="apr-salvar" class="apr-salvar" onclick="aprSalvar()">Salvar apontamento</button></div>
        </div>`;
        document.body.appendChild(modal);

        sel.addEventListener('change', atualizarBotao);
        // a lista de alunos é refeita ao trocar de turma
        new MutationObserver(atualizarBotao).observe(sel, { childList: true, attributes: true, attributeFilter: ['style'] });
        const multiDiv = document.getElementById('selecao-multipla');
        if (multiDiv) new MutationObserver(atualizarBotao).observe(multiDiv, { attributes: true, attributeFilter: ['style'] });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') fechar(); });
        atualizarBotao();
        carregarLista();
    }

    Object.assign(global, {
        abrirApontamentoRapido: abrir, aprNormalizarSetor: normalizarSetor, aprMarcar: marcar, aprComplemento: complemento, aprTrocarSetor: trocarSetor,
        aprMensagemWhatsApp: mensagemWhatsApp, aprLinkWhatsApp: linkWhatsApp,
        aprFechar: fechar, aprSalvar: salvar, aprEditado: () => { estado.editado = true; }, atualizarBotaoApontamento: atualizarBotao
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})(window);

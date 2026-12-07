/* =====================================================================
 *  SIGA — leitura de listas de alunos (PDF da SEED, planilha colada, texto)
 *  Usado por importar-alunos.html. Sem dependências; testável no Node.
 * ===================================================================== */
(function (global) {
    'use strict';
    const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
    const MOV = /^(TRANS\w*|REMANEJ\w*|DESIST\w*|CANCEL\w*|FALEC\w*|EXCLU\w*|ABAND\w*|EVAD\w*)$/i;
    const LIXO = /^(MATRICULAD[OA]S?|ATIV[OA]S?|NORMAL|REGULAR|SIM|NAO|NÃO|MASC\w*|FEM\w*|RENOVAD[OA]|NOVO|NOVA|APROVAD[OA]|PROMOVID[OA])$/i;
    const CABECALHO = /^(NOME|ALUNO|ALUNOS|ESTUDANTE|CGM|TURMA|SERIE|SERIACAO|TURNO|ESTADO|SECRETARIA|COLEGIO|ESCOLA|RELATORIO|RELACAO|PAGINA|DATA|NUCLEO|MUNICIPIO|ENSINO|ANO LETIVO|TOTAL|EMITIDO|SITUACAO|N[ºO°]?$)/;

    /**
     * Lê uma lista de alunos de qualquer jeito razoável:
     *  "1 1234567890 ANA CLARA DA SILVA 12/03/2015 F Matriculado"   (relatório da SEED)
     *  "1234567890;Ana Clara da Silva"                               (planilha colada)
     *  "ANA CLARA DA SILVA"                                          (só nomes)
     * Devolve [{ id, nome, situacao }] sem repetir nomes. situacao '' = matrícula normal.
     */
    function lerLista(texto) {
        const saida = [], vistos = new Set();
        String(texto || '').split(/\r?\n/).forEach(linha => {
            const bruta = linha.trim();
            if (!bruta) return;
            const id = (bruta.match(/(?:^|\D)(\d{8,13})(?!\d)/) || [])[1] || '';
            // tira datas, números e pontuação; separa colunas de planilha
            const limpa = bruta.replace(/\d{1,2}\/\d{1,2}\/\d{2,4}/g, ' ').replace(/[;\t|,]/g, ' ').replace(/\d+/g, ' ')
                .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'’ .-]/g, ' ').replace(/\s+/g, ' ').trim();
            if (!limpa) return;
            let palavras = limpa.split(' ').filter(p => p && p !== '-' && p !== '.');
            let situacao = '';
            palavras = palavras.filter(p => {
                if (MOV.test(p)) { situacao = situacaoDe(p); return false; }
                return !LIXO.test(p);
            });
            while (palavras.length && palavras[palavras.length - 1].replace(/\./g, '').length === 1) palavras.pop();   // sexo (M/F) no fim
            while (palavras.length && palavras[0].replace(/\./g, '').length === 1) palavras.shift();
            const nome = palavras.join(' ').replace(/\s+/g, ' ').trim().toUpperCase();
            if (nome.split(' ').length < 2 || nome.length < 6) return;
            if (CABECALHO.test(norm(nome))) return;
            const k = norm(nome);
            if (vistos.has(k)) return;
            vistos.add(k);
            saida.push({ id, nome, situacao });
        });
        return saida;
    }
    function situacaoDe(p) {
        const m = norm(p);
        if (m.startsWith('TRANS')) return 'Transferido';
        if (m.startsWith('REM')) return 'Remanejado';
        if (m.startsWith('CANC')) return 'Cancelado';
        if (m.startsWith('FALEC')) return 'Falecido';
        return 'Desistente';
    }

    /** Marca cada aluno da lista: novo, já cadastrado (em qual turma) ou ID repetido. */
    function conferir(lista, cadastrados) {
        const porNome = {}, porId = {};
        (cadastrados || []).forEach(a => { porNome[norm(a.nome)] = a; if (a.id) porId[String(a.id)] = a; });
        return lista.map(a => {
            const ja = porNome[norm(a.nome)];
            if (ja) return Object.assign({}, a, { estado: 'cadastrado', turmaAtual: ja.codigo || '' });
            if (a.id && porId[a.id]) return Object.assign({}, a, { estado: 'id', outro: porId[a.id].nome });
            if (a.situacao) return Object.assign({}, a, { estado: 'saiu' });
            return Object.assign({}, a, { estado: 'novo' });
        });
    }

    const tokens = n => norm(n).split(' ').filter(p => p && !/^(DA|DE|DO|DAS|DOS|E)$/.test(p));

    /** Acha o aluno do cadastro que corresponde ao nome lido (e como: cgm, exato, cortado, parecido). */
    function casar(l, cadastrados, idx) {
        if (l.id && idx.porId[l.id]) {
            const a = idx.porId[l.id];
            return { aluno: a, como: norm(a.nome) === norm(l.nome) ? 'exato' : 'cgm' };
        }
        if (idx.porNome[norm(l.nome)]) return { aluno: idx.porNome[norm(l.nome)], como: 'exato' };
        // a SEED corta nomes longos: começo igual e único = mesmo aluno
        if (tokens(l.nome).length >= 3) {
            const c = cadastrados.filter(a => norm(a.nome).startsWith(norm(l.nome)) || norm(l.nome).startsWith(norm(a.nome) + ' '));
            if (c.length === 1) return { aluno: c[0], como: 'cortado' };
        }
        const t = tokens(l.nome);
        const pont = cadastrados.map(a => {
            const x = tokens(a.nome);
            if (!x.length || x[0] !== t[0]) return null;
            const comuns = x.filter(p => t.includes(p)).length;
            return { a, s: comuns / Math.max(x.length, t.length) + (x[x.length - 1] === t[t.length - 1] ? 0.15 : 0) };
        }).filter(x => x && x.s >= 0.6).sort((a, b) => b.s - a.s);
        if (pont.length && (!pont[1] || pont[0].s - pont[1].s >= 0.15)) return { aluno: pont[0].a, como: 'parecido' };
        return null;
    }

    /**
     * Compara a lista da SEED de UMA turma com o cadastro do SIGA.
     * Devolve grupos: entrar, mover (está em outra turma), parecido (nome diferente: mesma pessoa?),
     * sair (transferido no PDF, ou na turma do SIGA e fora da lista) e fica (nada a fazer).
     * Cada item já vem com "marcado" no valor mais seguro.
     */
    function comparar(lidos, cadastrados, turma) {
        turma = String(turma || '').toUpperCase();
        const idx = { porNome: {}, porId: {} };
        (cadastrados || []).forEach(a => { idx.porNome[norm(a.nome)] = a; if (a.id) idx.porId[String(a.id)] = a; });
        const g = { entrar: [], mover: [], parecido: [], sair: [], fica: [] };
        const usados = new Set();
        lidos.forEach(l => {
            const m = casar(l, cadastrados || [], idx);
            if (m) usados.add(m.aluno);
            if (l.situacao) {   // transferido/desistente na lista da SEED
                if (m && (m.aluno.codigo || '') === turma) g.sair.push({ nome: m.aluno.nome, codigo: m.aluno.codigo, motivo: l.situacao + ' na lista da SEED', marcado: true });
                return;
            }
            if (!m) { g.entrar.push({ id: l.id, nome: l.nome, marcado: true }); return; }
            const outraTurma = (m.aluno.codigo || '') !== turma;
            if (m.como === 'exato') {
                if (outraTurma) g.mover.push({ nome: m.aluno.nome, de: m.aluno.codigo || '', marcado: true });
                else g.fica.push({ nome: m.aluno.nome });
                return;
            }
            // nome diferente (corrigido, cortado ou parecido): por padrão é a mesma pessoa e o nome do SIGA fica
            g.parecido.push({ lido: l.nome, id: l.id, nome: m.aluno.nome, de: m.aluno.codigo || '', como: m.como, outraTurma, acao: 'mesmo' });
        });
        (cadastrados || []).filter(a => (a.codigo || '') === turma && !usados.has(a)).forEach(a => {
            g.sair.push({ nome: a.nome, codigo: a.codigo, motivo: 'não está na lista da SEED', marcado: false });
        });
        return g;
    }

    const nucleo = { norm, lerLista, conferir, comparar };
    if (typeof module !== 'undefined' && module.exports) module.exports = nucleo;
    else global.AlunosImportar = nucleo;
})(typeof window !== 'undefined' ? window : globalThis);

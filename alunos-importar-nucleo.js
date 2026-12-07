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

    const nucleo = { norm, lerLista, conferir };
    if (typeof module !== 'undefined' && module.exports) module.exports = nucleo;
    else global.AlunosImportar = nucleo;
})(typeof window !== 'undefined' ? window : globalThis);

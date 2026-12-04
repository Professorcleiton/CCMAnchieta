/* =====================================================================
 *  SIGA — Turmas de robótica do contraturno: funções puras
 *  (lidas pela tela contraturno.html e testadas em tests/test-contraturno.js)
 * ===================================================================== */
(function (global) {
    'use strict';

    const MOV = /^(TRANS\w*|REM\w*|DESIST\w*|CANC\w*|RECL\w*|FALEC\w*|EXC\w*|DESL\w*|ABAND\w*)$/i;
    const LIGA = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

    function norm(s) {
        return String(s == null ? '' : s).replace(/['’`´]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    /** Mesmo cálculo do contraturno.gs: "ROBOTICA PARANA EF 2ª Série - Manhã - A" → ROB-2A-M. */
    function codigoDoNome(texto) {
        const t = String(texto || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
        if (!/ROBOT/.test(t)) return '';
        const serie = (t.match(/(\d)\s*[ªºAO°]?\s*SERIE/) || t.match(/SERIE\s*:?\s*(\d)/) || [])[1];
        if (!serie) return '';
        const turno = /TARDE/.test(t) ? 'T' : (/MANHA/.test(t) ? 'M' : '');
        const letra = (t.match(/TURMA\s*:?\s*([A-Z])\b/) || t.match(/-\s*([A-Z])\s*(?:-|$|\d)/) || t.match(/SERIE\s+([A-Z])\b/) || [])[1] || 'A';
        const em = /\bEM\b|MEDIO/.test(t.replace(/ROBOTICA PARANA EF/g, '')) ? 'EM' : '';
        return 'ROB-' + em + serie + letra + (turno ? '-' + turno : '');
    }

    function ehSRM(codigo) { return /^SRM-[MT]\d{1,2}$/i.test(String(codigo || '').trim()); }

    function rotulo(codigo) {
        const srm = String(codigo || '').toUpperCase().match(/^SRM-([MT])(\d{1,2})$/);
        if (srm) return 'Sala de Recursos ' + (srm[1] === 'M' ? 'Manhã' : 'Tarde') + ' ' + srm[2];
        const m = String(codigo || '').toUpperCase().match(/^ROB-(EM)?(\d)([A-Z])(?:-([MT]))?$/);
        if (!m) return String(codigo || '');
        return 'Robótica ' + (m[1] ? 'EM ' : '') + m[2] + 'ª' + m[3] + (m[4] ? (m[4] === 'M' ? ' Manhã' : ' Tarde') : '');
    }

    function destinoSugerido(codigo) {
        if (ehSRM(codigo)) return String(codigo).toUpperCase();
        const m = String(codigo || '').toUpperCase().match(/^ROB-(EM)?(\d)([A-Z])(-[MT])?$/);
        if (!m) return '';
        const serie = parseInt(m[2], 10) + 1;
        if (serie > (m[1] ? 3 : 4)) return '';
        return 'ROB-' + (m[1] || '') + serie + m[3] + (m[4] || '');
    }

    /**
     * Lê o texto do "Resumo do Registro de Classe" da SEED (PDF ou texto copiado).
     * Devolve { ano, curso, serie, turno, turma, codigo, nome, alunos:[{nome, situacao, numero}] }.
     */
    function lerResumoSEED(texto) {
        const linhas = String(texto || '').split(/\r?\n/);
        const tudo = linhas.join('\n');
        const up = tudo.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
        const ano = (up.match(/ANO\s+LETIVO\s*:?\s*(\d{4})/) || [])[1] || '';
        const curso = ((up.match(/ROBOTICA\s+PARANA(\s+E[FM]\b)?/) || [])[0] || '').replace(/\s+/g, ' ').trim();
        const serie = (up.match(/SERIA[CÇ]AO\s*:?\s*(\d)/) || up.match(/(\d)\s*[ªºAO°]?\s*SERIE/) || [])[1] || '';
        const turno = /\bTARDE\b/.test(up) ? 'Tarde' : (/\bMANHA\b/.test(up) ? 'Manhã' : (/\bNOITE\b/.test(up) ? 'Noite' : ''));
        const turma = (up.match(/TURMA\s*:?\s*([A-Z])\b/) || [])[1] || '';
        const nome = curso ? (curso + ' ' + serie + 'ª Série - ' + turno + ' - ' + (turma || 'A')) : '';
        const codigo = nome ? codigoDoNome(nome) : '';

        const alunos = [], vistos = new Set();
        const RE = /^\s*([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ'’ .-]*[A-ZÀ-ÖØ-Þ])\s+(?:([A-Za-zÀ-ÿ]{3,14})\.?\s+)?(\d{1,3})(?=\s|$)/;
        linhas.forEach(l => {
            const m = l.match(RE);
            if (!m) return;
            let nomeAluno = m[1].replace(/\s+/g, ' ').trim();
            let situacao = m[2] && MOV.test(m[2]) ? m[2] : '';
            if (m[2] && !situacao) return;                       // palavra que não é movimentação: não é linha de aluno
            const partes = nomeAluno.split(' ');
            if (MOV.test(partes[partes.length - 1])) { situacao = partes.pop(); nomeAluno = partes.join(' '); }
            if (partes.length < 2) return;
            if (/^(NOME|ANO|SERIA|TURMA|ESTADO|SECRETARIA|RESUMO|ROBOTICA|NOTA|SALDO)/.test(norm(nomeAluno).toUpperCase())) return;
            const k = norm(nomeAluno);
            if (vistos.has(k)) return;
            vistos.add(k);
            alunos.push({ nome: nomeAluno, situacao: nomeSituacao(situacao), numero: parseInt(m[3], 10) });
        });
        return { ano: ano ? parseInt(ano, 10) : null, curso, serie, turno, turma, codigo, nome, alunos };
    }

    /** "Trans" → "Transferido", "Rema" → "Remanejado"… */
    function nomeSituacao(mov) {
        const m = norm(mov);
        if (!m) return 'Ativo';
        if (m.startsWith('trans')) return 'Transferido';
        if (m.startsWith('rem')) return 'Remanejado';
        if (m.startsWith('desist') || m.startsWith('aband')) return 'Desistente';
        if (m.startsWith('canc')) return 'Cancelado';
        if (m.startsWith('falec')) return 'Falecido';
        return mov.charAt(0).toUpperCase() + mov.slice(1).toLowerCase();
    }

    function tokens(nome) { return norm(nome).split(' ').filter(t => t && !LIGA.has(t)); }

    /**
     * Liga cada nome lido ao aluno já cadastrado (aba Alunos).
     * cadastro: [{nome, turma}] → [{digitado, situacao, oficial, turma, confianca: 'exato'|'parecido'|'nenhum', candidatos:[...]}]
     */
    function casarAlunos(lidos, cadastro) {
        const porNome = {};
        cadastro.forEach(a => { porNome[norm(a.nome)] = a; });
        const tok = cadastro.map(a => ({ a, t: tokens(a.nome) }));
        const porTokens = {};
        tok.forEach(x => { const k = x.t.join(' '); porTokens[k] = porTokens[k] === undefined ? x.a : null; });   // null = dois iguais
        return lidos.map(l => {
            const base = { digitado: l.nome, situacao: l.situacao || 'Ativo', oficial: '', turma: '', confianca: 'nenhum', candidatos: [] };
            let exato = porNome[norm(l.nome)] || porTokens[tokens(l.nome).join(' ')];
            // a SEED corta nomes longos ("MARIA CLARA DOS SANTOS SANTANA DA"): começo igual e único = mesmo aluno
            if (!exato && tokens(l.nome).length >= 3) {
                const ini = norm(l.nome) + ' ';
                const cands = cadastro.filter(a => (norm(a.nome) + ' ').startsWith(ini) || norm(a.nome).startsWith(norm(l.nome)));
                if (cands.length === 1) exato = cands[0];
            }
            if (exato) return Object.assign(base, { oficial: exato.nome, turma: exato.turma || '', confianca: 'exato' });
            const t = tokens(l.nome);
            const pont = tok.filter(x => x.t[0] === t[0]).map(x => {
                const comuns = x.t.filter(p => t.includes(p)).length;
                return { a: x.a, s: comuns / Math.max(x.t.length, t.length) + (x.t[x.t.length - 1] === t[t.length - 1] ? 0.15 : 0) };
            }).filter(x => x.s >= 0.45).sort((a, b) => b.s - a.s);
            base.candidatos = pont.slice(0, 4).map(x => ({ nome: x.a.nome, turma: x.a.turma || '' }));
            if (pont.length && pont[0].s >= 0.6 && (!pont[1] || pont[0].s - pont[1].s >= 0.15)) {
                Object.assign(base, { oficial: pont[0].a.nome, turma: pont[0].a.turma || '', confianca: 'parecido' });
            }
            return base;
        });
    }

    /** Agrupa as linhas de texto do pdf.js (itens com x/y) em linhas como o PDF mostra. */
    function linhasDoPdf(itens) {
        const porY = [];
        itens.filter(i => String(i.str).trim()).forEach(i => {
            const y = i.y;
            let g = porY.find(l => Math.abs(l.y - y) < 3);
            if (!g) { g = { y, itens: [] }; porY.push(g); }
            g.itens.push(i);
        });
        return porY.sort((a, b) => b.y - a.y).map(g => g.itens.sort((a, b) => a.x - b.x).map(i => i.str.trim()).join(' ')).join('\n');
    }

    const nucleo = { norm, ehSRM, codigoDoNome, rotulo, destinoSugerido, lerResumoSEED, casarAlunos, linhasDoPdf };
    if (typeof module !== 'undefined' && module.exports) module.exports = nucleo;
    else global.ContraturnoNucleo = nucleo;
})(typeof window !== 'undefined' ? window : globalThis);

/* =====================================================================
 *  SIGA — Mapa de Distribuição de Aulas: regras (sem tela)
 *  Usado por distribuicao.html e por tests/test-distribuicao.js
 * ===================================================================== */
(function (global) {
    'use strict';

    const LIMITE_SEMANA = 40;
    // Tabela oficial: aulas de regência (índice) → horas-atividade
    const TABELA_HA = [0, 0, 0, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 10, 10];
    const haEsperada = n => { n = Math.max(0, parseInt(n, 10) || 0); return n < TABELA_HA.length ? TABELA_HA[n] : TABELA_HA[TABELA_HA.length - 1]; };

    const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

    /** "2" · "1np" · "2p 1np" · "5p 3np" → aulas (np conta na carga) */
    function aulasDoRotulo(r) {
        const nums = String(r || '').match(/\d+/g);
        return nums ? nums.reduce((s, n) => s + parseInt(n, 10), 0) : 0;
    }

    /** Série/curso de um código: 6A → {serie:'6', curso:'EF'}; 3ANEM → {serie:'3', curso:'NEM', letra:'A'} */
    function infoTurma(codigo) {
        const c = String(codigo || '').toUpperCase().replace(/\s+/g, '');
        let m = c.match(/^(\d)([A-Z])$/);
        if (m) return { serie: m[1], curso: 'EF', letra: m[2] };
        m = c.match(/^(\d)([A-Z]?)(NEM|FD|AGRO)$/);
        if (m) return { serie: m[1], curso: m[3], letra: m[2] || 'A' };
        return { serie: '', curso: '', letra: '' };
    }

    function rotuloTurma(codigo) {
        const t = infoTurma(codigo);
        if (t.curso === 'EF') return t.serie + 'º' + t.letra;
        if (t.curso) return t.serie + 'ª' + t.letra + (t.curso === 'NEM' ? '' : ' ' + t.curso);
        return codigo;
    }

    // A partir de 2027 o Ensino Médio regular é todo IF LGG (o IF MAT terminou em 2026)
    const NOME_CURSO = { EF: 'Ens. Fund.', NEM: 'Ensino Médio IF LGG', FD: 'Form. Docente', AGRO: 'Téc. Agronegócio' };
    const ORDEM_GRUPO = ['EF|Manhã', 'NEM|Manhã', 'FD|Manhã', 'FD|Integral', 'AGRO|Manhã', 'EF|Tarde', 'NEM|Tarde', 'FD|Tarde', 'AGRO|Tarde'];

    /**
     * Monta o mapa de um ano novo a partir do mapa base (2026).
     * turmasAno: [{codigo, turno}] (Virada do Ano) — vazio = mesmas turmas do mapa base + 1ª e 2ª AGRO.
     * usuarios: [{email, nome, setor, disciplinas}]
     */
    function montarAno(base, turmasAno, usuarios) {
        const turnoBase = {};
        base.grupos.forEach(g => g.turmas.forEach(t => { turnoBase[t] = /tarde/i.test(g.nome) ? 'Tarde' : 'Manhã'; }));
        const codigosContra = new Set([].concat(...((base.contraturno && base.contraturno.grupos) || []).map(g => g.turmas.map(t => t.codigo)), ...(base.grupos || []).filter(g => g.contraturno).map(g => g.turmas)));
        let lista = (turmasAno || []).filter(t => t.ativa !== false && t.codigo && !codigosContra.has(String(t.codigo).toUpperCase())).map(t => ({ codigo: String(t.codigo).toUpperCase(), turno: t.turno || turnoBase[String(t.codigo).toUpperCase()] || 'Manhã' }));
        const encerrada = {};
        base.turmas.forEach(t => { if (t.encerrada) encerrada[t.codigo] = t.encerrada; });
        if (!lista.length) {
            lista = base.turmas.filter(t => !t.encerrada && !codigosContra.has(t.codigo)).map(t => ({ codigo: t.codigo, turno: turnoBase[t.codigo] }));
            ['1AGRO', '2AGRO'].forEach(c => { if (!lista.some(t => t.codigo === c)) lista.push({ codigo: c, turno: 'Manhã' }); });
        }
        const rotBase = {};
        base.turmas.forEach(t => { rotBase[t.codigo] = t.rotulo; });

        // Grupos (colunas agrupadas como no papel)
        const grupos = {};
        lista.forEach(t => {
            const inf = infoTurma(t.codigo);
            const k = (inf.curso || 'EF') + '|' + t.turno;
            (grupos[k] = grupos[k] || { chave: k, nome: (NOME_CURSO[inf.curso] || 'Outras') + ' – ' + t.turno, curso: '', turmas: [] }).turmas.push(t.codigo);
        });
        const cursoBase = {};
        base.grupos.forEach(g => g.turmas.forEach(t => { cursoBase[t] = g.curso; }));
        const ordemSerie = c => { const i = infoTurma(c); return (i.serie || '9') + (i.letra || ''); };
        const gruposOrd = Object.values(grupos).sort((a, b) => {
            const ia = ORDEM_GRUPO.indexOf(a.chave), ib = ORDEM_GRUPO.indexOf(b.chave);
            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
        gruposOrd.forEach(g => {
            g.turmas.sort((x, y) => ordemSerie(x).localeCompare(ordemSerie(y)));
            const fechados = base.turmas.filter(t => t.cursoEncerrado).map(t => t.cursoEncerrado);
            if (!g.turmas.some(t => cursoBase[t]) && base.matrizAgro && g.turmas.every(t => infoTurma(t).curso === 'AGRO')) cursoBase[g.turmas[0]] = base.matrizAgro.curso;
            g.curso = [...new Set(g.turmas.map(t => cursoBase[t]).filter(Boolean))].join(' · ')
                .split(' · ').filter(x => !fechados.some(f => x.includes(f))).join(' · ')
                .replace('IF LGG (3ºB)', 'IF LGG (3ª)');   // em 2027 o 3º do médio é um só, IF LGG
            delete g.chave;
        });

        // De qual coluna do mapa base cada turma nova copia as aulas
        const origem = codigo => {
            if (rotBase[codigo] && !encerrada[codigo]) return codigo;
            const inf = infoTurma(codigo);
            if (inf.curso === 'AGRO' && base.matrizAgro) return '';
            const mesma = base.turmas.find(t => { const b = infoTurma(t.codigo); return !t.encerrada && b.serie === inf.serie && b.curso === inf.curso; });
            return mesma ? mesma.codigo : '';
        };
        const celulas = [];
        const turmasOrd = gruposOrd.flatMap(g => g.turmas);
        turmasOrd.forEach(codigo => {
            const de = origem(codigo);
            if (de) {
                base.celulas.filter(c => c.turma === de).forEach(c => celulas.push({
                    disciplina: c.disciplina, turma: codigo,
                    partes: c.partes.map(p => Object.assign({ rotulo: p.rotulo, aulas: p.aulas }, p.obs ? { obs: p.obs } : {}))
                }));
            } else if (infoTurma(codigo).curso === 'AGRO' && base.matrizAgro && base.matrizAgro.series[infoTurma(codigo).serie]) {
                // Agronegócio: matriz oficial da SEED (1ª, 2ª e 3ª série)
                base.matrizAgro.series[infoTurma(codigo).serie].forEach(m => {
                    // aulas não presenciais (ex.: 3 aulas, 1 np → "2p 1np": só 2 entram na grade)
                    const np = Math.min(parseInt(m.np, 10) || 0, m.aulas);
                    if (np) { celulas.push({ disciplina: m.disciplina, turma: codigo, partes: [{ rotulo: (m.aulas - np) + 'p ' + np + 'np', aulas: m.aulas }] }); return; }
                    // parte das aulas no contraturno (ex.: 3 aulas, 1 no contraturno → "2" + "1 (contraturno)")
                    const c = Math.min(parseInt(m.contraturno, 10) || 0, m.aulas);
                    const partes = c && c < m.aulas
                        ? [{ rotulo: String(m.aulas - c), aulas: m.aulas - c }, { rotulo: String(c), aulas: c, obs: 'contraturno' }]
                        : [Object.assign({ rotulo: String(m.aulas), aulas: m.aulas }, c ? { obs: 'contraturno' } : {})];
                    celulas.push({ disciplina: m.disciplina, turma: codigo, partes });
                });
            }
        });
        // ajustes da matriz para o ano novo (ex.: Prática de Formação da 3ª FD com 5 aulas)
        (base.ajustesProximoAno || []).forEach(aj => {
            const c = celulas.find(x => x.turma === aj.turma && x.disciplina === aj.disciplina);
            if (c) c.partes = aj.partes.map(p => Object.assign({}, p));
        });

        const professores = (usuarios || []).filter(u => u.nome && (/prof|dire|pedag|coord/i.test(u.setor || '') || u.disciplinas))
            .map(u => ({ id: u.email || ('p-' + norm(u.nome).replace(/\s/g, '-')), nome: u.nome, email: u.email || '', vinculo: '', carga: '', disciplinas: u.disciplinas || '', ativo: true }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

        // Turmas do contraturno (Robótica Paraná): entram sempre, mesmo sem estar na Virada do Ano
        let funcoes = (base.funcoes || []).map(f => Object.assign({}, f, { professor: '' }));
        const turmasFinal = turmasOrd.map(c => ({ codigo: c, rotulo: ['FD', 'AGRO'].includes(infoTurma(c).curso) || !rotBase[c] || encerrada[c] ? rotuloTurma(c) : rotBase[c] }));
        const ct = base.contraturno;
        const gruposContra = (base.grupos || []).filter(g => g.contraturno);
        if (ct && !gruposContra.length) {
            ct.grupos.forEach(g => {
                gruposOrd.push({ nome: g.nome, curso: g.curso, turmas: g.turmas.map(t => t.codigo), contraturno: true });
                g.turmas.forEach(t => {
                    turmasFinal.push({ codigo: t.codigo, rotulo: t.rotulo });
                    celulas.push({ disciplina: ct.disciplina, turma: t.codigo, partes: [{ rotulo: String(ct.aulas), aulas: ct.aulas }] });
                });
            });
            // a robótica deixa de ser "outra função": agora são turmas com aulas
            funcoes = funcoes.filter(f => !(f.aulas && /rob/i.test(f.funcao)));
        } else {
            gruposContra.forEach(g => {
                gruposOrd.push({ nome: g.nome, curso: g.curso, turmas: g.turmas.slice(), contraturno: true });
                g.turmas.forEach(t => {
                    turmasFinal.push({ codigo: t, rotulo: rotBase[t] || t });
                    base.celulas.filter(c => c.turma === t).forEach(c => celulas.push({ disciplina: c.disciplina, turma: t, partes: c.partes.map(p => Object.assign({ rotulo: p.rotulo, aulas: p.aulas }, p.obs ? { obs: p.obs } : {})) }));
                });
            });
        }

        // outras funções do ano novo (ex.: Sala de Recursos também de manhã)
        (base.ajustesProximoAno || []).filter(aj => aj.funcao).forEach(aj => {
            const f = funcoes.find(x => x.funcao === aj.funcao && x.turno === aj.turno);
            if (f) f.horas = aj.horas;
            else funcoes.push({ funcao: aj.funcao, turno: aj.turno, horas: aj.horas, professor: '' });
        });

        return {
            versaoMapa: 1, criadoDe: base.ano,
            grupos: gruposOrd,
            turmas: turmasFinal,
            // só as disciplinas que alguma turma tem (ex.: Língua Espanhola está na matriz da SEED, mas não é ofertada aqui)
            disciplinas: base.disciplinas.filter(d => celulas.some(c => c.disciplina === (d.id || d.codigo))).map(d => ({ id: d.id || d.codigo, codigo: d.codigo, nome: d.nome })),
            celulas, professores,
            funcoes
        };
    }

    /** Totais por professor: aulas (np conta), H.A. pela tabela, funções (h), jornada = aulas + H.A. + funções. */
    function totais(estado) {
        const r = {};
        estado.professores.forEach(p => { r[p.id] = { aulas: 0, funcoes: 0, ha: 0, jornada: 0, celulas: 0 }; });
        estado.celulas.forEach(c => c.partes.forEach(p => {
            if (p.professor && r[p.professor]) { r[p.professor].aulas += parseInt(p.aulas, 10) || 0; r[p.professor].celulas++; }
        }));
        estado.funcoes.forEach(f => {
            if (!f.professor || !r[f.professor]) return;
            const h = parseInt(f.horas, 10) || 0;
            if (f.aulas) r[f.professor].aulas += h; else r[f.professor].funcoes += h;
        });
        Object.values(r).forEach(x => { x.ha = haEsperada(x.aulas); x.jornada = x.aulas + x.ha + x.funcoes; });
        return r;
    }

    /** Situação de um professor: acima de 40h, acima/abaixo da carga, ok. */
    function situacao(prof, t) {
        const carga = parseInt(prof.carga, 10) || 0;
        if (t.jornada > LIMITE_SEMANA) return { nivel: 'erro', texto: t.jornada + 'h — acima de 40h' };
        if (carga && t.jornada > carga) return { nivel: 'aviso', texto: (t.jornada - carga) + 'h a mais que a carga (' + carga + 'h)' };
        if (carga && t.jornada < carga) return { nivel: 'falta', texto: 'faltam ' + (carga - t.jornada) + 'h' };
        if (carga) return { nivel: 'ok', texto: 'carga completa' };
        return { nivel: 'neutro', texto: t.jornada ? t.jornada + 'h' : '' };
    }

    function resumoGeral(estado) {
        let total = 0, vagas = 0;
        estado.celulas.forEach(c => c.partes.forEach(p => { const a = parseInt(p.aulas, 10) || 0; total += a; if (!p.professor) vagas += a; }));
        return { total, distribuidas: total - vagas, vagas };
    }

    /** Nomes abreviados do mapa ("L.Port", "Mat.", "Educ. Física") ≈ nome do cadastro ("Língua Portuguesa") */
    function nomesParecidos(a, b) {
        const tk = s => norm(s).split(/[^a-z0-9]+/).filter(t => t && !['de', 'da', 'do', 'e', 'l', 'lingua'].includes(t));
        const cobre = (curto, longo) => {
            const fortes = curto.filter(t => t.length >= 3);
            if (!fortes.length || !longo[0].startsWith(curto[0])) return false;
            let j = 0;
            return fortes.every(t => { while (j < longo.length && !longo[j].startsWith(t)) j++; return j++ < longo.length; });
        };
        const x = tk(a), y = tk(b);
        return !!x.length && !!y.length && (cobre(x, y) || cobre(y, x));
    }
    /** O professor é habilitado na disciplina? (pelas disciplinas do cadastro) */
    function habilitado(prof, nomeDisciplina) {
        return String(prof.disciplinas || '').split(/[,;\/\n]+/).some(d => d.trim() && nomesParecidos(d, nomeDisciplina));
    }

    const nucleo = { LIMITE_SEMANA, haEsperada, aulasDoRotulo, infoTurma, rotuloTurma, montarAno, totais, situacao, resumoGeral, habilitado, nomesParecidos, norm };
    if (typeof module !== 'undefined' && module.exports) module.exports = nucleo;
    else global.DistribNucleo = nucleo;
})(typeof window !== 'undefined' ? window : globalThis);

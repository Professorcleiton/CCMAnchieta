// node tests/test-distribuicao.js — Mapa de Distribuição de Aulas
const assert = require('assert');
const N = require('../distribuicao-nucleo.js');
const base = require('../dados/mapa-distribuicao-2026.json');

// mapa de 2026 importado do papel
assert.strictEqual(base.turmas.length, 21);
const somaTurma = t => base.celulas.filter(c => c.turma === t).reduce((s, c) => s + c.partes.reduce((x, p) => x + p.aulas, 0), 0);
assert.strictEqual(somaTurma('7A'), 30);
assert.strictEqual(somaTurma('6A'), 34, '30 + "2 + 2" de Leitura e Recomposição (4 aulas de 2 professores)');
const pratica = base.celulas.find(c => c.disciplina === '1669' && c.turma === '3FD');
assert.deepStrictEqual(pratica.partes.map(p => [p.rotulo, p.aulas]), [['5p 3np', 8], ['5p 3np', 8]], 'np conta na carga, 2 professores');
assert.strictEqual(base.celulas.find(c => c.disciplina === '4774' && c.turma === '3FD').partes[0].aulas, 3, '2p 1np = 3');
assert.strictEqual(N.aulasDoRotulo('2p 1np'), 3);
assert.strictEqual(N.haEsperada(30), 10);

// 2027 sem turmas definidas: mesmas turmas + 1ª e 2ª AGRO
const usuarios = [{ email: 'ana@x', nome: 'Ana', setor: 'professores', disciplinas: 'Matemática' }, { email: 'sec@x', nome: 'Secretária', setor: 'secretaria' }];
let e = N.montarAno(base, [], usuarios);
assert.strictEqual(e.turmas.length, 22 + 9, '3ºA IF MAT encerrada; + 9 turmas de robótica');
const rob = e.grupos.filter(g => g.contraturno);
assert.deepStrictEqual(rob.map(g => g.turmas.length), [5, 4], 'robótica: 5 de manhã (1 EM + 4 EF), 4 à tarde');
assert.strictEqual(e.celulas.filter(c => c.disciplina === 'ROB').reduce((s, c) => s + c.partes[0].aulas, 0), 18);
assert(!e.funcoes.some(f => /rob/i.test(f.funcao)), 'robótica sai das outras funções');
{ const ano2 = N.montarAno(Object.assign({ ano: 2027 }, e), [{ codigo: '6A', turno: 'Manhã' }], []); assert.strictEqual(ano2.grupos.filter(g => g.contraturno).length, 2, 'robótica passa para o ano seguinte'); assert.strictEqual(ano2.turmas.length, 1 + 9); }
assert(!e.turmas.some(t => t.codigo === '3ANEM'));
const em = e.grupos.find(g => g.nome.startsWith('Ensino Médio'));
assert.strictEqual(em.nome, 'Ensino Médio IF LGG – Manhã');
assert(!em.curso.includes('2346') && em.curso.includes('2344 IF LGG (3ª)'), 'cabeçalho: só IF LGG');
assert.deepStrictEqual(em.turmas, ['1NEM', '2NEM', '3BNEM'], 'EM 2027: 1ª, 2ª e 3ª IF LGG');
assert.deepStrictEqual(e.grupos.find(g => g.nome.startsWith('Form.')).turmas, ['1FD', '2FD', '3FD']);
assert.deepStrictEqual(e.grupos.find(g => g.nome.startsWith('Téc.')).turmas, ['1AGRO', '2AGRO'], 'AGRO 1ª e 2ª (3ª só em 2028)');
assert(e.grupos.some(g => g.nome === 'Téc. Agronegócio – Manhã' && g.turmas.join() === '1AGRO,2AGRO'));
const somaE = t => e.celulas.filter(c => c.turma === t).reduce((s, c) => s + c.partes.reduce((x, p) => x + p.aulas, 0), 0);
assert.strictEqual(somaE('1AGRO'), 31, '1ª AGRO pela matriz da SEED (sem Espanhol)'); assert.strictEqual(somaE('2AGRO'), 31, '2ª AGRO pela matriz da SEED');
assert(!e.celulas.some(c => c.turma === '1AGRO' && c.disciplina === '1394'), 'sem Espanhol em 2027');
assert(!e.celulas.some(c => c.turma === '2AGRO' && c.disciplina === '704'), 'Arte só na 1ª');
assert(e.grupos.find(g => g.nome.startsWith('Téc.')).curso.includes('2523'));
assert.strictEqual(e.professores.length, 1, 'só professores do cadastro');
assert.strictEqual(e.turmas.find(t => t.codigo === '1FD').rotulo, '1ªA FD'); assert.strictEqual(e.turmas.find(t => t.codigo === '1NEM').rotulo, '1ªA');
assert.strictEqual(e.funcoes.length, 9, '10 funções de 2026 − 2 de robótica (viraram turmas) + Sala de Recursos da manhã');

// 2027 com as turmas da Virada (9D nova, 7D fechada)
e = N.montarAno(base, [{ codigo: '6A', turno: 'Manhã' }, { codigo: '9D', turno: 'Tarde' }, { codigo: '3ANEM', turno: 'Manhã' }, { codigo: '2AGRO', turno: 'Manhã' }], usuarios);
assert.deepStrictEqual(e.turmas.map(t => t.codigo).filter(c => !c.startsWith('ROB')), ['6A', '3ANEM', '2AGRO', '9D']);
const discs = t => e.celulas.filter(c => c.turma === t).map(c => c.disciplina).sort().join();
assert.strictEqual(discs('3ANEM'), base.celulas.filter(c => c.turma === '3BNEM').map(c => c.disciplina).sort().join(), 'um 3º A em 2027 copia o 3º que continua (não o IF MAT)');
assert.strictEqual(e.turmas.find(t => t.codigo === '9D').rotulo, '9ºD');
const soma = (est, t) => est.celulas.filter(c => c.turma === t).reduce((s, c) => s + c.partes.reduce((x, p) => x + p.aulas, 0), 0);
assert.strictEqual(soma(e, '9D'), somaTurma('9A'), '9D copia o 9º ano');
assert.strictEqual(soma(e, '2AGRO'), 31);
{ const v = N.montarAno(base, [{ codigo: '3AGRO', turno: 'Manhã' }], []); assert.strictEqual(soma(v, '3AGRO'), 31, '3ª AGRO (2028) pela matriz'); assert(v.celulas.some(c => c.disciplina === '6629')); }

// turmas da Virada com código 3NEM (sem letra): copia o IF LGG
{ const v = N.montarAno(base, [{ codigo: '3NEM', turno: 'Manhã' }], []); assert.strictEqual(v.celulas.filter(c => c.turma === '3NEM').map(c => c.disciplina).sort().join(), base.celulas.filter(c => c.turma === '3BNEM').map(c => c.disciplina).sort().join()); assert.strictEqual(v.turmas[0].rotulo, '3ªA'); }

// totais: aulas + H.A. + funções; limite de 40h
e.professores.push({ id: 'p2', nome: 'Bia', vinculo: 'PSS', carga: '', disciplinas: '' });
const ana = e.professores[0];
ana.vinculo = 'QPM'; ana.carga = 20;
e.celulas.filter(c => c.disciplina === '201' && c.turma !== '2AGRO').forEach(c => { c.partes[0].professor = ana.id; });   // Mat: 6A 4 + 3ANEM 4 + 9D 5 = 13
let t = N.totais(e);
assert.strictEqual(t[ana.id].aulas, 13); assert.strictEqual(t[ana.id].ha, 4); assert.strictEqual(t[ana.id].jornada, 17);
assert.deepStrictEqual(N.situacao(ana, t[ana.id]), { nivel: 'falta', texto: 'faltam 3h' });
e.funcoes[2].professor = ana.id;   // Coord. FD 15h
t = N.totais(e);
assert.strictEqual(t[ana.id].jornada, 32); assert.strictEqual(N.situacao(ana, t[ana.id]).nivel, 'aviso');
ana.carga = 40; e.funcoes[5].professor = ana.id;   // PAEE 25h
t = N.totais(e);
assert.strictEqual(N.situacao(ana, t[ana.id]).nivel, 'erro', '57h passa de 40');
e.celulas.filter(c => c.disciplina === 'ROB').slice(0, 3).forEach(c => { c.partes[0].professor = 'p2'; });   // 3 turmas de robótica = 6 aulas
t = N.totais(e);
assert.deepStrictEqual([t.p2.aulas, t.p2.ha, t.p2.jornada], [6, 2, 8]);
const r = N.resumoGeral(e);
assert.strictEqual(r.distribuidas, 13 + 6); assert.strictEqual(r.vagas, r.total - 19);

assert(N.habilitado({ disciplinas: 'Matemática, Física' }, 'Mat.'));
assert(N.habilitado({ disciplinas: 'Língua Portuguesa' }, 'L.Port'));
assert(N.habilitado({ disciplinas: 'Inglês' }, 'L. Ingl.'));
assert(N.habilitado({ disciplinas: 'Educação Física' }, 'Educ. Física'));
assert(!N.habilitado({ disciplinas: 'Física' }, 'Educ. Física'));
assert(!N.habilitado({ disciplinas: 'História' }, 'Mat.'));
console.log('DISTRIBUIÇÃO DE AULAS: TODOS OS TESTES PASSARAM —', base.celulas.length, 'células do mapa 2026');
{
    const assert = require('assert');
    const N2 = require('../distribuicao-nucleo.js');
    const b = require('../dados/mapa-distribuicao-2026.json');
    const v = N2.montarAno(b, [{ codigo: '3FD', turno: 'Manhã' }, { codigo: '1AGRO', turno: 'Manhã' }, { codigo: '2AGRO', turno: 'Manhã' }], []);
    assert.deepStrictEqual(v.celulas.find(c => c.turma === '3FD' && c.disciplina === '1669').partes.map(p => p.aulas), [5, 5], 'Prática de Formação da 3ª FD com 5 aulas em 2027');
    assert(!v.celulas.some(c => c.disciplina === '1394' && /AGRO/.test(c.turma)), 'sem Espanhol no Agronegócio');
    assert(!v.disciplinas.some(d => /Espanh/.test(d.nome)), 'Língua Espanhola nem aparece na lista de disciplinas do mapa');
    assert.deepStrictEqual(v.celulas.find(c => c.turma === '1AGRO' && c.disciplina === '4602').partes, [{ rotulo: '2p 1np', aulas: 3 }], 'Adm e Econ. Rural: 1 não presencial');
    assert.deepStrictEqual(v.celulas.find(c => c.turma === '2AGRO' && c.disciplina === '6617').partes, [{ rotulo: '2p 1np', aulas: 3 }], 'Cadeias Prod. I: 1 não presencial');
    const srm = v.funcoes.filter(f => f.funcao === 'Sala de Recursos').map(f => f.turno + ':' + f.horas).sort();
    assert.deepStrictEqual(srm, ['Manhã:15', 'Tarde:15'], 'Sala de Recursos de manhã e à tarde, 15h cada');
    console.log('✔ ajustes de 2027 (3ª FD, Agronegócio, Sala de Recursos)');
}

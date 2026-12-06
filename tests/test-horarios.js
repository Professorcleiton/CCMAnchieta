// node tests/test-horarios.js — regras da Gestão de Horários (horarios-gestao.js)
const assert = require('assert');
const H = require('../horarios-gestao.js');

const cfg = {
    recursos: [{ recurso: 'Lab. Informática', simultaneas: 1 }, { recurso: 'Tablets', simultaneas: 2 }],
    disciplinas: [
        { disciplina: 'Robótica', recurso: 'Lab. Informática', aulas: 'Todas', series: '' },
        { disciplina: 'Matemática', recurso: 'Lab. Informática', aulas: '1', series: '6, 7' },
        { disciplina: 'REC MAT', recurso: 'Tablets', aulas: '1', series: '' }
    ]
};

// séries e locais
assert.strictEqual(H.serieDaTurma('6A'), '6');
assert.strictEqual(H.serieDaTurma('3ANEM'), '3NEM');
assert.strictEqual(H.serieDaTurma('1NEM'), '1NEM');
assert.strictEqual(H.serieDaTurma('2AGRO'), '2AGRO');
assert.strictEqual(H.serieDaTurma('3FD'), '3FD');
assert.strictEqual(H.recursoDoLocal('Lab', cfg.recursos), 'Lab. Informática', 'nome antigo');
assert.strictEqual(H.recursoDoLocal('Laboratório', cfg.recursos), 'Lab. Informática');
assert.strictEqual(H.recursoDoLocal('Tablet', cfg.recursos), 'Tablets');
assert.strictEqual(H.recursoDoLocal('Sala 1', cfg.recursos), '');
assert.strictEqual(H.recursoDoLocal('', cfg.recursos), '');
assert(H.regraDaDisciplina('Matemática', '6B', cfg));
assert.strictEqual(H.regraDaDisciplina('Matemática', '8A', cfg), null, 'regra só vale para 6 e 7');

// conflitos
const outras = [
    { turno: 'Manhã', turma: '7B', dia: 'Segunda', aula: '1ª', disciplina: 'Ciências', professor: 'Davi', local: 'Lab' },
    { turno: 'Manhã', turma: '8A', dia: 'Segunda', aula: '2ª', disciplina: 'REC MAT', professor: 'Eva', local: 'Tablet' },
    { turno: 'Manhã', turma: '8B', dia: 'Segunda', aula: '3ª', disciplina: 'História', professor: 'Fábio', local: '', professor_apoio: 'Ana' },
    { turno: 'Tarde', turma: '9A', dia: 'Segunda', aula: '1ª', disciplina: 'Arte', professor: 'Ana', local: 'Lab' }
];
const grade = H.gradeVazia();
grade.Segunda['1ª'] = { disciplina: 'Matemática', professor: 'Davi', local: 'Lab. Informática' };   // prof + lab ocupados
grade.Segunda['2ª'] = { disciplina: 'REC MAT', professor: 'Gil', local: 'Tablets' };              // 1 de 2 kits: ok
grade.Segunda['3ª'] = { disciplina: 'Matemática', professor: 'Ana', local: '' };                   // Ana é apoio no 8B
grade.Terça['1ª'] = { disciplina: 'Matemática', professor: 'Ana', local: '' };                     // hora-atividade
grade.Sexta['1ª'] = { disciplina: 'Português', professor: 'Caio', local: '' };                     // restrição sexta
grade.Quarta['1ª'] = { disciplina: 'Robótica', professor: 'Hugo', local: '' };                     // devia ser no lab
const an = H.analisarGrade({
    turma: '6A', turno: 'Manhã', grade, outras, cfg,
    professores: [{ nome: 'Caio', restricoes: 'Não pode sexta-feira', max_aulas: 5 }, { nome: 'Ana', turno_pref: 'Manhã', max_aulas: 1 }],
    horasAtividade: [{ turno: 'Manhã', professor: 'Ana', dia: 'Terça', aula: '1ª' }]
});
assert.strictEqual(an.celulas['Segunda|1ª'].conflitos.length, 2, 'professor e laboratório');
assert.strictEqual(an.celulas['Segunda|2ª'], undefined, 'tablets ainda têm kit livre');
assert(an.celulas['Segunda|3ª'].conflitos[0].includes('apoio no 8B'));
assert(an.celulas['Terça|1ª'].alertas.some(a => a.includes('Hora-atividade')));
assert(an.celulas['Sexta|1ª'].alertas.some(a => a.includes('Restrição')));
assert.strictEqual(an.celulas['Segunda|3ª'].conflitos.length, 1, 'só o apoio; o max_aulas antigo do cadastro não vale mais');
assert(an.gerais.some(g => g.startsWith('Robótica: 0 de 1')));
assert(an.gerais.some(g => g.startsWith('Matemática: 1 de 1')) === false, 'Matemática já tem 1 no lab');

// sugestão de professor
const todas = [
    { turma: '6B', disciplina: 'Geografia', professor: 'Íris' },
    { turma: '6C', disciplina: 'Geografia', professor: 'Íris' },
    { turma: '7A', disciplina: 'Geografia', professor: 'Júlio' },
    { turma: '6A', disciplina: 'Inglês', professor: 'Kátia' }
];
assert.strictEqual(H.sugerirProfessor('Inglês', '6A', H.gradeVazia(), todas, []), 'Kátia', 'quem já dá na turma');
assert.strictEqual(H.sugerirProfessor('Geografia', '6A', H.gradeVazia(), todas, []), 'Íris', 'mais turmas da mesma série');
assert.strictEqual(H.sugerirProfessor('Física', '6A', H.gradeVazia(), todas, [{ nome: 'Leo', disciplinas: 'Física, Química' }]), 'Leo', 'único habilitado');

// distribuição automática: escola com 4 turmas de manhã, professores compartilhados
const matriz = { 'Português': 5, 'Matemática': 5, 'Ciências': 3, 'História': 3, 'Geografia': 3, 'Inglês': 2, 'Arte': 2, 'Ed. Física': 2, 'Robótica': 2, 'REC MAT': 1, 'Redação': 2 };
const profDe = { 'Português': 'P1', 'Matemática': 'M1', 'Ciências': 'C1', 'História': 'H1', 'Geografia': 'G1', 'Inglês': 'I1', 'Arte': 'A1', 'Ed. Física': 'E1', 'Robótica': 'R1', 'REC MAT': 'M1', 'Redação': 'P1' };
const professores = Object.values(profDe).map(n => ({ nome: n, max_aulas: 6, geminadas: n === 'E1' ? 'Sim' : 'Não' }));
let escola = [];
for (const turma of ['6A', '6B', '7A', '7B']) {
    const aulas = [];
    Object.keys(matriz).forEach(d => {
        for (let i = 0; i < matriz[d]; i++) {
            const local = d === 'Robótica' ? 'Lab. Informática' : (d === 'REC MAT' ? 'Tablets' : '');
            aulas.push({ disciplina: d, professor: profDe[d] + (['Português', 'Matemática'].includes(d) && turma.startsWith('7') ? 'b' : ''), local });
        }
    });
    assert.strictEqual(aulas.length, 30);
    const r = H.distribuirAulas(aulas, { turma, turno: 'Manhã', outras: escola, cfg, professores, horasAtividade: [{ turno: 'Manhã', professor: 'C1', dia: 'Segunda', aula: '1ª' }] });
    assert.strictEqual(r.sobraram.length, 0, turma + ': todas as aulas couberam (' + r.sobraram.map(a => a.disciplina).join(',') + ')');
    const novas = [];
    H.DIAS.forEach(dia => H.AULAS.forEach(aula => { const c = r.grade[dia][aula]; if (c.disciplina) novas.push(Object.assign({ turno: 'Manhã', turma, dia, aula }, c)); }));
    // nenhuma disciplina mais de 2x no dia; Ed. Física geminada
    H.DIAS.forEach(dia => {
        const cont = {};
        H.AULAS.forEach(aula => { const d = r.grade[dia][aula].disciplina; cont[d] = (cont[d] || 0) + 1; });
        Object.keys(cont).forEach(d => assert(cont[d] <= 2, turma + ' ' + dia + ' ' + d + ' ' + cont[d]));
    });
    escola = escola.concat(novas);
    const an2 = H.analisarGrade({ turma, turno: 'Manhã', grade: r.grade, outras: escola.filter(h => h.turma !== turma), cfg, professores, horasAtividade: [] });
    Object.values(an2.celulas).forEach(i => assert.strictEqual(i.conflitos.length, 0, turma + ' sem conflitos'));
}
// professor C1 nunca na hora-atividade
assert(!escola.some(h => h.professor === 'C1' && h.dia === 'Segunda' && h.aula === '1ª'));
// lab nunca com 2 turmas
const labs = {};
escola.filter(h => h.local === 'Lab. Informática').forEach(h => { const k = h.dia + h.aula; labs[k] = (labs[k] || 0) + 1; });
assert(Object.values(labs).every(n => n === 1));
// geminadas de E1: as 2 aulas de cada turma no mesmo dia, seguidas
for (const turma of ['6A', '6B', '7A', '7B']) {
    const ef = escola.filter(h => h.turma === turma && h.disciplina === 'Ed. Física');
    assert.strictEqual(ef[0].dia, ef[1].dia, turma + ' Ed. Física no mesmo dia');
    assert.strictEqual(Math.abs(H.AULAS.indexOf(ef[0].aula) - H.AULAS.indexOf(ef[1].aula)), 1);
}

// hora-atividade: tabela oficial e sugestão
const tabela = {1:0,2:0,3:1,4:1,5:2,6:2,7:2,8:2,9:3,10:3,11:4,12:4,13:4,14:4,15:5,16:5,17:5,18:6,19:6,20:6,21:7,22:7,23:7,24:8,25:8,26:8,27:9,28:9,29:10,30:10};
Object.keys(tabela).forEach(n => assert.strictEqual(H.haEsperada(+n), tabela[n], n + ' aulas'));
assert.strictEqual(H.haEsperada(35), 10);
const escolaHA = [];
['Segunda', 'Terça', 'Quarta'].forEach(d => ['1ª', '2ª', '4ª', '5ª'].forEach(a => escolaHA.push({ turno: 'Manhã', turma: '6A', dia: d, aula: a, disciplina: 'Mat', professor: 'Zé' })));
escolaHA.push({ turno: 'Manhã', turma: '7A', dia: 'Quinta', aula: '1ª', disciplina: 'Mat', professor: 'Outro', professor_apoio: 'Zé' });
assert.strictEqual(H.regencia('Zé', escolaHA), 12, 'apoio não conta como regência');
const sug = H.sugerirHA('Zé', escolaHA, [{ turno: 'Manhã', dia: 'Segunda', aula: '3ª' }], { restricoes: 'não pode quarta' });
assert.strictEqual(sug.length, 3, '12 aulas → 4 H.A., já tem 1');
sug.forEach(h => {
    assert(!escolaHA.some(a => a.dia === h.dia && a.aula === h.aula && (a.professor === 'Zé' || a.professor_apoio === 'Zé')), 'não cai em aula');
    assert.notStrictEqual(h.dia, 'Quarta', 'respeita a restrição');
    assert(['Segunda', 'Terça', 'Quinta'].includes(h.dia), 'em dia que já vem à escola (quinta: apoio)');
});
assert(sug.some(h => h.dia === 'Terça' && h.aula === '3ª'), 'prefere a janela entre aulas');
assert.strictEqual(H.sugerirHA('Zé', escolaHA, sug.concat([{ turno: 'Manhã', dia: 'Segunda', aula: '3ª' }]), {}).length, 0);

// limite da escola: 12 por dia e 40 por semana, contando aulas (titular/apoio) e H.A., nos dois turnos
{
    const cheia = [];
    ['Manhã', 'Tarde'].forEach(t => H.AULAS.forEach((a, i) => { if (!(t === 'Tarde' && i > 4)) cheia.push({ turno: t, turma: t === 'Manhã' ? '8A' : '9A', dia: 'Segunda', aula: a, disciplina: 'Mat', professor: 'Rui' }); }));
    const haRui = [{ turno: 'Tarde', professor: 'Rui', dia: 'Segunda', aula: '6ª' }];   // 11 aulas + 1 H.A. = 12 na segunda
    const g = H.gradeVazia();
    g.Segunda['1ª'] = { disciplina: 'Mat', professor: 'Rui', local: '' };   // outra turma no mesmo turno? usa turma 7A, turno Manhã mas horário ocupado não importa aqui
    let an = H.analisarGrade({ turma: '7A', turno: 'Noite', grade: g, outras: [], todasDoProfessor: cheia, horasAtividade: haRui, cfg });
    assert(an.celulas['Segunda|1ª'].conflitos.some(c => c.includes('13 na Segunda (máx. 12 com H.A.)')), 'passa de 12 no dia');
    // semana: 39 + 2 = 41
    const semana = [];
    let k = 0;
    ['Manhã', 'Tarde'].forEach(t => H.DIAS.forEach(d => H.AULAS.forEach(a => { if (k++ < 39 && !(d === 'Sexta' && t === 'Tarde')) semana.push({ turno: t, turma: 'Z' + t, dia: d, aula: a, professor: 'Bia' }); })));
    const g2 = H.gradeVazia();
    g2.Sexta['1ª'] = { disciplina: 'Mat', professor: 'Bia' }; g2.Sexta['2ª'] = { disciplina: 'Mat', professor: 'Bia' };
    const n0 = semana.length;
    an = H.analisarGrade({ turma: '7A', turno: 'Noite', grade: g2, outras: [], todasDoProfessor: semana, horasAtividade: [], cfg });
    assert(Object.values(an.celulas).some(i => i.conflitos.some(c => c.includes((n0 + 2) + ' na semana'))) === (n0 + 2 > 40), 'passa de 40 na semana');
    // distribuir respeita 12/dia: Rui já tem 12 na segunda → nada dele na segunda
    const r = H.distribuirAulas([{ disciplina: 'Mat', professor: 'Rui' }, { disciplina: 'Mat', professor: 'Rui' }], { turma: '6C', turno: 'Manhã', outras: [], todasDoProfessor: cheia, horasAtividade: haRui, cfg, professores: [] });
    assert(!H.AULAS.some(a => r.grade.Segunda[a].professor === 'Rui'), 'não põe aula na segunda (já tem 12)');
    assert.strictEqual(r.sobraram.length, 0);
    // sugerir H.A. respeita 12/dia
    const sug2 = H.sugerirHA('Rui', cheia, [], {});
    assert(!sug2.some(h => h.dia === 'Segunda' && cheia.length >= 11 && sug2.filter(x => x.dia === 'Segunda').length > 1), 'no máximo 1 H.A. na segunda (11 aulas)');
}

// ---------------- Robótica do contraturno: Lab. de Robótica, uma turma por vez
{
    const N = require('../distribuicao-nucleo.js');
    const base = require('../dados/mapa-distribuicao-2026.json');
    const mapa = N.montarAno(Object.assign({ ano: 2027 }, base), [], [{ email: 'cleiton@x', nome: 'Cleiton', setor: 'professores', disciplinas: 'Robótica' }]);
    mapa.celulas.filter(c => /^ROB/.test(c.turma)).forEach(c => c.partes.forEach(p => { p.professor = 'cleiton@x'; }));
    const ct = H.turmasContraturno(mapa);
    assert.strictEqual(ct.length, 9, '9 turmas de robótica');
    assert.strictEqual(ct.filter(t => t.turno === 'Manhã').length, 5);
    assert.strictEqual(ct.filter(t => t.turno === 'Tarde').length, 4);
    assert(ct.every(t => t.professor === 'Cleiton' && t.aulas === 2));
    assert.deepStrictEqual(ct.filter(t => t.turno === 'Tarde').map(t => t.codigo), ['ROB-1C-T', 'ROB-1D-T', 'ROB-3B-T', 'ROB-4B-T'], 'letras da tarde como na SEED');

    const cfgR = H.comLabRobotica({ recursos: [{ recurso: 'Lab. Informática', simultaneas: 2 }], disciplinas: [] });
    assert.strictEqual(H.recursoDoLocal('Lab. Robótica', cfgR.recursos), 'Lab. Robótica');
    assert.strictEqual(H.recursoDoLocal('Lab', cfgR.recursos), 'Lab. Informática', '"Lab" continua sendo o de Informática');
    assert.strictEqual(H.recursoDoLocal('Lab. Robótica', [{ recurso: 'Lab. Informática', simultaneas: 1 }]), '', 'robótica nunca ocupa o Lab. de Informática');
    assert.strictEqual(H.regraDaDisciplina(H.DISC_CONTRATURNO, 'ROB-3A-M', cfgR).recurso, 'Lab. Robótica');

    // monta as 5 turmas da manhã, uma depois da outra (como o Auto-Preencher faz)
    let salvas = [];
    ct.filter(t => t.turno === 'Manhã').forEach(t => {
        const profs = [{ nome: 'Cleiton', geminadas: 'Sim' }];
        const r = H.distribuirAulas(H.aulasContraturno(t, cfgR), { turma: t.codigo, turno: 'Manhã', outras: salvas, todasDoProfessor: salvas, cfg: cfgR, professores: profs, horasAtividade: [] });
        assert.strictEqual(r.sobraram.length, 0, t.codigo + ' coube');
        H.DIAS.forEach(d => H.AULAS.forEach(a => { const c = r.grade[d][a]; if (c.disciplina) salvas.push({ turno: 'Manhã', turma: t.codigo, dia: d, aula: a, disciplina: c.disciplina, professor: c.professor, local: c.local }); }));
        const minhas = salvas.filter(h => h.turma === t.codigo);
        assert.strictEqual(minhas.length, 2);
        assert(minhas.every(h => h.local === 'Lab. Robótica'));
        assert.strictEqual(minhas[0].dia, minhas[1].dia, 'as duas aulas no mesmo dia');
        assert.strictEqual(Math.abs(H.AULAS.indexOf(minhas[0].aula) - H.AULAS.indexOf(minhas[1].aula)), 1, 'aulas seguidas');
    });
    const vistos = {};
    salvas.forEach(h => { const k = h.dia + h.aula; assert(!vistos[k], 'duas turmas no Lab. de Robótica em ' + k); vistos[k] = 1; });

    // conflito aparece se alguém colocar duas turmas na mesma aula
    const g = H.gradeVazia();
    const ocupada = salvas[0];
    g[ocupada.dia][ocupada.aula] = { disciplina: H.DISC_CONTRATURNO, professor: '', local: 'Lab. Robótica' };
    const an = H.analisarGrade({ turma: 'ROB-1C-T', turno: 'Manhã', grade: g, outras: salvas, cfg: cfgR, professores: [], horasAtividade: [] });
    assert(an.celulas[ocupada.dia + '|' + ocupada.aula].conflitos.some(c => /Rob/.test(c)), 'conflito do Lab. de Robótica');
    // turnos diferentes não conflitam
    const an2 = H.analisarGrade({ turma: 'ROB-1C-T', turno: 'Tarde', grade: g, outras: salvas, cfg: cfgR, professores: [], horasAtividade: [] });
    assert(!(an2.celulas[ocupada.dia + '|' + ocupada.aula] || { conflitos: [] }).conflitos.length, 'manhã e tarde não conflitam');
    console.log('✔ robótica do contraturno:', salvas.map(h => h.turma + ' ' + h.dia + ' ' + h.aula).join(' | '));
}
// ---------------- Atribuição (mapa de Distribuição) → horário
{
    const conhecidos = ['Matemática', 'Língua Portuguesa', 'Educação Física', 'Robótica'];
    assert.strictEqual(H.nomeNaGrade('Mat.', conhecidos), 'Matemática');
    assert.strictEqual(H.nomeNaGrade('L.Port', conhecidos), 'Língua Portuguesa');
    assert.strictEqual(H.nomeNaGrade('Educ. Física', conhecidos), 'Educação Física');
    assert.strictEqual(H.nomeNaGrade('Geog.', conhecidos), 'Geografia', 'abreviação conhecida');
    assert.strictEqual(H.nomeNaGrade('EDC Pro/Rob', conhecidos), 'EDC Pro/Rob', 'uma disciplina só, nome do mapa');

    const estado = {
        disciplinas: [{ id: '201', nome: 'Mat.' }, { id: '106', nome: 'L.Port' }, { id: '6593', nome: 'EDC Pro/Rob' }],
        professores: [{ id: 'ana@x', nome: 'Ana' }, { id: 'bia@x', nome: 'Bia' }, { id: 'caio@x', nome: 'Caio' }],
        celulas: [
            { turma: '6A', disciplina: '201', partes: [{ rotulo: '5', aulas: 5, professor: 'ana@x' }] },
            { turma: '6A', disciplina: '106', partes: [{ rotulo: '3+2', aulas: 3, professor: 'bia@x' }, { rotulo: '2', aulas: 2 }] },
            { turma: '6A', disciplina: '6593', partes: [{ rotulo: '2', aulas: 2, professor: 'caio@x' }] },
            { turma: '7A', disciplina: '201', partes: [{ rotulo: '5', aulas: 5, professor: 'ana@x' }] }
        ]
    };
    assert(H.turmaNoMapa(estado, '6a')); assert(!H.turmaNoMapa(estado, '9C'));
    const at = H.aulasDoMapa(estado, '6A', conhecidos);
    assert.deepStrictEqual(at.map(a => a.disciplina + '/' + a.professor + '/' + a.aulas), ['Matemática/Ana/5', 'Língua Portuguesa/Bia/3', 'Língua Portuguesa//2', 'EDC Pro/Rob/Caio/2']);
    const aulas = H.expandirAtribuidas(at);
    assert.strictEqual(aulas.length, 12);

    // comparação com a grade: colocadas, faltando, professor diferente e fora do mapa
    const g = H.gradeVazia();
    g.Segunda['1ª'] = { disciplina: 'Matemática', professor: 'Ana', local: '' };
    g.Segunda['2ª'] = { disciplina: 'Matemática', professor: 'Zé', local: '' };
    g.Terça['1ª'] = { disciplina: 'Arte', professor: 'Lia', local: '' };
    const cmp = H.compararComGrade(aulas, g);
    assert.strictEqual(cmp.faltam.length, 10);
    assert.deepStrictEqual(cmp.divergencias.map(d => d.professor + '→' + d.professorMapa), ['Zé→Ana']);
    assert.deepStrictEqual(cmp.extras.map(d => d.disciplina), ['Arte']);

    // dois laboratórios: o 1 para as turmas maiores, o 2 para as menores
    const rec = [{ recurso: 'Lab. Informática', simultaneas: 1 }, { recurso: 'Lab. Informática 2', simultaneas: 1 }, { recurso: 'Tablets', simultaneas: 1 }, { recurso: 'Chromebooks', simultaneas: 1 }];
    const cont = { '6A': 38, '6B': 36, '7A': 22, '7B': 20 };
    assert.deepStrictEqual(H.escolherLab('6A', cont, rec), { preferido: 'Lab. Informática', alternativas: ['Lab. Informática 2'] });
    assert.deepStrictEqual(H.escolherLab('7B', cont, rec), { preferido: 'Lab. Informática 2', alternativas: ['Lab. Informática'] });
    assert.strictEqual(H.escolherLab('6A', cont, [{ recurso: 'Lab. Informática' }]), null, 'um laboratório só');

    // Auto-Preencher: lab preferido ocupado → usa o outro; grade inicial é mantida
    const cfg = { recursos: rec, disciplinas: [] };
    const outras = [{ turno: 'Manhã', turma: '6B', dia: 'Segunda', aula: '1ª', disciplina: 'EDC Pro/Rob', professor: 'Lia', local: 'Lab. Informática' }];
    const pedidas = [{ disciplina: 'EDC Pro/Rob', professor: 'Caio', local: 'Lab. Informática', alternativas: ['Lab. Informática 2'] }];
    const gi = H.gradeVazia();
    gi.Terça['5ª'] = { disciplina: 'Matemática', professor: 'Ana', local: '' };
    // força Segunda 1ª: todo o resto do Caio ocupado por hora-atividade
    const haCaio = [];
    H.DIAS.forEach(d => H.AULAS.forEach(a => { if (!(d === 'Segunda' && a === '1ª')) haCaio.push({ professor: 'Caio', dia: d, aula: a, turno: 'Manhã' }); }));
    const r = H.distribuirAulas(pedidas, { turma: '6A', turno: 'Manhã', outras, todasDoProfessor: [], cfg, professores: [], horasAtividade: haCaio, gradeInicial: gi });
    assert.strictEqual(r.sobraram.length, 0);
    assert.strictEqual(r.grade.Segunda['1ª'].local, 'Lab. Informática 2', 'Lab. 1 ocupado: vai para o Lab. 2');
    assert.strictEqual(r.grade.Terça['5ª'].disciplina, 'Matemática', 'aula já colocada continua');
    assert.strictEqual(gi.Segunda['1ª'].disciplina, '', 'não altera a grade original');
    console.log('✔ atribuição do mapa → horário (bandeja, divergências, dois laboratórios)');
}
{
    // Sala de Recursos (grupos SRM) e PAEE
    const cfgS = H.comLabRobotica({ recursos: [{ recurso: 'Lab. Informática', simultaneas: 1 }], disciplinas: [] });
    assert(H.ehContraturno('SRM-T1') && H.ehSRM('srm-m2') && !H.ehSRM('ROB-2A-M'));
    assert.strictEqual(H.turnoContraturno('SRM-M1'), 'Manhã'); assert.strictEqual(H.turnoContraturno('SRM-T2'), 'Tarde');
    assert.strictEqual(H.recursoDoLocal('Sala de Recursos', cfgS.recursos), 'Sala de Recursos');
    assert.strictEqual(H.recursoDoLocal('Sala 12', cfgS.recursos), '', 'sala comum continua sem recurso');
    const a1 = H.aulasContraturno({ codigo: 'SRM-T1', aulas: 2, professor: 'Lia' }, cfgS);
    assert(a1.every(a => a.disciplina === 'Sala de Recursos' && a.local === 'Sala de Recursos'));
    const r1 = H.distribuirAulas(a1, { turma: 'SRM-T1', turno: 'Tarde', outras: [], todasDoProfessor: [], cfg: cfgS, professores: [{ nome: 'Lia', geminadas: 'Sim' }], horasAtividade: [] });
    const ocup = []; H.DIAS.forEach(d => H.AULAS.forEach(a => { const c = r1.grade[d][a]; if (c.disciplina) ocup.push({ turno: 'Tarde', turma: 'SRM-T1', dia: d, aula: a, disciplina: c.disciplina, professor: c.professor, local: c.local }); }));
    const r2 = H.distribuirAulas(H.aulasContraturno({ codigo: 'SRM-T2', aulas: 2, professor: 'Bia' }, cfgS), { turma: 'SRM-T2', turno: 'Tarde', outras: ocup, todasDoProfessor: ocup, cfg: cfgS, professores: [{ nome: 'Bia', geminadas: 'Sim' }], horasAtividade: [] });
    H.DIAS.forEach(d => H.AULAS.forEach(a => assert(!(r2.grade[d][a].disciplina && ocup.some(o => o.dia === d && o.aula === a)), 'uma turma por vez na Sala de Recursos')));
    const g = H.gradeVazia();
    g.Segunda['1ª'] = { disciplina: 'Matemática', professor: 'Ana', local: '', professor_apoio: '' };
    g.Segunda['2ª'] = { disciplina: 'Arte', professor: 'Rui', local: '', professor_apoio: 'Outro' };
    assert.strictEqual(H.colocarApoioEmTodas(g, 'Paula'), 1);
    assert.strictEqual(g.Segunda['1ª'].professor_apoio, 'Paula'); assert.strictEqual(g.Segunda['2ª'].professor_apoio, 'Outro'); assert.strictEqual(g.Terça['1ª'].professor_apoio, '');
    console.log('✔ Sala de Recursos (uma turma por vez) e PAEE como apoio');
}
{
    // Mapa real: turma dividida (2 professores ao mesmo tempo), aulas não presenciais e contraturno da Formação de Docentes
    const estado = {
        grupos: [{ nome: 'Ens. Fund. Manhã', turmas: ['6A'] }, { nome: 'Form. Docente – Manhã', turmas: ['1FD'] }],
        disciplinas: [{ id: 'L', nome: 'Leitura RecPort' }, { id: 'P', nome: 'PRATIC FORM' }, { id: 'I', nome: 'Educ Inclus' }, { id: 'M', nome: 'Mat.' }],
        professores: [{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Bia' }, { id: 'c', nome: 'Caio' }],
        celulas: [
            { turma: '6A', disciplina: 'L', partes: [{ rotulo: '2', aulas: 2, professor: 'a' }, { rotulo: '2', aulas: 2, professor: 'b' }] },
            { turma: '6A', disciplina: 'M', partes: [{ rotulo: '3+2', aulas: 3, professor: 'c' }, { rotulo: '2', aulas: 2 }] },
            { turma: '1FD', disciplina: 'P', partes: [{ rotulo: '5p 3np', aulas: 8, professor: 'a' }, { rotulo: '5p 3np', aulas: 8, professor: 'b' }] },
            { turma: '1FD', disciplina: 'I', partes: [{ rotulo: '2p', aulas: 2 }, { rotulo: '1p', aulas: 1, obs: 'tarde' }] }
        ]
    };
    const at = H.aulasDoMapa(estado, '6A', []);
    assert.deepStrictEqual(at.map(a => a.disciplinaMapa + ':' + a.aulas + ':' + a.professor + (a.professor2 ? '+' + a.professor2 : '')), ['Leitura RecPort:2:Ana+Bia', 'Mat.:3:Caio', 'Mat.:2:'], 'turma dividida conta uma vez; 3+2 continua em sequência');
    const fd = H.aulasDoMapa(estado, '1FD', []);
    assert.strictEqual(fd[0].aulas, 5, '3 aulas não presenciais ficam fora da grade');
    assert(fd[2].contraturno && !fd[1].contraturno, 'parte "tarde" de turma da manhã vai para o contraturno');
    assert(fd[0].contraturno, 'Prática de Formação (estágio) vai sempre para o contraturno');
    assert.strictEqual(H.turnoNoMapa(estado, '1fd'), 'Manhã');
    const ag = { grupos: [{ nome: 'Téc. Agronegócio – Manhã', turmas: ['1AGRO', '1NEM'] }], disciplinas: [{ id: 'E', nome: 'L. Espanhola' }],
        celulas: [{ turma: '1AGRO', disciplina: 'E', partes: [{ rotulo: '4', aulas: 4 }] }, { turma: '1NEM', disciplina: 'E', partes: [{ rotulo: '2', aulas: 2 }] }] };
    assert(H.aulasDoMapa(ag, '1AGRO', [])[0].contraturno && !H.aulasDoMapa(ag, '1NEM', [])[0].contraturno, 'Espanhol no contraturno só no Agronegócio');
    assert.deepStrictEqual(H.aulasParaTurno(fd, true, null).map(a => a.disciplina), ['PRATIC FORM', 'PRATIC FORM', 'PRATIC FORM', 'PRATIC FORM', 'PRATIC FORM', 'Educ Inclus']);

    // os dois professores precisam estar livres: Bia já está no 7A na Segunda 1ª
    const outras = [{ turno: 'Manhã', turma: '7A', dia: 'Segunda', aula: '1ª', disciplina: 'Arte', professor: 'Bia', local: '' }];
    const r = H.distribuirAulas(H.expandirAtribuidas([at[0]]), { turma: '6A', turno: 'Manhã', outras, todasDoProfessor: outras, cfg: { recursos: [], disciplinas: [] }, professores: [{ nome: 'Ana' }, { nome: 'Bia' }], horasAtividade: [] });
    assert.strictEqual(r.sobraram.length, 0);
    assert.strictEqual(r.grade.Segunda['1ª'].disciplina, '', 'não coloca onde a segunda professora está ocupada');
    H.DIAS.forEach(d => H.AULAS.forEach(a => { const c = r.grade[d][a]; if (c.disciplina) assert.strictEqual(c.professor_apoio, 'Bia'); }));

    // mais de 30 aulas: o excesso vai para o contraturno, conforme o que já está na grade do turno
    const muitas = [{ disciplina: 'X', professor: '', aulas: 32 }];
    assert.strictEqual(H.aulasParaTurno(muitas, false, null).length, 32);
    assert.strictEqual(H.aulasParaTurno(muitas, true, null).length, 2);

    // tamanho das turmas de 2027 pela turma de origem
    assert.deepStrictEqual(H.contagemDoAnoSeguinte(['6A', '8A', '2FD', '3ANEM'], { '7A': 30, '1FD': 20, '2NEM': 40 }), { '8A': 30, '2FD': 20, '3ANEM': 40 });

    // mapa 2026 completo com dois laboratórios: tudo cabe (turno + contraturno da FD)
    const base = require('../dados/mapa-distribuicao-2026.json');
    const turmas = [].concat(...base.grupos.map(g => g.turmas));
    const cfgL = H.comLabRobotica({ recursos: [{ recurso: 'Lab. Informática 1', simultaneas: 1 }, { recurso: 'Lab. Informática 2', simultaneas: 1 }], disciplinas: [] });
    let todas = [];
    const rodar = (t, turno, noContra) => {
        const gT = H.gradeVazia(); todas.filter(h => h.turma === t && h.turno === H.turnoNoMapa(base, t)).forEach(h => { gT[h.dia][h.aula] = h; });
        const aulas = H.aulasParaTurno(H.aulasDoMapa(base, t, []), noContra, noContra ? gT : null);
        aulas.forEach(a => { if (/^EDC/.test(a.disciplina)) { a.local = 'Lab. Informática 1'; a.alternativas = ['Lab. Informática 2']; } });
        const rr = H.distribuirAulas(aulas, { turma: t, turno, outras: todas, todasDoProfessor: todas, cfg: cfgL, professores: [], horasAtividade: [] });
        assert(rr.sobraram.length <= (noContra ? 0 : Math.max(0, aulas.length - 30)), t + ' coube');
        H.DIAS.forEach(d => H.AULAS.forEach(a => { const c = rr.grade[d][a]; if (c.disciplina) todas.push(Object.assign({ turno, turma: t, dia: d, aula: a }, c)); }));
    };
    turmas.forEach(t => rodar(t, H.turnoNoMapa(base, t), false));
    turmas.forEach(t => rodar(t, H.turnoNoMapa(base, t) === 'Manhã' ? 'Tarde' : 'Manhã', true));
    assert.strictEqual(todas.filter(h => h.turno !== H.turnoNoMapa(base, h.turma)).length, 17, 'Prática de Formação (5 por turma) + 2 partes "tarde" no contraturno');
    assert(todas.filter(h => /PRATIC/.test(h.disciplina)).every(h => h.turno !== H.turnoNoMapa(base, h.turma)), 'estágio sempre no contraturno');
    assert.strictEqual(todas.length, 645);
    console.log('✔ turma dividida, aulas não presenciais, contraturno da FD e mapa 2026 inteiro');
}
console.log('HORÁRIOS: TODOS OS TESTES PASSARAM —', escola.length, 'aulas distribuídas sem conflito');

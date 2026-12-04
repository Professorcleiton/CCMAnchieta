// node tests/test-calendario.js — calendário escolar 2026/2027
const assert = require('assert');
const C = require('../calendario.js');
const c26 = C.registrar(require('../dados/calendario-2026.json'));
const c27 = C.registrar(require('../dados/calendario-2027.json'));

// a contagem de dias letivos bate com a resolução (menos os feriados municipais que caem em dia de semana)
const letivos = (cal, t) => { let n = 0, d = new Date(t.inicio + 'T12:00'); const f = new Date(t.fim + 'T12:00'); while (d <= f) { const iso = d.toISOString().slice(0, 10); if (C.infoDia(iso).letivo) n++; d.setDate(d.getDate() + 1); } return n; };
const municipaisNoTri = (cal, t) => cal.dias.filter(d => d.tipo === 'feriado-municipal' && d.data >= t.inicio && d.data <= t.fim && ![0, 6].includes(new Date(d.data + 'T12:00').getDay())).length;
[c26, c27].forEach(cal => cal.trimestres.forEach(t => assert.strictEqual(letivos(cal, t) + municipaisNoTri(cal, t), t.diasLetivos, cal.ano + ' ' + t.n + 'º trimestre')));

assert.deepStrictEqual([C.infoDia('2027-02-09').letivo, C.infoDia('2027-02-09').tipo], [false, 'recesso'], 'carnaval');
assert.strictEqual(C.infoDia('2027-05-13').tipo, 'feriado-municipal');
assert.strictEqual(C.infoDia('2027-02-02').tipo, 'planejamento');
assert.strictEqual(C.infoDia('2027-02-04').letivo, true);
assert.strictEqual(C.infoDia('2027-02-06').tipo, 'fim-de-semana');
assert.strictEqual(C.infoDia('2027-12-23').tipo, 'ferias', 'depois do fim das aulas');
assert.strictEqual(C.infoDia('2027-03-10').trimestre, 1);

assert.strictEqual(C.trimestrePara('2027-05-11'), 1, 'entre o 1º e o 2º: ainda o 1º');
assert.strictEqual(C.trimestrePara('2027-05-12'), 2);
assert.strictEqual(C.trimestrePara('2027-01-15'), 1);
assert.strictEqual(C.trimestrePara('2026-12-04'), 3);
assert.strictEqual(C.trimestrePara('2026-12-20'), 3);

const p = C.proximas('2027-07-01', 30);
assert(p.some(x => x.nome === 'Recesso escolar (julho)' && x.data === '2027-07-08' && x.ate === '2027-07-21'), 'recesso agrupado');
assert(p.some(x => x.tipo === 'planejamento'));
assert.deepStrictEqual(C.proximas('2026-12-04', 20).map(x => x.nome).slice(0, 2), ['Fim do 3º trimestre', 'Término das aulas']);
console.log('CALENDÁRIO: TODOS OS TESTES PASSARAM');

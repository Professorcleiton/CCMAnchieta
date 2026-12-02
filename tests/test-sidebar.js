// node tests/test-sidebar.js — agrupamento das turmas na barra lateral (script.js)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const fonte = fs.readFileSync(path.join(__dirname, '..', 'script.js'), 'utf8');
const ini = fonte.indexOf('function grupoDaTurma(');
const fim = fonte.indexOf('\nlet grupoAbertoSidebar');
const grupoDaTurma = new Function(fonte.slice(ini, fim) + '\nreturn grupoDaTurma;')();

const g = (n, c) => grupoDaTurma(n, c).titulo;
assert.strictEqual(g('6º Ano A', '6A'), '6º ano');
assert.strictEqual(g('9º Ano C', '9C'), '9º ano');
assert.strictEqual(g('7º ANO B'), '7º ano', 'sem código, pelo nome');
assert.strictEqual(g('1º Ano NEM', '1NEM'), 'Ensino Médio IF LGG');
assert.strictEqual(g('3º Ano A NEM', '3ANEM'), 'Ensino Médio IF LGG');
assert.strictEqual(g('1ª Série Formação de Docentes', '1FD'), 'Formação de Docentes');
assert.strictEqual(g('2º Ano AGRO', '2AGRO'), 'Téc. Agronegócio');
assert.strictEqual(g('ROBOTICA PARANA EF 3ª Série - Manhã - A', ''), 'Robótica (contraturno)');
assert.strictEqual(g('Sem Turma', ''), 'Outras turmas');
const ordem = ['ROBOTICA EF 1ª', '1º Ano NEM', '9º Ano A', '6º Ano B', '1º FD', '1º AGRO'].map(n => grupoDaTurma(n, ''))
    .sort((a, b) => a.ordem - b.ordem).map(x => x.titulo);
assert.deepStrictEqual(ordem, ['6º ano', '9º ano', 'Ensino Médio IF LGG', 'Formação de Docentes', 'Téc. Agronegócio', 'Robótica (contraturno)']);
console.log('BARRA LATERAL: TODOS OS TESTES PASSARAM');

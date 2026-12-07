const assert = require('assert');
const A = require('../alunos-importar-nucleo.js');
const l = A.lerLista([
    'SECRETARIA DE ESTADO DA EDUCAÇÃO',
    'Nº CGM Nome do Aluno Data Nasc. Sexo Situação',
    '1 1234567890 ANA TESTE DA SILVA 12/03/2015 F Matriculado',
    '2 2234567890 BRUNO EXEMPLO SOUZA 01/01/2015 M Transferido',
    '3 3234567890 CAIO MODELO LIMA 02/02/2015 M',
    '4234567890;Duda Fictícia Rocha',
    'EVA PADRÃO NUNES',
    'ANA TESTE DA SILVA',
    'Página 1 de 2'
].join('\n'));
assert.deepStrictEqual(l.map(a => a.id + '|' + a.nome + '|' + a.situacao), [
    '1234567890|ANA TESTE DA SILVA|', '2234567890|BRUNO EXEMPLO SOUZA|Transferido', '3234567890|CAIO MODELO LIMA|',
    '4234567890|DUDA FICTÍCIA ROCHA|', '|EVA PADRÃO NUNES|'
]);
const c = A.conferir(l, [{ id: '9', nome: 'Caio Modelo Lima', codigo: '6A' }, { id: '4234567890', nome: 'OUTRA PESSOA TESTE', codigo: '7B' }]);
assert.deepStrictEqual(c.map(a => a.estado), ['novo', 'saiu', 'cadastrado', 'id', 'novo']);
assert.strictEqual(c[2].turmaAtual, '6A');
console.log('IMPORTAR ALUNOS: TODOS OS TESTES PASSARAM');

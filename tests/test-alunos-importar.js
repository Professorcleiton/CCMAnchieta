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
{
    const lidos = A.lerLista([
        '1 1111111111 ANA TESTE DA SILVA',              // já está no 6A
        '2 2222222222 BRUNO EXEMPLO SOUZA',             // está no 6B → mover
        '3 3333333333 CARLA MODELO PEREIRA',            // nova
        '4 4444444444 DIEGO FICTICIO ROCHA Transferido',// sai
        '5 5555555555 ELISA PADRAO NUNES DOS SANTOS',   // nome mudou (mesmo CGM)
        '6 MARIA CLARA DOS SANTOS SANT'                 // nome cortado pela SEED
    ].join('\n'));
    const cad = [
        { id: '1111111111', nome: 'ANA TESTE DA SILVA', codigo: '6A' },
        { id: '', nome: 'BRUNO EXEMPLO SOUZA', codigo: '6B' },
        { id: '', nome: 'DIEGO FICTICIO ROCHA', codigo: '6A' },
        { id: '5555555555', nome: 'ELISA PADRAO NUNES', codigo: '6A' },
        { id: '', nome: 'MARIA CLARA DOS SANTOS SANTANA', codigo: '6A' },
        { id: '', nome: 'FABIO SUMIDO LEAL', codigo: '6A' }
    ];
    const g = A.comparar(lidos, cad, '6A');
    assert.deepStrictEqual(g.fica.map(x => x.nome), ['ANA TESTE DA SILVA']);
    assert.deepStrictEqual(g.mover.map(x => x.nome + '<' + x.de), ['BRUNO EXEMPLO SOUZA<6B']);
    assert.deepStrictEqual(g.entrar.map(x => x.nome), ['CARLA MODELO PEREIRA']);
    assert.deepStrictEqual(g.parecido.map(x => x.lido + '=' + x.nome + ':' + x.como), ['ELISA PADRAO NUNES DOS SANTOS=ELISA PADRAO NUNES:cgm', 'MARIA CLARA DOS SANTOS SANT=MARIA CLARA DOS SANTOS SANTANA:cortado']);
    assert.deepStrictEqual(g.sair.map(x => x.nome + ':' + x.marcado), ['DIEGO FICTICIO ROCHA:true', 'FABIO SUMIDO LEAL:false'], 'transferido marcado; ausente da lista desmarcado');
    console.log('✔ comparar a lista da SEED com a turma do SIGA');
}

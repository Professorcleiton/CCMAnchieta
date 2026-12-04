// node tests/test-contraturno.js — leitura do "Resumo do Registro de Classe" e ligação com o cadastro
const assert = require('assert');
const N = require('../contraturno-nucleo.js');

// Mesmo formato do PDF da SEED (nomes fictícios)
const pdf = `ANO LETIVO: 2026-1
null ESTADO DO PARANÁ
ANCHIETA, C E C-M-EF M P SECRETARIA DE ESTADO DA EDUCAÇÃO
ROBOTICA PARANA EF RESUMO DO REGISTRO DE CLASSE
SERIAÇÃO: 2ª Série
Manhã TURMA: A 1º Trimestre² 2º Trimestre² 3º Trimestre¹ RESUMO
ROBOTICA PRIMEIROS PASSOS
Saldo Total
NOME DO ALUNO MOV EXC Nº Nota Faltas Nota Faltas Nota Faltas
Aprov. Faltas
ANA BEATRIZ DOS SANTOS 1 10.0 0 10.0 0 10.0 0 12.0
BRUNO HENRIQUE LIMA 2 9.5 2 7.5 4 10.0 0 9.0
CAIO AUGUSTO PEREIRA Trans 3 0.0 0 0 0
ÍTALO MIGUEL DO CARMO 4 8.5 0 10.0 2 10.0 0 10.5
JÚLIA SOUZA D'ÁVILA 5 9.5 0 10.0 0 10.0 0 11.5
¹ Nota e Faltas calculadas no Sistema Registro de Classe
quarta-feira, 02 dezembro 2026 15:02:38 Impresso por: FULANO Página 1 de 1`;

const r = N.lerResumoSEED(pdf);
assert.strictEqual(r.ano, 2026);
assert.strictEqual(r.codigo, 'ROB-2A-M');
assert.strictEqual(r.turno, 'Manhã');
assert.strictEqual(r.nome, 'ROBOTICA PARANA EF 2ª Série - Manhã - A');
assert.deepStrictEqual(r.alunos.map(a => a.nome), ['ANA BEATRIZ DOS SANTOS', 'BRUNO HENRIQUE LIMA', 'CAIO AUGUSTO PEREIRA', 'ÍTALO MIGUEL DO CARMO', "JÚLIA SOUZA D'ÁVILA"]);
assert.strictEqual(r.alunos[2].situacao, 'Transferido');
assert.strictEqual(N.lerResumoSEED(pdf.replace('CAIO AUGUSTO PEREIRA Trans 3','CAIO AUGUSTO PEREIRA Rema 3')).alunos[2].situacao, 'Remanejado');
assert(r.alunos.filter(a => a.situacao === 'Ativo').length === 4);

// tarde, turma B, ensino médio
assert.strictEqual(N.lerResumoSEED(pdf.replace('Manhã TURMA: A', 'Tarde TURMA: B')).codigo, 'ROB-2B-T');
assert.strictEqual(N.codigoDoNome('ROBOTICA PARANA EM 1ª Série - Manhã - A'), 'ROB-EM1A-M');
assert.strictEqual(N.codigoDoNome('ROBOTICA PARANA EF 4ª Série - Tarde - A - 2642299'), 'ROB-4A-T');
assert.strictEqual(N.rotulo('ROB-EM1A-M'), 'Robótica EM 1ªA Manhã');
assert.strictEqual(N.destinoSugerido('ROB-3A-T'), 'ROB-4A-T');
assert.strictEqual(N.destinoSugerido('ROB-4A-T'), '', '4ª série termina');
assert.strictEqual(N.destinoSugerido('ROB-EM3A-M'), '');

// ligação com o cadastro (o mesmo aluno da turma regular)
const cadastro = [
    { nome: 'ANA BEATRIZ DOS SANTOS', turma: '7B' },
    { nome: 'BRUNO HENRIQUE DE LIMA', turma: '6A' },          // "DE" a mais
    { nome: 'ITALO MIGUEL DO CARMO', turma: '8A' },           // sem acento
    { nome: 'JULIA SOUZA DAVILA', turma: '7A' },
    { nome: 'JULIA SOUZA MARTINS', turma: '9A' },
    { nome: 'CAIO AUGUSTO PEREIRA', turma: '6B' }
];
const c = N.casarAlunos(r.alunos, cadastro);
assert.deepStrictEqual(c.map(x => x.confianca), ['exato', 'exato', 'exato', 'exato', 'exato']);
assert.strictEqual(c[4].oficial, 'JULIA SOUZA DAVILA', "D'ÁVILA = DAVILA");
assert.strictEqual(c[1].oficial, 'BRUNO HENRIQUE DE LIMA', 'ignora DE/DA/DOS');
assert.strictEqual(c[3].oficial, 'ITALO MIGUEL DO CARMO'); assert.strictEqual(c[3].turma, '8A');
assert.strictEqual(c[2].situacao, 'Transferido');
const sem = N.casarAlunos([{ nome: 'JULIA SOUZA' }], cadastro)[0];
assert.strictEqual(sem.confianca, 'nenhum', 'dois parecidos: não escolhe sozinho'); assert.strictEqual(sem.candidatos.length, 2, 'sugere os dois');
const p = N.casarAlunos([{ nome: 'BRUNO LIMA' }], cadastro)[0];
assert.strictEqual(p.confianca, 'parecido'); assert.strictEqual(p.oficial, 'BRUNO HENRIQUE DE LIMA');
assert.strictEqual(N.casarAlunos([{ nome: 'ZECA URUBU' }], cadastro)[0].confianca, 'nenhum');
// nome cortado pela SEED
const cortado = N.casarAlunos([{ nome: 'MARIA CLARA DOS SANTOS SANTANA DA' }], [{ nome: 'MARIA CLARA DOS SANTOS SANTANA DA SILVA', turma: '9A' }, { nome: 'MARIA CLARA LIMA', turma: '6A' }])[0];
assert.strictEqual(cortado.confianca, 'exato'); assert.strictEqual(cortado.oficial, 'MARIA CLARA DOS SANTOS SANTANA DA SILVA');

// linhas do pdf.js: itens soltos com x/y
const itens = [{ str: '1', x: 300, y: 500 }, { str: 'ANA BEATRIZ DOS SANTOS', x: 40, y: 500.6 }, { str: 'Nº', x: 300, y: 520 }, { str: 'NOME DO ALUNO', x: 40, y: 520 }];
assert.strictEqual(N.linhasDoPdf(itens), 'NOME DO ALUNO Nº\nANA BEATRIZ DOS SANTOS 1');
console.log('CONTRATURNO: TODOS OS TESTES PASSARAM');
{
    const N = require('../contraturno-nucleo.js');
    const assert = require('assert');
    assert(N.ehSRM('SRM-M1') && !N.ehSRM('ROB-2A-M'));
    assert.strictEqual(N.rotulo('SRM-T2'), 'Sala de Recursos Tarde 2');
    assert.strictEqual(N.destinoSugerido('SRM-M1'), 'SRM-M1');
    console.log('✔ Sala de Recursos no núcleo');
}

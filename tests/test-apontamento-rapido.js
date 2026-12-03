// Testes do apontamento rápido: lista padrão (LGPD) e normalização da aba da planilha.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const raiz = path.join(__dirname, '..');
let ok = 0; const t = (n, f) => { f(); ok++; console.log('✔', n); };

const lista = JSON.parse(fs.readFileSync(path.join(raiz, 'dados/apontamentos-prontos.json'), 'utf8'));
t('lista tem os setores esperados', () => {
    ['meivs', 'direcao', 'pedagogico', 'adm'].forEach(s => assert(Array.isArray(lista.setores[s]) && lista.setores[s].length, s));
    assert(lista.complementos.length >= 4);
});
t('nenhum texto pronto contém nome próprio ou dado de aluno (LGPD)', () => {
    const todos = Object.values(lista.setores).flat().map(i => i.texto).concat(lista.complementos.map(c => c.texto));
    todos.forEach(x => {
        assert(!/[A-ZÁÉÍÓÚ]{3,}\s+[A-ZÁÉÍÓÚ]{3,}/.test(x.replace(/CCM/g, '')), 'parece nome: ' + x);
        assert(x.length < 140, 'texto longo: ' + x);
    });
    assert(/nomes/i.test(lista.aviso));
});
t('item de FD é restrito a turmas FD', () => {
    const fd = lista.setores.direcao.filter(i => /regência/.test(i.texto));
    assert(fd.length === 1 && fd[0].so === 'FD');
});

// carrega o script num DOM mínimo só para testar a normalização de setor
const sandbox = { window: {}, document: { readyState: 'loading', addEventListener() {} }, fetch: async () => ({ json: async () => lista }) };
sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(raiz, 'apontamento-rapido.js'), 'utf8'), sandbox);
t('setores da aba Apontamentos_Prontos são reconhecidos', () => {
    const n = sandbox.aprNormalizarSetor;
    assert.strictEqual(n("MEIV'S"), 'meivs');
    assert.strictEqual(n('Professores'), 'direcao');
    assert.strictEqual(n('Pedagógico'), 'pedagogico');
    assert.strictEqual(n('ADM'), 'adm');
    assert.strictEqual(n('Complemento'), 'complemento');
    assert.strictEqual(n('Setor'), '');     // cabeçalho é ignorado
    assert.strictEqual(n(''), '');
});
t('mensagem do WhatsApp não leva o texto do apontamento', () => {
    const m = sandbox.aprMensagemWhatsApp('MARIA APARECIDA', 'JOÃO DA SILVA', new Date(2026, 11, 3));
    assert.strictEqual(m, 'CCM Anchieta: olá, Maria! Há um novo registro escolar de João em 03/12. Veja os detalhes no app SIGA: https://www.ccmanchieta.com.br/painel-responsavel.html');
    assert(!/SILVA/.test(m), 'só o primeiro nome do aluno');
    const l = sandbox.aprLinkWhatsApp('5544999998888', m);
    assert(l.startsWith('https://wa.me/5544999998888?text=CCM%20Anchieta'));
});
console.log(`\n${ok} testes ok`);

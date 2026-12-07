/**
 * =====================================================================
 *  SIGA — Importar alunos em lote (6º ano novo, matrículas de início de ano)
 * =====================================================================
 *  Rotas (seguranca.gs), só direção (nível 4):
 *    GET  ?aba=alunos_importar   → ano letivo, turmas do ano (mesmo as vazias) e alunos já cadastrados
 *    POST ALU_IMPORTAR { turma_codigo, turma_nome, alunos: [{ id, nome }] }
 *    POST ALU_SINCRONIZAR { turma_codigo, turma_nome, entrar: [{id, nome}], mover: [{nome}],
 *                           renomear: [{de, para, id}], sair: [{nome, motivo}] }
 *         Atualiza a turma conforme a lista da SEED. Quem sai vai para a aba "Alunos_Saidas"
 *         (data, ID, nome, turma, motivo, por) antes de sair da aba Alunos.
 *
 *  Grava na aba "Alunos" no mesmo formato do "Adicionar Novo Aluno":
 *    A ID | B Nome | C Turma (nome) | D Código | E Situação
 *  Pula quem já está cadastrado (mesmo ID ou mesmo nome) e devolve a lista.
 * =====================================================================
 */
function ALU_txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function ALU_cod_(v) { return ALU_txt_(v).toUpperCase().replace(/\s+/g, ''); }
function ALU_norm_(s) { return ALU_txt_(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').toUpperCase(); }
function ALU_ano_() { return typeof VIR_anoAtual_ === 'function' ? VIR_anoAtual_() : new Date().getFullYear(); }

function ALU_nomeSugerido_(c) {
  if (typeof VIR_nomeSugerido_ === 'function') return VIR_nomeSugerido_(c);
  var m = ALU_cod_(c).match(/^(\d)([A-Z])$/);
  return m ? m[1] + 'º Ano ' + m[2] : c;
}

/** GET alunos_importar */
function ALU_dados_() {
  var ano = ALU_ano_();
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Alunos');
  var linhas = aba ? aba.getDataRange().getValues().slice(1) : [];
  var alunos = [], porTurma = {}, nomeTurma = {};
  linhas.forEach(function (l) {
    var nome = ALU_txt_(l[1]);
    if (!nome) return;
    var c = ALU_cod_(l[3]);
    alunos.push({ id: ALU_txt_(l[0]), nome: nome, codigo: c });
    if (c) { porTurma[c] = (porTurma[c] || 0) + 1; if (!nomeTurma[c]) nomeTurma[c] = ALU_txt_(l[2]); }
  });
  // turmas do ano letivo salvas na Virada (inclui as que ainda não têm alunos, como o 6º novo)
  var turmas = [], vistas = {};
  var salvas = typeof VIR_lerTurmasSalvas_ === 'function' ? VIR_lerTurmasSalvas_(ano) : [];
  salvas.filter(function (t) { return t.ativa !== false; }).forEach(function (t) {
    vistas[t.codigo] = true;
    turmas.push({ codigo: t.codigo, nome: t.nome || ALU_nomeSugerido_(t.codigo), turno: t.turno || '', alunos: porTurma[t.codigo] || 0 });
  });
  Object.keys(porTurma).forEach(function (c) {
    if (vistas[c] || /^(ROB|SRM-)/.test(c)) return;
    turmas.push({ codigo: c, nome: nomeTurma[c] || ALU_nomeSugerido_(c), turno: '', alunos: porTurma[c] });
  });
  turmas.sort(function (a, b) {
    var ma = /(NEM|FD|AGRO)$/.test(a.codigo) ? 1 : 0, mb = /(NEM|FD|AGRO)$/.test(b.codigo) ? 1 : 0;
    return ma - mb || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0);
  });
  return { status: 'success', ano: ano, turmasDaVirada: salvas.length > 0, turmas: turmas, alunos: alunos };
}

/** POST ALU_IMPORTAR */
function ALU_importar_(sessao, corpo) {
  var codigo = ALU_cod_(corpo.turma_codigo);
  if (!/^[0-9A-Z-]{2,12}$/.test(codigo) || /^(ROB|SRM-)/.test(codigo)) return { status: 'error', message: 'Turma inválida.' };
  var nomeTurma = ALU_txt_(corpo.turma_nome) || ALU_nomeSugerido_(codigo);
  var lista = Array.isArray(corpo.alunos) ? corpo.alunos : [];
  if (!lista.length) return { status: 'error', message: 'Nenhum aluno na lista.' };
  if (lista.length > 80) return { status: 'error', message: 'Mande no máximo 80 alunos por vez (uma turma).' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Alunos');
    if (!aba) return { status: 'error', message: 'Aba Alunos não encontrada.' };
    var existentes = aba.getDataRange().getValues().slice(1);
    var ids = {}, nomes = {};
    existentes.forEach(function (l) {
      if (ALU_txt_(l[0])) ids[ALU_txt_(l[0])] = ALU_txt_(l[1]);
      if (ALU_txt_(l[1])) nomes[ALU_norm_(l[1])] = ALU_cod_(l[3]) || '?';
    });
    var novas = [], pulados = [];
    lista.forEach(function (a) {
      var nome = ALU_txt_(a && a.nome).replace(/\s+/g, ' ').toUpperCase();
      var id = ALU_txt_(a && a.id).replace(/\D/g, '');
      if (nome.split(' ').length < 2) { if (nome) pulados.push({ nome: nome, motivo: 'nome incompleto' }); return; }
      if (nomes[ALU_norm_(nome)]) { pulados.push({ nome: nome, motivo: 'já cadastrado em ' + nomes[ALU_norm_(nome)] }); return; }
      if (id && ids[id]) { pulados.push({ nome: nome, motivo: 'ID ' + id + ' já é de ' + ids[id] }); return; }
      novas.push([id, nome, nomeTurma, codigo, 'Ativo']);
      nomes[ALU_norm_(nome)] = codigo;
      if (id) ids[id] = nome;
    });
    if (novas.length) aba.getRange(aba.getLastRow() + 1, 1, novas.length, 5).setValues(novas);
  } finally {
    lock.releaseLock();
  }
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'ALU_IMPORTAR', codigo + ': ' + novas.length + ' alunos');
  return { status: 'success', turma: codigo, gravados: novas.length, pulados: pulados };
}

/** POST ALU_SINCRONIZAR: atualizar a turma pela lista da SEED (só o que a direção marcou). */
function ALU_sincronizar_(sessao, corpo) {
  var codigo = ALU_cod_(corpo.turma_codigo);
  if (!/^[0-9A-Z-]{2,12}$/.test(codigo) || /^(ROB|SRM-)/.test(codigo)) return { status: 'error', message: 'Turma inválida.' };
  var nomeTurma = ALU_txt_(corpo.turma_nome) || ALU_nomeSugerido_(codigo);
  var lista = function (k) { return Array.isArray(corpo[k]) ? corpo[k].slice(0, 80) : []; };
  var entrar = lista('entrar'), mover = lista('mover'), renomear = lista('renomear'), sair = lista('sair');
  var r = { status: 'success', turma: codigo, entraram: 0, movidos: 0, renomeados: 0, sairam: 0, pulados: [] };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var aba = ss.getSheetByName('Alunos');
    if (!aba) return { status: 'error', message: 'Aba Alunos não encontrada.' };
    var dados = aba.getDataRange().getValues();
    var linhaDe = function (nome) {
      var k = ALU_norm_(nome);
      for (var i = 1; i < dados.length; i++) if (ALU_norm_(dados[i][1]) === k) return i;
      return -1;
    };
    // 1) nome corrigido na SEED (mesma pessoa)
    renomear.forEach(function (x) {
      var i = linhaDe(x.de), para = ALU_txt_(x.para).replace(/\s+/g, ' ').toUpperCase();
      if (i < 0 || para.split(' ').length < 2) { r.pulados.push({ nome: ALU_txt_(x.de), motivo: 'não encontrado para corrigir o nome' }); return; }
      if (linhaDe(para) >= 0 && linhaDe(para) !== i) { r.pulados.push({ nome: para, motivo: 'já existe outro aluno com esse nome' }); return; }
      aba.getRange(i + 1, 2).setValue(para); dados[i][1] = para;
      var id = ALU_txt_(x.id).replace(/\D/g, '');
      if (id && !ALU_txt_(dados[i][0])) { aba.getRange(i + 1, 1).setValue(id); dados[i][0] = id; }
      r.renomeados++;
    });
    // 2) vêm de outra turma
    mover.forEach(function (x) {
      var i = linhaDe(x.nome);
      if (i < 0) { r.pulados.push({ nome: ALU_txt_(x.nome), motivo: 'não encontrado para remanejar' }); return; }
      aba.getRange(i + 1, 3, 1, 2).setValues([[nomeTurma, codigo]]); dados[i][2] = nomeTurma; dados[i][3] = codigo;
      r.movidos++;
    });
    // 3) saem: guarda na aba Alunos_Saidas e tira da lista (de baixo para cima)
    var saidas = ss.getSheetByName('Alunos_Saidas');
    if (sair.length && !saidas) {
      saidas = ss.insertSheet('Alunos_Saidas');
      saidas.getRange(1, 1, 1, 7).setValues([['Data', 'ID', 'Aluno', 'Turma', 'Código', 'Motivo', 'Por']]);
      saidas.setFrozenRows(1);
    }
    var apagar = [];
    sair.forEach(function (x) {
      var i = linhaDe(x.nome);
      if (i < 0 || apagar.indexOf(i) >= 0) { r.pulados.push({ nome: ALU_txt_(x.nome), motivo: 'não encontrado para tirar' }); return; }
      saidas.appendRow([new Date(), dados[i][0], dados[i][1], dados[i][2], dados[i][3], ALU_txt_(x.motivo).slice(0, 120) || 'Atualização pela lista da SEED', sessao.email]);
      apagar.push(i);
    });
    apagar.sort(function (a, b) { return b - a; }).forEach(function (i) { aba.deleteRow(i + 1); dados.splice(i, 1); r.sairam++; });
    // 4) entram
    var ids = {}, nomes = {};
    dados.slice(1).forEach(function (l) { if (ALU_txt_(l[0])) ids[ALU_txt_(l[0])] = ALU_txt_(l[1]); if (ALU_txt_(l[1])) nomes[ALU_norm_(l[1])] = ALU_cod_(l[3]) || '?'; });
    var novas = [];
    entrar.forEach(function (a) {
      var nome = ALU_txt_(a && a.nome).replace(/\s+/g, ' ').toUpperCase(), id = ALU_txt_(a && a.id).replace(/\D/g, '');
      if (nome.split(' ').length < 2) return;
      if (nomes[ALU_norm_(nome)]) { r.pulados.push({ nome: nome, motivo: 'já cadastrado em ' + nomes[ALU_norm_(nome)] }); return; }
      if (id && ids[id]) { r.pulados.push({ nome: nome, motivo: 'CGM ' + id + ' já é de ' + ids[id] }); return; }
      novas.push([id, nome, nomeTurma, codigo, 'Ativo']); nomes[ALU_norm_(nome)] = codigo; if (id) ids[id] = nome;
    });
    if (novas.length) aba.getRange(aba.getLastRow() + 1, 1, novas.length, 5).setValues(novas);
    r.entraram = novas.length;
  } finally {
    lock.releaseLock();
  }
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'ALU_SINCRONIZAR', codigo + ': +' + r.entraram + ' entraram, ' + r.movidos + ' remanejados, ' + r.renomeados + ' nomes corrigidos, ' + r.sairam + ' saíram');
  return r;
}

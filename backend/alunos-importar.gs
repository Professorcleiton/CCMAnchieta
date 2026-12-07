/**
 * =====================================================================
 *  SIGA — Importar alunos em lote (6º ano novo, matrículas de início de ano)
 * =====================================================================
 *  Rotas (seguranca.gs), só direção (nível 4):
 *    GET  ?aba=alunos_importar   → ano letivo, turmas do ano (mesmo as vazias) e alunos já cadastrados
 *    POST ALU_IMPORTAR { turma_codigo, turma_nome, alunos: [{ id, nome }] }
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

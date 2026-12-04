/**
 * =====================================================================
 *  SIGA — Gravar só as disciplinas dos professores (aba "Usuários", coluna J)
 * =====================================================================
 *  Usado pela Central de Distribuição em "Preencher pelas aulas atuais":
 *  grava a coluna Disciplinas de vários usuários de uma vez, sem tocar nas
 *  outras colunas (senha, nível, data de nascimento...).
 *
 *  Rota (seguranca.gs): POST USU_DISCIPLINAS { itens: [{ email, disciplinas }] }  (nível 4)
 * =====================================================================
 */
function USU_salvarDisciplinas_(sessao, corpo) {
  var itens = Array.isArray(corpo.itens) ? corpo.itens : [];
  if (!itens.length) return { status: 'error', message: 'Nada para gravar.' };
  if (itens.length > 300) return { status: 'error', message: 'Itens demais de uma vez.' };
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Usuários');
  if (!aba) return { status: 'error', message: 'Aba Usuários não encontrada.' };
  var dados = aba.getDataRange().getValues();
  var COL_DISC = 10;   // J
  var linhaDe = {};
  for (var i = 1; i < dados.length; i++) {
    var e = String(dados[i][0] || '').trim().toLowerCase();
    if (e) linhaDe[e] = i + 1;
  }
  var gravados = 0, naoAchados = [];
  itens.forEach(function (it) {
    var email = String(it && it.email || '').trim().toLowerCase();
    var linha = linhaDe[email];
    if (!linha) { naoAchados.push(email); return; }
    var disc = String(it.disciplinas || '').replace(/[\r\n]+/g, ' ').slice(0, 500).trim();
    aba.getRange(linha, COL_DISC).setValue(disc);
    gravados++;
  });
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'USU_DISCIPLINAS', gravados + ' professor(es)');
  return { status: 'success', gravados: gravados, naoAchados: naoAchados };
}

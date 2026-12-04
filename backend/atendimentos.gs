/**
 * =====================================================================
 *  SIGA — PAEE (Professor de Apoio Educacional Especializado)
 * =====================================================================
 *  Cada PAEE acompanha UM aluno por período (manhã/tarde), em todas as aulas
 *  da turma regular do aluno. Aqui fica só o vínculo professor ↔ aluno:
 *  NADA de laudo, CID ou diagnóstico (dado sensível — LGPD).
 *
 *  Quem vê: direção/coordenação (nível 3+) vê todos; o professor vê só os seus.
 *  A Sala de Recursos fica em contraturno.gs (turmas SRM-M1, SRM-T1...).
 *
 *  Aba "Atendimentos_PAEE" (criada sozinha):
 *    A Ano | B Professor (e-mail) | C Turno | D Aluno | E Turma regular | F Atualizado em | G Por
 *
 *  Rotas (seguranca.gs):
 *    GET  ?aba=atendimentos[&ano=]                                  (servidores)
 *    POST ATD_PAEE_SALVAR { ano, professor, turno, aluno ('' = sem aluno) }  (nível 4)
 * =====================================================================
 */
var ATD_CONFIG = { ABA: 'Atendimentos_PAEE', CAB: ['Ano', 'Professor', 'Turno', 'Aluno', 'Turma regular', 'Atualizado em', 'Por'], TURNOS: ['Manhã', 'Tarde'] };

function ATD_txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function ATD_norm_(s) { return ATD_txt_(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function ATD_ano_(a) { return parseInt(a, 10) || (typeof CTR_anoAtual_ === 'function' ? CTR_anoAtual_() : new Date().getFullYear()); }

function ATD_linhas_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ATD_CONFIG.ABA);
  if (!aba) return [];
  return aba.getDataRange().getValues().slice(1).filter(function (l) { return ATD_txt_(l[1]) && ATD_txt_(l[3]); });
}

/** GET atendimentos */
function ATD_dados_(sessao, anoPedido) {
  var ano = ATD_ano_(anoPedido);
  var todos = (parseInt(sessao.nivel, 10) || 0) >= 3;
  var email = String(sessao.email || '').toLowerCase();
  var paee = ATD_linhas_().filter(function (l) {
    return parseInt(l[0], 10) === ano && (todos || ATD_txt_(l[1]).toLowerCase() === email);
  }).map(function (l) { return { professor: ATD_txt_(l[1]).toLowerCase(), turno: ATD_txt_(l[2]), aluno: ATD_txt_(l[3]), turma: ATD_txt_(l[4]) }; });
  return { status: 'success', ano: ano, paee: paee };
}

/** POST ATD_PAEE_SALVAR: define (ou tira) o aluno de um PAEE num período. */
function ATD_paeeSalvar_(sessao, corpo) {
  var ano = ATD_ano_(corpo.ano);
  var professor = ATD_txt_(corpo.professor).toLowerCase();
  var turno = ATD_txt_(corpo.turno);
  var aluno = ATD_txt_(corpo.aluno);
  if (!/^[^@\s]+@[^@\s]+$/.test(professor)) return { status: 'error', message: 'Professor inválido.' };
  if (ATD_CONFIG.TURNOS.indexOf(turno) === -1) return { status: 'error', message: 'Período inválido (Manhã ou Tarde).' };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var turma = '', nomeOficial = aluno;
  if (aluno) {
    var achado = null;
    var abaAlunos = ss.getSheetByName('Alunos');
    if (abaAlunos) abaAlunos.getDataRange().getValues().slice(1).forEach(function (l) {
      if (!achado && ATD_norm_(l[1]) === ATD_norm_(aluno)) achado = l;
    });
    if (!achado) return { status: 'error', message: 'Aluno não encontrado no cadastro: ' + aluno };
    nomeOficial = ATD_txt_(achado[1]);
    turma = ATD_txt_(achado[3]) || ATD_txt_(achado[2]);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var linhas = ATD_linhas_();
    if (aluno) {
      var outro = linhas.filter(function (l) {
        return parseInt(l[0], 10) === ano && ATD_txt_(l[2]) === turno && ATD_norm_(l[3]) === ATD_norm_(nomeOficial) && ATD_txt_(l[1]).toLowerCase() !== professor;
      })[0];
      if (outro) return { status: 'error', message: nomeOficial + ' já é acompanhado(a) por ' + ATD_txt_(outro[1]) + ' no período da ' + turno.toLowerCase() + '.' };
    }
    var resto = linhas.filter(function (l) { return !(parseInt(l[0], 10) === ano && ATD_txt_(l[1]).toLowerCase() === professor && ATD_txt_(l[2]) === turno); });
    if (aluno) resto.push([ano, professor, turno, nomeOficial, turma, new Date(), sessao.email]);
    var aba = ss.getSheetByName(ATD_CONFIG.ABA);
    if (!aba) {
      aba = ss.insertSheet(ATD_CONFIG.ABA);
      aba.getRange(1, 1, 1, ATD_CONFIG.CAB.length).setValues([ATD_CONFIG.CAB]);
      aba.setFrozenRows(1);
    }
    var n = aba.getLastRow();
    if (n > 1) aba.getRange(2, 1, n - 1, ATD_CONFIG.CAB.length).clearContent();
    if (resto.length) aba.getRange(2, 1, resto.length, ATD_CONFIG.CAB.length).setValues(resto);
  } finally {
    lock.releaseLock();
  }
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'ATD_PAEE_SALVAR', professor + ' ' + turno + ' ' + (aluno ? '→ aluno definido' : '→ sem aluno'));
  return { status: 'success', ano: ano, aluno: nomeOficial, turma: turma };
}

/**
 * =====================================================================
 *  SIGA — Agendamento de equipamentos e espaços (tablets, Chromebooks, Lab. de Ciências)
 * =====================================================================
 *  O professor agenda o carrinho para uma aula DELE (turma e disciplina da
 *  grade, naquele dia e horário), numa data, quando o carrinho está livre.
 *  Regras:
 *   • só em horário em que o carrinho não está numa aula fixa da grade nem
 *     agendado por outro professor;
 *   • no máximo AGE_CONFIG.LIMITE_SEMANA agendamento(s) por semana para a mesma
 *     turma + disciplina + equipamento;
 *   • o professor confirma que leu os avisos (responsabilidade pelo carregamento
 *     e conferência; proibido pegar equipamento no horário de outro professor).
 *  Direção/coordenação (nível 3+) pode agendar para qualquer aula e cancelar qualquer agendamento.
 *
 *  Aba "Agendamentos_Equipamentos" (criada sozinha):
 *    A ID | B Data | C Dia | D Turno | E Aula | F Equipamento | G Turma | H Disciplina
 *    I Professor | J E-mail | K Status | L Criado em | M Cancelado por
 *
 *  Rotas (seguranca.gs):
 *    GET  ?aba=agendamentos&de=AAAA-MM-DD&ate=AAAA-MM-DD   (servidores)
 *    POST AGE_RESERVAR { data, turno, aula, recurso, turma, ciente:true }
 *    POST AGE_CANCELAR { id }
 * =====================================================================
 */

var AGE_CONFIG = {
  ABA: 'Agendamentos_Equipamentos',
  CAB: ['ID', 'Data', 'Dia', 'Turno', 'Aula', 'Equipamento', 'Turma', 'Disciplina', 'Professor', 'E-mail', 'Status', 'Criado em', 'Cancelado por'],
  LIMITE_SEMANA: 1,
  DIAS_A_FRENTE: 60,
  DIAS: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
  // agendável pelo nome, ou com "agendar" na observação do recurso (aba Recursos)
  AGENDAVEIS: /tablet|chromebook|ciencia/
};

function AGE_txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function AGE_norm_(s) {
  return AGE_txt_(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Equipamento que se agenda por data (carrinho de tablets, Chromebooks), não fica fixo na grade. */
function AGE_agendavel_(recurso, obs) { return AGE_CONFIG.AGENDAVEIS.test(AGE_norm_(recurso)) || /agend/.test(AGE_norm_(obs)); }

/** "2027-03-08" → Date (meio-dia, para não mudar de dia com o fuso). */
function AGE_data_(s) {
  var m = AGE_txt_(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}
function AGE_iso_(d) { return Utilities.formatDate(d, 'GMT-3', 'yyyy-MM-dd'); }
/** Segunda-feira da semana da data (chave da semana). */
function AGE_semana_(d) {
  var x = new Date(d.getTime());
  var dow = x.getDay();
  x.setDate(x.getDate() - (dow === 0 ? 6 : dow - 1));
  return AGE_iso_(x);
}

function AGE_aba_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var aba = ss.getSheetByName(AGE_CONFIG.ABA);
  if (!aba) {
    aba = ss.insertSheet(AGE_CONFIG.ABA);
    aba.getRange(1, 1, 1, AGE_CONFIG.CAB.length).setValues([AGE_CONFIG.CAB]);
    aba.setFrozenRows(1);
  }
  return aba;
}

function AGE_lista_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(AGE_CONFIG.ABA);
  if (!aba) return [];
  return aba.getDataRange().getValues().slice(1).map(function (l, i) {
    var data = l[1] instanceof Date ? AGE_iso_(l[1]) : AGE_txt_(l[1]);
    return { linha: i + 2, id: AGE_txt_(l[0]), data: data, dia: AGE_txt_(l[2]), turno: AGE_txt_(l[3]), aula: AGE_txt_(l[4]),
      recurso: AGE_txt_(l[5]), turma: AGE_txt_(l[6]), disciplina: AGE_txt_(l[7]), professor: AGE_txt_(l[8]),
      email: AGE_txt_(l[9]).toLowerCase(), status: AGE_txt_(l[10]) || 'ATIVO' };
  }).filter(function (a) { return a.id; });
}

/** GET agendamentos: os ativos no intervalo (sem e-mails). */
function AGE_listar_(sessao, de, ate) {
  var lista = AGE_lista_().filter(function (a) {
    return a.status === 'ATIVO' && (!de || a.data >= de) && (!ate || a.data <= ate);
  }).map(function (a) {
    return { id: a.id, data: a.data, dia: a.dia, turno: a.turno, aula: a.aula, recurso: a.recurso, turma: a.turma,
      disciplina: a.disciplina, professor: a.professor, meu: a.email === sessao.email };
  });
  return { status: 'success', agendamentos: lista, limiteSemana: AGE_CONFIG.LIMITE_SEMANA, hoje: AGE_iso_(new Date()) };
}

/** Linhas da grade (aba Horarios): A turno | B turma | C dia | D aula | E horário | F disciplina | G professor | H local | I apoio */
function AGE_grade_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Horarios');
  return aba ? aba.getDataRange().getValues().slice(1) : [];
}

/** POST AGE_RESERVAR */
function AGE_reservar_(sessao, corpo) {
  if (corpo.ciente !== true && corpo.ciente !== 'true') return { status: 'error', message: 'Confirme que leu os avisos de uso e responsabilidade.' };
  var data = AGE_data_(corpo.data);
  if (!data) return { status: 'error', message: 'Data inválida.' };
  var dia = AGE_CONFIG.DIAS[data.getDay()];
  if (dia === 'Domingo' || dia === 'Sábado') return { status: 'error', message: 'Escolha um dia de segunda a sexta.' };
  var hoje = AGE_data_(AGE_iso_(new Date()));
  if (data < hoje) return { status: 'error', message: 'Não é possível agendar uma data que já passou.' };
  if ((data - hoje) / 86400000 > AGE_CONFIG.DIAS_A_FRENTE) return { status: 'error', message: 'Agende com no máximo ' + AGE_CONFIG.DIAS_A_FRENTE + ' dias de antecedência.' };
  var turno = AGE_txt_(corpo.turno), aula = AGE_txt_(corpo.aula), turma = AGE_txt_(corpo.turma).toUpperCase();
  var recurso = AGE_txt_(corpo.recurso);
  var recursos = (typeof HOR_lerRecursos_ === 'function') ? HOR_lerRecursos_().recursos : [];
  var cad = recursos.filter(function (r) { return AGE_norm_(r.recurso) === AGE_norm_(recurso); })[0];
  if (!cad) return { status: 'error', message: 'Equipamento não cadastrado em Recursos.' };
  var nomeRec = AGE_txt_(cad.recurso);
  if (!AGE_agendavel_(nomeRec, cad.obs)) return { status: 'error', message: 'Este recurso não é agendável.' };

  // a aula: tem de existir na grade; professor comum só agenda a PRÓPRIA aula
  var aulaGrade = null, usoFixo = null;
  AGE_grade_().forEach(function (l) {
    if (AGE_txt_(l[0]) !== turno || AGE_txt_(l[2]) !== dia || AGE_txt_(l[3]) !== aula) return;
    if (AGE_txt_(l[1]).toUpperCase() === turma) aulaGrade = l;
    var rec = (typeof HOR_recursoDoLocal_ === 'function') ? HOR_recursoDoLocal_(l[7], recursos) : '';
    if (rec && AGE_norm_(rec) === AGE_norm_(nomeRec)) usoFixo = l;
  });
  if (!aulaGrade || !AGE_txt_(aulaGrade[5])) return { status: 'error', message: 'A turma ' + turma + ' não tem aula nesse horário.' };
  var gestor = (parseInt(sessao.nivel, 10) || 0) >= 3;
  var professorAula = AGE_txt_(aulaGrade[6]);
  if (!gestor && AGE_norm_(professorAula) !== AGE_norm_(sessao.nome) && AGE_norm_(aulaGrade[8]) !== AGE_norm_(sessao.nome)) {
    return { status: 'forbidden', message: 'Você só pode agendar para as suas próprias aulas.' };
  }
  if (usoFixo) return { status: 'error', message: 'O equipamento já está em uso nesse horário (aula fixa de ' + AGE_txt_(usoFixo[1]) + ').' };
  var disciplina = AGE_txt_(aulaGrade[5]);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var iso = AGE_iso_(data), semana = AGE_semana_(data);
    var ativos = AGE_lista_().filter(function (a) { return a.status === 'ATIVO'; });
    var ocupado = ativos.filter(function (a) { return a.data === iso && a.turno === turno && a.aula === aula && AGE_norm_(a.recurso) === AGE_norm_(nomeRec); })[0];
    if (ocupado) return { status: 'error', message: 'Já agendado nesse horário por ' + ocupado.professor + ' (' + ocupado.turma + ').' };
    var naSemana = ativos.filter(function (a) {
      var d = AGE_data_(a.data);
      return d && AGE_semana_(d) === semana && a.turma.toUpperCase() === turma && AGE_norm_(a.disciplina) === AGE_norm_(disciplina) && AGE_norm_(a.recurso) === AGE_norm_(nomeRec);
    });
    if (naSemana.length >= AGE_CONFIG.LIMITE_SEMANA) {
      return { status: 'error', message: 'Limite de ' + AGE_CONFIG.LIMITE_SEMANA + ' agendamento por semana para ' + turma + ' · ' + disciplina + ' (' + nomeRec + '). Já existe em ' + naSemana[0].data.split('-').reverse().join('/') + '.' };
    }
    var id = 'AG' + new Date().getTime().toString(36).toUpperCase() + Math.floor(Math.random() * 1000);
    AGE_aba_().appendRow([id, iso, dia, turno, aula, nomeRec, turma, disciplina, gestor ? (professorAula || sessao.nome) : sessao.nome, sessao.email, 'ATIVO', new Date(), '']);
    if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'AGE_RESERVAR', nomeRec + ' ' + iso + ' ' + turno + ' ' + aula + ' ' + turma);
    return { status: 'success', id: id, data: iso, dia: dia, disciplina: disciplina };
  } finally {
    lock.releaseLock();
  }
}

/** POST AGE_CANCELAR: o próprio professor (aula ainda por vir) ou a gestão (nível 3+). */
function AGE_cancelar_(sessao, corpo) {
  var id = AGE_txt_(corpo.id);
  var a = AGE_lista_().filter(function (x) { return x.id === id && x.status === 'ATIVO'; })[0];
  if (!a) return { status: 'error', message: 'Agendamento não encontrado.' };
  var gestor = (parseInt(sessao.nivel, 10) || 0) >= 3;
  if (!gestor && a.email !== sessao.email) return { status: 'forbidden', message: 'Só quem agendou (ou a coordenação) pode cancelar.' };
  if (!gestor && a.data < AGE_iso_(new Date())) return { status: 'error', message: 'Esse agendamento já passou.' };
  var aba = AGE_aba_();
  aba.getRange(a.linha, 11).setValue('CANCELADO');
  aba.getRange(a.linha, 13).setValue(sessao.email + ' em ' + Utilities.formatDate(new Date(), 'GMT-3', 'dd/MM/yyyy HH:mm'));
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'AGE_CANCELAR', id);
  return { status: 'success' };
}

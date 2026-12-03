/**
 * =====================================================================
 *  SIGA — Modo Distribuição (cadeado durante a distribuição de aulas)
 * =====================================================================
 *  Enquanto o modo está ATIVO:
 *   • servidores com nível abaixo de 4 não usam o SIGA: toda leitura ou
 *     gravação responde { status: 'bloqueado' } e a tela mostra um aviso;
 *     eles só veem os horários PUBLICADOS (a foto tirada ao iniciar);
 *   • o Portal dos Pais continua funcionando e também vê os horários publicados;
 *   • a direção (nível 4+) trabalha normalmente na Central de Distribuição.
 *  Ao ENCERRAR, os horários montados passam a valer para todos (publicação).
 *
 *  Estado: propriedade do script "MODO_DISTRIBUICAO" (JSON).
 *  Foto dos horários publicados: aba "Horarios_Publicado" (mesmas colunas de "Horarios").
 *
 *  Rotas (seguranca.gs):
 *    GET  ?aba=modo_distribuicao          (pública: só ativo/previsão)
 *    POST MDI_INICIAR { previsao: 'AAAA-MM-DD', ano }   (nível 4)
 *    POST MDI_ENCERRAR {}                               (nível 4)
 * =====================================================================
 */

var MDI_CONFIG = {
  PROP: 'MODO_DISTRIBUICAO',
  ABA_FOTO: 'Horarios_Publicado',
  ABA_HORARIOS: 'Horarios',
  NIVEL_LIBERADO: 4,
  GET_LIBERADOS: ['modo_distribuicao', 'horarios'],
  POST_LIBERADOS: ['LOGOUT']
};

function MDI_estado_() {
  try {
    var e = JSON.parse(PropertiesService.getScriptProperties().getProperty(MDI_CONFIG.PROP) || '{}');
    return e && typeof e === 'object' ? e : {};
  } catch (err) { return {}; }
}

/** GET modo_distribuicao (público). */
function MDI_status_() {
  var e = MDI_estado_();
  return { status: 'success', ativo: !!e.ativo, previsao: e.previsao || '', desde: e.desde || '', ano: e.ano || '' };
}

function MDI_ativo_() { return !!MDI_estado_().ativo; }

/** O usuário desta sessão fica bloqueado agora? (servidor abaixo do nível 4, com o modo ativo) */
function MDI_bloqueia_(sessao) {
  return !!sessao && sessao.tipo === 'servidor' && (parseInt(sessao.nivel, 10) || 0) < MDI_CONFIG.NIVEL_LIBERADO && MDI_ativo_();
}

function MDI_respostaBloqueio_() {
  var e = MDI_estado_();
  var prev = e.previsao ? String(e.previsao).split('-').reverse().join('/') : '';
  return { status: 'bloqueado', modoDistribuicao: true, previsao: e.previsao || '',
    message: 'O SIGA está em distribuição de aulas' + (prev ? '. Previsão de liberação: ' + prev : '') + '.' };
}

/** Lê uma aba no formato de "Horarios" e devolve como a rota ?aba=horarios (com os mesmos filtros). */
function MDI_lerHorarios_(nomeAba, p) {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nomeAba);
  if (!aba) return { status: 'success', horarios: [], total: 0, publicado: true };
  p = p || {};
  var txt = function (v) { return v === null || v === undefined ? '' : String(v).trim(); };
  var f = { turma: txt(p.turma).toLowerCase(), professor: txt(p.professor).toLowerCase(), apoio: txt(p.professor_apoio).toLowerCase(),
    turno: txt(p.turno), dia: txt(p.dia), local: txt(p.local).toLowerCase() };
  var ordemDias = { 'Segunda': 1, 'Terça': 2, 'Quarta': 3, 'Quinta': 4, 'Sexta': 5 };
  var ordemAulas = { '1ª': 1, '2ª': 2, '3ª': 3, '4ª': 4, '5ª': 5, '6ª': 6 };
  var lista = [];
  aba.getDataRange().getValues().slice(1).forEach(function (r) {
    if (!txt(r[1])) return;
    var h = { turno: txt(r[0]), turma: txt(r[1]), dia: txt(r[2]), aula: txt(r[3]), horario: txt(r[4]), disciplina: txt(r[5]),
      professor: txt(r[6]), local: txt(r[7]), professor_apoio: txt(r[8]) };
    if (f.turma && h.turma.toLowerCase() !== f.turma) return;
    if (f.professor && h.professor.toLowerCase() !== f.professor) return;
    if (f.apoio && h.professor_apoio.toLowerCase() !== f.apoio) return;
    if (f.turno && h.turno !== f.turno) return;
    if (f.dia && h.dia !== f.dia) return;
    if (f.local && h.local.toLowerCase() !== f.local) return;
    lista.push(h);
  });
  lista.sort(function (a, b) {
    if (a.turno !== b.turno) return a.turno.localeCompare(b.turno);
    if (a.turma !== b.turma) return a.turma.localeCompare(b.turma);
    if (a.dia !== b.dia) return (ordemDias[a.dia] || 0) - (ordemDias[b.dia] || 0);
    return (ordemAulas[a.aula] || 0) - (ordemAulas[b.aula] || 0);
  });
  return { status: 'success', horarios: lista, total: lista.length, publicado: true };
}

/** Horários que professores e pais veem enquanto o modo está ativo. */
function MDI_horariosPublicados_(p) { return MDI_lerHorarios_(MDI_CONFIG.ABA_FOTO, p); }

/** POST MDI_INICIAR: tira a foto dos horários atuais e liga o cadeado. */
function MDI_iniciar_(sessao, corpo) {
  if (MDI_ativo_()) return { status: 'error', message: 'O Modo Distribuição já está ativo.' };
  var previsao = String(corpo.previsao || '').trim();
  if (previsao && !/^\d{4}-\d{2}-\d{2}$/.test(previsao)) return { status: 'error', message: 'Previsão de liberação inválida.' };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var origem = ss.getSheetByName(MDI_CONFIG.ABA_HORARIOS);
  var valores = origem ? origem.getDataRange().getValues() : [['Turno', 'Turma', 'Dia', 'Aula', 'Horário', 'Disciplina', 'Professor', 'Local', 'Professor de apoio']];
  var foto = ss.getSheetByName(MDI_CONFIG.ABA_FOTO) || ss.insertSheet(MDI_CONFIG.ABA_FOTO);
  foto.clearContents();
  if (valores.length && valores[0].length) foto.getRange(1, 1, valores.length, valores[0].length).setValues(valores);
  var estado = { ativo: true, desde: Utilities.formatDate(new Date(), 'GMT-3', 'yyyy-MM-dd HH:mm'), previsao: previsao,
    por: sessao.email, ano: parseInt(corpo.ano, 10) || '' };
  PropertiesService.getScriptProperties().setProperty(MDI_CONFIG.PROP, JSON.stringify(estado));
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'MDI_INICIAR', 'previsão ' + (previsao || '—') + ' · ' + (valores.length - 1) + ' aulas publicadas guardadas');
  return { status: 'success', estado: estado, aulasPublicadas: Math.max(0, valores.length - 1) };
}

/** POST MDI_ENCERRAR: desliga o cadeado; os horários montados passam a valer (publicação). */
function MDI_encerrar_(sessao) {
  var e = MDI_estado_();
  if (!e.ativo) return { status: 'error', message: 'O Modo Distribuição não está ativo.' };
  e.ativo = false;
  e.encerradoEm = Utilities.formatDate(new Date(), 'GMT-3', 'yyyy-MM-dd HH:mm');
  e.encerradoPor = sessao.email;
  PropertiesService.getScriptProperties().setProperty(MDI_CONFIG.PROP, JSON.stringify(e));
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MDI_CONFIG.ABA_HORARIOS);
  var total = aba ? Math.max(0, aba.getLastRow() - 1) : 0;
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'MDI_ENCERRAR', total + ' aulas publicadas');
  return { status: 'success', aulasPublicadas: total };
}

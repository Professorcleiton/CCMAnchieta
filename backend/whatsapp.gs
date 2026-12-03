/**
 * =====================================================================
 *  SIGA — Avisos pelo WhatsApp (etapa 1: aceite do responsável + botão)
 * =====================================================================
 *  O responsável informa o celular e ACEITA receber avisos no portal.
 *  Quem faz o apontamento vê o botão "Avisar no WhatsApp", que abre o
 *  WhatsApp com uma mensagem pronta SEM o texto do apontamento (os detalhes
 *  ficam só no portal, que exige login). Quando a escola tiver a API oficial
 *  da Meta, o envio automático usa esta mesma lista de aceites.
 *
 *  Aba "WhatsApp_Avisos" (criada sozinha):
 *    A E-mail do responsável | B Celular (55DDDNÚMERO) | C Aceite (SIM/NÃO) | D Data | E Termo
 *
 *  Rotas (seguranca.gs):
 *    GET  ?aba=wpp_meu                       (responsável) → { celular, aceite, sugerido }
 *    POST WPP_SALVAR { celular, aceite }     (responsável)
 *    GET  ?aba=wpp_contatos&alunos=A,B       (servidor)    → [{ aluno, nome, celular }] só com aceite
 * =====================================================================
 */

var WPP_CONFIG = {
  ABA: 'WhatsApp_Avisos',
  CAB: ['E-mail', 'Celular', 'Aceite', 'Data', 'Termo'],
  TERMO: 'v1 — aceito receber pelo WhatsApp avisos do CCM Anchieta sobre novos registros escolares; detalhes só no portal; posso cancelar quando quiser.'
};

function WPP_txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function WPP_norm_(s) {
  return WPP_txt_(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** "(44) 99999-8888" → "5544999998888"; '' se não for um celular brasileiro válido. */
function WPP_celular_(s) {
  var d = WPP_txt_(s).replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  if (!/^55[1-9]\d9\d{8}$/.test(d)) return '';
  return d;
}

function WPP_aba_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var aba = ss.getSheetByName(WPP_CONFIG.ABA);
  if (!aba) {
    aba = ss.insertSheet(WPP_CONFIG.ABA);
    aba.getRange(1, 1, 1, WPP_CONFIG.CAB.length).setValues([WPP_CONFIG.CAB]);
    aba.setFrozenRows(1);
  }
  return aba;
}

function WPP_aceites_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(WPP_CONFIG.ABA);
  var mapa = {};
  if (!aba) return mapa;
  aba.getDataRange().getValues().slice(1).forEach(function (l, i) {
    var email = WPP_txt_(l[0]).toLowerCase();
    if (email) mapa[email] = { linha: i + 2, celular: WPP_txt_(l[1]), aceite: WPP_txt_(l[2]).toUpperCase() === 'SIM' };
  });
  return mapa;
}

/** GET wpp_meu */
function WPP_meu_(sessao) {
  var meu = WPP_aceites_()[sessao.email];
  var sugerido = '';
  if (typeof SEG_buscarVinculo_ === 'function') {
    try { var v = SEG_buscarVinculo_(sessao.email); if (v) sugerido = WPP_celular_(v.telefone); } catch (e) { }
  }
  return { status: 'success', celular: meu ? meu.celular : '', aceite: !!(meu && meu.aceite), sugerido: sugerido };
}

/** POST WPP_SALVAR */
function WPP_salvar_(sessao, corpo) {
  var aceite = corpo.aceite === true || corpo.aceite === 'true';
  var celular = WPP_celular_(corpo.celular);
  if (aceite && !celular) return { status: 'error', message: 'Informe um celular válido com DDD, por exemplo (44) 99999-8888.' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var aba = WPP_aba_();
    var linha = [sessao.email, celular, aceite ? 'SIM' : 'NÃO', new Date(), aceite ? WPP_CONFIG.TERMO : 'cancelado pelo responsável'];
    var existente = WPP_aceites_()[sessao.email];
    if (existente) aba.getRange(existente.linha, 1, 1, linha.length).setValues([linha]);
    else aba.appendRow(linha);
  } finally {
    lock.releaseLock();
  }
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'WPP_SALVAR', aceite ? 'aceite' : 'cancelado');
  return { status: 'success', aceite: aceite, celular: celular };
}

/**
 * GET wpp_contatos: responsáveis com vínculo APROVADO e aceite SIM dos alunos pedidos.
 * Devolve só o primeiro nome do responsável e o celular (para o link do WhatsApp).
 */
function WPP_contatos_(alunosTexto) {
  var pedidos = WPP_txt_(alunosTexto).split(',').map(WPP_norm_).filter(String).slice(0, 60);
  if (!pedidos.length) return { status: 'success', contatos: [] };
  var aceites = WPP_aceites_();
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Vinculos_Responsaveis');
  var contatos = [];
  if (aba) aba.getDataRange().getValues().slice(1).forEach(function (l) {
    if (WPP_txt_(l[4]).toUpperCase() !== 'APROVADO') return;
    var email = WPP_txt_(l[0]).toLowerCase();
    var a = aceites[email];
    if (!a || !a.aceite || !a.celular) return;
    var filhos = [];
    try { filhos = JSON.parse(l[5] || '[]'); } catch (e) { }
    filhos.forEach(function (f) {
      if (pedidos.indexOf(WPP_norm_(f)) === -1) return;
      contatos.push({ aluno: WPP_txt_(f), nome: WPP_txt_(l[1]).split(/\s+/)[0], celular: a.celular });
    });
  });
  return { status: 'success', contatos: contatos };
}

/**
 * DIAGNÓSTICO — rode no editor do Apps Script (Executar) para descobrir por que
 * o botão "Avisar" não aparece. Troque os dois valores abaixo e veja o "Registro de execução".
 */
function WPP_diagnosticar() {
  var EMAIL_RESPONSAVEL = 'coloque-o-email@do-responsavel.com';
  var NOME_DO_ALUNO = 'NOME COMPLETO DO ALUNO';

  var email = EMAIL_RESPONSAVEL.trim().toLowerCase();
  var log = function (s) { console.log(s); Logger.log(s); };
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var abaW = ss.getSheetByName(WPP_CONFIG.ABA);
  log('1) Aba "' + WPP_CONFIG.ABA + '": ' + (abaW ? 'existe (' + (abaW.getLastRow() - 1) + ' linha(s))' : 'NÃO EXISTE — nenhum responsável salvou o aceite ainda (ou o whatsapp.gs não estava publicado quando tentou)'));
  var a = WPP_aceites_()[email];
  log('2) Aceite de ' + email + ': ' + (a ? (a.aceite ? 'SIM, celular ' + a.celular : 'NÃO (cancelado)') : 'NÃO ENCONTRADO — o responsável precisa tocar em "Quero receber" no portal'));

  var abaV = ss.getSheetByName('Vinculos_Responsaveis');
  var achou = false;
  if (abaV) abaV.getDataRange().getValues().slice(1).forEach(function (l) {
    if (WPP_txt_(l[0]).toLowerCase() !== email) return;
    achou = true;
    var filhos = []; try { filhos = JSON.parse(l[5] || '[]'); } catch (e) { }
    log('3) Vínculo: status ' + l[4] + ' · alunos aprovados: ' + JSON.stringify(filhos));
    var ok = filhos.some(function (f) { return WPP_norm_(f) === WPP_norm_(NOME_DO_ALUNO); });
    log('4) "' + NOME_DO_ALUNO + '" está entre os aprovados? ' + (ok ? 'SIM' : 'NÃO — o nome do aluno no vínculo é diferente do nome usado no apontamento'));
  });
  if (!achou) log('3) Vínculo: NÃO ENCONTRADO na aba Vinculos_Responsaveis para ' + email);

  log('5) Resultado para o SIGA (wpp_contatos): ' + JSON.stringify(WPP_contatos_(NOME_DO_ALUNO)));
}

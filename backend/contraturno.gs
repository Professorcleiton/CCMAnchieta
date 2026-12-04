/**
 * =====================================================================
 *  SIGA — Turmas do contraturno (Robótica Paraná)
 * =====================================================================
 *  O aluno continua UM só, na turma regular dele (aba "Alunos"). A turma de
 *  robótica é uma segunda turma ligada ao mesmo nome, então apontamentos,
 *  atas e histórico continuam no mesmo aluno.
 *
 *  Aba "Alunos_Contraturno" (criada sozinha):
 *    A Ano | B Turma (ROB-2A-M) | C Nome da turma | D Professor (e-mail)
 *    E Aluno | F Turma regular | G Situação (Ativo / Trans...) | H Atualizado em | I Por
 *
 *  Rotas (seguranca.gs):
 *    GET  ?aba=contraturno[&ano=2026]   (servidores)       → turmas e alunos
 *    GET  ?aba=contraturno_filhos       (responsável)      → turmas de robótica dos filhos
 *    POST CTR_IMPORTAR  (nível 4) { ano, codigo, nome, professor, alunos:[{nome, situacao}] }
 *    POST CTR_EXCLUIR   (nível 4) { ano, codigo }
 *    POST CTR_PROFESSOR (nível 4) { ano, codigo, professor (e-mail) }
 *    POST CTR_AVANCAR   (nível 4) { de, para, destinos:{ "ROB-2A-M": "ROB-3A-M" | "" }, previa }
 * =====================================================================
 */

var CTR_CONFIG = {
  ABA: 'Alunos_Contraturno',
  CAB: ['Ano', 'Turma', 'Nome da turma', 'Professor', 'Aluno', 'Turma regular', 'Situação', 'Atualizado em', 'Por']
};

function CTR_txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function CTR_norm_(s) {
  return CTR_txt_(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function CTR_anoAtual_() {
  if (typeof VIR_anoAtual_ === 'function') return VIR_anoAtual_();
  var prop = parseInt(PropertiesService.getScriptProperties().getProperty('ANO_LETIVO'), 10);
  return isNaN(prop) ? new Date().getFullYear() : prop;
}
function CTR_ativo_(situacao) { var s = CTR_norm_(situacao); return !s || s === 'ativo' || s === 'matriculado'; }

function CTR_aba_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var aba = ss.getSheetByName(CTR_CONFIG.ABA);
  if (!aba) {
    aba = ss.insertSheet(CTR_CONFIG.ABA);
    var cab = aba.getRange(1, 1, 1, CTR_CONFIG.CAB.length);
    cab.setValues([CTR_CONFIG.CAB]);
    cab.setFontWeight('bold');
    aba.setFrozenRows(1);
  }
  return aba;
}

function CTR_linhas_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CTR_CONFIG.ABA);
  if (!aba) return [];
  return aba.getDataRange().getValues().slice(1).filter(function (l) { return CTR_txt_(l[1]) && CTR_txt_(l[4]); });
}

function CTR_reescrever_(linhas) {
  var aba = CTR_aba_();
  var n = aba.getLastRow();
  if (n > 1) aba.getRange(2, 1, n - 1, CTR_CONFIG.CAB.length).clearContent();
  if (linhas.length) aba.getRange(2, 1, linhas.length, CTR_CONFIG.CAB.length).setValues(linhas);
}

/** Código pelo nome da SEED: "ROBOTICA PARANA EF 2ª Série - Manhã - A" → ROB-2A-M ('' se não for robótica). */
function CTR_codigoDoNome_(texto) {
  var t = CTR_txt_(texto).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!/ROBOT/.test(t)) return '';
  var serie = (t.match(/(\d)\s*[ªºAO°]?\s*SERIE/) || t.match(/SERIE\s*:?\s*(\d)/) || [])[1];
  if (!serie) return '';
  var turno = /TARDE/.test(t) ? 'T' : (/MANHA/.test(t) ? 'M' : '');
  var letra = (t.match(/TURMA\s*:?\s*([A-Z])\b/) || t.match(/-\s*([A-Z])\s*(?:-|$|\d)/) || t.match(/SERIE\s+([A-Z])\b/) || [])[1] || 'A';
  var em = /\bEM\b|MEDIO/.test(t.replace(/ROBOTICA PARANA EF/g, '')) ? 'EM' : '';
  return 'ROB-' + em + serie + letra + (turno ? '-' + turno : '');
}

/** Sala de Recursos Multifuncionais: turmas SRM-M1, SRM-T2 (grupo com horário fixo no contraturno). */
function CTR_ehSRM_(codigo) { return /^SRM-[MT]\d{1,2}$/.test(CTR_txt_(codigo).toUpperCase()); }

/** Rótulo para mostrar: ROB-2A-M → "Robótica 2ªA Manhã"; SRM-T1 → "Sala de Recursos Tarde 1". */
function CTR_rotulo_(codigo) {
  var srm = CTR_txt_(codigo).toUpperCase().match(/^SRM-([MT])(\d{1,2})$/);
  if (srm) return 'Sala de Recursos ' + (srm[1] === 'M' ? 'Manhã' : 'Tarde') + ' ' + srm[2];
  var m = CTR_txt_(codigo).toUpperCase().match(/^ROB-(EM)?(\d)([A-Z])(?:-([MT]))?$/);
  if (!m) return codigo;
  return 'Robótica ' + (m[1] ? 'EM ' : '') + m[2] + 'ª' + m[3] + (m[4] ? (m[4] === 'M' ? ' Manhã' : ' Tarde') : '');
}

/**
 * GET contraturno. Com sessão: turmas da Sala de Recursos (dado sensível) só para
 * a coordenação/direção (nível 3+) e para o próprio professor da turma.
 */
function CTR_dados_(anoPedido, sessao) {
  var ano = parseInt(anoPedido, 10) || CTR_anoAtual_();
  var turmas = {}, anos = {};
  CTR_linhas_().forEach(function (l) {
    var a = parseInt(l[0], 10);
    if (a) anos[a] = true;
    if (a !== ano) return;
    var c = CTR_txt_(l[1]).toUpperCase();
    var t = turmas[c] || (turmas[c] = { codigo: c, rotulo: CTR_rotulo_(c), nome: CTR_txt_(l[2]), professor: CTR_txt_(l[3]).toLowerCase(), alunos: [] });
    t.alunos.push({ nome: CTR_txt_(l[4]), turmaRegular: CTR_txt_(l[5]), situacao: CTR_txt_(l[6]) || 'Ativo' });
  });
  var lista = Object.keys(turmas).sort().map(function (k) { return turmas[k]; });
  if (sessao && (parseInt(sessao.nivel, 10) || 0) < 3) {
    lista = lista.filter(function (t) { return !CTR_ehSRM_(t.codigo) || t.professor === String(sessao.email || '').toLowerCase(); });
  }
  return { status: 'success', ano: ano, anoAtual: CTR_anoAtual_(), anos: Object.keys(anos).map(Number).sort(), turmas: lista };
}

/** GET contraturno_filhos (responsável): só as turmas dos filhos vinculados. */
function CTR_filhos_(sessao) {
  var ano = CTR_anoAtual_();
  var meus = (sessao.alunos || []).map(CTR_norm_);
  var lista = [];
  CTR_linhas_().forEach(function (l) {
    if (parseInt(l[0], 10) !== ano || !CTR_ativo_(l[6])) return;
    if (meus.indexOf(CTR_norm_(l[4])) === -1) return;
    lista.push({ aluno: CTR_txt_(l[4]), turma: CTR_txt_(l[1]).toUpperCase(), rotulo: CTR_rotulo_(l[1]), nome: CTR_txt_(l[2]) });
  });
  return { status: 'success', ano: ano, turmas: lista };
}

/** Turma regular de cada aluno (aba Alunos: B nome, C turma, D código). */
function CTR_mapaAlunos_() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Alunos');
  var mapa = {};
  if (aba) aba.getDataRange().getValues().slice(1).forEach(function (l) {
    var nome = CTR_txt_(l[1]);
    if (nome) mapa[CTR_norm_(nome)] = { nome: nome, turma: CTR_txt_(l[3]) || CTR_txt_(l[2]) };
  });
  return mapa;
}

/** POST CTR_IMPORTAR: substitui os alunos de uma turma de robótica no ano. */
function CTR_importar_(sessao, corpo) {
  var ano = parseInt(corpo.ano, 10) || CTR_anoAtual_();
  var codigo = CTR_txt_(corpo.codigo).toUpperCase();
  if (!/^ROB-[A-Z0-9-]{2,12}$/.test(codigo) && !CTR_ehSRM_(codigo)) return { status: 'error', message: 'Código de turma inválido (ex.: ROB-2A-M ou SRM-M1).' };
  var alunos = Array.isArray(corpo.alunos) ? corpo.alunos : [];
  if (!alunos.length) return { status: 'error', message: 'Nenhum aluno na lista.' };
  if (alunos.length > 80) return { status: 'error', message: 'Lista grande demais para uma turma.' };
  var mapa = CTR_mapaAlunos_();
  var agora = Utilities.formatDate(new Date(), 'GMT-3', 'dd/MM/yyyy HH:mm');
  var vistos = {}, novas = [], fora = [];
  alunos.forEach(function (a) {
    var nome = CTR_txt_(a && a.nome).slice(0, 120);
    if (!nome || vistos[CTR_norm_(nome)]) return;
    vistos[CTR_norm_(nome)] = true;
    var oficial = mapa[CTR_norm_(nome)];
    if (!oficial) fora.push(nome);
    novas.push([ano, codigo, CTR_txt_(corpo.nome).slice(0, 120) || CTR_rotulo_(codigo), CTR_txt_(corpo.professor).toLowerCase().slice(0, 120),
      oficial ? oficial.nome : nome, oficial ? oficial.turma : '', CTR_txt_(a.situacao).slice(0, 30) || 'Ativo', agora, sessao.email]);
  });
  var resto = CTR_linhas_().filter(function (l) { return !(parseInt(l[0], 10) === ano && CTR_txt_(l[1]).toUpperCase() === codigo); });
  CTR_reescrever_(resto.concat(novas));
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'CTR_IMPORTAR', ano + ' ' + codigo + ' (' + novas.length + ' alunos)');
  return { status: 'success', ano: ano, codigo: codigo, gravados: novas.length, foraDoCadastro: fora };
}

/** POST CTR_PROFESSOR: troca o professor de uma turma de robótica (sem mexer nos alunos). */
function CTR_professor_(sessao, corpo) {
  var ano = parseInt(corpo.ano, 10), codigo = CTR_txt_(corpo.codigo).toUpperCase();
  var email = CTR_txt_(corpo.professor).toLowerCase().slice(0, 120);
  if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) return { status: 'error', message: 'E-mail do professor inválido.' };
  var linhas = CTR_linhas_(), n = 0;
  linhas.forEach(function (l) { if (parseInt(l[0], 10) === ano && CTR_txt_(l[1]).toUpperCase() === codigo) { l[3] = email; n++; } });
  if (!n) return { status: 'error', message: 'Turma não encontrada.' };
  CTR_reescrever_(linhas);
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'CTR_PROFESSOR', ano + ' ' + codigo + ' → ' + email);
  return { status: 'success', alterados: n };
}

/** POST CTR_EXCLUIR */
function CTR_excluir_(sessao, corpo) {
  var ano = parseInt(corpo.ano, 10), codigo = CTR_txt_(corpo.codigo).toUpperCase();
  var antes = CTR_linhas_();
  var resto = antes.filter(function (l) { return !(parseInt(l[0], 10) === ano && CTR_txt_(l[1]).toUpperCase() === codigo); });
  if (resto.length === antes.length) return { status: 'error', message: 'Turma não encontrada.' };
  CTR_reescrever_(resto);
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'CTR_EXCLUIR', ano + ' ' + codigo);
  return { status: 'success', removidos: antes.length - resto.length };
}

/** Destino sugerido na virada: ROB-2A-M → ROB-3A-M; 4ª série do EF (ou 3ª do EM) → '' (termina). */
function CTR_destinoSugerido_(codigo) {
  if (CTR_ehSRM_(codigo)) return CTR_txt_(codigo).toUpperCase();   // Sala de Recursos: o grupo continua
  var m = CTR_txt_(codigo).toUpperCase().match(/^ROB-(EM)?(\d)([A-Z])(-[MT])?$/);
  if (!m) return '';
  var serie = parseInt(m[2], 10) + 1;
  if (serie > (m[1] ? 3 : 4)) return '';
  return 'ROB-' + (m[1] || '') + serie + m[3] + (m[4] || '');
}

function CTR_partes_(codigo) {
  var m = CTR_txt_(codigo).toUpperCase().match(/^ROB-(EM)?(\d)([A-Z])(?:-([MT]))?$/);
  return m ? { em: !!m[1], serie: parseInt(m[2], 10), letra: m[3], turno: m[4] || '' } : null;
}

/** Turmas de robótica do mapa de Distribuição de Aulas do ano (se houver). */
function CTR_turmasDoMapa_(ano) {
  if (typeof DIS_ler_ !== 'function') return [];
  try {
    var e = DIS_ler_(ano).estado;
    return ((e && e.turmas) || []).map(function (t) { return CTR_txt_(t.codigo).toUpperCase(); }).filter(function (c) { return CTR_partes_(c); });
  } catch (err) { return []; }
}

/** Ajusta o destino às turmas do mapa do ano seguinte: mesma série e turno (a letra pode mudar). */
function CTR_noMapa_(sugerido, mapa) {
  if (!sugerido || !mapa.length || mapa.indexOf(sugerido) !== -1) return sugerido;
  var p = CTR_partes_(sugerido);
  if (!p) return sugerido;
  var iguais = mapa.filter(function (c) { var q = CTR_partes_(c); return q.em === p.em && q.serie === p.serie && q.turno === p.turno; });
  if (!iguais.length) iguais = mapa.filter(function (c) { var q = CTR_partes_(c); return q.em === p.em && q.serie === p.serie; });
  var mesmaLetra = iguais.filter(function (c) { return CTR_partes_(c).letra === p.letra; });
  return (mesmaLetra[0] || iguais[0] || sugerido);
}

/** Aluno do 9º ano (ou já no 1º ano do médio, depois da virada): sai da 4ª série do EF e vai para a 1ª do EM. */
function CTR_vaiParaMedio_(turmaRegular) {
  var t = CTR_txt_(turmaRegular).toUpperCase().replace(/\s+/g, '');
  return /^9[A-Z]?$/.test(t) || /^1[A-Z]?(NEM|FD|AGRO)$/.test(t) || /^9º?ANO/.test(t);
}

/**
 * POST CTR_AVANCAR: copia os alunos ativos do ano "de" para o ano "para" na turma de destino.
 * Só leva quem ainda está na aba Alunos (rodar depois da Virada do Ano). previa: true só calcula.
 */
function CTR_avancar_(sessao, corpo) {
  var de = parseInt(corpo.de, 10) || CTR_anoAtual_() - 1, para = parseInt(corpo.para, 10) || de + 1;
  if (para <= de) return { status: 'error', message: 'O ano de destino tem de ser depois do de origem.' };
  var destinos = corpo.destinos || {};
  var mapa = CTR_mapaAlunos_();
  var linhas = CTR_linhas_();
  var jaTem = {};
  linhas.forEach(function (l) { if (parseInt(l[0], 10) === para) jaTem[CTR_txt_(l[1]).toUpperCase()] = true; });
  var agora = Utilities.formatDate(new Date(), 'GMT-3', 'dd/MM/yyyy HH:mm');
  var resumo = {}, novas = [], conflito = {};
  var mapaProx = CTR_turmasDoMapa_(para);
  var temDestino = function (k) { return Object.prototype.hasOwnProperty.call(destinos, k); };
  linhas.forEach(function (l) {
    if (parseInt(l[0], 10) !== de) return;
    var origem = CTR_txt_(l[1]).toUpperCase();
    var destino = temDestino(origem) ? CTR_txt_(destinos[origem]).toUpperCase() : CTR_noMapa_(CTR_destinoSugerido_(origem), mapaProx);
    var po = CTR_partes_(origem);
    var ultimaEF = po && !po.em && po.serie === 4;
    var r = resumo[origem];
    if (!r) {
      r = resumo[origem] = { origem: origem, destino: destino, levados: 0, terminam: 0, saiuDaEscola: 0, inativos: 0 };
      // 4ª série do EF: quem está no 9º ano vai para a 1ª série do Ensino Médio
      if (ultimaEF) { r.destinoEM = temDestino(origem + '|EM') ? CTR_txt_(destinos[origem + '|EM']).toUpperCase() : CTR_noMapa_('ROB-EM1A-M', mapaProx); r.paraEM = 0; }
    }
    if (!CTR_ativo_(l[6])) { r.inativos++; return; }
    var oficial = mapa[CTR_norm_(l[4])];
    var alvo = destino;
    if (ultimaEF && oficial && CTR_vaiParaMedio_(oficial.turma) && r.destinoEM) alvo = r.destinoEM;
    if (!alvo) { r.terminam++; return; }
    if (!oficial) { r.saiuDaEscola++; return; }
    if (jaTem[alvo]) conflito[alvo] = true;
    if (alvo === r.destinoEM && ultimaEF) r.paraEM++; else r.levados++;
    destino = alvo;
    novas.push([para, destino, CTR_rotulo_(destino), CTR_txt_(l[3]), oficial.nome, oficial.turma, 'Ativo', agora, sessao.email]);
  });
  var lista = Object.keys(resumo).sort().map(function (k) { return resumo[k]; });
  var conflitos = Object.keys(conflito);
  if (corpo.previa) return { status: 'success', previa: true, de: de, para: para, turmas: lista, conflitos: conflitos };
  if (conflitos.length && !corpo.substituir) return { status: 'error', message: 'Já existem alunos em ' + para + ' nas turmas: ' + conflitos.join(', ') + '.', conflitos: conflitos };
  var resto = linhas.filter(function (l) { return !(parseInt(l[0], 10) === para && conflito[CTR_txt_(l[1]).toUpperCase()]); });
  CTR_reescrever_(resto.concat(novas));
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'CTR_AVANCAR', de + ' → ' + para + ' (' + novas.length + ' alunos)');
  return { status: 'success', de: de, para: para, turmas: lista, gravados: novas.length };
}

/**
 * =====================================================================
 *  SIGA v3 — Mapa de Distribuição de Aulas
 * =====================================================================
 *  Cole num arquivo novo do Apps Script chamado "distribuicao".
 *  Rotas (seguranca.gs):
 *    GET  ?aba=distrib_dados&ano=2027  (nível 3: ver)  → mapa salvo + professores do cadastro
 *    POST DISTRIB_SALVAR               (nível 4: editar) → grava o mapa do ano
 *
 *  O mapa inteiro de um ano fica na aba "Distribuicao" (uma linha por ano,
 *  em JSON dividido em colunas). A cada salvamento é escrita também a aba
 *  "Distribuicao_2027", legível, com cada aula atribuída, as outras funções
 *  e o total de cada professor — dá para filtrar, imprimir ou conferir
 *  direto na planilha.
 * =====================================================================
 */

var DIS_CONFIG = {
  ABA: 'Distribuicao',
  PEDACO: 45000,           // caracteres por célula (limite do Sheets: 50.000)
  MAX_TOTAL: 900000,
  LIMITE_SEMANA: 40,
  TABELA_HA: [0, 0, 0, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 10, 10]
};

function DIS_haEsperada_(aulas) {
  var n = Math.max(0, parseInt(aulas, 10) || 0), t = DIS_CONFIG.TABELA_HA;
  return n < t.length ? t[n] : t[t.length - 1];
}

function DIS_aba_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var aba = ss.getSheetByName(DIS_CONFIG.ABA);
  if (!aba) { aba = ss.insertSheet(DIS_CONFIG.ABA); aba.getRange(1, 1, 1, 5).setValues([['Ano', 'Versão', 'Salvo em', 'Por', 'Mapa (JSON, continua nas colunas seguintes)']]); }
  return aba;
}

function DIS_ler_(ano) {
  var dados = DIS_aba_().getDataRange().getValues();
  for (var i = 1; i < dados.length; i++) {
    if (parseInt(dados[i][0], 10) !== ano) continue;
    var json = dados[i].slice(4).join('');
    var estado = null;
    try { estado = json ? JSON.parse(json) : null; } catch (e) { estado = null; }
    return { linha: i + 1, versao: parseInt(dados[i][1], 10) || 0,
             salvoEm: dados[i][2] instanceof Date ? Utilities.formatDate(dados[i][2], 'GMT-3', 'dd/MM/yyyy HH:mm') : String(dados[i][2] || ''),
             por: String(dados[i][3] || ''), estado: estado };
  }
  return { linha: 0, versao: 0, salvoEm: '', por: '', estado: null };
}

/** GET distrib_dados */
function DIS_dados_(anoPedido) {
  var anoAtual = parseInt(PropertiesService.getScriptProperties().getProperty('ANO_LETIVO'), 10) || new Date().getFullYear();
  var ano = parseInt(anoPedido, 10) || (anoAtual + 1);
  var salvo = DIS_ler_(ano);
  var anosSalvos = DIS_aba_().getDataRange().getValues().slice(1).map(function (l) { return parseInt(l[0], 10); }).filter(function (x) { return x; });
  var usuarios = [];
  var u = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Usuários');
  if (u) u.getDataRange().getValues().slice(1).forEach(function (l) {
    if (!l[0] || !l[1]) return;
    usuarios.push({ email: String(l[0]).trim().toLowerCase(), nome: String(l[1]).trim(), setor: String(l[2] || '').trim(), disciplinas: String(l[9] || '').trim() });
  });
  var turmasAno = typeof VIR_lerTurmasSalvas_ === 'function' ? VIR_lerTurmasSalvas_(ano) : [];
  return { status: 'success', ano: ano, anoAtual: anoAtual, anosSalvos: anosSalvos, versao: salvo.versao, salvoEm: salvo.salvoEm,
           por: salvo.por, estado: salvo.estado, usuarios: usuarios, turmasAno: turmasAno };
}

function DIS_validar_(e) {
  if (!e || typeof e !== 'object') return 'Mapa vazio.';
  var listas = ['turmas', 'disciplinas', 'celulas', 'professores', 'funcoes'];
  for (var i = 0; i < listas.length; i++) if (!Array.isArray(e[listas[i]])) return 'Mapa incompleto (' + listas[i] + ').';
  var ids = {};
  e.professores.forEach(function (p) { ids[String(p.id)] = true; });
  for (var c = 0; c < e.celulas.length; c++) {
    var cel = e.celulas[c];
    if (!Array.isArray(cel.partes)) return 'Célula sem partes.';
    for (var k = 0; k < cel.partes.length; k++) {
      var pr = cel.partes[k].professor;
      if (pr && !ids[String(pr)]) return 'Professor desconhecido numa célula (' + cel.turma + ').';
    }
  }
  return '';
}

/** Resumo por professor: aulas, H.A. pela tabela, funções (h) e jornada. */
function DIS_resumo_(e) {
  var r = {};
  e.professores.forEach(function (p) { r[p.id] = { p: p, aulas: 0, funcoes: 0, itens: [] }; });
  var nomeDisc = {}, rotTurma = {};
  e.disciplinas.forEach(function (d) { nomeDisc[d.id] = d; });
  e.turmas.forEach(function (t) { rotTurma[t.codigo] = t.rotulo || t.codigo; });
  e.celulas.forEach(function (c) {
    c.partes.forEach(function (pt, i) {
      if (!pt.professor || !r[pt.professor]) return;
      var aulas = parseInt(pt.aulas, 10) || 0;
      r[pt.professor].aulas += aulas;
      r[pt.professor].itens.push({ turma: c.turma, rotulo: rotTurma[c.turma] || c.turma, disciplina: nomeDisc[c.disciplina] || { codigo: '', nome: c.disciplina },
                                   parte: c.partes.length > 1 ? i + 1 : '', aulas: aulas, texto: pt.rotulo || String(aulas), obs: pt.obs || '' });
    });
  });
  e.funcoes.forEach(function (f) {
    if (!f.professor || !r[f.professor]) return;
    var h = parseInt(f.horas, 10) || 0;
    if (f.aulas) r[f.professor].aulas += h; else r[f.professor].funcoes += h;
  });
  Object.keys(r).forEach(function (k) {
    var x = r[k];
    x.ha = DIS_haEsperada_(x.aulas);
    x.jornada = x.aulas + x.ha + x.funcoes;
  });
  return r;
}

/** POST DISTRIB_SALVAR { ano, versao, estado, forcar } */
function DIS_salvar_(sessao, corpo) {
  var ano = parseInt(corpo.ano, 10);
  if (!(ano >= 2020 && ano <= 2100)) return { status: 'error', message: 'Ano inválido.' };
  var erro = DIS_validar_(corpo.estado);
  if (erro) return { status: 'error', message: erro };
  var json = JSON.stringify(corpo.estado);
  if (json.length > DIS_CONFIG.MAX_TOTAL) return { status: 'error', message: 'Mapa grande demais.' };

  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var salvo = DIS_ler_(ano);
    if (salvo.linha && salvo.versao !== (parseInt(corpo.versao, 10) || 0) && !corpo.forcar) {
      return { status: 'conflito', message: 'O mapa foi salvo por ' + salvo.por + ' em ' + salvo.salvoEm + ' depois que você abriu esta tela.', versao: salvo.versao };
    }
    var aba = DIS_aba_();
    var pedacos = [];
    for (var i = 0; i < json.length; i += DIS_CONFIG.PEDACO) pedacos.push(json.slice(i, i + DIS_CONFIG.PEDACO));
    var versao = salvo.versao + 1;
    var linha = [ano, versao, new Date(), sessao.email].concat(pedacos);
    var n = salvo.linha || aba.getLastRow() + 1;
    var largura = Math.max(aba.getLastColumn(), linha.length);
    if (salvo.linha) aba.getRange(n, 1, 1, largura).clearContent();
    aba.getRange(n, 1, 1, linha.length).setValues([linha]);
    DIS_escreverLegivel_(ano, corpo.estado);
  } finally { lock.releaseLock(); }
  if (typeof SEG_auditar_ === 'function') SEG_auditar_(sessao, 'DISTRIB_SALVAR', String(ano) + ' v' + versao);
  return { status: 'success', versao: versao };
}

/** Aba "Distribuicao_ANO": aulas atribuídas, funções e totais por professor. */
function DIS_escreverLegivel_(ano, e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nome = 'Distribuicao_' + ano;
  var aba = ss.getSheetByName(nome) || ss.insertSheet(nome);
  aba.clearContents();
  var res = DIS_resumo_(e), linhas = [];
  linhas.push(['TOTAIS POR PROFESSOR', '', '', '', '', '', '', '']);
  linhas.push(['Professor', 'Vínculo', 'Carga (h)', 'Aulas', 'H.A. (tabela)', 'Funções (h)', 'Jornada (h)', 'Situação']);
  Object.keys(res).map(function (k) { return res[k]; }).filter(function (x) { return x.p.ativo !== false; })
    .sort(function (a, b) { return (a.p.vinculo === b.p.vinculo ? 0 : a.p.vinculo === 'QPM' ? -1 : 1) || a.p.nome.localeCompare(b.p.nome); })
    .forEach(function (x) {
      var carga = parseInt(x.p.carga, 10) || 0;
      var sit = x.jornada > DIS_CONFIG.LIMITE_SEMANA ? 'ACIMA DE 40h' : (carga && x.jornada < carga ? 'faltam ' + (carga - x.jornada) + 'h' : (carga && x.jornada > carga ? (x.jornada - carga) + 'h a mais que a carga' : 'ok'));
      linhas.push([x.p.nome, x.p.vinculo || '', carga || '', x.aulas, x.ha, x.funcoes, x.jornada, sit]);
    });
  linhas.push(['', '', '', '', '', '', '', '']);
  linhas.push(['AULAS ATRIBUÍDAS', '', '', '', '', '', '', '']);
  linhas.push(['Turma', 'Cód.', 'Disciplina', 'Parte', 'Aulas', 'Como no mapa', 'Professor', 'Vínculo']);
  var porId = {};
  e.professores.forEach(function (p) { porId[p.id] = p; });
  var rot = {}, disc = {};
  e.turmas.forEach(function (t) { rot[t.codigo] = t.rotulo || t.codigo; });
  e.disciplinas.forEach(function (d) { disc[d.id] = d; });
  var vagas = 0;
  e.celulas.forEach(function (c) {
    c.partes.forEach(function (pt, i) {
      var p = porId[pt.professor];
      if (!p) vagas += parseInt(pt.aulas, 10) || 0;
      var d = disc[c.disciplina] || { codigo: '', nome: c.disciplina };
      linhas.push([rot[c.turma] || c.turma, d.codigo, d.nome, c.partes.length > 1 ? i + 1 : '', parseInt(pt.aulas, 10) || 0,
                   (pt.rotulo || '') + (pt.obs ? ' (' + pt.obs + ')' : ''), p ? p.nome : '— VAGA —', p ? p.vinculo || '' : '']);
    });
  });
  linhas.push(['', '', '', '', '', '', '', '']);
  linhas.push(['OUTRAS FUNÇÕES', '', '', '', '', '', '', '']);
  linhas.push(['Função', 'Turno', 'Horas', '', '', '', 'Professor', 'Vínculo']);
  e.funcoes.forEach(function (f) {
    var p = porId[f.professor];
    linhas.push([f.funcao, f.turno || '', parseInt(f.horas, 10) || 0, '', '', '', p ? p.nome : '— VAGA —', p ? p.vinculo || '' : '']);
  });
  linhas.splice(1, 0, ['Aulas sem professor: ' + vagas, '', '', '', '', '', 'Atualizado em', Utilities.formatDate(new Date(), 'GMT-3', 'dd/MM/yyyy HH:mm')]);
  aba.getRange(1, 1, linhas.length, 8).setValues(linhas);
}

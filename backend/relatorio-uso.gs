/**
 * =====================================================================
 *  SIGA — Relatório de uso dos apontamentos (números, SEM nomes)
 * =====================================================================
 *  Rode RELATORIO_usoSIGA() no editor do Apps Script (▶ Executar) e copie o
 *  "Registro de execução". Serve para campanhas de incentivo: compara quantos
 *  usuários PODEM fazer apontamentos com quantos de fato fazem.
 *
 *  Quem pode apontar: aba "Usuários" com nível 2 ou mais (a operação SALVAR
 *  exige nível 2). Quem apontou: coluna E (Funcionário) da aba "Registros",
 *  que guarda o nome de quem fez o apontamento.
 * =====================================================================
 */
function RELATORIO_usoSIGA() {
  var INICIO_ANO_LETIVO = '2026-02-01';      // troque no ano seguinte
  var NIVEL_MINIMO = 2;

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  var log = function (s) { console.log(s); Logger.log(s); };

  // ---- quem pode apontar
  var usuarios = ss.getSheetByName('Usuários').getDataRange().getValues();
  var cab = usuarios[0].map(norm);
  var iNome = cab.indexOf('nome'), iSetor = cab.indexOf('setor'), iNivel = cab.indexOf('nivel');
  if (iNome < 0) iNome = 1; if (iSetor < 0) iSetor = 2; if (iNivel < 0) iNivel = 3;
  var aptos = {};            // nome normalizado → setor
  usuarios.slice(1).forEach(function (l) {
    var nome = norm(l[iNome]);
    if (nome && (parseInt(l[iNivel], 10) || 0) >= NIVEL_MINIMO) aptos[nome] = norm(l[iSetor]) || 'outros';
  });

  // ---- quem apontou
  var inicio = new Date(INICIO_ANO_LETIVO + 'T00:00:00');
  var hoje = new Date();
  var trintaDias = new Date(hoje.getTime() - 30 * 86400000);
  var dataDe = function (v) {
    if (v && typeof v.getTime === 'function') return v;
    var m = String(v || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
  };
  var porPessoaAno = {}, porPessoa30 = {}, totalAno = 0, total30 = 0, foraDoCadastro = 0;
  ss.getSheetByName('Registros').getDataRange().getValues().slice(1).forEach(function (l) {
    var d = dataDe(l[0]);
    if (!d || d < inicio) return;
    var quem = norm(l[4]);
    if (!quem) return;
    if (!aptos[quem]) { foraDoCadastro++; }
    totalAno++;
    porPessoaAno[quem] = (porPessoaAno[quem] || 0) + 1;
    if (d >= trintaDias) { total30++; porPessoa30[quem] = (porPessoa30[quem] || 0) + 1; }
  });

  // ---- por setor
  var setores = {};
  Object.keys(aptos).forEach(function (n) {
    var s = aptos[n];
    var x = setores[s] || (setores[s] = { aptos: 0, usaramAno: 0, usaram30: 0, apontamentos: 0 });
    x.aptos++;
    if (porPessoaAno[n]) { x.usaramAno++; x.apontamentos += porPessoaAno[n]; }
    if (porPessoa30[n]) x.usaram30++;
  });
  var nAptos = Object.keys(aptos).length;
  var usaramAno = Object.keys(aptos).filter(function (n) { return porPessoaAno[n]; }).length;
  var usaram30 = Object.keys(aptos).filter(function (n) { return porPessoa30[n]; }).length;
  var pct = function (a, b) { return b ? Math.round(100 * a / b) + '%' : '—'; };
  var faixas = { '1 a 5': 0, '6 a 20': 0, '21 a 50': 0, 'mais de 50': 0 };
  Object.keys(aptos).forEach(function (n) {
    var q = porPessoaAno[n] || 0;
    if (!q) return;
    if (q <= 5) faixas['1 a 5']++; else if (q <= 20) faixas['6 a 20']++; else if (q <= 50) faixas['21 a 50']++; else faixas['mais de 50']++;
  });

  log('=== USO DO SIGA — apontamentos (sem nomes) ===');
  log('Período: ' + INICIO_ANO_LETIVO.split('-').reverse().join('/') + ' até hoje · últimos 30 dias desde ' + Utilities.formatDate(trintaDias, 'GMT-3', 'dd/MM/yyyy'));
  log('Usuários que PODEM fazer apontamentos (nível ' + NIVEL_MINIMO + '+): ' + nAptos);
  log('Fizeram ao menos 1 apontamento no ano: ' + usaramAno + ' (' + pct(usaramAno, nAptos) + ')');
  log('Fizeram ao menos 1 apontamento nos últimos 30 dias: ' + usaram30 + ' (' + pct(usaram30, nAptos) + ')');
  log('Apontamentos no ano: ' + totalAno + ' · nos últimos 30 dias: ' + total30);
  log('Média por pessoa que usa: ' + (usaramAno ? Math.round(totalAno / usaramAno) : 0) + ' apontamentos no ano');
  log('Quantos apontamentos cada usuário fez no ano: ' + Object.keys(faixas).map(function (k) { return k + ': ' + faixas[k]; }).join(' · '));
  Object.keys(setores).sort().forEach(function (s) {
    var x = setores[s];
    log('Setor ' + s + ': ' + x.aptos + ' podem · ' + x.usaramAno + ' usaram no ano (' + pct(x.usaramAno, x.aptos) + ') · ' + x.usaram30 + ' nos últimos 30 dias · ' + x.apontamentos + ' apontamentos');
  });
  if (foraDoCadastro) log('Obs.: ' + foraDoCadastro + ' apontamento(s) feitos por nomes que não estão (mais) na aba Usuários com nível ' + NIVEL_MINIMO + '+.');
}

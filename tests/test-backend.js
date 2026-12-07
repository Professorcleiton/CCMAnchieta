// Uso: node tests/test-backend.js caminho/para/Codigo.gs
// Testa backend/seguranca.gs junto com o SEU Código.gs (que não fica no repositório).
const fs=require('fs'),crypto=require('crypto'),assert=require('assert'),vm=require('vm'),path=require('path');
const s8=b=>Array.from(b,x=>x>127?x-256:x), u8=a=>Buffer.from(Array.from(a,x=>x&255));
const arquivo=process.argv[2];
if(!arquivo){console.error('Informe o caminho do Código.gs: node tests/test-backend.js Codigo.gs');process.exit(2);}
let codigo=fs.readFileSync(arquivo,'utf8');
codigo=codigo.replace('function doGet(e)','function doGetOriginal(e)').replace('function doPost(e)','function doPostOriginal(e)');
const cache={};
let gidSeq=1000;
function sheet(name,rows,gid){return{name,rows,_gid:gid||(gidSeq++),getSheetId(){return this._gid},getDataRange(){return{getValues:()=>rows.map(r=>r.slice())}},appendRow(r){rows.push(r.slice())},setFrozenRows(){},
 getLastRow(){return rows.length},getLastColumn(){return Math.max(0,...rows.map(r=>r.length))},deleteRow(i){rows.splice(i-1,1)},clearContents(){rows.length=0},
 getRange(l,c,nr,nc){const bloco=()=>rows.slice(l-1,l-1+(nr||1)).map(r=>Array.from({length:nc||1},(_,k)=>r[c-1+k]===undefined?'':r[c-1+k]));
  return{clearContent(){for(let i=0;i<(nr||1);i++){const r=rows[l-1+i];if(r)for(let k=0;k<(nc||1);k++)r[c-1+k]='';}},setValues(v){v.forEach((linha,di)=>{rows[l-1+di]=rows[l-1+di]||[];linha.forEach((x,i)=>rows[l-1+di][c-1+i]=x)})},setValue(v){rows[l-1][c-1]=v},getValues:bloco,getDisplayValues:()=>bloco().map(r=>r.map(String)),setFontWeight(){return this},setBackground(){return this},setFontColor(){return this},setNumberFormat(){return this}}}}}
const S={};
function add(n,rows){S[n]=sheet(n,rows)}
add('Usuários',[['email','nome','setor','nivel','senha'],['prof@x.com','Prof Ana','professores',1,'1234'],['sec@x.com','Secretaria','secretaria',3,'5555'],['dir@x.com','Diretor','direcao',4,'9999']]);
add('Alunos',[['id','nome','turma','cod'],[1,'JOÃO DA SILVA','6º Ano A','6A'],[2,'MARIA SOUZA','7º Ano B','7B']]);
add('Responsaveis',[['email','nome','senha','tel','aluno','push'],['pai@x.com','Pai','999999','44999','JOÃO DA SILVA','']]);
const regs=[['data','aluno','setor','texto','func']];
for(let i=0;i<250;i++) regs.push([new Date(2026,0,1),'MARIA SOUZA','ped','m'+i,'x']);
regs.splice(1,0,[new Date(2026,0,1),'JOÃO DA SILVA','ped','velho <b>','Prof']);
add('Registros',regs);
const ctx={console,Date,Math,JSON,String,Number,Array,Object,parseInt,Set,
 CacheService:{getScriptCache:()=>({get:k=>cache[k]??null,put:(k,v)=>{cache[k]=v},remove:k=>{delete cache[k]}})},
 SpreadsheetApp:{getActiveSpreadsheet:()=>({getId:()=>'PLANILHA',getSheetByName:n=>S[n]||null,insertSheet:n=>(S[n]=sheet(n,[])),deleteSheet:a=>{delete S[a.name]},getSheets:()=>Object.values(S)})},
 ContentService:{MimeType:{JSON:'json',TEXT:'text',JAVASCRIPT:'js'},createTextOutput:s=>({c:s,getContent(){return this.c},setMimeType(){return this}})},
 Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:1},MacAlgorithm:{HMAC_SHA_256:1},Charset:{UTF_8:1},
  computeDigest:(a,t)=>s8(crypto.createHash('sha256').update(typeof t==='string'?Buffer.from(t):u8(t)).digest()),
  computeHmacSignature:(a,v,k)=>s8(crypto.createHmac('sha256',u8(k)).update(u8(v)).digest()),
  base64Encode:b=>u8(b).toString('base64'),base64Decode:s=>s8(Buffer.from(s,'base64')),
  base64EncodeWebSafe:b=>(typeof b==='string'?Buffer.from(b):u8(b)).toString('base64').replace(/\+/g,'-').replace(/\//g,'_'),
  base64DecodeWebSafe:s=>s8(Buffer.from(s.replace(/-/g,'+').replace(/_/g,'/'),'base64')),
  newBlob:(d,t,n)=>typeof d==='string'?{getBytes:()=>s8(Buffer.from(d,'utf8'))}:{bytes:d,type:t,name:n},
  formatDate:(d,tz,p)=>p==='yyyy-MM-dd'?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):d.toISOString()},
 PropertiesService:{_p:{},getScriptProperties(){const p=this._p;return{getProperty:k=>p[k]??null,setProperty:(k,v)=>{p[k]=v}}}},
 DriveApp:{arquivos:[],copias:[],getFileById(id){const self=this;return{makeCopy(n){self.copias.push(n);return{getUrl:()=>'https://docs.google.com/copia/'+self.copias.length}}}},getFolderById(){const self=this;return{createFile(b){const f={nome:b.name,tipo:b.type,setDescription(){},getUrl:()=>'https://drive.google.com/file/d/'+self.arquivos.length};self.arquivos.push(f);return f}}}},
 UrlFetchApp:{calls:[],fetch(u,o){this.calls.push({u,o});return{getResponseCode:()=>201,getContentText:()=>''}}},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 MailApp:{sent:[],falhar:false,sendEmail(o,a,b){if(this.falhar)throw new Error('Cota diária de e-mail excedida');this.sent.push(typeof o==='object'?o:{to:o,subject:a,body:b})}},
 Logger:{log(){}}};
vm.createContext(ctx);
vm.runInContext(codigo,ctx);
if(!vm.runInContext('typeof PASTA_DOCUMENTOS_ID',ctx).includes('string')) vm.runInContext("var PASTA_DOCUMENTOS_ID='x'",ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','seguranca.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','push-e-documentos.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','noticias.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','frequenciometro.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','horarios.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','virada-ano.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','plataformas.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','atas.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','distribuicao.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','contraturno.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','whatsapp.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','agendamentos.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','modo-distribuicao.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','usuarios-disciplinas.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','atendimentos.gs'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','alunos-importar.gs'),'utf8'),ctx);
const G=p=>JSON.parse(ctx.doGet({parameter:p}).getContent());
const P=b=>{const o=ctx.doPost({parameter:{},postData:{contents:JSON.stringify(b)}}).getContent();try{return JSON.parse(o)}catch(e){return o}};
// --- acesso anônimo bloqueado
for (const a of ['usuarios','todos_os_dados','alunos','patrimonio','']) assert.strictEqual(G({aba:a}).status,'unauthorized',a);
assert.strictEqual(G({operacao:'LOGIN_RESPONSAVEL',email:'pai@x.com',senha:'999999'}).status,'unauthorized'); // rota GET antiga fechada
// --- login servidor (senha antiga) + migração para hash
let L=P({operacao:'LOGIN',email:'prof@x.com',senha:'1234'}); assert.strictEqual(L.status,'success'); assert.strictEqual(L.nivel,1);
assert(S['Usuários'].rows[1][4].startsWith('sha256$'),'senha migrada');
L=P({operacao:'LOGIN',email:'prof@x.com',senha:'1234'}); assert.strictEqual(L.status,'success','login após migração');
assert.strictEqual(P({operacao:'LOGIN',email:'prof@x.com',senha:'0000'}).status,'invalid');
const tp=L.token; assert(S.Sessoes.rows.some(r=>r[0]===tp),'token na aba Sessoes');
// sessão sobrevive sem cache (cai para validarToken do Código.gs)
for (const k of Object.keys(cache)) if(k.startsWith('sess_')) delete cache[k];
assert.strictEqual(G({aba:'horarios',token:tp}).status,'error'); // Horarios não existe no mock -> resposta do código original
assert.strictEqual(G({aba:'usuarios',token:tp}).status,'forbidden');
// professor não lê rascunhos de outro
let capt=null; const orig=ctx.listarRascunhosProfessor; ctx.listarRascunhosProfessor=e=>{capt=e;return[]};
vm.runInContext('listarRascunhosProfessor=this.listarRascunhosProfessor',ctx);
G({aba:'avaliacoes_rascunhos',email:'outro@x.com',token:tp}); assert.strictEqual(capt,'prof@x.com');
// professor nível 1 não pode SALVAR (original exige 2) nem excluir usuário
assert.strictEqual(P({operacao:'SALVAR',token:tp,aluno:'MARIA SOUZA',texto:'x'}).status,'forbidden');
assert.strictEqual(P({operacao:'USER_DELETAR',token:tp,email:'dir@x.com'}).status,'forbidden');
// --- secretaria / direção
const ts=P({operacao:'LOGIN',email:'sec@x.com',senha:'5555'}).token;
assert(Array.isArray(G({aba:'usuarios',token:ts})));
assert.strictEqual(P({operacao:'SALVAR',token:ts,aluno:'JOÃO DA SILVA',setor:'ped',texto:'novo'}).status,'success');
assert.strictEqual(S.Registros.rows.at(-1)[4],'Secretaria','autor vem da sessão');
const td=P({operacao:'LOGIN',email:'dir@x.com',senha:'9999'}).token;
assert.strictEqual(P({operacao:'USER_SALVAR',token:td,email:'novo@x.com',nome:'Novo',setor:'professores',nivel:1,senha:'Anchieta2026'}).status,'success');
assert.strictEqual(P({operacao:'LOGIN',email:'novo@x.com',senha:'Anchieta2026'}).status,'success','senha alfanumérica');
assert.strictEqual(P({operacao:'LOGIN',email:'novo@x.com',senha:'2026'}).status,'invalid','não aceita só os números');
let t=G({aba:'tabela',nome:'Alunos',token:tp}); assert.strictEqual(t.table.rows[0].c[1].v,'JOÃO DA SILVA');
// --- responsável legado
let R=P({operacao:'LOGIN_RESPONSAVEL',email:'pai@x.com',senha:'999999'}); assert.strictEqual(R.status,'success'); assert.deepStrictEqual(R.alunos,['JOÃO DA SILVA']);
assert(S.Responsaveis.rows[1][2].startsWith('sha256$'));
let D=G({operacao:'todos_os_dados',token:R.token});
assert.deepStrictEqual(Object.keys(D),['apontamentos','documentos','ocorrencias','atas']);
assert(D.apontamentos.length>=1 && D.apontamentos.every(a=>a.aluno==='JOÃO DA SILVA'),'só o filho');
assert(D.apontamentos.some(a=>a.texto==='velho <b>'),'registro antigo (fora dos 200) aparece');
assert.strictEqual(G({aba:'alunos',token:R.token}).length,1);
assert.strictEqual(G({operacao:'fatos_emitidos',alunos:'MARIA SOUZA',token:R.token}).status,'forbidden');
assert.strictEqual(P({operacao:'SALVAR',token:R.token}).status,'forbidden');
// push: token de sessão em tokenSessao, e-mail forçado
assert.strictEqual(P({operacao:'salvar_token_push',email:'vitima@x.com',token:'{"endpoint":"x"}',tokenSessao:R.token}).status,'success');
assert.strictEqual(S.Responsaveis.rows[1][5],'{"endpoint":"x"}');
assert.strictEqual(P({operacao:'salvar_token_push',email:'pai@x.com',token:'{"endpoint":"y"}'}).status,'unauthorized');
// --- cadastro novo -> pendente -> aprovação
let C=P({operacao:'CADASTRAR_RESPONSAVEL',email:'mae@x.com',nome:'Mãe',senha:'Familia2026',telefone:'(44) 99999-0000',filhos:['maria souza','Fulano Inexistente']});
assert.strictEqual(C.status,'pending'); assert(/Fulano/.test(C.message));
assert(S.Responsaveis.rows.filter(r=>r[0]==='mae@x.com').every(r=>String(r[2]).startsWith('sha256$')));
assert.strictEqual(P({operacao:'CADASTRAR_RESPONSAVEL',email:'mae@x.com',nome:'X',senha:'outra123',telefone:'(44) 99999-0000',filhos:['maria souza']}).status,'error','e-mail duplicado');
assert.strictEqual(P({operacao:'CADASTRAR_RESPONSAVEL',email:'pai2@x.com',nome:'X',senha:'abc',telefone:'44999990000',filhos:['maria souza']}).status,'error','senha curta');
assert.strictEqual(P({operacao:'LOGIN_RESPONSAVEL',email:'mae@x.com',senha:'Familia2026'}).status,'pending');
let lista=G({aba:'responsaveis_cadastros',token:ts}); const mae=lista.find(v=>v.email==='mae@x.com');
assert.strictEqual(mae.filhos[0].nomeOficial,'MARIA SOUZA'); assert.strictEqual(mae.filhos[1].encontrado,false);
assert.strictEqual(P({operacao:'APROVAR_RESPONSAVEL',token:tp,email:'mae@x.com',alunos:['MARIA SOUZA']}).status,'forbidden','professor não aprova');
assert.strictEqual(P({operacao:'APROVAR_RESPONSAVEL',token:ts,email:'mae@x.com',alunos:['MARIA SOUZA']}).status,'success');
R=P({operacao:'LOGIN_RESPONSAVEL',email:'mae@x.com',senha:'Familia2026'}); assert.deepStrictEqual(R.alunos,['MARIA SOUZA']);
// revogar derruba a sessão na hora
P({operacao:'RECUSAR_RESPONSAVEL',token:ts,email:'mae@x.com'});
assert.strictEqual(G({operacao:'todos_os_dados',token:R.token}).status,'unauthorized');
assert.strictEqual(P({operacao:'LOGIN_RESPONSAVEL',email:'mae@x.com',senha:'Familia2026'}).status,'invalid');
// --- recuperação de senha (responsável com várias linhas)
P({operacao:'RECUPERAR_SENHA',email:'pai@x.com',tipo:'responsavel'});
const cod=ctx.MailApp.sent.at(-1).body.match(/: (\d{6})/)[1];
assert.strictEqual(P({operacao:'REDEFINIR_SENHA',email:'pai@x.com',tipo:'responsavel',codigo:cod,novaSenha:'NovaSenha1'}).status,'success');
assert.strictEqual(P({operacao:'LOGIN_RESPONSAVEL',email:'pai@x.com',senha:'NovaSenha1'}).status,'success');
// --- bloqueio por tentativas (usa o do Código.gs)
for(let i=0;i<3;i++) P({operacao:'LOGIN',email:'sec@x.com',senha:'errada'});
assert.strictEqual(P({operacao:'LOGIN',email:'sec@x.com',senha:'5555'}).status,'blocked');
// logout
P({operacao:'LOGOUT',token:tp}); assert.strictEqual(G({aba:'alunos',token:tp}).status,'unauthorized');
const tp2=()=>{ if(!global.__tp2) global.__tp2=P({operacao:'LOGIN',email:'novo@x.com',senha:'Anchieta2026'}).token; return global.__tp2; };
// ===== Contadores anuais (antes: só os últimos 200 da escola) =====
{
  const ano=new Date().getFullYear();
  S.Registros.rows.push([new Date(ano-1,10,5),'MARIA SOUZA','ped','do ano passado','x']);
  S.Registros.rows.push(['15/03/'+ano+' 08:10','JOÃO DA SILVA','ped','data em texto','x']);
  S.Registros.rows.push(['02/12/'+(ano-1)+' 09:00','JOÃO DA SILVA','ped','texto do ano passado','x']);
  S.Atas_Disciplinares=sheet('Atas_Disciplinares',[['data','aluno','num','arq','link']].concat(
    Array.from({length:230},(_,i)=>[new Date(ano,1,1+i%200),'MARIA SOUZA',String(i),'a.pdf','l'])).concat([[new Date(ano-1,5,1),'MARIA SOUZA','velha','a.pdf','l']]));
  S.Fatos_SEED=sheet('Fatos_SEED',[['data','aluno','tipo','desc']].concat([['10/04/'+ano,'JOÃO DA SILVA','Positivo','ok'],['10/04/'+(ano-1),'JOÃO DA SILVA','Negativo','velho']]));
  const tdirA=P({operacao:'LOGIN',email:'dir@x.com',senha:'9999'}).token;
  const D2=G({aba:'todos_os_dados',token:tdirA});
  const doAno=S.Registros.rows.slice(1).filter(r=>r[0]&&r[1]&&(r[0] instanceof Date?r[0].getFullYear()===ano:(String(r[0]).includes('/'+ano)||String(r[0]).startsWith(ano+'-')))).length;
  assert(doAno>200,'cenário com mais de 200 no ano');
  assert.strictEqual(D2.apontamentos.length,doAno,'todos os apontamentos do ano, sem corte de 200');
  assert(!D2.apontamentos.some(a=>/ano passado/.test(a.texto)),'ano anterior fora');
  assert(D2.apontamentos.some(a=>a.texto==='data em texto'),'data em texto reconhecida');
  assert.strictEqual(D2.atas.length,230,'230 atas do ano (antes: 200)');
  assert.deepStrictEqual(D2.fatos_seed.map(f=>f.tipo),['Positivo']);
  assert.strictEqual(D2.anoLetivo,ano);
  // ano letivo configurável
  ctx.PropertiesService._p.ANO_LETIVO=String(ano-1);
  const D3=G({aba:'todos_os_dados',token:tdirA});
  assert(D3.apontamentos.every(a=>!/^\d{2}\/\d{2}\/\d{4}/.test(a.dataAtual)||a.dataAtual.includes(String(ano-1))));
  delete ctx.PropertiesService._p.ANO_LETIVO;
}
// ===== Documentos (upload_documento) =====
const tpai=P({operacao:'LOGIN_RESPONSAVEL',email:'pai@x.com',senha:'NovaSenha1'}).token;
const pdf=Buffer.concat([Buffer.from('%PDF-1.4\n'),crypto.randomBytes(100)]).toString('base64');
let U=P({operacao:'upload_documento',token:tpai,aluno:'JOÃO DA SILVA',documento:'Comprovante de Residência',nomeArquivo:'conta.pdf',arquivo:pdf});
assert.strictEqual(U.status,'success',JSON.stringify(U));
const docs=S.Documentos_Secretaria.rows; assert.strictEqual(docs.at(-1)[0],'JOÃO DA SILVA'); assert.strictEqual(docs.at(-1)[3],'Enviado'); assert(/drive.google.com/.test(docs.at(-1)[5]));
assert(ctx.MailApp.sent.some(m=>/Documento recebido/.test(m.subject||'')),'aviso à secretaria');
// pedido Pendente existente é atualizado em vez de criar linha nova
docs.push(['JOÃO DA SILVA','6º Ano A','RG','Pendente','01/01/2026','','','']); const nDocs=docs.length;
assert.strictEqual(P({operacao:'upload_documento',token:tpai,aluno:'JOÃO DA SILVA',documento:'RG',nomeArquivo:'rg.pdf',arquivo:pdf}).status,'success');
assert.strictEqual(docs.length,nDocs); assert.strictEqual(docs.at(-1)[3],'Enviado');
assert.strictEqual(P({operacao:'upload_documento',token:tpai,aluno:'MARIA SOUZA',documento:'RG',nomeArquivo:'rg.pdf',arquivo:pdf}).status,'forbidden','filho de outro');
assert.strictEqual(P({operacao:'upload_documento',token:tpai,aluno:'JOÃO DA SILVA',documento:'RG',nomeArquivo:'virus.exe',arquivo:pdf}).status,'error','extensão');
assert.strictEqual(P({operacao:'upload_documento',token:tpai,aluno:'JOÃO DA SILVA',documento:'RG',nomeArquivo:'falso.pdf',arquivo:Buffer.from('MZ....').toString('base64')}).status,'error','conteúdo falso');
assert.strictEqual(P({operacao:'upload_documento',aluno:'JOÃO DA SILVA',documento:'RG',nomeArquivo:'a.pdf',arquivo:pdf}).status,'unauthorized');
assert.strictEqual(ctx.DriveApp.arquivos.length,2);
// ===== Sessão longa do responsável (app "manter conectado") =====
{ const linha=S.Sessoes.rows.find(r=>r[0]===tpai); const dias=(new Date(linha[6])-Date.now())/86400000;
  assert(dias>29 && dias<=30,'responsável: 30 dias ('+dias+')');
  const tdirS=P({operacao:'LOGIN',email:'dir@x.com',senha:'9999'}).token; const ls=S.Sessoes.rows.find(r=>r[0]===tdirS);
  assert((new Date(ls[6])-Date.now())/3600000<=8.01,'equipe continua com 8 h'); }
// ===== Provas no Portal dos Pais =====
{
  const d=n=>{const x=new Date();x.setDate(x.getDate()+n);return x;};
  const iso=x=>[x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-');
  const cab=['ID_Pedido','Data_Pedido','Professor_Email','Professor_Nome','Disciplina','Turma','Trimestre','Data_Prova','Valor','Conteudo_HTML','Anexos_URLs','Qtd_Copias','Observacoes','Status','Data_Status'];
  const L=(id,disc,turma,dp,valor,status)=>[id,'x','prof@x.com','Prof Ana',disc,turma,'3º Trimestre',dp,valor,'<p>QUESTÃO SECRETA 1</p>','https://drive/anexo',30,'',status,''];
  S.Pedidos_Avaliacoes=sheet('Pedidos_Avaliacoes',[cab,
    L('AV1','Matemática','6A',iso(d(3)),'10,0','Pendente'),
    L('AV2','Matemática','6A',iso(d(3)),'10,0','Impresso'),          // versão personalizada: mesma prova
    L('AV3','História','6º Ano A',d(1),'5,0','Impresso'),            // data como Date e turma por extenso
    L('AV4','Ciências','6A',iso(d(5)),'8,0','Rascunho'),
    L('AV5','Inglês','6A',iso(d(6)),'4,0','Cancelado'),
    L('AV6','Geografia','6A',iso(d(-3)),'6,0','Entregue'),           // última semana: aparece
    L('AV7','Arte','6A',iso(d(-20)),'3,0','Entregue'),               // antiga: não aparece
    L('AV8','Matemática','7B',iso(d(2)),'10,0','Pendente')]);        // outra turma
  const PV=G({aba:'provas_filhos',token:tpai});
  assert.strictEqual(PV.status,'success'); assert.strictEqual(PV.filhos.length,1);
  const f=PV.filhos[0]; assert.strictEqual(f.aluno,'JOÃO DA SILVA');
  assert.deepStrictEqual(f.provas.map(p=>p.disciplina),['Geografia','História','Matemática']);
  assert.deepStrictEqual(Object.keys(f.provas[0]).sort(),['data','disciplina','professor','trimestre','valor']);
  assert(!JSON.stringify(PV).includes('SECRETA') && !JSON.stringify(PV).includes('drive/anexo'),'conteúdo e anexos nunca saem');
  assert.strictEqual(f.provas[2].valor,'10,0'); assert.strictEqual(f.provas[2].data,iso(d(3)));
  assert.strictEqual(G({aba:'provas_filhos'}).status,'unauthorized');
}
// ===== Push =====
const sub=JSON.stringify({endpoint:'https://fcm.googleapis.com/fcm/send/abc123',keys:{p256dh:'x',auth:'y'}});
assert.strictEqual(P({operacao:'salvar_token_push',email:'pai@x.com',token:sub,tokenSessao:tpai}).status,'success');
// mãe recusada também tem push salvo — não pode receber
S.Responsaveis.rows.filter(r=>r[0]==='mae@x.com').forEach(r=>r[5]=JSON.stringify({endpoint:'https://fcm.googleapis.com/fcm/send/mae'}));
ctx.UrlFetchApp.calls.length=0; ctx.MailApp.sent.length=0;
const tsec=P({operacao:'LOGIN',email:'sec@x.com',senha:'5555'});
// (sec está bloqueada pelo teste anterior) -> usa direção
const tdir=P({operacao:'LOGIN',email:'dir@x.com',senha:'9999'}).token;
assert.strictEqual(P({operacao:'SALVAR',token:tdir,aluno:'JOÃO DA SILVA',setor:'ped',texto:'Esqueceu o material'}).status,'success');
assert.strictEqual(ctx.UrlFetchApp.calls.length,1,'1 push (pai)'); const call=ctx.UrlFetchApp.calls[0];
assert(call.u.endsWith('/abc123')); assert(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/.test(call.o.headers.Authorization)); assert.strictEqual(call.o.payload,'');
assert(ctx.MailApp.sent.some(m=>m.to==='pai@x.com'),'e-mail ao pai');
P({operacao:'SALVAR',token:tdir,aluno:'MARIA SOUZA',setor:'ped',texto:'x'});
assert(!ctx.UrlFetchApp.calls.some(c=>c.u.endsWith('/mae')),'recusada não recebe push');
assert(!ctx.MailApp.sent.some(m=>m.to==='mae@x.com'),'recusada não recebe e-mail');
// cota de e-mail estourada não derruba o apontamento
ctx.MailApp.falhar=true; const antes=S.Registros.rows.length;
assert.strictEqual(P({operacao:'SALVAR',token:tdir,aluno:'JOÃO DA SILVA',setor:'ped',texto:'y'}).status,'success');
assert.strictEqual(S.Registros.rows.length,antes+1); ctx.MailApp.falhar=false;
// inscrição expirada (410) é removida
ctx.UrlFetchApp.fetch=function(u,o){return{getResponseCode:()=>410,getContentText:()=>'gone'}};
P({operacao:'SALVAR',token:tdir,aluno:'JOÃO DA SILVA',setor:'ped',texto:'z'});
assert.strictEqual(S.Responsaveis.rows.find(r=>r[0]==='pai@x.com')[5],'','inscrição expirada removida');
// ===== Notícias =====
let N=G({aba:'noticias'}); assert.strictEqual(N.status,'success'); assert.deepStrictEqual(N.noticias,[],'pública e vazia');
assert.strictEqual(P({operacao:'NOTICIA_ADICIONAR',link:'https://www.instagram.com/p/ABC123xyz/'}).status,'unauthorized');
assert.strictEqual(P({operacao:'NOTICIA_ADICIONAR',token:tp2(),link:'https://www.instagram.com/p/ABC123xyz/'}).status,'forbidden','professor não publica');
const publicarNoticia=(link,chamada)=>P({operacao:'NOTICIA_ADICIONAR',token:tdir,link,chamada});
assert.strictEqual(publicarNoticia('https://site-malicioso.com/p/x').status,'error');
assert.strictEqual(publicarNoticia('https://www.instagram.com/ccm_anchieta/').status,'error','perfil não é postagem');
assert.strictEqual(publicarNoticia('https://www.instagram.com/p/ABC123xyz/?igsh=MWx0&utm_source=copy','Medalha na OBMEP <b>').status,'success');
assert.strictEqual(publicarNoticia('https://www.instagram.com/ccm_anchieta/reels/DEF456uvw/').status,'success');
assert.strictEqual(publicarNoticia('https://m.facebook.com/anchieta.anchieta.779/posts/pfbid02abc').status,'success');
assert(/já estava/.test(publicarNoticia('https://instagram.com/p/ABC123xyz').message),'duplicada');
ctx.CacheService.getScriptCache().remove('not_publicas');
N=G({aba:'noticias'});
assert.deepStrictEqual(N.noticias.map(n=>n.link),['https://www.facebook.com/anchieta.anchieta.779/posts/pfbid02abc','https://www.instagram.com/reel/DEF456uvw/','https://www.instagram.com/p/ABC123xyz/']);
assert.deepStrictEqual(Object.keys(N.noticias[0]).sort(),['chamada','data','id','link','rede'],'sem e-mail de quem publicou');
const gest=G({aba:'noticias_gestao',token:tdir}); assert.strictEqual(gest.length,3);
assert.strictEqual(G({aba:'noticias_gestao',token:tp2()}).status,'forbidden');
assert.strictEqual(P({operacao:'NOTICIA_OCULTAR',token:tdir,id:gest[0].id}).status,'success');
assert.strictEqual(G({aba:'noticias'}).noticias.length,2,'oculta some do site');
// ===== Frequenciômetro (abas como nas capturas de tela da escola) =====
S.frequencia=sheet('frequencia',[['Turma','Frequência','Bloco','Troféus','Código da Turma'],['6º A - EF',91.26,'manha',2,''],['1º A - NEM',81.86,'manha',0,'2625700'],['3º B - NEM',84.44,'manha',0,'2625837/836']]);
S.HistoricoGeral=sheet('HistoricoGeral',[['Semana','Media'],[1,'92.77'],[2,'92.41'],[21,87.73],[22,89.8],['Esta',0]]);
S.Alunos.rows.push(['3','PEDRO NEM','1º Ano A NEM','1NEM']);
let F=G({aba:'frequenciometro'});
assert.strictEqual(F.status,'success'); assert.strictEqual(F.frequencia.length,4); assert.strictEqual(F.frequencia[1][0],'6º A - EF');
const hist=F.historico.slice(1);
assert.deepStrictEqual(hist.map(h=>h[0]),['1','2','21','22','Esta'],'Esta calculada, sem o zero antigo');
assert.strictEqual(hist[0][1],'92,77','92.77 lido como 92,77');
assert.strictEqual(hist.at(-1)[1],((91.26+81.86+84.44)/3).toFixed(2).replace('.',','),'Esta = média atual');
assert(!JSON.stringify(F).includes('PEDRO'),'sem nomes de alunos no público');
assert.strictEqual(G({aba:'frequenciometro_alunos'}).status,'unauthorized','sem chave');
vm.runInContext('FREQ_gerarChaveTV()',ctx); const chave=ctx.PropertiesService._p.FREQ_CHAVE_TV; assert.strictEqual(chave.length,24);
assert.strictEqual(G({aba:'frequenciometro_alunos',chave:'x'.repeat(24)}).status,'unauthorized','chave errada');
let A=G({aba:'frequenciometro_alunos',chave}); assert(A.alunos.some(a=>a[1]==='PEDRO NEM'));
assert.strictEqual(P({operacao:'SORTEIO_REGISTRAR',nome:'MARIA SOUZA',turma:'7B'}).status,'unauthorized');
assert.strictEqual(P({operacao:'SORTEIO_REGISTRAR',chave,nome:'MARIA SOUZA',turma:'7B'}).status,'success');
assert.strictEqual(P({operacao:'SORTEIO_REGISTRAR',chave,nome:'JOÃO DA SILVA',turma:'6A',origem:'manual'}).status,'success');
assert.deepStrictEqual(G({aba:'frequenciometro_alunos',chave}).sorteados.sort(),['JOÃO DA SILVA','MARIA SOUZA']);
assert.strictEqual(P({operacao:'SORTEIO_LIMPAR',chave,turma:'7B'}).alterados,1);
assert.strictEqual(P({operacao:'SORTEIO_DESMARCAR',chave,nome:'JOÃO DA SILVA'}).alterados,1);
assert.strictEqual(S.Sorteios.rows.length,3,'histórico preservado (só marca NAO)');
S.Frequenciometro_Trimestres.rows[2][1]='93,4'; ctx.CacheService.getScriptCache().remove('freq_publico');
assert.deepStrictEqual(G({aba:'frequenciometro'}).trimestres.map(t=>t.fechado),[91.9,93.4,null]);
// --- Tela "Frequência da Semana"
assert.strictEqual(G({aba:'frequencia_gestao',token:tp2()}).status,'forbidden','professor não acessa');
let FG=G({aba:'frequencia_gestao',token:tdir});
assert.strictEqual(FG.proximaSemana,23); assert.strictEqual(FG.ultimaSemana.semana,22); assert.strictEqual(FG.turmas.length,3);
let SV=P({operacao:'FREQ_SALVAR',token:tdir,itens:[{linha:2,turma:'6º A - EF',freq:'95,5',trofeus:'3'},{linha:3,turma:'1º A - NEM',freq:150},{linha:4,turma:'OUTRA',freq:50}]});
assert.strictEqual(SV.status,'success'); assert.strictEqual(S.frequencia.rows[1][1],95.5); assert.strictEqual(S.frequencia.rows[1][3],3);
assert.strictEqual(S.frequencia.rows[2][1],81.86,'150% recusado'); assert.strictEqual(S.frequencia.rows[3][1],84.44,'linha trocada recusada');
assert.strictEqual(SV.gestao.pendenteFechar,true);
// fechamento automático de sexta
vm.runInContext('FREQ_fecharSemanaAutomatico()',ctx);
const h=S.HistoricoGeral.rows;
assert.deepStrictEqual(h.map(r=>r[0]).filter(x=>x!==''),['Semana',1,2,21,22,23],'semana 23 no lugar da linha Esta');
assert.strictEqual(h[5][1],Math.round((95.5+81.86+84.44)/3*100)/100);
assert.strictEqual(h[1][1],92.77,'texto 92.77 virou número');
vm.runInContext('FREQ_fecharSemanaAutomatico()',ctx);
assert.strictEqual(h.filter(r=>r[0]===24).length,0,'sem atualização na semana, não fecha de novo');
assert.strictEqual(P({operacao:'FREQ_FECHAR_SEMANA',token:tdir}).semana,24,'fechamento manual');
// --- Média ponderada (Σ presenças ÷ Σ aulas) e semana letiva do Power BI
SV=P({operacao:'FREQ_SALVAR',token:tdir,semana:42,itens:[
  {linha:2,turma:'6º A - EF',freq:'87,91',presencas:633,aulas:720},
  {linha:3,turma:'1º A - NEM',freq:'67,17',presencas:532,aulas:792},
  {linha:4,turma:'3º B - NEM',freq:'84,06',presencas:348,aulas:414}]});
assert.strictEqual(SV.status,'success'); assert.deepStrictEqual(S.frequencia.rows[0].slice(5,7),['Σ Presenças','Σ Aulas'],'cabeçalhos F/G criados');
assert.deepStrictEqual(S.frequencia.rows[1].slice(5,7),[633,720]);
const pond=100*(633+532+348)/(720+792+414);
assert.strictEqual(SV.gestao.metodoMedia,'ponderada'); assert(Math.abs(SV.gestao.mediaAtual-pond)<1e-9,'média ponderada');
assert.strictEqual(SV.gestao.semanaAtual,42,'semana letiva guardada');
ctx.CacheService.getScriptCache().remove('freq_publico');
F=G({aba:'frequenciometro'}); assert.strictEqual(F.medias.metodo,'ponderada'); assert(Math.abs(F.medias.escola-pond)<1e-9);
assert(Math.abs(F.medias.manha-pond)<1e-9,'todas manhã no teste'); assert.strictEqual(F.medias.tarde,null);
// digitar à mão uma turma (sem Σ) volta para média simples, sem ponderar com número velho
SV=P({operacao:'FREQ_SALVAR',token:tdir,itens:[{linha:2,turma:'6º A - EF',freq:'88'}]});
assert.deepStrictEqual(S.frequencia.rows[1].slice(5,7),['',''],'F/G limpos'); assert.strictEqual(SV.gestao.metodoMedia,'simples');
P({operacao:'FREQ_SALVAR',token:tdir,itens:[{linha:2,turma:'6º A - EF',freq:'87,91',presencas:633,aulas:720}]});
// fechar com a semana letiva escolhida
let FS=P({operacao:'FREQ_FECHAR_SEMANA',token:tdir,semana:42}); assert.strictEqual(FS.semana,42);
let semanasHist=S.HistoricoGeral.rows.slice(1).map(r=>r[0]).filter(x=>x!=='');
assert.deepStrictEqual(semanasHist,[1,2,21,22,23,24,42],'42 depois das antigas, em ordem');
assert.strictEqual(G({aba:'frequencia_gestao',token:tdir}).semanaAtual,43,'próxima = 43');
// preencher semanas que faltaram (33 a 41) e corrigir/apagar
let HS=P({operacao:'FREQ_HISTORICO_SALVAR',token:tdir,semanas:[{semana:41,media:'84,66'},{semana:33,media:'90.98'},{semana:37,media:81.42},{semana:24,apagar:true},{semana:99,media:50},{semana:38,media:'abc'}]});
assert.strictEqual(HS.status,'success'); assert.strictEqual(HS.message,'4 semana(s) gravada(s).');
semanasHist=S.HistoricoGeral.rows.slice(1).filter(r=>r[0]!=='').map(r=>[r[0],r[1]]);
assert.deepStrictEqual(semanasHist.map(r=>r[0]),[1,2,21,22,23,33,37,41,42]);
assert.strictEqual(semanasHist.find(r=>r[0]===33)[1],90.98);
assert.strictEqual(P({operacao:'FREQ_HISTORICO_SALVAR',token:tp2(),semanas:[{semana:40,media:84}]}).status,'forbidden');
ctx.CacheService.getScriptCache().remove('freq_publico');
F=G({aba:'frequenciometro'}); assert.deepStrictEqual(F.historico.slice(1).map(h=>h[0]),['1','2','21','22','23','33','37','41','42','Esta']);

add('Turmas_Professor',[['Email','Turmas'],['prof@x.com','6A, 9B'],['sec@x.com','7B']]);
S['Usuários'].rows.find(r=>r[0]==='prof@x.com')[1]='Ana';
// ===== horarios.gs: SALVAR_GRADE preserva apoio/local, confere conflitos, guarda histórico
add('Horarios',[['Turno','Turma','Dia','Aula','Horário','Disciplina','Professor','Local','Professor Apoio','Extra'],
 ['Manhã','6A','Segunda','1ª','06:55-07:45','Matemática','Ana','Lab. Informática','Bia','x1'],
 ['Manhã','6A','Segunda','2ª','07:45-08:35','Português','Caio','','',''],
 ['Manhã','7B','Segunda','2ª','07:45-08:35','Ciências','Davi','Lab','',''],
 ['Tarde','6A','Segunda','1ª','12:55-13:45','Arte','Eva','','','']]);
let RH=G({aba:'recursos',token:tdir}); assert.strictEqual(RH.padrao,true); assert(RH.recursos.some(r=>r.recurso==='Lab. Informática'));
assert.strictEqual(G({aba:'recursos',token:tp2()}).status,'success','professor vê os recursos');
assert.strictEqual(P({operacao:'RECURSOS_SALVAR',token:tp2(),recursos:[{recurso:'X'}]}).status,'forbidden');
assert.strictEqual(P({operacao:'RECURSOS_SALVAR',token:tdir,recursos:[{recurso:'Lab. Informática',simultaneas:1}],disciplinas:[{disciplina:'Robótica',recurso:'Inexistente'}]}).status,'error');
RH=P({operacao:'RECURSOS_SALVAR',token:tdir,recursos:[{recurso:'Lab. Informática',simultaneas:1},{recurso:'Tablets',simultaneas:'3'}],disciplinas:[{disciplina:'Robótica',recurso:'Lab. Informática',aulas:'todas'},{disciplina:'REC MAT',recurso:'Tablets',aulas:2,series:'6, 7'}]});
assert.strictEqual(RH.status,'success');
RH=G({aba:'recursos',token:tdir}); assert.strictEqual(RH.padrao,false); assert.strictEqual(RH.recursos[1].simultaneas,3); assert.strictEqual(RH.disciplinas[0].aulas,'Todas'); assert.strictEqual(RH.disciplinas[1].aulas,'2');
assert(RH.recursos.some(r=>r.recurso==='Lab. Robótica'&&r.simultaneas===1),'Lab. Robótica sempre existe, mesmo com a aba Recursos salva sem ele');
assert(RH.disciplinas.some(d=>d.disciplina==='Robótica (contraturno)'&&d.recurso==='Lab. Robótica'));
assert(RH.recursos.some(r=>r.recurso==='Sala de Recursos'&&r.simultaneas===1)&&RH.disciplinas.some(d=>d.disciplina==='Sala de Recursos'),'Sala de Recursos sempre existe');
assert.strictEqual(ctx.HOR_recursoDoLocal_('Sala de Recursos',RH.recursos),'Sala de Recursos');assert.strictEqual(ctx.HOR_recursoDoLocal_('Sala 3',RH.recursos),'');
// grade nova do 6A manhã: professor Davi na 2ª de segunda (já está no 7B) -> conflito; Lab na 2ª também (7B usa "Lab")
const grade6A={Segunda:{'1ª':{disciplina:'Matemática',professor:'Ana',local:'Lab. Informática'},'2ª':{disciplina:'Ciências',professor:'Davi',local:'Lab. Informática'}},Terça:{'1ª':{disciplina:'Português',professor:'Caio',local:''}}};
let SG=P({operacao:'SALVAR_GRADE',token:tdir,turma:'6A',turno:'Manhã',grade:grade6A});
assert.strictEqual(SG.status,'conflito'); assert.deepStrictEqual(SG.conflitos.map(c=>c.tipo).sort(),['professor','recurso']);
assert.strictEqual(S.Horarios.rows.length,5,'nada gravado com conflito');
SG=P({operacao:'SALVAR_GRADE',token:tdir,turma:'6A',turno:'Manhã',grade:grade6A,ignorarConflitos:true});
assert.strictEqual(SG.status,'success'); assert.strictEqual(SG.aulas,3);
const linhas=S.Horarios.rows.slice(1).filter(r=>r[1]);
const seg1=linhas.find(r=>r[1]==='6A'&&r[0]==='Manhã'&&r[2]==='Segunda'&&r[3]==='1ª');
assert.strictEqual(seg1[8],'Bia','professor de apoio preservado'); assert.strictEqual(seg1[9],'x1','coluna extra preservada'); assert.strictEqual(seg1[7],'Lab. Informática');
assert(linhas.some(r=>r[1]==='6A'&&r[0]==='Tarde'),'outro turno intacto'); assert(linhas.some(r=>r[1]==='7B'),'outra turma intacta');
assert.strictEqual(linhas.length,5); assert.strictEqual(S.Horarios_Historico.rows.length,3,'2 aulas antigas no histórico');
assert.deepStrictEqual(S.Turmas_Professor.rows.filter(r=>r[0]).map(r=>r[0]),['Email','sec@x.com'],'cache de turmas da Ana refeito; os outros ficam');
// sem conflito: grava direto; trocar apoio explicitamente
SG=P({operacao:'SALVAR_GRADE',token:tdir,turma:'6A',turno:'Manhã',grade:{Segunda:{'1ª':{disciplina:'Matemática',professor:'Ana',local:'',professor_apoio:''}}}});
assert.strictEqual(SG.status,'success'); assert.strictEqual(S.Horarios.rows.slice(1).filter(r=>r[1]==='6A'&&r[0]==='Manhã').length,1);
assert.strictEqual(S.Horarios.rows.find(r=>r[1]==='6A'&&r[0]==='Manhã')[8],'','apoio removido quando pedido');
assert.strictEqual(P({operacao:'SALVAR_GRADE',token:tdir,turma:'6A',turno:'Noite',grade:{}}).status,'error');
assert.strictEqual(P({operacao:'SALVAR_GRADE',token:tp2(),turma:'6A',turno:'Manhã',grade:{}}).status,'forbidden');

// ===== virada-ano.gs
S.Alunos.rows.length=0;
S.Alunos.rows.push(['aluno_id','nome_aluno','turma_ref','turma_codigo','extra'],
 [1,'ANA 6A','6º Ano A','6A','e1'],[2,'BETO 6A','6º Ano A','6A','e2'],[3,'CAIO 9A','9º Ano A','9A',''],[4,'DANI 9A','9º Ano A','9A',''],
 [5,'EVA 3ANEM','3º Ano A NEM','3ANEM',''],[6,'FABI 2NEM','2º Ano NEM','2NEM',''],[7,'GABI 6A','6º Ano A','6A','']);
S.Horarios.rows.push(['Manhã','9A','Terça','1ª','','Matemática','Ana','',''],['Manhã','9A','Terça','2ª','','Matemática','Ana','',''],
 ['Manhã','6A','Terça','3ª','','Matemática','Ana','',''],['Tarde','3ANEM','Terça','1ª','','Física','Leo','',''],['Tarde','2NEM','Terça','1ª','','Física','Leo','','']);
let VD=G({aba:'virada_dados',token:tdir});
assert.strictEqual(VD.status,'success'); assert.strictEqual(VD.turmasAtuaisSalvas,false);
const dest=Object.fromEntries(VD.turmasAtuais.map(t=>[t.codigo,t.destino]));
assert.strictEqual(dest['6A'],'7A'); assert.strictEqual(dest['9A'],'ESCOLHA'); assert.strictEqual(dest['3ANEM'],'EGRESSO'); assert.strictEqual(dest['2NEM'],'3NEM');
assert.strictEqual(VD.turmasAtuais.find(t=>t.codigo==='6A').nome,'6º Ano A','nome vem da aba Alunos');
assert.deepStrictEqual(VD.turmasProximas.map(t=>t.codigo),['6A','7A','8B','3NEM'],'sugeridas pelos destinos (7B vira 8B), médio no fim');
assert(VD.turmasProximas.some(t=>t.codigo==='6A'),'6º ano novo'); assert(VD.turmasProximas.some(t=>t.codigo==='7A'));
const mat=VD.matriz.linhas.find(l=>l.serie==='9'&&l.disciplina==='Matemática'); assert.strictEqual(mat.aulas,2,'matriz pela grade');
assert.strictEqual(VD.matriz.salva,false);
assert.strictEqual(G({aba:'virada_dados',token:ts}).status,'forbidden','secretaria (3) não acessa');
// executar sem salvar turmas -> erro
assert.strictEqual(P({operacao:'VIRADA_EXECUTAR',token:tdir,confirmar:String(VD.proximoAno)}).status,'error');
// salvar turmas do ano e do próximo (9D nova, 2NEM -> 3BNEM)
const atuais=VD.turmasAtuais.map(t=>t.codigo==='2NEM'?{...t,destino:'3BNEM'}:t);
assert.strictEqual(P({operacao:'VIRADA_SALVAR_TURMAS',token:tdir,ano:VD.anoAtual,turmas:atuais}).status,'success');
assert.strictEqual(P({operacao:'VIRADA_SALVAR_TURMAS',token:tdir,ano:VD.anoAtual+1,turmas:[{codigo:'6A'},{codigo:'7a',nome:'7º Ano A',turno:'Tarde'},{codigo:'1NEM'},{codigo:'3BNEM'}]}).status,'success');
assert.strictEqual(P({operacao:'VIRADA_SALVAR_TURMAS',token:tdir,ano:VD.anoAtual+5,turmas:[]}).status,'error');
assert.strictEqual(P({operacao:'VIRADA_SALVAR_TURMAS',token:tdir,ano:VD.anoAtual,turmas:[{codigo:'6A'},{codigo:'6a'}]}).message,'Turma repetida: 6A');
// pendência: 9º sem escolha
let VX=P({operacao:'VIRADA_EXECUTAR',token:tdir,confirmar:String(VD.proximoAno)});
assert.strictEqual(VX.status,'pendencias'); assert.strictEqual(VX.pendencias.length,2);
// situações: Caio -> 1NEM, Dani transferida, Gabi retida no 6A
assert.strictEqual(P({operacao:'VIRADA_SALVAR_SITUACOES',token:tdir,itens:[{nome:'CAIO 9A',turma:'9A',situacao:'Aprovado',destino:'1NEM'},{nome:'DANI 9A',turma:'9A',situacao:'Transferido'},{nome:'GABI 6A',turma:'6A',situacao:'Retido'},{nome:'X',situacao:'Foi embora'}]}).status,'error','situação inválida');
assert.strictEqual(P({operacao:'VIRADA_SALVAR_SITUACOES',token:tdir,itens:[{nome:'CAIO 9A',turma:'9A',situacao:'Aprovado',destino:'1NEM'},{nome:'DANI 9A',turma:'9A',situacao:'Transferido'},{nome:'GABI 6A',turma:'6A',situacao:'Retido'}]}).status,'success');
assert.strictEqual(P({operacao:'VIRADA_EXECUTAR',token:tdir,confirmar:'2000'}).status,'error','confirmação errada');
S.Controle_Impressoes=sheet('Controle_Impressoes',[['Turma','Disciplina','Tri','Qtd'],['6A','Mat',1,6]]);
VX=P({operacao:'VIRADA_EXECUTAR',token:tdir,confirmar:String(VD.proximoAno),arquivar:{impressoes:true,preConselho:false}});
assert.strictEqual(VX.status,'success',JSON.stringify(VX));
assert.deepStrictEqual(VX.contagem,{Aprovado:4,Retido:1,Transferido:1,Desistente:0,Egresso:1});
const novos=S.Alunos.rows.slice(1).filter(r=>r[1]);
const turmaDe=n=>{const r=novos.find(r=>r[1]===n);return r?r[3]:null};
assert.strictEqual(turmaDe('ANA 6A'),'7A'); assert.strictEqual(novos.find(r=>r[1]==='ANA 6A')[2],'7º Ano A','nome por extenso'); assert.strictEqual(novos.find(r=>r[1]==='ANA 6A')[4],'e1','colunas extras');
assert.strictEqual(turmaDe('GABI 6A'),'6A','retida'); assert.strictEqual(turmaDe('CAIO 9A'),'1NEM'); assert.strictEqual(turmaDe('FABI 2NEM'),'3BNEM');
assert.strictEqual(turmaDe('EVA 3ANEM'),null,'egressa sai'); assert.strictEqual(turmaDe('DANI 9A'),null,'transferida sai');
assert.strictEqual(S.Alunos_Historico.rows.length,8,'7 alunos no histórico');
assert.strictEqual(ctx.PropertiesService.getScriptProperties().getProperty('ANO_LETIVO'),String(VD.proximoAno));
assert.strictEqual(S.Controle_Impressoes.rows.filter(r=>r.join('')).length,1,'contador de impressões zerado');
assert.strictEqual(S['Controle_Impressoes_'+VD.anoAtual].rows.length,2,'arquivado');
assert.strictEqual(ctx.DriveApp.copias.length,1,'cópia de segurança'); assert(S.Turmas_Professor.rows.filter(r=>r[0]).length===1,'cache de turmas limpo');
// matrícula nova depois da virada + desfazer
S.Alunos.rows.push([99,'NOVO 6A','6º Ano A','6A','']);
S.Controle_Impressoes.rows.push(['7A','Port',1,1]);
VD=G({aba:'virada_dados',token:tdir}); assert.strictEqual(VD.anoAtual,VD.ultimaVirada.para); assert.strictEqual(VD.podeDesfazer,true);
let DF=P({operacao:'VIRADA_DESFAZER',token:tdir}); assert.strictEqual(DF.status,'success'); assert.strictEqual(DF.mantidos,1);
const volta=S.Alunos.rows.slice(1).filter(r=>r[1]);
assert.strictEqual(volta.length,8); assert.strictEqual(volta.find(r=>r[1]==='ANA 6A')[3],'6A'); assert(volta.some(r=>r[1]==='EVA 3ANEM')); assert(volta.some(r=>r[1]==='NOVO 6A'),'matrícula nova mantida');
assert.strictEqual(S.Controle_Impressoes.rows.filter(r=>r.join('')).length,3,'impressões voltaram + a nova'); assert(!S['Controle_Impressoes_'+(VD.anoAtual-1)],'aba de arquivo removida');
assert.strictEqual(ctx.PropertiesService.getScriptProperties().getProperty('ANO_LETIVO'),String(VD.anoAtual-1));
assert.strictEqual(P({operacao:'VIRADA_DESFAZER',token:tdir}).status,'error','não desfaz duas vezes');
assert.strictEqual(S.Alunos_Historico.rows.filter(r=>r[0]).length,1,'histórico da virada desfeita apagado');
// matriz salva
assert.strictEqual(P({operacao:'VIRADA_SALVAR_MATRIZ',token:tdir,linhas:[{serie:'9',disciplina:'Matemática',aulas:5},{serie:'9',disciplina:'matemática',aulas:3},{serie:'6',disciplina:'Robótica',aulas:'2'}]}).linhas,2);
assert.strictEqual(G({aba:'planejamento_ano',token:ts}).matriz.salva,true,'secretaria lê o planejamento');
ctx.PropertiesService._p={};

// ===== plataformas.gs (Importar do BI por turma + Painel do Professor)
S.Horarios.rows.length=1;
S.Horarios.rows.push(['Manhã','6A','Segunda','1ª','','Matemática','Ana','',''],['Tarde','9C','Segunda','2ª','','Matemática','Ana','',''],
 ['Manhã','3ANEM','Terça','1ª','','Física','Leo','',''],['Manhã','1FD','Terça','2ª','','Língua Portuguesa','Leo','',''],['Manhã','6A','Terça','3ª','','Inglês','Leo','','']);
S['Usuários'].rows.push(['leo@x.com','Leo','professores',1,'x']);
S.frequencia=sheet('frequencia',[['Turma','Freq','Bloco','Troféus','Código'],['3º Ano A NEM',90,'','','2625775/776'],['1º FD',90,'','','2674520']]);
S.Metas_Plataformas=sheet('Metas_Plataformas',[['ID','Disciplina','Plataforma','Meta','','','','Todas'],[1,'Matemática','Matific',1100,'','','',''],[2,'Matemática','Khan Academy','5','','','','']]);
const isoD=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const segPassada=(()=>{const d=new Date(Date.now()-7*86400000);const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x;})();
const segAntes=new Date(segPassada.getFullYear(),segPassada.getMonth(),segPassada.getDate()-7);
// linha antiga do Código.gs (por professor, data em texto)
S.Lancamentos_Plataformas=sheet('Lancamentos_Plataformas',[['ID','Prof','Disc','Turma','Plat','Data','Qtd','Status','Obs'],['L0','prof@x.com','Matemática','6A','Matific',String(segAntes.getDate()+2).padStart(2,'0')+'/'+String(segAntes.getMonth()+1).padStart(2,'0')+'/'+segAntes.getFullYear(),'2,5','OK','']]);
let MP=G({aba:'metas_plataformas',token:tdir});
assert.strictEqual(MP.padrao,true); assert.strictEqual(MP.plataformas.length,9);
assert.strictEqual(MP.plataformas.find(p=>p.plataforma==='Matemática Paraná').meta,1.1,'meta antiga da Matific 1100 → 1,1');
assert.strictEqual(MP.plataformas.find(p=>p.plataforma==='Khan Academy').meta,5);
const imp=(plat,linhas,extra)=>P(Object.assign({operacao:'IMPORTAR_LANCAMENTOS',token:tdir,plataforma:plat,semana:isoD(segPassada),linhas},extra||{}));
// Matemática Paraná: 6º A pelo nome; 7º A não está na grade
let IM=imp('Matific',[{texto:'6º Série A Manhã - 2624496',valor:'2,797',alunos:'30',acessos:'96,7%'},{texto:'7º Série A Manhã - 2624519',valor:'0,368',alunos:'31'}],{previa:true});
assert.strictEqual(IM.status,'previa'); assert.strictEqual(IM.plataforma,'Matemática Paraná','apelido Matific'); assert.strictEqual(IM.turmas[0].turma,'6A'); assert.strictEqual(IM.problemas.length,1);
assert.strictEqual(S.Lancamentos_Plataformas.rows.length,2,'prévia não grava');
IM=imp('Matemática Paraná',[{texto:'6º Série A Manhã - 2624496',valor:'2,797',alunos:'30',acessos:'96,7%'}]);
assert.strictEqual(IM.status,'success'); assert.strictEqual(IM.inseridos,1);
assert(S.Lancamentos_Plataformas.rows.at(-1)[5] instanceof Date,'semana como data'); assert.strictEqual(S.Lancamentos_Plataformas.rows.at(-1)[1],'','índice da turma');
// Khan, médio com 2 códigos (2625775/776) somados pelos alunos
IM=imp('Khan Academy',[{texto:'9º Série C Tarde - 2628250',valor:'11,05',alunos:'28'},{texto:'3º Série A Manhã - 2625775',valor:'1',alunos:'10'},{texto:'3º Série A Manhã - 2625776',valor:'4',alunos:'30'}]);
assert.strictEqual(IM.inseridos,2); assert.strictEqual(IM.turmas.find(t=>t.turma==='3ANEM').valor,3.25,'média ponderada (1×10+4×30)/40'); assert.strictEqual(IM.turmas.find(t=>t.turma==='3ANEM').foraDasSeries,false);
// Redação: "1º Série A Integral" = FD pelo código da aba frequencia
IM=imp('Redação Paraná',[{texto:'1º Série A Integral - 2674520',valor:'0,132',alunos:'38',curso:'FORM DOC ED INF AI EF - NORMAL - 2500'}],{previa:true});
assert.strictEqual(IM.turmas[0].turma,'1FD');
assert.strictEqual(P({operacao:'IMPORTAR_LANCAMENTOS',token:tdir,plataforma:'Redação Paraná',previa:true,linhas:[{texto:'1º Série A Integral - 9999999',valor:'1',curso:'FORM DOC'}]}).turmas[0].turma,'1FD','pelo Curso quando o código é novo');
imp('Redação Paraná',[{texto:'1º Série A Integral - 2674520',valor:'0,132',alunos:'38'}]);
// Robótica: disciplina do BI (FISICA III → Física, Leo) e turma do contraturno ligada à mão ao professor
IM=imp('Robótica Paraná',[{texto:'3º Série A Manhã - 2625775',disciplina:'3444 - FISICA III',valor:'0,126',alunos:'9'},{texto:'2º Série A Manhã - 2642299',disciplina:'3525 - ROBOTICA PRIMEIROS PASSOS',valor:'0,011',alunos:'9'}],{previa:true});
assert.strictEqual(IM.turmas.length,1); assert.strictEqual(IM.problemas.length,1,'turma do contraturno não está na grade');
IM=imp('Robótica Paraná',[{texto:'3º Série A Manhã - 2625775',disciplina:'3444 - FISICA III',valor:'0,126',alunos:'9'},{texto:'2º Série A Manhã - 2642299',disciplina:'3525 - ROBOTICA PRIMEIROS PASSOS',valor:'0,011',alunos:'9',professor:'prof@x.com',nome:'Robótica 7º ano'}]);
assert.strictEqual(IM.status,'success'); assert.strictEqual(S.Plataformas_Turmas.rows.length,2,'contraturno lembrado');
// semana seguinte: contraturno reconhecido sozinho
assert.strictEqual(P({operacao:'IMPORTAR_LANCAMENTOS',token:tdir,plataforma:'Robótica Paraná',previa:true,linhas:[{texto:'2º Série A Manhã - 2642299',disciplina:'ROBOTICA',valor:'0,2'}]}).problemas.length,0);
// reimportar substitui
IM=imp('Matemática Paraná',[{texto:'6º Série A Manhã - 2624496',valor:'1,0',alunos:'30'}]); assert.strictEqual(IM.substituidos,1);
// painel da Ana (nível 1 vê só o próprio)
const tAna=P({operacao:'LOGIN',email:'prof@x.com',senha:'1234'}).token; assert(tAna,'login da Ana');
let ML=G({aba:'meus_lancamentos',token:tAna,email:'leo@x.com',nome:'Leo'});
const it=(t,pl)=>ML.dados.find(d=>d.turma===t&&d.plataforma===pl);
assert.strictEqual(ML.semana,isoD(segPassada));
assert.strictEqual(it('6A','Matemática Paraná').qtd_lancada,1); assert.strictEqual(it('6A','Matemática Paraná').status,'amarelo','1,0 de 1,1');
assert.strictEqual(it('6A','Matemática Paraná').variacao,-1.5,'compara com a semana anterior (lançamento antigo por professor)');
assert.strictEqual(it('9C','Khan Academy').status,'verde'); assert(!it('6A','Khan Academy'),'Khan não vale no 6º'); assert(!it('9C','Matemática Paraná'));
assert.strictEqual(it('6A','Leia Paraná').status,'sem_lancamento','universal sem índice'); assert.strictEqual(it('6A','Leia Paraná').universal,true);
assert.strictEqual(it('Robótica 7º ano','Robótica Paraná').qtd_lancada,0.011,'contraturno no painel da Ana');
assert(!ML.dados.some(d=>d.nome==='Leo'),'só os dela');
const tLeo=(()=>{S['Usuários'].rows.find(r=>r[0]==='leo@x.com')[4]='5678';return P({operacao:'LOGIN',email:'leo@x.com',senha:'5678'}).token;})();
let ML2=G({aba:'meus_lancamentos',token:tLeo});
assert.strictEqual(ML2.dados.find(d=>d.plataforma==='Robótica Paraná').turma,'3ANEM','Física III → professor de Física');
assert.strictEqual(ML2.dados.find(d=>d.turma==='1FD'&&d.plataforma==='Redação Paraná').qtd_lancada,0.132);
assert(ML2.dados.find(d=>d.turma==='6A'&&d.plataforma==='Inglês Teens'),'Inglês Teens no 6º'); assert(!ML2.dados.some(d=>d.plataforma==='Inglês High'&&d.turma==='6A'));
let HD=G({aba:'historico_docente',token:tAna}); assert.strictEqual(HD.valores.length,5); assert.strictEqual(HD.unidade,'% da meta');
let VG=G({aba:'visao_geral_docentes',token:tdir,semana:isoD(segPassada)}); assert(VG.dados.some(d=>d.nome==='Leo')&&VG.dados.some(d=>d.nome==='Ana'));
// editar plataformas
assert.strictEqual(P({operacao:'PLATAFORMAS_SALVAR',token:tAna,regras:[]}).status,'forbidden');
const regras=MP.plataformas.map(p=>p.plataforma==='Matemática Paraná'?{...p,meta:'0,9'}:p);
assert.strictEqual(P({operacao:'PLATAFORMAS_SALVAR',token:tdir,regras}).status,'success');
MP=G({aba:'metas_plataformas',token:tdir}); assert.strictEqual(MP.padrao,false); assert.strictEqual(MP.plataformas.find(p=>p.plataforma==='Matemática Paraná').meta,0.9);
assert.strictEqual(MP.plataformas.find(p=>p.plataforma==='Robótica Paraná').atribuir,'disciplina do BI');
ML=G({aba:'meus_lancamentos',token:tAna}); assert.strictEqual(ML.dados.find(d=>d.turma==='6A'&&d.plataforma==='Matemática Paraná').status,'verde','1,0 ≥ meta 0,9');

// ===== hora-atividade (HA_SALVAR)
S.Horas_Atividade=sheet('Horas_Atividade',[['Turno','Professor','Dia','Aula','Horário','Tipo'],['Manhã','Leo','Segunda','6ª','11:20-12:10','H.A. - Planejamento'],['Manhã','Ana','Quinta','1ª','06:55-07:45','H.A. - Planejamento']]);
let HA=P({operacao:'HA_SALVAR',token:tdir,professor:'Ana',itens:[{turno:'Manhã',dia:'Segunda',aula:'1ª',tipo:'H.A. - Formação'},{turno:'Manhã',dia:'Sexta',aula:'2ª'}]});
assert.strictEqual(HA.status,'conflito','segunda 1ª é aula da Ana no 6A');
HA=P({operacao:'HA_SALVAR',token:tdir,professor:'Ana',itens:[{turno:'Manhã',dia:'Terça',aula:'1ª',tipo:'H.A. - Formação'},{turno:'Manhã',dia:'Sexta',aula:'2ª'}]});
assert.strictEqual(HA.status,'success'); assert.strictEqual(HA.regencia,2); assert.strictEqual(HA.esperadas,0);
const haRows=S.Horas_Atividade.rows.slice(1).filter(r=>r[1]);
assert.strictEqual(haRows.length,3,'Leo intacto + 2 da Ana (a antiga da Ana saiu)'); assert(haRows.some(r=>r[1]==='Leo'));
assert.deepStrictEqual(haRows.find(r=>r[2]==='Terça').slice(3,6),['1ª','06:55-07:45','H.A. - Formação']);
assert.strictEqual(P({operacao:'HA_SALVAR',token:tAna,professor:'Ana',itens:[]}).status,'forbidden');
assert.strictEqual(P({operacao:'HA_SALVAR',token:tdir,professor:'Ana',itens:[{turno:'Noite',dia:'Segunda',aula:'1ª'}]}).status,'error');

// ===== limite de carga: 12 por dia e 40 por semana (aulas + H.A.)
{
  const base=S.Horarios.rows.length;
  ['1ª','2ª','3ª','4ª','5ª','6ª'].forEach(a=>S.Horarios.rows.push(['Manhã','8Z','Quarta',a,'','Mat','Leo','','']));
  ['1ª','2ª','3ª','4ª','5ª'].forEach(a=>S.Horarios.rows.push(['Tarde','9Z','Quarta',a,'','Mat','Leo','','']));
  // 11 aulas na quarta: 1 H.A. ok (12), 2 H.A. passa
  let L=P({operacao:'HA_SALVAR',token:tdir,professor:'Leo',itens:[{turno:'Tarde',dia:'Quarta',aula:'6ª'}]});
  assert.strictEqual(L.status,'success');
  S.Horarios.rows.push(['Manhã','7Z','Quinta','1ª','','Mat','Outro','','']);
  let SG2=P({operacao:'SALVAR_GRADE',token:tdir,turma:'7Y',turno:'Noite',grade:{}});  // turno inválido continua erro
  assert.strictEqual(SG2.status,'error');
  // uma aula a mais na quarta (outra turma, manhã? horário ocupado → usa turma da tarde em outro turno não existe; testa pelo apoio)
  SG2=P({operacao:'SALVAR_GRADE',token:tdir,turma:'6A',turno:'Manhã',grade:{Segunda:{'1ª':{disciplina:'Matemática',professor:'Ana',local:''}},Quarta:{'1ª':{disciplina:'Matemática',professor:'Ana',local:'',professor_apoio:'Leo'}}}});
  assert.strictEqual(SG2.status,'conflito'); assert(SG2.conflitos.some(c=>c.tipo==='limite'&&c.texto.includes('13 na Quarta')),'apoio na quarta passa de 12');
  S.Horarios.rows.splice(base); 
}
// ===== atas.gs: identificação do aluno
{
  const AL=[{nome:'JOÃO PEDRO DA SILVA',turma:'7B',turmaNome:'7º Ano B'},{nome:'JOÃO PEDRO SOUZA',turma:'8A',turmaNome:'8º Ano A'},
    {nome:'MARIA EDUARDA LIMA',turma:'7B',turmaNome:'7º Ano B'},{nome:'MARIA EDUARDA LIMA',turma:'9C',turmaNome:'9º Ano C'},
    {nome:'ANA CLARA ROCHA',turma:'6A',turmaNome:'6º Ano A'},{nome:'LUCAS GABRIEL DE OLIVEIRA',turma:'3ANEM',turmaNome:'3º Ano A NEM'}];
  const an=(n,t)=>JSON.parse(JSON.stringify(ctx.ATA_analisar_(n,t||'',AL)));
  let a=an('Ata nº 12/2026 João Pedro da Silva.docx');
  assert.deepStrictEqual(a.registrar,['JOÃO PEDRO DA SILVA']); assert.strictEqual(a.numero,'12/2026');
  a=an('ATA N° 13-2026 - Ana Clara Rocha 6A'); assert.deepStrictEqual(a.registrar,['ANA CLARA ROCHA'],'n° e turma no nome'); assert.strictEqual(a.numero,'13/2026');
  a=an('Ata 14/2026 Lucas Gabriel Oliveira'); assert.deepStrictEqual(a.registrar,['LUCAS GABRIEL DE OLIVEIRA'],'sem o "de"');
  a=an('Ata nº 15/2026 João Pedro'); assert.strictEqual(a.certo,false,'dois João Pedro → conferir'); assert.strictEqual(a.sugestoes.length,2);
  a=an('Ata nº 15/2026 João Pedro 8º ano A'); assert.deepStrictEqual(a.registrar,['JOÃO PEDRO SOUZA'],'turma desempata');
  a=an('Ata nº 16/2026 Maria Eduarda Lima'); assert.strictEqual(a.certo,false,'homônimas sem turma → conferir');
  a=an('Ata nº 16/2026','ATA DISCIPLINAR\nAluno(a): Maria Eduarda Lima    Turma: 9º Ano C\nRelato: ...'); assert.deepStrictEqual(a.registrar,['MARIA EDUARDA LIMA']); 
  assert.strictEqual(a.sugestoes[0].turma,'9C','a do 9º C');
  a=an('Ata nº 17/2026 João'); assert.strictEqual(a.certo,false,'só o primeiro nome nunca é registrado sozinho');
  a=an('Ata nº 18/2026 Pedro Henrique Alves'); assert.strictEqual(a.certo,false); assert(a.motivo.includes('não está no cadastro'));
  a=an('Ata disciplinar.docx','Ata nº 19/2026\nNo dia 10, o estudante ANA CLARA ROCHA desrespeitou...'); assert.deepStrictEqual(a.registrar,['ANA CLARA ROCHA'],'um aluno citado no texto');
  a=an('Ata disciplinar.docx','Ata nº 20/2026\nAna Clara Rocha agrediu João Pedro da Silva no intervalo.'); assert.strictEqual(a.certo,false,'dois citados → conferir');
  a=an('Ata nº 21/2026 Ana Clara Rocha','Relato: Ana Clara Rocha empurrou João Pedro da Silva.'); assert.deepStrictEqual(a.registrar,['ANA CLARA ROCHA'],'vítima citada não entra');
  assert(a.sugestoes.some(x=>x.nome==='JOÃO PEDRO DA SILVA'&&!x.marcado));
  a=an('Ata Ana Clara Rocha'); assert.strictEqual(a.certo,false); assert(a.motivo.includes('número'));
  // fila de conferência e correção
  S.Alunos.rows.push([90,'ANA CLARA ROCHA','6º Ano A','6A',''],[91,'JOÃO PEDRO DA SILVA','7º Ano B','7B','']);
  S.Atas_Disciplinares=sheet('Atas_Disciplinares',[['Data','Aluno','Nº','Arquivo','Link','P'],[new Date(),'Ana Clara','10/2026','Ata nº 10/2026 Ana Clara.docx','https://docs/x','SIM']]);
  S.Atas_Conferir=sheet('Atas_Conferir',[ctx.ATA_CONFIG.CAB_CONFERIR,['ID1','Ata nº 15/2026 João Pedro','https://docs/ID1','15/2026',new Date(),'[]','dois','Pendente','','']]);
  let LA=G({aba:'atas_conferir',token:ts}); assert.strictEqual(LA.pendentes.length,1); assert.strictEqual(LA.orfas.length,1); assert.strictEqual(LA.orfas[0].sugestoes[0].nome,'ANA CLARA ROCHA');
  assert.strictEqual(G({aba:'atas_conferir',token:tAna}).status,'forbidden');
  assert.strictEqual(P({operacao:'ATA_RESOLVER',token:ts,id:'ID1',alunos:['JOÃO X'],numero:'15/2026'}).status,'error');
  assert.strictEqual(P({operacao:'ATA_RESOLVER',token:ts,id:'ID1',alunos:['JOÃO PEDRO DA SILVA'],numero:'15/2026'}).status,'success');
  assert.strictEqual(S.Atas_Disciplinares.rows.at(-1)[1],'JOÃO PEDRO DA SILVA'); assert(String(S.Atas_Conferir.rows[1][7]).startsWith('Resolvida'));
  assert.strictEqual(P({operacao:'ATA_CORRIGIR',token:ts,linha:2,alunoAtual:'Ana Clara',aluno:'ANA CLARA ROCHA'}).status,'success');
  assert.strictEqual(S.Atas_Disciplinares.rows[1][1],'ANA CLARA ROCHA');
  assert.strictEqual(G({aba:'atas_conferir',token:ts}).orfas.length,0);
}

{
  ctx.DocumentApp={openById:id=>({getBody:()=>({getText:()=>id==='DOC1'?'ATA DISCIPLINAR Nº 30/2026\nAluno(a): Ana Clara Rocha\nRelato...':'Ata nº 31/2026\nRelato sem nome'})})};
  vm.runInContext('DocumentApp=this.DocumentApp',ctx);
  const arq=(id,nome)=>({getId:()=>id,getName:()=>nome,getMimeType:()=>'application/vnd.google-apps.document',getDateCreated:()=>new Date(),getUrl:()=>'https://docs.google.com/document/d/'+id,getLastUpdated:()=>new Date()});
  const al=ctx.ATA_alunos_();
  assert.strictEqual(ctx.ATA_processarArquivo_(arq('DOC1','Ata disciplinar (1)'),al),'registrada','achou pelo conteúdo');
  assert(S.Atas_Disciplinares.rows.some(r=>r[1]==='ANA CLARA ROCHA'&&r[2]==='30/2026'));
  assert.strictEqual(ctx.ATA_processarArquivo_(arq('DOC2','Documento sem título'),al),'conferir');
  assert.strictEqual(G({aba:'atas_conferir',token:ts}).pendentes.find(p=>p.id==='DOC2').numero,'31/2026');
  assert.strictEqual(P({operacao:'ATA_IGNORAR',token:ts,id:'DOC2'}).status,'success');
  assert.strictEqual(ctx.ATA_jaTratado_('DOC1'),true);
}

// ===== distribuicao.gs
{
  let D=G({aba:'distrib_dados',token:ts,ano:'2027'});
  assert.strictEqual(D.status,'success'); assert.strictEqual(D.estado,null); assert.strictEqual(D.versao,0); assert(D.usuarios.length);
  assert.strictEqual(G({aba:'distrib_dados',token:tAna}).status,'forbidden');
  const est={grupos:[],turmas:[{codigo:'6A',rotulo:'6ºA'},{codigo:'1FD',rotulo:'1ªA'}],disciplinas:[{id:'201',codigo:'201',nome:'Mat.'},{id:'1669',codigo:'1669',nome:'PRATIC FORM'}],
    celulas:[{disciplina:'201',turma:'6A',partes:[{rotulo:'4',aulas:4,professor:'p1'}]},{disciplina:'1669',turma:'1FD',partes:[{rotulo:'5',aulas:5,professor:'p1'},{rotulo:'5',aulas:5}]}],
    professores:[{id:'p1',nome:'Ana',vinculo:'QPM',carga:20,ativo:true},{id:'p2',nome:'Novo PSS',vinculo:'PSS',carga:'',ativo:true}],
    funcoes:[{funcao:'Coord. FD',turno:'Manhã',horas:15,professor:'p2'},{funcao:'Robótica',turno:'Tarde',horas:6,aulas:true,professor:'p1'}]};
  assert.strictEqual(P({operacao:'DISTRIB_SALVAR',token:ts,ano:2027,versao:0,estado:est}).status,'forbidden');
  let R=P({operacao:'DISTRIB_SALVAR',token:tdir,ano:2027,versao:0,estado:est}); assert.strictEqual(R.status,'success'); assert.strictEqual(R.versao,1);
  assert.strictEqual(P({operacao:'DISTRIB_SALVAR',token:tdir,ano:2027,versao:0,estado:est}).status,'conflito','versão antiga');
  assert.strictEqual(P({operacao:'DISTRIB_SALVAR',token:tdir,ano:2027,versao:1,estado:est}).versao,2);
  const ruim=JSON.parse(JSON.stringify(est)); ruim.celulas[0].partes[0].professor='x9';
  assert.strictEqual(P({operacao:'DISTRIB_SALVAR',token:tdir,ano:2027,versao:2,estado:ruim}).status,'error');
  D=G({aba:'distrib_dados',token:ts,ano:'2027'}); assert.strictEqual(D.versao,2); assert.deepStrictEqual(D.estado.celulas[1].partes[1],{rotulo:'5',aulas:5});
  // pedaços grandes
  const grande=JSON.parse(JSON.stringify(est)); grande.disciplinas.push({id:'X',codigo:'',nome:'a'.repeat(60000)});
  assert.strictEqual(P({operacao:'DISTRIB_SALVAR',token:tdir,ano:2027,versao:2,estado:grande}).status,'success');
  assert.strictEqual(G({aba:'distrib_dados',token:ts,ano:'2027'}).estado.disciplinas[2].nome.length,60000,'JSON dividido em colunas');
  P({operacao:'DISTRIB_SALVAR',token:tdir,ano:2027,versao:3,estado:est});
  const leg=S.Distribuicao_2027.rows;
  const ana=leg.find(r=>r[0]==='Ana'); assert.deepStrictEqual(ana.slice(1,8),['QPM',20,15,5,0,20,'ok'],'4+5+6 aulas = 15 → 5 H.A. → 20h');
  const pss=leg.find(r=>r[0]==='Novo PSS'); assert.strictEqual(pss[6],15,'função conta em horas');
  assert(leg.some(r=>r[6]==='— VAGA —'&&r[2]==='PRATIC FORM')); assert(String(leg[1][0]).includes('Aulas sem professor: 5'));
}
// ---------------- Turmas de robótica do contraturno (contraturno.gs)
{
  assert.strictEqual(ctx.CTR_codigoDoNome_('ROBOTICA PARANA EF 2ª Série - Manhã - A - 2642299'),'ROB-2A-M');
  assert.strictEqual(ctx.CTR_codigoDoNome_('ROBOTICA PARANA EF 4ª Série - Tarde - B'),'ROB-4B-T');
  assert.strictEqual(ctx.CTR_codigoDoNome_('6º Série A Manhã - 2624496'),'','não é robótica');
  assert.strictEqual(ctx.CTR_destinoSugerido_('ROB-2A-M'),'ROB-3A-M'); assert.strictEqual(ctx.CTR_destinoSugerido_('ROB-4A-T'),'');
  const alunos=[{nome:'ana 6a',situacao:'Ativo'},{nome:'CAIO 9A',situacao:'Trans'},{nome:'FULANO NOVO'},{nome:'JOÃO DA SILVA'}];
  assert.strictEqual(P({operacao:'CTR_IMPORTAR',token:tAna,ano:2026,codigo:'ROB-2A-M',alunos}).status,'forbidden','professor não cadastra');
  assert.strictEqual(P({operacao:'CTR_IMPORTAR',token:tdir,ano:2026,codigo:'6A',alunos}).status,'error','só código ROB-');
  let C=P({operacao:'CTR_IMPORTAR',token:tdir,ano:2026,codigo:'rob-2a-m',nome:'ROBOTICA PARANA EF 2ª Série - Manhã - A',professor:'PROF@x.com',alunos});
  assert.strictEqual(C.status,'success'); assert.strictEqual(C.gravados,4); assert.deepStrictEqual(C.foraDoCadastro,['FULANO NOVO','JOÃO DA SILVA']);
  let D2=G({aba:'contraturno',ano:'2026',token:tAna});
  assert.strictEqual(D2.turmas.length,1); const T=D2.turmas[0];
  assert.strictEqual(T.codigo,'ROB-2A-M'); assert.strictEqual(T.rotulo,'Robótica 2ªA Manhã'); assert.strictEqual(T.professor,'prof@x.com');
  assert.strictEqual(T.alunos[0].nome,'ANA 6A','nome oficial do cadastro'); assert.strictEqual(T.alunos[0].turmaRegular,'6A');
  assert.strictEqual(T.alunos[1].situacao,'Trans');
  assert.strictEqual(P({operacao:'CTR_PROFESSOR',token:tAna,ano:2026,codigo:'ROB-2A-M',professor:'leo@x.com'}).status,'forbidden');
  assert.strictEqual(P({operacao:'CTR_PROFESSOR',token:tdir,ano:2026,codigo:'ROB-2A-M',professor:'nao é email'}).status,'error');
  assert.strictEqual(P({operacao:'CTR_PROFESSOR',token:tdir,ano:2026,codigo:'ROB-2A-M',professor:'LEO@x.com'}).alterados,4);
  assert.strictEqual(G({aba:'contraturno',ano:'2026',token:tdir}).turmas[0].professor,'leo@x.com');
  assert.strictEqual(G({aba:'contraturno',ano:'2026',token:tdir}).turmas[0].alunos.length,4,'alunos intactos');
  // reimportar substitui a turma
  C=P({operacao:'CTR_IMPORTAR',token:tdir,ano:2026,codigo:'ROB-2A-M',professor:'prof@x.com',alunos:alunos.concat([{nome:'GABI 6A'}])});
  assert.strictEqual(S.Alunos_Contraturno.rows.length,1+5);
  // responsável: só os filhos dele, e não pode ver a lista da escola
  const fil=G({aba:'contraturno_filhos',token:tpai});
  assert.strictEqual(fil.status,'success'); assert.deepStrictEqual(fil.turmas.map(t=>t.aluno),fil.turmas.length?['JOÃO DA SILVA']:[]);
  assert(!JSON.stringify(fil).includes('ANA 6A'),'não vaza outros alunos');
  assert.strictEqual(G({aba:'contraturno',token:tpai}).status,'forbidden');
  // BI: linha da robótica liga sozinha ao professor da turma
  const IMR=P({operacao:'IMPORTAR_LANCAMENTOS',token:tdir,plataforma:'Robótica Paraná',previa:true,linhas:[{texto:'ROBOTICA PARANA EF 2ª Série - Manhã - A - 2999999',disciplina:'ROBOTICA',valor:'0,3'}]});
  if (ctx.CTR_anoAtual_()===2026) { assert.strictEqual(IMR.problemas.length,0,'robótica cadastrada reconhecida no BI'); }
  // virada da robótica 2026 → 2027
  let AV=P({operacao:'CTR_AVANCAR',token:tdir,de:2026,para:2027,previa:true});
  assert.strictEqual(AV.turmas[0].destino,'ROB-3A-M'); assert.strictEqual(AV.turmas[0].levados,2,'ANA e GABI');
  assert.strictEqual(AV.turmas[0].inativos,1); assert.strictEqual(AV.turmas[0].saiuDaEscola,2);
  assert.strictEqual(S.Alunos_Contraturno.rows.length,6,'prévia não grava');
  AV=P({operacao:'CTR_AVANCAR',token:tdir,de:2026,para:2027,destinos:{'ROB-2A-M':'ROB-3B-M'}});
  assert.strictEqual(AV.gravados,2);
  assert.deepStrictEqual(G({aba:'contraturno',ano:'2027',token:tdir}).turmas.map(t=>t.codigo),['ROB-3B-M']);
  assert.strictEqual(P({operacao:'CTR_AVANCAR',token:tdir,de:2026,para:2027,destinos:{'ROB-2A-M':'ROB-3B-M'}}).status,'error','não duplica sem confirmar');
  assert.strictEqual(P({operacao:'CTR_AVANCAR',token:tdir,de:2026,para:2027,destinos:{'ROB-2A-M':'ROB-3B-M'},substituir:true}).gravados,2);
  assert.strictEqual(S.Alunos_Contraturno.rows.length,1+5+2);
  assert.strictEqual(P({operacao:'CTR_EXCLUIR',token:tdir,ano:2027,codigo:'ROB-3B-M'}).removidos,2);
  // 4ª série do EF: quem está no 9º ano vai para a 1ª do Ensino Médio; destinos seguem o mapa do ano seguinte
  assert.strictEqual(ctx.CTR_noMapa_('ROB-3B-T',['ROB-1A-T','ROB-3A-T','ROB-3A-M']),'ROB-3A-T','tarde: mesma série e turno do mapa');
  assert.strictEqual(ctx.CTR_noMapa_('ROB-3A-M',['ROB-3A-M']),'ROB-3A-M'); assert.strictEqual(ctx.CTR_noMapa_('ROB-3B-T',[]),'ROB-3B-T','sem mapa: sugestão');
  assert(ctx.CTR_vaiParaMedio_('9A')); assert(ctx.CTR_vaiParaMedio_('1NEM')); assert(ctx.CTR_vaiParaMedio_('1AFD')); assert(!ctx.CTR_vaiParaMedio_('8A'));
  P({operacao:'CTR_IMPORTAR',token:tdir,ano:2026,codigo:'ROB-4B-T',professor:'prof@x.com',alunos:[{nome:'CAIO 9A'},{nome:'DANI 9A',situacao:'Remanejado'},{nome:'BETO 6A'}]});
  AV=P({operacao:'CTR_AVANCAR',token:tdir,de:2026,para:2028,previa:true});
  const q=AV.turmas.find(t=>t.origem==='ROB-4B-T');
  assert.strictEqual(q.destino,''); assert.strictEqual(q.destinoEM,'ROB-EM1A-M'); assert.strictEqual(q.paraEM,1,'CAIO (9º) vai para o médio');
  assert.strictEqual(q.terminam,1,'BETO (6º) termina a 4ª série'); assert.strictEqual(q.inativos,1,'remanejado não é levado');
  AV=P({operacao:'CTR_AVANCAR',token:tdir,de:2026,para:2028,destinos:{'ROB-4B-T|EM':'ROB-EM1B-M'}});
  assert(S.Alunos_Contraturno.rows.some(r=>r[0]===2028&&r[1]==='ROB-EM1B-M'&&r[4]==='CAIO 9A'));
  console.log('✔ turmas de robótica do contraturno');
}
// ---------------- Avisos pelo WhatsApp (whatsapp.gs)
{
  assert.strictEqual(ctx.WPP_celular_('(44) 99999-8888'),'5544999998888');
  assert.strictEqual(ctx.WPP_celular_('+55 44 9 9999 8888'),'5544999998888');
  assert.strictEqual(ctx.WPP_celular_('(44) 3622-1234'),'','fixo não recebe WhatsApp');
  assert.strictEqual(ctx.WPP_celular_('123'),'');
  let W=G({aba:'wpp_meu',token:tpai});
  assert.strictEqual(W.status,'success'); assert.strictEqual(W.aceite,false);
  assert.strictEqual(P({operacao:'WPP_SALVAR',token:tpai,celular:'123',aceite:true}).status,'error');
  assert.strictEqual(P({operacao:'WPP_SALVAR',token:tdir,celular:'44999998888',aceite:true}).status,'forbidden','servidor não aceita por outro');
  W=P({operacao:'WPP_SALVAR',token:tpai,celular:'(44) 99999-8888',aceite:true});
  assert.strictEqual(W.status,'success'); assert.strictEqual(W.celular,'5544999998888');
  assert.strictEqual(G({aba:'wpp_meu',token:tpai}).aceite,true);
  // quem faz o apontamento vê o contato só com aceite e vínculo aprovado
  let C=G({aba:'wpp_contatos',alunos:'JOÃO DA SILVA,MARIA SOUZA',token:tAna});
  assert.strictEqual(C.status,'success'); assert.strictEqual(C.contatos.length,1);
  assert.strictEqual(C.contatos[0].celular,'5544999998888'); assert.strictEqual(C.contatos[0].aluno,'JOÃO DA SILVA');
  assert(!/@/.test(JSON.stringify(C)),'não devolve e-mail do responsável');
  assert.strictEqual(G({aba:'wpp_contatos',alunos:'JOÃO DA SILVA',token:tpai}).status,'forbidden','responsável não lista contatos');
  // cancelar
  P({operacao:'WPP_SALVAR',token:tpai,celular:'',aceite:false});
  assert.strictEqual(G({aba:'wpp_contatos',alunos:'JOÃO DA SILVA',token:tAna}).contatos.length,0);
  assert.strictEqual(S.WhatsApp_Avisos.rows.length,2,'uma linha por responsável');
  console.log('✔ avisos pelo WhatsApp');
}
// ---------------- Agendamento de tablets e Chromebooks (agendamentos.gs)
{
  assert.strictEqual(P({operacao:'RECURSOS_SALVAR',token:tdir,recursos:[{recurso:'Lab. Informática',simultaneas:1},{recurso:'Tablets',simultaneas:1,obs:'26 tablets'},{recurso:'Chromebooks',simultaneas:1,obs:'20'},{recurso:'Laboratório de Ciências',simultaneas:1,obs:''},{recurso:'Sala de Vídeo',simultaneas:1,obs:'agendar'}],disciplinas:[]}).status,'success');
  const dia0=new Date(); dia0.setHours(12,0,0,0);
  const prox=(dow)=>{ const d=new Date(dia0); d.setDate(d.getDate()+7+((dow-d.getDay()+7)%7)); return d; };  // semana que vem
  const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const ter=iso(prox(2)), qua=iso(prox(3)), sab=iso(prox(6));
  S.Horarios.rows.push(['Manhã','6A','Terça','2ª','','Matemática','Ana','',''],['Manhã','7A','Terça','2ª','','História','Bia','',''],
    ['Manhã','6A','Quarta','1ª','','Matemática','Ana','',''],['Manhã','8A','Terça','3ª','','Português','Ana','Tablets',''],['Manhã','9A','Terça','3ª','','Inglês','Ana','','']);
  const R=o=>P(Object.assign({operacao:'AGE_RESERVAR',token:tAna,turno:'Manhã',recurso:'Tablets',ciente:true},o));
  assert.strictEqual(R({data:ter,aula:'2ª',turma:'6A',ciente:false}).status,'error','precisa aceitar os avisos');
  assert.strictEqual(R({data:sab,aula:'2ª',turma:'6A'}).status,'error','sábado');
  assert.strictEqual(R({data:'2020-03-03',aula:'2ª',turma:'6A'}).status,'error','data passada');
  assert.strictEqual(R({data:ter,aula:'2ª',turma:'7A'}).status,'forbidden','aula de outro professor');
  assert.strictEqual(R({data:ter,aula:'2ª',turma:'6A',recurso:'Lab. Informática'}).status,'error','laboratório não se agenda aqui');
  assert.strictEqual(R({data:ter,aula:'3ª',turma:'9A'}).status,'error','tablets na aula fixa do 8A');
  let A=R({data:ter,aula:'2ª',turma:'6A'});
  assert.strictEqual(A.status,'success'); assert.strictEqual(A.disciplina,'Matemática'); assert.strictEqual(A.dia,'Terça');
  // mesmo horário: ocupado, até para a direção
  assert.strictEqual(P({operacao:'AGE_RESERVAR',token:tdir,data:ter,turno:'Manhã',aula:'2ª',recurso:'Tablets',turma:'7A',ciente:true}).status,'error','já agendado');
  // 1 vez por semana por disciplina na turma (por equipamento)
  const L2=R({data:qua,aula:'1ª',turma:'6A'});
  assert.strictEqual(L2.status,'error'); assert(/Limite/.test(L2.message));
  assert.strictEqual(R({data:qua,aula:'1ª',turma:'6A',recurso:'Chromebooks'}).status,'success','Chromebooks é outro carrinho');
  // direção agenda para a aula de outro professor
  assert.strictEqual(P({operacao:'AGE_RESERVAR',token:tdir,data:qua,turno:'Manhã',aula:'1ª',recurso:'Tablets',turma:'6A',ciente:true}).status,'error','limite vale para a direção também');
  // lista: sem e-mail, com "meu"
  let LI=G({aba:'agendamentos',de:ter,ate:qua,token:tAna});
  assert.strictEqual(LI.agendamentos.length,2); assert(LI.agendamentos.every(a=>a.meu)); assert(!/@/.test(JSON.stringify(LI)));
  assert.strictEqual(G({aba:'agendamentos',token:tpai}).status,'forbidden','responsável não vê');
  // cancelar libera o limite
  assert.strictEqual(P({operacao:'AGE_CANCELAR',token:tAna,id:A.id}).status,'success');
  assert.strictEqual(G({aba:'agendamentos',de:ter,ate:qua,token:tAna}).agendamentos.length,1);
  assert.strictEqual(R({data:qua,aula:'1ª',turma:'6A'}).status,'success','depois de cancelar, pode agendar outro dia');
  assert.strictEqual(S.Agendamentos_Equipamentos.rows.filter(r=>r[10]==='CANCELADO').length,1);
  // Laboratório de Ciências (pelo nome) e outro espaço marcado "agendar" na observação
  assert.strictEqual(R({data:ter,aula:'2ª',turma:'6A',recurso:'Laboratório de Ciências'}).status,'success','lab de ciências é agendável');
  const LC=R({data:qua,aula:'1ª',turma:'6A',recurso:'Laboratório de Ciências'}); assert.strictEqual(LC.status,'error'); assert(/Limite/.test(LC.message),'limite semanal também no lab');
  assert.strictEqual(R({data:ter,aula:'2ª',turma:'6A',recurso:'Sala de Vídeo'}).status,'success','agendável pela observação');
  console.log('✔ agendamento de tablets e Chromebooks');
}
// ---------------- Modo Distribuição (modo-distribuicao.gs)
{
  assert.strictEqual(G({aba:'modo_distribuicao'}).ativo,false,'rota pública');
  assert.strictEqual(P({operacao:'MDI_INICIAR',token:tAna,previsao:'2027-02-05'}).status,'forbidden','professor não liga');
  assert.strictEqual(P({operacao:'MDI_INICIAR',token:tdir,previsao:'05/02/2027'}).status,'error','data no formato AAAA-MM-DD');
  const antes=G({aba:'horarios',token:tAna}).horarios.length;
  let M=P({operacao:'MDI_INICIAR',token:tdir,previsao:'2027-02-05',ano:2027});
  assert.strictEqual(M.status,'success'); assert.strictEqual(M.aulasPublicadas,S.Horarios.rows.length-1);
  assert.strictEqual(P({operacao:'MDI_INICIAR',token:tdir}).status,'error','já ativo');
  const st=G({aba:'modo_distribuicao'}); assert.strictEqual(st.ativo,true); assert.strictEqual(st.previsao,'2027-02-05');
  // professor bloqueado: lê só os horários publicados e não grava nada
  const B=G({aba:'alunos',token:tAna}); assert.strictEqual(B.status,'bloqueado'); assert(/05\/02\/2027/.test(B.message));
  assert.strictEqual(P({operacao:'SALVAR',token:tAna,aluno:'X',setor:'direcao',texto:'t'}).status,'bloqueado');
  assert.strictEqual(P({operacao:'MDI_ENCERRAR',token:tAna}).status,'bloqueado');
  // direção monta o horário novo: professores e pais continuam vendo o publicado
  S.Horarios.rows.push(['Manhã','1AGRO','Segunda','1ª','','Química','Nova','','']);
  const HP=G({aba:'horarios',token:tAna}); assert.strictEqual(HP.publicado,true); assert.strictEqual(HP.horarios.length,antes);
  assert(!HP.horarios.some(h=>h.turma==='1AGRO'));
  assert.strictEqual(G({aba:'horarios',token:tAna,turma:'6A'}).horarios.every(h=>h.turma==='6A'),true,'filtro por turma');
  assert(!G({aba:'horarios',token:tpai}).horarios.some(h=>h.turma==='1AGRO'),'pais veem o publicado');
  assert.strictEqual(G({aba:'wpp_meu',token:tpai}).status,'success','portal dos pais continua');
  assert(G({aba:'horarios',token:tdir}).horarios.some(h=>h.turma==='1AGRO'),'direção vê o horário em montagem');
  assert.notStrictEqual(G({aba:'alunos',token:tdir}).status,'bloqueado');
  // encerrar = publicar
  M=P({operacao:'MDI_ENCERRAR',token:tdir}); assert.strictEqual(M.status,'success');
  assert.strictEqual(G({aba:'modo_distribuicao'}).ativo,false);
  assert(G({aba:'horarios',token:tAna}).horarios.some(h=>h.turma==='1AGRO'),'publicado para todos');
  assert.notStrictEqual(G({aba:'alunos',token:tAna}).status,'bloqueado');
  assert.strictEqual(P({operacao:'MDI_ENCERRAR',token:tdir}).status,'error','já encerrado');
  console.log('✔ modo distribuição (bloqueio, horários publicados, encerrar e publicar)');
}
// ---------------- Disciplinas dos professores (usuarios-disciplinas.gs)
{
  const U=S['Usuários'].rows; const linha=U.findIndex((r,i)=>i>0&&r[0]); const email=String(U[linha][0]);
  const antes=U[linha].slice();
  assert.strictEqual(P({operacao:'USU_DISCIPLINAS',token:tAna,itens:[{email,disciplinas:'X'}]}).status,'forbidden');
  const R=P({operacao:'USU_DISCIPLINAS',token:tdir,itens:[{email:email.toUpperCase(),disciplinas:'Matemática, Física'},{email:'ninguem@x',disciplinas:'Arte'}]});
  assert.strictEqual(R.status,'success'); assert.strictEqual(R.gravados,1); assert.deepStrictEqual(R.naoAchados,['ninguem@x']);
  assert.strictEqual(U[linha][9],'Matemática, Física');
  U[linha].forEach((v,c)=>{ if(c!==9) assert.deepStrictEqual(v,antes[c],'coluna '+c+' não muda'); });
  console.log('✔ disciplinas dos professores gravadas sem mexer no resto');
}
// ---------------- Sala de Recursos (contraturno.gs) e PAEE (atendimentos.gs)
{
  const ano=ctx.CTR_anoAtual_();
  assert.strictEqual(ctx.CTR_rotulo_('SRM-T1'),'Sala de Recursos Tarde 1');
  assert.strictEqual(ctx.CTR_destinoSugerido_('SRM-M2'),'SRM-M2','o grupo continua no ano seguinte');
  let R=P({operacao:'CTR_IMPORTAR',token:tdir,ano,codigo:'srm-t1',professor:'leo@x.com',alunos:[{nome:'ANA 6A'},{nome:'GABI 6A'}]});
  assert.strictEqual(R.status,'success'); assert.strictEqual(R.gravados,2);
  assert.strictEqual(P({operacao:'CTR_IMPORTAR',token:tdir,ano,codigo:'SRM-X',alunos:[{nome:'ANA 6A'}]}).status,'error');
  // dado sensível: professor que não é da sala não vê a turma
  assert(!G({aba:'contraturno',ano:String(ano),token:tAna}).turmas.some(t=>t.codigo==='SRM-T1'),'professor de fora não vê a Sala de Recursos');
  assert(G({aba:'contraturno',ano:String(ano),token:tdir}).turmas.some(t=>t.codigo==='SRM-T1'&&t.rotulo==='Sala de Recursos Tarde 1'));
  P({operacao:'CTR_PROFESSOR',token:tdir,ano,codigo:'SRM-T1',professor:'prof@x.com'});
  assert(G({aba:'contraturno',ano:String(ano),token:tAna}).turmas.some(t=>t.codigo==='SRM-T1'),'a professora da sala vê');
  // PAEE: um aluno por período
  const S0=P({operacao:'ATD_PAEE_SALVAR',token:tAna,ano,professor:'prof@x.com',turno:'Manhã',aluno:'ANA 6A'}); assert.strictEqual(S0.status,'forbidden');
  R=P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'PROF@x.com',turno:'Manhã',aluno:'ana 6a'});
  assert.strictEqual(R.status,'success'); assert.strictEqual(R.aluno,'ANA 6A'); assert.strictEqual(R.turma,'6A');
  assert.strictEqual(P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'outra@x.com',turno:'Manhã',aluno:'ANA 6A'}).status,'error','aluno já tem PAEE no período');
  assert.strictEqual(P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'prof@x.com',turno:'Manhã',aluno:'NINGUÉM'}).status,'error');
  assert.strictEqual(P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'prof@x.com',turno:'Noite',aluno:'ANA 6A'}).status,'error');
  P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'prof@x.com',turno:'Manhã',aluno:'GABI 6A'});   // troca o aluno da manhã
  P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'outra@x.com',turno:'Tarde',aluno:'ANA 6A'});
  let A=G({aba:'atendimentos',token:tAna}); assert.deepStrictEqual(A.paee.map(x=>x.turno+':'+x.aluno),['Manhã:GABI 6A'],'professora vê só o seu aluno');
  A=G({aba:'atendimentos',token:tdir}); assert.strictEqual(A.paee.length,2);
  P({operacao:'ATD_PAEE_SALVAR',token:tdir,ano,professor:'prof@x.com',turno:'Manhã',aluno:''});
  assert.strictEqual(G({aba:'atendimentos',token:tdir}).paee.length,1,'tirar o aluno');
  assert.strictEqual(G({aba:'atendimentos',token:tpai}).status,'forbidden');
  console.log('✔ Sala de Recursos e PAEE');
}
// ---------------- Importar alunos em lote (alunos-importar.gs)
{
  const antes=S.Alunos.rows.length;
  const nomeExistente=S.Alunos.rows[1][1];
  let D=G({aba:'alunos_importar',token:tdir}); assert.strictEqual(D.status,'success'); assert(Array.isArray(D.turmas));
  assert.strictEqual(G({aba:'alunos_importar',token:tAna}).status,'forbidden');
  let R=P({operacao:'ALU_IMPORTAR',token:tdir,turma_codigo:'6c',turma_nome:'6º Ano C',alunos:[{id:'111222333',nome:'Novo Aluno Teste'},{id:'',nome:nomeExistente},{id:'111222333',nome:'OUTRO NOVO TESTE'},{nome:'SEMSOBRENOME'}]});
  assert.strictEqual(R.status,'success'); assert.strictEqual(R.gravados,1); assert.strictEqual(R.pulados.length,3);
  const nova=S.Alunos.rows[S.Alunos.rows.length-1];
  assert.deepStrictEqual(nova,['111222333','NOVO ALUNO TESTE','6º Ano C','6C','Ativo']);
  assert.strictEqual(S.Alunos.rows.length,antes+1);
  assert(G({aba:'alunos_importar',token:tdir}).turmas.some(t=>t.codigo==='6C'&&t.alunos===1));
  assert.strictEqual(P({operacao:'ALU_IMPORTAR',token:tdir,turma_codigo:'ROB-2A-M',alunos:[{nome:'A B'}]}).status,'error');
  assert.strictEqual(P({operacao:'ALU_IMPORTAR',token:tAna,turma_codigo:'6C',alunos:[{nome:'A B C'}]}).status,'forbidden');
  // atualizar a turma pela lista da SEED
  S.Alunos.rows.push(['','SAI TESTE UM','6º Ano C','6C','Ativo'],['','VEM DE OUTRA TESTE','6º Ano B','6B','Ativo'],['','NOME ANTIGO TESTE','6º Ano C','6C','Ativo']);
  R=P({operacao:'ALU_SINCRONIZAR',token:tdir,turma_codigo:'6C',turma_nome:'6º Ano C',
    entrar:[{id:'777',nome:'ENTRA AGORA TESTE'}],mover:[{nome:'vem de outra teste'}],renomear:[{de:'NOME ANTIGO TESTE',para:'NOME NOVO TESTE',id:'888'}],sair:[{nome:'SAI TESTE UM',motivo:'Transferido na lista da SEED'}]});
  assert.strictEqual(R.status,'success'); assert.deepStrictEqual([R.entraram,R.movidos,R.renomeados,R.sairam],[1,1,1,1]);
  const nomes=S.Alunos.rows.map(l=>l[1]);
  assert(!nomes.includes('SAI TESTE UM')&&nomes.includes('ENTRA AGORA TESTE')&&nomes.includes('NOME NOVO TESTE')&&!nomes.includes('NOME ANTIGO TESTE'));
  assert.deepStrictEqual(S.Alunos.rows.find(l=>l[1]==='VEM DE OUTRA TESTE').slice(2,4),['6º Ano C','6C']);
  assert.deepStrictEqual(S.Alunos.rows.find(l=>l[1]==='NOME NOVO TESTE')[0],'888');
  assert.strictEqual(S.Alunos_Saidas.rows[1][2],'SAI TESTE UM'); assert.strictEqual(S.Alunos_Saidas.rows[1][5],'Transferido na lista da SEED');
  assert.strictEqual(P({operacao:'ALU_SINCRONIZAR',token:tAna,turma_codigo:'6C',sair:[{nome:'ENTRA AGORA TESTE'}]}).status,'forbidden');
  console.log('✔ importar alunos em lote e atualizar a turma pela lista da SEED');
}
console.log('INTEGRAÇÃO COM O CÓDIGO.GS REAL: TODOS OS TESTES PASSARAM —',S.Auditoria.rows.length-1,'linhas de auditoria');

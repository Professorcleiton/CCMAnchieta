/* =====================================================================
 *  SIGA — Calendário escolar (dados/calendario-AAAA.json)
 *  Feriados, recessos, Estudo e Planejamento, conselho, trimestres.
 *  Usado para: trimestre automático, dias sem agendamento, avaliações em dia
 *  letivo e "Próximas datas" no Portal dos Pais.
 *
 *  SIGACalendario.carregar(ano?)      → Promise<calendario|null>
 *  SIGACalendario.infoDia(iso)        → { letivo, tipo, nome, trimestre }
 *  SIGACalendario.trimestrePara(iso)  → 1 | 2 | 3 | null (para abrir as telas no trimestre certo)
 *  SIGACalendario.proximas(iso, dias) → [{ data, ate, nome, tipo }]
 * ===================================================================== */
(function (global) {
    'use strict';
    const cache = {}, cacheSync = {};
    const ROTULO = { feriado: 'Feriado', 'feriado-municipal': 'Feriado municipal', recesso: 'Recesso', planejamento: 'Estudo e Planejamento', conselho: 'Conselho de Classe' };

    function hojeISO() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function diaSemana(iso) { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 12).getDay(); }
    function somar(iso, n) { const [a, m, d] = iso.split('-').map(Number); const x = new Date(a, m - 1, d + n, 12); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }

    function preparar(c) {
        if (!c || c._mapa) return c;
        c._mapa = {};
        (c.dias || []).forEach(d => { c._mapa[d.data] = d; });
        return c;
    }
    /** Para testes e para quem já tem o JSON em mãos. */
    function registrar(c) { if (c && c.ano) { cache[c.ano] = Promise.resolve(preparar(c)); cacheSync[c.ano] = c; } return c; }

    function carregar(ano) {
        ano = parseInt(ano, 10) || parseInt(hojeISO(), 10);
        if (!cache[ano]) {
            cache[ano] = (typeof fetch === 'function' ? fetch('dados/calendario-' + ano + '.json?v=1').then(r => r.ok ? r.json() : null) : Promise.resolve(null))
                .then(preparar).catch(() => null);
        }
        return cache[ano];
    }
    function doAno(iso) { return cacheSync[parseInt(iso, 10)] || null; }
    async function carregarSync(ano) { const c = await carregar(ano); if (c) cacheSync[c.ano] = c; return c; }

    /** Informação de um dia (precisa do calendário do ano já carregado). */
    function infoDia(iso, cal) {
        const c = cal || doAno(iso);
        const ds = diaSemana(iso);
        const base = { data: iso, letivo: false, tipo: '', nome: '', trimestre: null };
        if (!c) return Object.assign(base, { letivo: ds !== 0 && ds !== 6, semCalendario: true });
        const t = (c.trimestres || []).find(x => iso >= x.inicio && iso <= x.fim);
        base.trimestre = t ? t.n : null;
        const marcado = c._mapa && c._mapa[iso];
        if (marcado) return Object.assign(base, { tipo: marcado.tipo, nome: marcado.nome, rotulo: ROTULO[marcado.tipo] || marcado.tipo });
        if (ds === 0 || ds === 6) return Object.assign(base, { tipo: 'fim-de-semana', nome: 'Fim de semana', rotulo: 'Fim de semana' });
        if (iso < c.inicioAulas) return Object.assign(base, { tipo: 'ferias', nome: 'Antes do início das aulas (' + c.inicioAulas.split('-').reverse().join('/') + ')', rotulo: 'Férias' });
        if (iso > c.fimAulas) return Object.assign(base, { tipo: 'ferias', nome: 'Depois do término das aulas', rotulo: 'Férias' });
        return Object.assign(base, { letivo: true });
    }

    /** Trimestre em que as telas devem abrir: o do dia; no intervalo entre dois, o que acabou de terminar. */
    function trimestrePara(iso, cal) {
        const c = cal || doAno(iso);
        if (!c) return null;
        const ts = c.trimestres || [];
        const dentro = ts.find(x => iso >= x.inicio && iso <= x.fim);
        if (dentro) return dentro.n;
        if (!ts.length || iso < ts[0].inicio) return ts.length ? 1 : null;
        const passados = ts.filter(x => iso > x.fim);
        return passados.length ? passados[passados.length - 1].n : 1;
    }

    /** Próximas datas importantes (feriados, recessos, início/fim de trimestre, conselho, eventos). */
    function proximas(iso, dias, cal) {
        const c = cal || doAno(iso);
        if (!c) return [];
        const ate = somar(iso, dias || 45);
        const lista = [];
        // agrupa dias seguidos do mesmo tipo e nome (ex.: recesso de julho)
        let atual = null;
        (c.dias || []).forEach(d => {
            if (atual && d.tipo === atual.tipo && d.nome === atual.nome && somar(atual.ate, 1) === d.data) { atual.ate = d.data; return; }
            atual = { data: d.data, ate: d.data, nome: d.nome, tipo: d.tipo };
            lista.push(atual);
        });
        (c.trimestres || []).forEach(t => {
            lista.push({ data: t.inicio, ate: t.inicio, nome: 'Início do ' + t.n + 'º trimestre', tipo: 'trimestre' });
            lista.push({ data: t.fim, ate: t.fim, nome: 'Fim do ' + t.n + 'º trimestre', tipo: 'trimestre' });
        });
        lista.push({ data: c.inicioAulas, ate: c.inicioAulas, nome: 'Início das aulas', tipo: 'aulas' });
        lista.push({ data: c.fimAulas, ate: c.fimAulas, nome: 'Término das aulas', tipo: 'aulas' });
        (c.eventos || []).forEach(e => lista.push({ data: e.data, ate: e.ate || e.data, nome: e.nome, tipo: 'evento', mes: !!e.mes }));
        return lista.filter(x => x.ate >= iso && x.data <= ate)
            .sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
    }

    const api = { carregar: carregarSync, registrar, infoDia, trimestrePara, proximas, hojeISO, ROTULO };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    global.SIGACalendario = api;
})(typeof window !== 'undefined' ? window : globalThis);

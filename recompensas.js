// ============================================================
//  PROGRAMA DE RECOMPENSAS — estrelinhas, emblemas e prêmios
//  O painel calcula o perfil de cada cliente a partir dos
//  agendamentos e publica em /perfis/{telefone}. O link só lê.
// ============================================================
(function () {
  const PADRAO = {
    ativo: true,
    porAtendimento: 10,
    bonusNatal: 5,
    catalogo: [
      { custo: 30, nome: 'Hidratação de cutículas de presente' },
      { custo: 50, nome: '2 unhas decoradas de presente' },
      { custo: 80, nome: 'Esfoliação nos pés de presente' },
      { custo: 100, nome: 'R$10 de desconto no serviço' },
      { custo: 150, nome: 'Decoração natalina completa de presente' }
    ]
  };

  const EMBLEMAS = [
    { id: 'reserva', ic: '📅', nome: 'Primeira reserva', como: 'Fazer o primeiro agendamento' },
    { id: 'estreia', ic: '🎀', nome: 'Estreia', como: 'Concluir o primeiro atendimento' },
    { id: 'natal', ic: '🎄', nome: 'Unhas de Natal', como: 'Fazer as unhas na Agenda de Natal' },
    { id: 'pix', ic: '💌', nome: 'Pix em dia', como: 'Pagar a entrada de 3 agendamentos' },
    { id: 'explora', ic: '🌈', nome: 'Exploradora', como: 'Experimentar 3 serviços diferentes' },
    { id: 'mensal', ic: '🔁', nome: 'De volta no mês', como: '2 atendimentos no mesmo mês' },
    { id: 'fiel', ic: '💅', nome: 'Cliente fiel', como: 'Concluir 5 atendimentos' },
    { id: 'presente', ic: '✨', nome: 'Sempre presente', como: '5 atendimentos sem nenhuma falta' },
    { id: 'rainha', ic: '👑', nome: 'Rainha das unhas', como: 'Concluir 10 atendimentos' }
  ];

  const NIVEIS = [
    { min: 0, ic: '🌱', nome: 'Iniciante' },
    { min: 3, ic: '💖', nome: 'Querida' },
    { min: 6, ic: '🌟', nome: 'VIP' },
    { min: 10, ic: '👑', nome: 'Diamante' }
  ];

  const cfgDe = cfg => {
    const r = { ...PADRAO, ...((cfg && cfg.recompensas) || {}) };
    if (!Array.isArray(r.catalogo) || !r.catalogo.length) r.catalogo = PADRAO.catalogo;
    r.catalogo = r.catalogo.filter(x => x && x.nome && Number(x.custo) > 0).map(x => ({ custo: Number(x.custo), nome: String(x.nome) })).sort((a, b) => a.custo - b.custo);
    r.ajustes = (r.ajustes && typeof r.ajustes === 'object') ? r.ajustes : {};
    return r;
  };
  /** Emblemas com os nomes/ícones que a Júlia escolheu (e só os ligados) */
  const emblemas = (cfg, todos) => {
    const ed = ((cfg && cfg.recompensas) || {}).emblemas || {};
    return EMBLEMAS.map(e => ({ ...e, ...(ed[e.id] || {}), id: e.id, como: e.como })).filter(e => todos || e.ativo !== false);
  };
  /** Níveis editáveis: [{ min, ic, nome }] */
  const niveis = cfg => {
    const n = ((cfg && cfg.recompensas) || {}).niveis;
    const l = Array.isArray(n) && n.length ? n.filter(x => x && x.nome).map(x => ({ min: Math.max(0, Number(x.min) || 0), ic: x.ic || '⭐', nome: String(x.nome) })) : NIVEIS;
    const o = l.slice().sort((a, b) => a.min - b.min); if (o[0].min > 0) o.unshift({ min: 0, ic: '🌱', nome: 'Iniciante' }); return o;
  };

  /** Chave do perfil: só os números do WhatsApp, sem o 55 do Brasil */
  function chave(tel) {
    let d = String(tel || '').replace(/\D/g, '');
    if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
    return d.length >= 10 ? d : '';
  }
  const nivel = (concluidos, cfg) => niveis(cfg).filter(n => concluidos >= n.min).pop();
  const proximoNivel = (concluidos, cfg) => niveis(cfg).find(n => n.min > concluidos) || null;
  /** "R$10 de desconto" → 10 */
  const desconto = nome => { const m = /R\$\s*(\d+(?:[.,]\d+)?)/i.exec(nome || ''); return m && /desconto/i.test(nome) ? Number(m[1].replace(',', '.')) : 0; };
  const custoReservado = ags => ags.reduce((total, a) => {
    return total + (a && ['pendente', 'confirmado'].includes(a.status) ? Math.max(0, Number(a.recompensa?.custo) || 0) : 0);
  }, 0);
  const chavePremio = p => p.custo + '|' + p.nome;
  function premiosDoPerfil(perfil, catalogo, reservadasNestaConta = 0){
    const reservadas = Math.max(Number(perfil?.reservadas) || 0, reservadasNestaConta);
    const saldo = Math.max(0, (Number(perfil?.estrelas) || 0) - reservadas);
    return { saldo, disponiveis: catalogo.filter(p => p.custo <= saldo), proximo: catalogo.find(p => p.custo > saldo) };
  }

  /** Calcula o perfil de uma cliente a partir dos agendamentos dela */
  function calcular(ags, cfg, k, incluirProgresso = false) {
    const r = cfgDe(cfg);
    const conc = ags.filter(a => a.status === 'concluido').sort((a, b) => (a.data + a.ini).localeCompare(b.data + b.ini));
    const faltas = ags.filter(a => a.status === 'falta').length;
    const natalDe = a => Number(a.adicionalNatal) > 0 || String(a.data || '').slice(5, 7) === '12';
    const extra = Number((r.ajustes || {})[k || chave((ags[0] || {}).telefone)]) || 0; // estrelinhas dadas/tiradas pela Júlia
    const ganhas = Math.max(0, conc.reduce((s, a) => s + r.porAtendimento + (natalDe(a) ? r.bonusNatal : 0), 0) + extra);
    const usadas = conc.reduce((s, a) => s + (a.recompensa && a.recompensa.aplicada ? Number(a.recompensa.custo) || 0 : 0), 0);
    const porMes = {}; conc.forEach(a => { const m = String(a.data || '').slice(0, 7); porMes[m] = (porMes[m] || 0) + 1; });
    const servicos = new Set(conc.flatMap(a => Array.isArray(a.servicos) && a.servicos.length
      ? a.servicos.map(s => s?.id || s?.nome)
      : [a.servicoId || a.servicoNome]).filter(Boolean));
    const meta = (valor, alvo) => ({ atual: Math.min(valor, alvo), alvo });
    const progresso = {
      reserva: meta(ags.some(a => ['pendente', 'confirmado', 'concluido'].includes(a.status)) ? 1 : 0, 1),
      estreia: meta(conc.length, 1),
      natal: meta(conc.some(natalDe) ? 1 : 0, 1),
      pix: meta(ags.filter(a => a.entrada?.status === 'recebida').length, 3),
      explora: meta(servicos.size, 3),
      mensal: meta(Math.max(0, ...Object.values(porMes)), 2),
      fiel: meta(conc.length, 5),
      presente: { ...meta(conc.length, 5), impedida: faltas > 0 },
      rainha: meta(conc.length, 10)
    };
    const ultimo = ags.map(a => a.nome).filter(Boolean).pop() || '';
    return {
      nome: ultimo.trim().split(/\s+/)[0] || 'Cliente',
      concluidos: conc.length,
      ganhas, usadas, estrelas: Math.max(0, ganhas - usadas), reservadas: custoReservado(ags),
      emblemas: emblemas(cfg).filter(e => {
        const m = progresso[e.id];
        return !m.impedida && m.atual >= m.alvo;
      }).map(e => e.id), extra,
      ...(incluirProgresso ? { progresso } : {}),
      ultimaVisita: conc.length ? conc[conc.length - 1].data : ''
    };
  }

  window.RECOMP = { PADRAO, EMBLEMAS, NIVEIS, emblemas, niveis, cfgDe, chave, nivel, proximoNivel, desconto, calcular, custoReservado, chavePremio, premiosDoPerfil };
})();

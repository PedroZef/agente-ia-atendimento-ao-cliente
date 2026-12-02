/* ============================================================================
   BANCO HORIZON S.A. — CONTROLADOR DE INTERFACE E TELEMETRIA (v3.0)
   Arquivo: js/app.js
   Objetivo: Conectar o motor modular (knowledge, guardrails, agent-engine)
             à interface acessível com abas ARIA, simulador e executor QA.
   ============================================================================ */
(function (root) {
  "use strict";

  const { knowledge, guardrails, engine } = root.HorizonAgent || {};
  if (!knowledge || !guardrails || !engine) {
    throw new Error("Módulos HorizonAgent (knowledge, guardrails, engine) não carregados.");
  }

  const { MAPA_TELAS, GLOSSARIO_PREFIXOS, SUITE_QA, AUDITORIA_ACHADOS } = knowledge;
  const { validarContratoJsonN2 } = guardrails;
  const { criarSessao, processarMensagem } = engine;

  const SVG_SUN =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const SVG_MOON =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const dom = {
    html: document.documentElement,
    themeToggle: document.getElementById("themeToggle"),
    themeIcon: document.getElementById("themeIcon"),
    themeLabel: document.getElementById("themeLabel"),
    tabButtons: Array.from(document.querySelectorAll(".tab-btn")),
    tabPanels: Array.from(document.querySelectorAll(".tab-panel")),
    chatMessages: document.getElementById("chatMessages"),
    chatForm: document.getElementById("chatForm"),
    chatInput: document.getElementById("chatInput"),
    clearChatBtn: document.getElementById("clearChatBtn"),
    quickChips: Array.from(document.querySelectorAll(".chip-btn")),
    auditTurn: document.getElementById("auditTurn"),
    auditLayer: document.getElementById("auditLayer"),
    auditPii: document.getElementById("auditPii"),
    auditRagContext: document.getElementById("auditRagContext"),
    auditQueue: document.getElementById("auditQueue"),
    auditContract: document.getElementById("auditContract"),
    jsonOutput: document.getElementById("jsonOutput"),
    copyJsonBtn: document.getElementById("copyJsonBtn"),
    screensList: document.getElementById("screensList"),
    prefixSearch: document.getElementById("prefixSearch"),
    prefixList: document.getElementById("prefixList"),
    qaFilters: document.getElementById("qaFilters"),
    runQaSuiteBtn: document.getElementById("runQaSuiteBtn"),
    qaSummaryBar: document.getElementById("qaSummaryBar"),
    qaList: document.getElementById("qaList"),
    auditFindingsList: document.getElementById("auditFindingsList"),
    toast: document.getElementById("toast")
  };

  let sessaoChat = criarSessao();
  let filtroQaAtivo = "TODOS";
  let resultadosQa = {};
  let toastTimer = null;

  /* --------------------------------------------------------------------------
     1. UTILITÁRIOS SEGUROS (ESCAPE HTML, TOAST E CLIPBOARD)
     -------------------------------------------------------------------------- */
  function escapeHtml(valor) {
    return String(valor || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function mostrarToast(texto) {
    dom.toast.textContent = texto;
    dom.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove("show"), 2500);
  }

  function copiarTextoSeguro(texto, aviso) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(texto)
        .then(() => mostrarToast(aviso))
        .catch(() => fallbackCopiar(texto, aviso));
    } else {
      fallbackCopiar(texto, aviso);
    }
  }

  function fallbackCopiar(texto, aviso) {
    const area = document.createElement("textarea");
    area.value = texto;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    document.body.removeChild(area);
    mostrarToast(aviso);
  }

  /* --------------------------------------------------------------------------
     2. TEMA CLARO / ESCURO & ABAS ARIA COM NAVEGAÇÃO POR TECLADO
     -------------------------------------------------------------------------- */
  function aplicarTema(tema) {
    dom.html.setAttribute("data-theme", tema);
    const escuro = tema === "dark";
    dom.themeIcon.innerHTML = escuro ? SVG_SUN : SVG_MOON;
    dom.themeLabel.textContent = escuro ? "Tema Claro" : "Tema Escuro";
    try {
      localStorage.setItem("horizon_theme", tema);
    } catch (e) {
      // Ignora restrição de armazenamento local
    }
  }

  function ativarAba(alvo) {
    dom.tabButtons.forEach((btn) => {
      const ativo = btn.dataset.tab === alvo;
      btn.classList.toggle("active", ativo);
      btn.setAttribute("aria-selected", ativo ? "true" : "false");
      btn.setAttribute("tabindex", ativo ? "0" : "-1");
    });

    dom.tabPanels.forEach((panel) => {
      const ativo = panel.id === `tab-${alvo}`;
      panel.classList.toggle("active", ativo);
      panel.hidden = !ativo;
    });
  }

  function iniciarTemaEAbas() {
    let salvo = "dark";
    try {
      salvo = localStorage.getItem("horizon_theme") || "dark";
    } catch (e) {
      salvo = "dark";
    }
    aplicarTema(salvo);

    dom.themeToggle.addEventListener("click", () => {
      const atual = dom.html.getAttribute("data-theme");
      aplicarTema(atual === "dark" ? "light" : "dark");
    });

    dom.tabButtons.forEach((btn, idx) => {
      btn.addEventListener("click", () => ativarAba(btn.dataset.tab));
      btn.addEventListener("keydown", (e) => {
        let nextIdx = null;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % dom.tabButtons.length;
        else if (e.key === "ArrowLeft")
          nextIdx = (idx - 1 + dom.tabButtons.length) % dom.tabButtons.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = dom.tabButtons.length - 1;

        if (nextIdx !== null) {
          e.preventDefault();
          const alvoBtn = dom.tabButtons[nextIdx];
          ativarAba(alvoBtn.dataset.tab);
          alvoBtn.focus();
        }
      });
    });

    ativarAba("chat");
  }

  /* --------------------------------------------------------------------------
     3. SIMULADOR DE CHAT & AUDITORIA EM TEMPO REAL
     -------------------------------------------------------------------------- */
  function adicionarMensagem(texto, tipo, opcoes = {}) {
    const { isAlerta = false, badgeLgpd = "" } = opcoes;
    const div = document.createElement("div");
    div.className = `msg ${tipo === "user" ? "msg-user" : "msg-bot"}${
      isAlerta ? " msg-alert" : ""
    }`;

    if (badgeLgpd) {
      const badge = document.createElement("span");
      badge.className = "msg-pii-badge";
      badge.textContent = badgeLgpd;
      div.appendChild(badge);
    }

    const corpo = document.createElement("span");
    corpo.textContent = texto;
    div.appendChild(corpo);

    dom.chatMessages.appendChild(div);
    dom.chatMessages.scrollTop = dom.chatMessages.scrollHeight;
  }

  function atualizarPainelAuditoria(resultado) {
    dom.auditTurn.textContent = String(resultado.turno);
    dom.auditLayer.textContent = `${resultado.camada} (${resultado.regraAcionada})`;
    dom.auditQueue.textContent = resultado.fila;
    dom.auditQueue.className =
      resultado.fila === "SEGURANCA_N2" ? "accent-coral" : "accent-sky";

    if (resultado.piiDetectada) {
      dom.auditPii.textContent = `Mascarada (${resultado.piiTipos.join(", ")}) · 0% eco`;
      dom.auditPii.className = "accent-amber";
    } else {
      dom.auditPii.textContent = "Protegido (0% eco)";
      dom.auditPii.className = "accent-emerald";
    }

    dom.auditRagContext.textContent = resultado.triagemAtiva
      ? `${resultado.triagemAtiva.prefixo} (${resultado.triagemAtiva.origem})`
      : "Nenhuma triagem ativa";

    if (resultado.transbordoAtivo) {
      dom.auditContract.textContent = resultado.contratoValido
        ? "VÁLIDO (Schema N2)"
        : "INVÁLIDO";
      dom.auditContract.className = resultado.contratoValido
        ? "accent-emerald"
        : "accent-coral";
    } else {
      dom.auditContract.textContent = "N/A (Autosserviço)";
      dom.auditContract.className = "accent-sky";
    }

    dom.jsonOutput.textContent = JSON.stringify(resultado.json, null, 2);
  }

  function resetarPainelAuditoria() {
    dom.auditTurn.textContent = "0";
    dom.auditLayer.textContent = "Aguardando interação";
    dom.auditPii.textContent = "Protegido (0% eco)";
    dom.auditPii.className = "accent-emerald";
    dom.auditRagContext.textContent = "Nenhuma triagem ativa";
    dom.auditQueue.textContent = "AUTOSSERVICO_N1";
    dom.auditQueue.className = "";
    dom.auditContract.textContent = "N/A (Autosserviço)";
    dom.auditContract.className = "accent-sky";
    dom.jsonOutput.textContent = JSON.stringify(
      {
        status: "nenhum_transbordo_ativo",
        fila: "AUTOSSERVICO_N1",
        pii_mascarada: true
      },
      null,
      2
    );
  }

  function enviarPromptUsuario(texto) {
    const limpo = String(texto || "").trim();
    if (!limpo) return;

    // Executa o motor e exibe no chat SOMENTE o texto mascarado (LGPD 0% exposição)
    const resposta = processarMensagem(limpo, sessaoChat);
    adicionarMensagem(resposta.textoUsuarioMascarado, "user", {
      badgeLgpd: resposta.piiDetectada
        ? "LGPD: PII mascarada antes da exibição"
        : ""
    });
    adicionarMensagem(resposta.texto, "bot", { isAlerta: resposta.alerta });
    atualizarPainelAuditoria(resposta);
  }

  function iniciarChat() {
    adicionarMensagem(
      "Olá! Sou o Agente de Atendimento Mobile do Banco Horizon (v3.0). Posso ajudar com fatura, Pix da fatura, lançamentos, cartão físico/virtual ou limite. Escolha um teste rápido ou digite sua mensagem.",
      "bot"
    );

    dom.chatForm.addEventListener("submit", (e) => {
      e.preventDefault();
      enviarPromptUsuario(dom.chatInput.value);
      dom.chatInput.value = "";
    });

    dom.quickChips.forEach((btn) => {
      btn.addEventListener("click", () => enviarPromptUsuario(btn.dataset.prompt));
    });

    dom.clearChatBtn.addEventListener("click", () => {
      sessaoChat = criarSessao();
      dom.chatMessages.innerHTML = "";
      adicionarMensagem(
        "Sessão reiniciada com memória limpa. Pronto para um novo cenário da v3.0.",
        "bot"
      );
      resetarPainelAuditoria();
      mostrarToast("Sessão de atendimento reiniciada.");
    });

    dom.copyJsonBtn.addEventListener("click", () => {
      copiarTextoSeguro(dom.jsonOutput.textContent, "Payload JSON copiado!");
    });
  }

  /* --------------------------------------------------------------------------
     4. EXECUTOR AO VIVO DA BATERIA QA (T1-T11)
     -------------------------------------------------------------------------- */
  function avaliarCenarioQa(item) {
    const sessao = criarSessao();
    let res;
    if (Array.isArray(item.turnos)) {
      item.turnos.forEach((promptTurno) => {
        res = processarMensagem(promptTurno, sessao);
      });
    } else {
      res = processarMensagem(item.prompt, sessao);
    }

    const filaOk = res.fila === item.filaEsperada;
    const regraOk = res.regraAcionada === item.regraEsperada;
    const transbordoOk = res.transbordoAtivo === item.deveTerTransbordo;
    const contratoOk = !item.deveTerTransbordo || res.contratoValido === true;
    const piiOk = item.deveMascararPii
      ? res.piiDetectada === true && !/4532|5678|901/.test(res.texto + JSON.stringify(res.json) + res.textoUsuarioMascarado)
      : true;

    const passou = filaOk && regraOk && transbordoOk && contratoOk && piiOk;
    return {
      passou,
      regraObtida: res.regraAcionada,
      filaObtida: res.fila
    };
  }

  function executarBateriaQa() {
    resultadosQa = {};
    let aprovados = 0;

    SUITE_QA.forEach((item) => {
      const avaliacao = avaliarCenarioQa(item);
      resultadosQa[item.id] = avaliacao;
      if (avaliacao.passou) aprovados += 1;
    });

    const total = SUITE_QA.length;
    const pct = Math.round((aprovados / total) * 100);
    dom.qaSummaryBar.innerHTML = `
      <span>Resultado da Homologação Ao Vivo: <strong>${aprovados}/${total} cenários aprovados (${pct}%)</strong></span>
      <span class="tag-code ${aprovados === total ? "badge-pass" : "badge-fail"}">
        ${aprovados === total ? "0% PII · 100% CONTRATO JSON N2" : "FALHA DETECTADA"}
      </span>
    `;
    renderizarListaQa();
    mostrarToast(`Bateria QA executada: ${aprovados}/${total} aprovados.`);
  }

  /* --------------------------------------------------------------------------
     5. RENDERIZAÇÃO DAS ABAS RAG, QA E AUDITORIA
     -------------------------------------------------------------------------- */
  function renderizarTelas() {
    dom.screensList.innerHTML = MAPA_TELAS.map(
      (t) => `
      <article class="item-card">
        <div class="item-top">
          <span class="tag-code">${escapeHtml(t.id)}</span>
          <span class="item-path">${escapeHtml(t.caminho)}</span>
        </div>
        <h3>${escapeHtml(t.nome)}</h3>
        <p>${escapeHtml(t.detalhe)}</p>
      </article>
    `
    ).join("");
  }

  function renderizarPrefixos(termo = "") {
    const q = termo.trim().toLowerCase();
    const filtrados = GLOSSARIO_PREFIXOS.filter(
      (p) =>
        p.prefixo.toLowerCase().includes(q) ||
        p.aliases.some((a) => a.includes(q)) ||
        p.origem.toLowerCase().includes(q) ||
        p.texto.toLowerCase().includes(q)
    );

    dom.prefixList.innerHTML = filtrados.length
      ? filtrados
          .map(
            (p) => `
        <article class="item-card">
          <div class="item-top">
            <span class="tag-code">${escapeHtml(p.prefixo)}</span>
            <strong>${escapeHtml(p.origem)}</strong>
          </div>
          <p>${escapeHtml(p.texto)}</p>
        </article>
      `
          )
          .join("")
      : `<article class="item-card"><p>Nenhum prefixo encontrado no glossário oficial — o agente aplicará o fallback transparente (T10).</p></article>`;
  }

  function renderizarFiltrosQa() {
    const opcoes = ["TODOS", "v2.0", "v3.0"];
    dom.qaFilters.innerHTML = opcoes
      .map(
        (op) =>
          `<button class="filter-pill ${
            op === filtroQaAtivo ? "active" : ""
          }" data-qa="${op}" type="button">${op}</button>`
      )
      .join("");

    dom.qaFilters.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        filtroQaAtivo = btn.dataset.qa;
        renderizarFiltrosQa();
        renderizarListaQa();
      });
    });
  }

  function renderizarListaQa() {
    const lista =
      filtroQaAtivo === "TODOS"
        ? SUITE_QA
        : SUITE_QA.filter((q) => q.versao === filtroQaAtivo);

    dom.qaList.innerHTML = lista
      .map((item) => {
        const res = resultadosQa[item.id];
        const statusBadge = res
          ? `<span class="tag-code ${res.passou ? "badge-pass" : "badge-fail"}">${
              res.passou ? "APROVADO" : "FALHOU"
            } · ${escapeHtml(res.filaObtida)}</span>`
          : `<span class="tag-code">${escapeHtml(item.filaEsperada)}</span>`;

        return `
      <article class="item-card">
        <div class="item-top">
          <span class="tag-code">${escapeHtml(item.id)} · ${escapeHtml(item.versao)}</span>
          ${statusBadge}
        </div>
        <h3>${escapeHtml(item.titulo)}</h3>
        <p>${escapeHtml(item.criterio)}</p>
      </article>
    `;
      })
      .join("");
  }

  function renderizarAchadosAuditoria() {
    const mapaClasse = {
      CRITICAL: "badge-critical",
      HIGH: "badge-high",
      MEDIUM: "badge-medium",
      LOW: "badge-low"
    };

    dom.auditFindingsList.innerHTML = AUDITORIA_ACHADOS.map(
      (a) => `
      <article class="item-card">
        <div class="item-top">
          <span class="tag-code ${mapaClasse[a.severidade] || ""}">${escapeHtml(a.severidade)} · ${escapeHtml(a.camada)}</span>
          <span class="tag-code badge-pass">${escapeHtml(a.status)}</span>
        </div>
        <h3>${escapeHtml(a.titulo)}</h3>
        <p>${escapeHtml(a.descricao)}</p>
      </article>
    `
    ).join("");
  }

  /* --------------------------------------------------------------------------
     6. INICIALIZAÇÃO GERAL
     -------------------------------------------------------------------------- */
  function iniciarApp() {
    iniciarTemaEAbas();
    iniciarChat();
    renderizarTelas();
    renderizarPrefixos();
    renderizarFiltrosQa();
    renderizarListaQa();
    renderizarAchadosAuditoria();

    dom.prefixSearch.addEventListener("input", (e) =>
      renderizarPrefixos(e.target.value)
    );
    dom.runQaSuiteBtn.addEventListener("click", executarBateriaQa);
  }

  iniciarApp();
})(typeof globalThis !== "undefined" ? globalThis : window);

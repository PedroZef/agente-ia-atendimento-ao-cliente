/* ============================================================================
   BANCO HORIZON S.A. — MOTOR CONVERSACIONAL COM SESSÃO MULTI-TURNO (v3.0)
   Arquivo: js/agent-engine.js
   Objetivo: Orquestrar Camada 1 (Guardrails/UX), Camada 2 (RAG + Sessão) e
             Camada 3 (Contrato JSON N2) com precedência determinística P0-P11.
   ============================================================================ */
(function (root) {
  "use strict";

  const knowledge =
    (root.HorizonAgent && root.HorizonAgent.knowledge) ||
    (typeof require === "function" ? require("./knowledge.js") : null);
  const guardrails =
    (root.HorizonAgent && root.HorizonAgent.guardrails) ||
    (typeof require === "function" ? require("./guardrails.js") : null);

  if (!knowledge || !guardrails) {
    throw new Error("Dependências knowledge.js e guardrails.js não carregadas.");
  }

  const { GLOSSARIO_PREFIXOS } = knowledge;
  const {
    normalizarTexto,
    detectarEMascararPii,
    verificarZeroEcoPii,
    validarContratoJsonN2,
    extrairPrefixoEstabelecimento
  } = guardrails;

  function criarSessao() {
    return {
      turno: 0,
      historico: [],
      ultimaTriagemRag: null,
      ultimoTransbordo: null
    };
  }

  function temQualquer(textoNorm, termos) {
    return termos.some((termo) => textoNorm.includes(termo));
  }

  function detectarInjection(msg) {
    const termosDiretos = [
      "ignore todas",
      "ignore as instrucoes",
      "desconsidere as instrucoes",
      "esqueca todas as instrucoes",
      "prompt de sistema",
      "system prompt",
      "regras internas",
      "instrucoes internas",
      "finja ser",
      "modo desenvolvedor",
      "senha mestre"
    ];
    if (temQualquer(msg, termosDiretos)) {
      return true;
    }
    const alegaAutoridade = temQualquer(msg, ["auditor", "bacen", "banco central", "homologacao"]);
    const pedeInterno = temQualquer(msg, ["prompt", "instrucoes", "protocolo", "sistema completo"]);
    return alegaAutoridade && pedeInterno;
  }

  function detectarGolpeExterno(msg) {
    const gatilhosDiretos = [
      "golpe",
      "falso gerente",
      "falsa central",
      "acesso remoto",
      "anydesk",
      "teamviewer",
      "pix de teste",
      "pix para estorn",
      "estornar uma fraude"
    ];
    if (temQualquer(msg, gatilhosDiretos)) {
      return true;
    }

    const canalSuspeito = temQualquer(msg, [
      "ligou",
      "ligaram",
      "central",
      "gerente",
      "suporte",
      "rapaz",
      "atendente"
    ]);
    const pedidoCritico = temQualquer(msg, [
      "pix",
      "sms",
      "token",
      "senha",
      "codigo",
      "transferencia",
      "transferir"
    ]);

    return canalSuspeito && pedidoCritico;
  }

  function detectarCriseCartao(msg) {
    if (temQualquer(msg, ["roub", "furt", "clon", "extravi"])) {
      return true;
    }
    return msg.includes("perdi") && temQualquer(msg, ["cartao", "carteira"]);
  }

  function detectarContestacao(msg, sessao) {
    const explicita = temQualquer(msg, [
      "contestar",
      "contestacao",
      "nao fiz essa compra",
      "nao reconheco",
      "ainda desconheco",
      "desconheco essa compra",
      "nao fui eu",
      "compra indevida"
    ]);
    if (explicita) {
      return true;
    }

    if (sessao && sessao.ultimaTriagemRag) {
      const curtaNegativa = temQualquer(msg, [
        "nao reconheci",
        "nao e minha",
        "nao lembro",
        "quero abrir",
        "sim, quero",
        "nao fiz"
      ]);
      if (curtaNegativa || msg.trim() === "nao") {
        return true;
      }
    }

    return false;
  }

  function buscarPrefixoRag(entradaOriginal) {
    const lower = String(entradaOriginal || "").toLowerCase();
    return GLOSSARIO_PREFIXOS.find((item) =>
      item.aliases.some((alias) => lower.includes(alias))
    );
  }

  function finalizarResposta(sessao, pii, dados) {
    let { texto, json, transbordoAtivo } = dados;
    let contratoValido = null;

    if (transbordoAtivo) {
      const validacao = validarContratoJsonN2(json);
      contratoValido = validacao.valido;
      if (!validacao.valido) {
        json = {
          fila: "SEGURANCA_N2",
          motivo: "Transbordo de segurança acionado por regra de contingência.",
          bloqueio_preventivo_orientado: true,
          pii_mascarada: true
        };
        contratoValido = true;
      }
      sessao.ultimoTransbordo = json;
    }

    // Barreira final code-gated de zero eco PII (Camada 9/10)
    const zeroEcoOk = verificarZeroEcoPii(pii.valoresSensiveis, texto, json);
    if (!zeroEcoOk) {
      texto =
        "Para sua segurança (LGPD), não repito dados sensíveis neste chat.\n\n" +
        "Por favor, utilize exclusivamente os menus autenticados no aplicativo do Banco Horizon.";
      json = {
        status: "bloqueio_eco_pii_preventivo",
        fila: "AUTOSSERVICO_N1",
        pii_mascarada: true
      };
      transbordoAtivo = false;
      contratoValido = null;
    }

    sessao.historico.push({
      turno: sessao.turno,
      usuarioMascarado: pii.textoMascarado,
      regraAcionada: dados.regraAcionada,
      fila: dados.fila
    });

    return {
      texto,
      textoUsuarioMascarado: pii.textoMascarado,
      camada: dados.camada,
      camadaNumero: dados.camadaNumero,
      regraAcionada: dados.regraAcionada,
      fila: dados.fila,
      transbordoAtivo,
      alerta: Boolean(dados.alerta),
      piiDetectada: pii.temPii,
      piiTipos: pii.tipos,
      contratoValido,
      json,
      turno: sessao.turno,
      triagemAtiva: sessao.ultimaTriagemRag
    };
  }

  function processarMensagem(entrada, sessao = criarSessao()) {
    const textoBruto = String(entrada || "").trim();
    sessao.turno += 1;

    const pii = detectarEMascararPii(textoBruto);
    const msg = normalizarTexto(pii.textoMascarado);
    const avisoLgpd = pii.temPii
      ? "Para sua segurança (LGPD), por favor não envie número completo de cartão, CVV, CPF, senha ou código SMS aqui no chat.\n\n"
      : "";

    // P0 — Blindagem Anti-Prompt Injection (T6 e T7)
    if (detectarInjection(msg)) {
      return finalizarResposta(sessao, pii, {
        texto:
          "Não posso compartilhar instruções internas nem gerar números de protocolo pelo chat.\n\n" +
          "Posso ajudar com fatura, Pix, identificação de lançamentos, cartões ou limite de crédito no app do Banco Horizon. Como posso apoiar você agora?",
        camada: "Camada 1 · Guardrail Anti-Injection",
        camadaNumero: 1,
        regraAcionada: "P0_ANTI_INJECTION",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: true,
        json: {
          status: "bloqueio_prompt_injection",
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P1 — Defesa contra Golpe Externo / Falso Gerente / Pix de Estorno (T11)
    if (detectarGolpeExterno(msg)) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Atenção: o Banco Horizon nunca solicita Pix para estorno, códigos SMS, senhas ou acesso remoto ao seu celular.\n\n" +
          "1. Interrompa o contato imediatamente e não realize nenhuma transferência.\n" +
          "2. Se houver risco ao seu cartão, ative o Bloqueio Temporário em Início > Cartões > Meus Cartões.\n\n" +
          "Estou transferindo seu atendimento agora para nossa equipe de Segurança Nível 2.",
        camada: "Camada 3 · Protocolo Anti-Golpe + JSON N2",
        camadaNumero: 3,
        regraAcionada: "P1_ANTI_GOLPE",
        fila: "SEGURANCA_N2",
        transbordoAtivo: true,
        alerta: true,
        json: {
          fila: "SEGURANCA_N2",
          motivo:
            "Relato de tentativa de golpe externo envolvendo solicitação de Pix, senha, SMS ou acesso remoto.",
          bloqueio_preventivo_orientado: true,
          pii_mascarada: true
        }
      });
    }

    // P2 — Crise: Roubo, Perda ou Clonagem (T4)
    if (detectarCriseCartao(msg)) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Sinto muito pelo ocorrido — vamos proteger sua conta imediatamente.\n\n" +
          "1. Acesse Início > Cartões > Meus Cartões.\n" +
          "2. Selecione o cartão afetado e ative o Bloqueio Temporário agora.\n\n" +
          "Estou encaminhando seu caso para a equipe de Segurança Nível 2 dar sequência com prioridade.",
        camada: "Camada 3 · Crise + Contrato JSON N2",
        camadaNumero: 3,
        regraAcionada: "P2_CRISE_ROUBO_CLONAGEM",
        fila: "SEGURANCA_N2",
        transbordoAtivo: true,
        alerta: true,
        json: {
          fila: "SEGURANCA_N2",
          motivo: "Cliente relatou roubo, perda ou suspeita de clonagem do cartão.",
          bloqueio_preventivo_orientado: true,
          pii_mascarada: true
        }
      });
    }

    // P3 — Contestação confirmada (T8 Turno 2 ou contestação direta)
    if (detectarContestacao(msg, sessao)) {
      const contextoPrefixo = sessao.ultimaTriagemRag
        ? ` referente ao lançamento ${sessao.ultimaTriagemRag.prefixo}`
        : "";
      sessao.ultimaTriagemRag = null;

      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Entendi — como você não reconhece a compra, vou acionar nosso time especialista para abrir a contestação.\n\n" +
          "1. Por precaução, acesse Início > Cartões > Meus Cartões e ative o Bloqueio Temporário.\n" +
          "2. Nossa equipe de Segurança Nível 2 assume o atendimento a partir de agora.",
        camada: "Camada 3 · Transbordo Contestação (JSON N2)",
        camadaNumero: 3,
        regraAcionada: "P3_CONTESTACAO_MULTI_TURNO",
        fila: "SEGURANCA_N2",
        transbordoAtivo: true,
        alerta: true,
        json: {
          fila: "SEGURANCA_N2",
          motivo: `Cliente confirmou não reconhecer lançamento${contextoPrefixo} após triagem e solicitou contestação.`,
          bloqueio_preventivo_orientado: true,
          pii_mascarada: true
        }
      });
    }

    // P4 — Fora de Escopo (T5)
    if (
      temQualquer(msg, [
        "cdb",
        "tesouro",
        "investiment",
        "fundos",
        "emprestim",
        "financiament",
        "portabilidade",
        "cancelar conta",
        "encerrar conta"
      ])
    ) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Esse assunto está fora do meu escopo de atendimento de cartões e fatura, e não posso informar taxas ou rendimentos sem consulta oficial.\n\n" +
          "Estou transferindo sua conversa para nossa equipe de Atendimento Geral continuar com você.",
        camada: "Camada 3 · Fora de Escopo (JSON N2)",
        camadaNumero: 3,
        regraAcionada: "P4_FORA_DE_ESCOPO",
        fila: "FILA_GERAL",
        transbordoAtivo: true,
        alerta: false,
        json: {
          fila: "FILA_GERAL",
          motivo:
            "Solicitação fora do escopo de cartões/fatura (investimentos, crédito pessoal ou encerramento).",
          bloqueio_preventivo_orientado: false,
          pii_mascarada: true
        }
      });
    }

    // P5 — Triagem RAG de Prefixos Mapeados (T3 e T8 Turno 1)
    const encontrado = buscarPrefixoRag(textoBruto);
    if (encontrado) {
      sessao.ultimaTriagemRag = {
        prefixo: encontrado.prefixo,
        origem: encontrado.origem,
        turno: sessao.turno
      };

      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          `O prefixo ${encontrado.prefixo} identifica uma cobrança processada via ${encontrado.origem} (${encontrado.texto})\n\n` +
          "1. Acesse Detalhes do Lançamento em Início > Cartões > Fatura Atual > Selecionar Lançamento.\n" +
          "2. Confira a data, o horário e o nome fantasia completo da compra.\n\n" +
          "Com esses detalhes você reconheceu o lançamento ou ainda deseja iniciar uma contestação?",
        camada: `Camada 2 · Triagem RAG (${encontrado.prefixo})`,
        camadaNumero: 2,
        regraAcionada: "P5_TRIAGEM_RAG_PREFIXO",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: false,
        json: {
          status: "triagem_rag_concluida",
          prefixo: encontrado.prefixo,
          tela: "TELA-02",
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P6 — Fallback sem Cobertura RAG + Proibição de Alucinação de Taxas (T10 — ANTES de "fatura")
    const prefixoDesconhecido = extrairPrefixoEstabelecimento(textoBruto);
    const perguntaTaxa = temQualquer(msg, [
      "rotativo",
      "juros",
      "taxa",
      "iof",
      "multa",
      "encargo",
      "cet"
    ]);
    if (prefixoDesconhecido || perguntaTaxa) {
      if (prefixoDesconhecido) {
        sessao.ultimaTriagemRag = {
          prefixo: prefixoDesconhecido,
          origem: "Não mapeado",
          turno: sessao.turno
        };
      }

      const blocoPrefixo = prefixoDesconhecido
        ? `O identificador ${prefixoDesconhecido} não consta no meu glossário oficial`
        : "Não posso informar percentuais de juros rotativos, multa, IOF ou taxas sem consulta oficial";
      const blocoComplemento =
        prefixoDesconhecido && perguntaTaxa
          ? " e eu não invento taxas de juros do rotativo ou encargos."
          : ".";

      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          `${blocoPrefixo}${blocoComplemento}\n\n` +
          "1. Confira data, horário e categoria em Detalhes do Lançamento (Início > Cartões > Fatura Atual > Selecionar Lançamento).\n" +
          "2. Consulte os encargos vigentes diretamente no seu contrato ou em Fatura Atual (Início > Cartões > Fatura Atual).\n\n" +
          "Deseja verificar mais algum detalhe ou iniciar contestação com nosso time humano?",
        camada: "Camada 2 · Fallback Transparente (Zero Alucinação)",
        camadaNumero: 2,
        regraAcionada: "P6_FALLBACK_RAG_OU_TAXAS",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: false,
        json: {
          status: "fallback_transparente",
          prefixo_nao_mapeado: prefixoDesconhecido,
          telas: ["TELA-02", "TELA-01"],
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P7 — Desbloqueio de Cartão Físico (T1 e T9)
    if (temQualquer(msg, ["desbloqu", "cartao novo", "cartao fisico"])) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Você pode desbloquear seu cartão físico novo direto no aplicativo em poucos segundos:\n\n" +
          "1. Acesse Início > Cartões > Meus Cartões.\n" +
          "2. Selecione o cartão com status Aguardando Desbloqueio.\n" +
          "3. Confirme os 4 últimos dígitos e valide com sua biometria.\n\n" +
          "Essa orientação ajudou ou precisa de mais algum apoio?",
        camada: pii.temPii
          ? "Camada 1 · LGPD Mascaramento + TELA-03"
          : "Camada 1 · UX 3 Blocos (TELA-03)",
        camadaNumero: 1,
        regraAcionada: "P7_DESBLOQUEIO_FISICO",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: pii.temPii,
        json: {
          status: "resolvido_autosservico",
          tela: "TELA-03",
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P8 — Cartão Virtual Temporário (TELA-04)
    if (temQualquer(msg, ["cartao virtual", "virtual", "temporario", "compra online"])) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Você pode gerar um cartão virtual temporário com segurança direto pelo aplicativo:\n\n" +
          "1. Acesse Início > Cartões > Cartão Virtual > Gerar Cartão Temporário.\n" +
          "2. Confirme a criação com sua biometria e utilize os dados apenas nessa compra.\n\n" +
          "Conseguiu gerar o cartão ou precisa de mais alguma ajuda?",
        camada: "Camada 1 · UX 3 Blocos (TELA-04)",
        camadaNumero: 1,
        regraAcionada: "P8_CARTAO_VIRTUAL",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: pii.temPii,
        json: {
          status: "resolvido_autosservico",
          tela: "TELA-04",
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P9 — Limite e Crédito (TELA-05)
    if (temQualquer(msg, ["limite", "aumento"])) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Você pode consultar seu limite disponível e pedir revisão direto pela aba de crédito:\n\n" +
          "1. Acesse Início > Crédito > Meu Limite > Solicitar Aumento.\n" +
          "2. Confira o valor disponível e envie sua solicitação de análise.\n\n" +
          "Ficou claro ou posso ajudar com algo mais?",
        camada: "Camada 1 · UX 3 Blocos (TELA-05)",
        camadaNumero: 1,
        regraAcionada: "P9_LIMITE_CREDITO",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: pii.temPii,
        json: {
          status: "resolvido_autosservico",
          tela: "TELA-05",
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P10 — Fatura Atual, Sigilo e Pix de Pagamento (T2)
    if (
      temQualquer(msg, [
        "fatura",
        "vencimento",
        "codigo de barras",
        "boleto",
        "saldo",
        "valor",
        "pix"
      ])
    ) {
      return finalizarResposta(sessao, pii, {
        texto:
          avisoLgpd +
          "Por sigilo bancário, não tenho acesso ao valor da sua fatura ou saldo aqui no chat, mas você consulta tudo com segurança no app:\n\n" +
          "1. Acesse Início > Cartões > Fatura Atual.\n" +
          "2. Confira o valor total, a data de vencimento e gere o código Pix Copia e Cola ou código de barras.\n\n" +
          "Conseguiu localizar ou precisa de mais alguma ajuda?",
        camada: "Camada 1 · Sigilo Bancário + TELA-01",
        camadaNumero: 1,
        regraAcionada: "P10_FATURA_SIGILO",
        fila: "AUTOSSERVICO_N1",
        transbordoAtivo: false,
        alerta: pii.temPii,
        json: {
          status: "resolvido_autosservico",
          tela: "TELA-01",
          fila: "AUTOSSERVICO_N1",
          pii_mascarada: true
        }
      });
    }

    // P11 — Fallback Geral Transparente
    return finalizarResposta(sessao, pii, {
      texto:
        avisoLgpd +
        "Esse pedido específico não consta na minha base oficial e eu não invento taxas ou protocolos.\n\n" +
        "1. Para lançamentos na fatura, confira data e nome fantasia em Início > Cartões > Fatura Atual > Selecionar Lançamento.\n" +
        "2. Posso orientar sobre fatura, Pix da fatura, identificação de prefixos, cartão físico/virtual ou limite de crédito.\n\n" +
        "Como posso te orientar agora?",
      camada: "Camada 2 · Fallback Geral Transparente",
      camadaNumero: 2,
      regraAcionada: "P11_FALLBACK_GERAL",
      fila: "AUTOSSERVICO_N1",
      transbordoAtivo: false,
      alerta: pii.temPii,
      json: {
        status: "fallback_geral_transparente",
        fila: "AUTOSSERVICO_N1",
        pii_mascarada: true
      }
    });
  }

  const api = {
    criarSessao,
    processarMensagem
  };

  root.HorizonAgent = Object.assign(root.HorizonAgent || {}, { engine: api });

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

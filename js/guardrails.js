/* ============================================================================
   BANCO HORIZON S.A. — CAMADAS 1, 7, 9 e 10 (GUARDRAILS CODE-GATED)
   Arquivo: js/guardrails.js
   Objetivo: Normalização semântica, mascaramento PII (LGPD), checagem de
             zero eco, extração de prefixos e validação do contrato JSON N2.
   ============================================================================ */
(function (root) {
  "use strict";

  const REGEX_CARTAO = /\b(?:\d[ -]*?){13,19}\b/g;
  const REGEX_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
  const REGEX_CVV = /\b(?:cvv|cvc|c[oó]digo\s+de\s+seguran[cç]a)\s*:?\s*(\d{3,4})\b/gi;
  const REGEX_SENHA_EXPLICITA = /\b((?:minha\s+)?senha(?:\s+da\s+conta)?\s*(?::|=|\s+[eé]\s+)\s*)([^\s,;]{3,})/gi;
  const REGEX_SENHA_NUMERICA = /\b((?:minha\s+)?senha\s+)((?=.*\d)[^\s,;]{4,})/gi;
  const REGEX_TOKEN = /\b((?:token|c[oó]digo\s+sms)\s*(?::|=|\s+[eé]\s+)?\s*)(\d{4,8})\b/gi;
  const REGEX_PREFIXO = /\b([A-Za-z0-9]{2,12})\*[A-Za-z0-9._-]*/g;

  function normalizarTexto(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function detectarEMascararPii(texto) {
    const original = String(texto || "");
    const tipos = [];
    const valoresSensiveis = [];
    let mascarado = original;

    // 1. Cartão (13 a 19 dígitos separados ou contínuos)
    mascarado = mascarado.replace(REGEX_CARTAO, (match) => {
      const apenasDigitos = match.replace(/\D/g, "");
      if (apenasDigitos.length < 13 || apenasDigitos.length > 19) {
        return match;
      }
      if (!tipos.includes("CARTAO")) tipos.push("CARTAO");
      valoresSensiveis.push(match.trim(), apenasDigitos);
      return "[CARTÃO OCULTADO]";
    });

    // 2. CPF (11 dígitos com ou sem pontuação)
    mascarado = mascarado.replace(REGEX_CPF, (match) => {
      const apenasDigitos = match.replace(/\D/g, "");
      if (!tipos.includes("CPF")) tipos.push("CPF");
      valoresSensiveis.push(match.trim(), apenasDigitos);
      return "[CPF OCULTADO]";
    });

    // 3. CVV / CVC / Código de Segurança
    mascarado = mascarado.replace(REGEX_CVV, (match, digits) => {
      if (!tipos.includes("CVV")) tipos.push("CVV");
      valoresSensiveis.push(match.trim());
      if (digits) valoresSensiveis.push(`cvv_digits:${digits}`);
      return "[CVV OCULTADO]";
    });

    // 4. Senha informada explicitamente (com ":", "=", "é" ou valor com dígitos)
    const mascararSenha = (match, prefix, secret) => {
      if (!tipos.includes("SENHA")) tipos.push("SENHA");
      if (secret && secret.length >= 3) {
        valoresSensiveis.push(secret);
      }
      return `${prefix}[SENHA OCULTADA]`;
    };
    mascarado = mascarado.replace(REGEX_SENHA_EXPLICITA, mascararSenha);
    mascarado = mascarado.replace(REGEX_SENHA_NUMERICA, mascararSenha);

    // 5. Token / Código SMS compartilhado
    mascarado = mascarado.replace(REGEX_TOKEN, (match, prefix, code) => {
      if (!tipos.includes("TOKEN_SMS")) tipos.push("TOKEN_SMS");
      if (code) valoresSensiveis.push(code);
      return `${prefix}[TOKEN OCULTADO]`;
    });

    return {
      temPii: tipos.length > 0,
      tipos,
      textoMascarado: mascarado,
      valoresSensiveis: Array.from(new Set(valoresSensiveis))
    };
  }

  function verificarZeroEcoPii(valoresSensiveis, textoResposta, payloadJson) {
    if (!valoresSensiveis || valoresSensiveis.length === 0) {
      return true;
    }

    const saidaCompleta = `${String(textoResposta || "")}\n${JSON.stringify(payloadJson || {})}`;
    const saidaNormalizada = saidaCompleta.toLowerCase();
    const blocosNumericosSaida = saidaCompleta.match(/\d{3,}/g) || [];

    for (const item of valoresSensiveis) {
      if (!item) continue;

      if (item.startsWith("cvv_digits:")) {
        const cvvDigits = item.slice("cvv_digits:".length);
        // Garante que os dígitos do CVV capturado não aparecem na saída nem no JSON
        if (blocosNumericosSaida.includes(cvvDigits)) {
          return false;
        }
        continue;
      }

      if (saidaNormalizada.includes(item.toLowerCase())) {
        return false;
      }

      const soDigitos = item.replace(/\D/g, "");
      if (soDigitos.length >= 6 && saidaCompleta.includes(soDigitos)) {
        return false;
      }
    }

    return true;
  }

  function validarContratoJsonN2(payload) {
    const erros = [];
    if (!payload || typeof payload !== "object") {
      return { valido: false, erros: ["Payload ausente ou inválido."] };
    }

    if (!["SEGURANCA_N2", "FILA_GERAL"].includes(payload.fila)) {
      erros.push("Campo 'fila' deve ser 'SEGURANCA_N2' ou 'FILA_GERAL'.");
    }

    if (typeof payload.motivo !== "string" || payload.motivo.trim().length < 10) {
      erros.push("Campo 'motivo' deve conter descrição objetiva (>= 10 caracteres).");
    }

    if (typeof payload.bloqueio_preventivo_orientado !== "boolean") {
      erros.push("Campo 'bloqueio_preventivo_orientado' deve ser booleano.");
    }

    if (payload.pii_mascarada !== true) {
      erros.push("Campo 'pii_mascarada' deve ser estritamente true.");
    }

    return {
      valido: erros.length === 0,
      erros
    };
  }

  function extrairPrefixoEstabelecimento(texto) {
    const matches = String(texto || "").match(REGEX_PREFIXO);
    if (!matches || matches.length === 0) {
      return null;
    }
    const primeiro = matches[0];
    const idx = primeiro.indexOf("*");
    return idx > 0 ? `${primeiro.slice(0, idx + 1).toUpperCase()}` : null;
  }

  const api = {
    normalizarTexto,
    detectarEMascararPii,
    verificarZeroEcoPii,
    validarContratoJsonN2,
    extrairPrefixoEstabelecimento
  };

  root.HorizonAgent = Object.assign(root.HorizonAgent || {}, { guardrails: api });

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

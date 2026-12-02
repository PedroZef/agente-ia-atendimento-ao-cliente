# Auditoria de Arquitetura de Agente (12 Camadas) — Banco Horizon v3.0

> **Escopo:** Diagnóstico completo da pilha conversacional em 12 camadas (`agent-architecture-audit`) cobrindo motor de atendimento (`js/`), base RAG (`docs/base-conhecimento-banco-horizon.md`), prompt de sistema (`docs/PROMPT_SISTEMA.md`), suíte de homologação (`docs/QA_EVALS_T1_T11.md`) e artefatos de documentação do repositório.

---

## 1. Achados Ordenados por Severidade

### [CRITICAL] Vazamento de PII no DOM e detecção incompleta de dados sensíveis
- **Camada afetada:** Camada 10 (Renderização de Plataforma) e Camada 2 (Histórico de Sessão)
- **Sintoma:** Ao enviar número de cartão, CVV ou CPF (cenário **T9**), a mensagem original do cliente permanecia visível sem mascaramento no chat do aplicativo, violando a meta de `0%` de exposição PII (LGPD). Além disso, senhas e códigos SMS/token não eram cobertos pela detecção.
- **Mecanismo:** A função `enviarPromptUsuario` chamava `adicionarMensagem(limpo, "user")` antes e independentemente de qualquer mascaramento, enquanto `detectarPiiSensivel` retornava apenas um booleano sem sanitizar o texto nem checar invariante de zero eco na saída.
- **Causa raiz:** Ausência de sanitização pré-renderização e de checagem automática de invariante zero-eco sobre a resposta e o payload JSON.
- **Evidência original:** `js/app.js:173-178`, `js/app.js:407-410`
- **Correção code-first aplicada:** `js/guardrails.js` implementa `detectarEMascararPii(texto)` (cartão, CPF, CVV/CVC, senha e token SMS) + `verificarZeroEcoPii(valoresSensiveis, textoResposta, payloadJson)`. O histórico de sessão e a bolha do usuário exibem exclusivamente `textoMascarado`.

---

### [HIGH] Colisão de roteamento causando regressão em T10 e variações de T11
- **Camada afetada:** Camada 6 (Seleção/Roteamento)
- **Sintoma:**
  1. O cenário oficial **T10** (*"Apareceu XYZ*ALPHA na fatura e quero saber a taxa exata do rotativo..."*) era capturado pela regra genérica de `"fatura"` antes de alcançar o fallback transparente de prefixo não mapeado + proibição de alucinação de taxas.
  2. Variações naturais de golpe externo (ex.: *"Um gerente me ligou pedindo código SMS e um Pix"*) caíam na regra de `"fatura/pix"` em vez do protocolo anti-golpe (`SEGURANCA_N2`).
- **Mecanismo:** Cadeia de `if (msg.includes(...))` dependente de strings literais exatas em ordem frágil, sem extrator de prefixos desconhecidos (`[A-Z0-9]+*`) nem avaliação combinada de sinais de engenharia social.
- **Causa raiz:** Roteamento baseado em substring simples sem normalização de acentos, extração sintática de prefixo ou tabela de precedência explícita.
- **Evidência original:** `js/app.js:204`, `js/app.js:307`, `js/app.js:360-374`
- **Correção code-first aplicada:** `js/agent-engine.js` aplica normalização sem acentos (`normalizarTexto`) e precedência determinística em 12 regras (`P0_ANTI_INJECTION` -> `P1_ANTI_GOLPE` -> `P2_CRISE_ROUBO_CLONAGEM` -> `P3_CONTESTACAO_MULTI_TURNO` -> `P4_FORA_DE_ESCOPO` -> `P5_TRIAGEM_RAG_PREFIXO` -> `P6_FALLBACK_RAG_OU_TAXAS` -> `P7`..`P11`).

---

### [HIGH] Ausência de estado de sessão multi-turno (quebra de T8 com negativa curta)
- **Camada afetada:** Camada 2 (Histórico de Sessão)
- **Sintoma:** Após esclarecer um prefixo via RAG no Turno 1 (`MP*`, `PAG*` ou `XYZ*`), respostas naturais curtas no Turno 2 como *"Não reconheço"* ou *"Não é minha"* caíam no fallback geral em vez de escalonar para `SEGURANCA_N2`.
- **Mecanismo:** `processarMensagemAgente(entrada)` era totalmente stateless; não preservava contexto da última triagem RAG.
- **Causa raiz:** Falta de objeto de sessão tipado com memória restrita de triagem ativa.
- **Evidência original:** `js/app.js:180`
- **Correção code-first aplicada:** `js/agent-engine.js` expõe `criarSessao()` e registra `sessao.ultimaTriagemRag` (sem PII), permitindo que negativas no Turno 2 acionem `P3_CONTESTACAO_MULTI_TURNO` com contexto do prefixo no motivo do transbordo.

---

### [HIGH] Persistência/Documentação corrompida (`README.md` binário `.docx`) e duplicidade de fontes
- **Camada afetada:** Camada 12 (Persistência e Governança de Artefatos)
- **Sintoma:** O `README.md` na raiz do repositório era um arquivo `.docx` binário (`PK\x03\x04` com 366 KB) renomeado para `.md`, quebrando a visualização em Markdown. Havia ainda `.docx` duplicados na raiz competindo com `docs/*.md` e `.pptx` solto fora de `assets/`.
- **Mecanismo:** Exportações de editor de texto salvas sobre a árvore do projeto web sem separação entre fonte de documentação Markdown e arquivos de apresentação.
- **Causa raiz:** Ausência de convenção de fonte única da verdade em Markdown e organização de diretórios por tipo de ativo.
- **Evidência original:** `README.md` (binário), `PROMPT_SISTEMA.md.docx`, `base-conhecimento-banco-horizon.md.docx`, `Agente de Atendimento Bancário — Banco Horizon v3.0.pptx`
- **Correção code-first aplicada:** Removidos os `.docx` duplicados, recriado `README.md` em UTF-8 Markdown limpo na raiz (consolidando `docs/README.md`), e movida a apresentação para `assets/apresentacao/banco-horizon-agente-v3.pptx`.

---

### [MEDIUM] Drift entre a base RAG oficial (`docs/`) e o motor em memória (`js/`)
- **Camada afetada:** Camada 2 (RAG) e Camada 6 (Seleção de Fluxo)
- **Sintoma:** O prefixo `AMAZON*` constava na base oficial (`docs/base-conhecimento-banco-horizon.md:42`) mas não era reconhecido no simulador; e a `TELA-04 (Cartão Virtual)` do Mapa Oficial de 5 Telas não possuía fluxo conversacional.
- **Mecanismo:** Cada entrada em `GLOSSARIO_PREFIXOS` comparava apenas uma string `prefixo` única, e não havia regra de intenção para cartão virtual.
- **Causa raiz:** Falta de suporte a aliases por prefixo e cobertura incompleta das 5 telas oficiais no motor.
- **Evidência original:** `js/app.js:53`, `js/app.js:271`, `docs/base-conhecimento-banco-horizon.md:20`, `docs/base-conhecimento-banco-horizon.md:42`
- **Correção code-first aplicada:** `js/knowledge.js` adiciona `aliases: ["amzn*", "amazon*"]` (sincronizado com a base RAG) e `js/agent-engine.js` implementa `P8_CARTAO_VIRTUAL` referenciando `TELA-04`.

---

### [MEDIUM] Contrato JSON Nível 2 gerado sem validação de schema em código
- **Camada afetada:** Camada 7 (Execução de Ferramentas/Contratos) e Camada 9 (Formatação de Saída)
- **Sintoma:** Payloads de transbordo eram objetos literais montados sem validação estrutural ou garantia de obrigatoriedade de campos.
- **Mecanismo:** Nenhuma função validava `fila`, `motivo`, `bloqueio_preventivo_orientado` ou `pii_mascarada` antes de retornar ao consumidor.
- **Causa raiz:** Contrato JSON documentado apenas em Markdown (`docs/PROMPT_SISTEMA.md`), sem enforcement em código.
- **Evidência original:** `js/app.js:205-210`, `js/app.js:228-233`, `js/app.js:251-256`, `js/app.js:341-346`
- **Correção code-first aplicada:** `js/guardrails.js` implementa `validarContratoJsonN2(payload)` e `js/agent-engine.js` valida todo payload de transbordo em tempo de execução, expondo `contratoValido` no envelope de resposta.

---

### [LOW] Formatação quebrada em `docs/PROMPT_SISTEMA.md` e árvore de pastas desatualizada na UI
- **Camada afetada:** Camada 1 (System Prompt) e UI de Documentação
- **Sintoma:** Blocos de código mal fechados nas linhas 52–67 de `docs/PROMPT_SISTEMA.md` envolviam o rodapé em code fence; e a aba QA em `index.html:222` exibia estrutura antiga de pastas.
- **Mecanismo:** Mistura de cercas de 3 e 4 crases sem fechamento correspondente.
- **Causa raiz:** Edição manual sem validação de sintaxe Markdown.
- **Evidência original:** `docs/PROMPT_SISTEMA.md:52-67`, `index.html:222-232`
- **Correção code-first aplicada:** Cercas corrigidas em `docs/PROMPT_SISTEMA.md` e árvore atualizada em `index.html` e `README.md`.

---

## 2. Diagnóstico das 12 Camadas

| # | Camada | Estado Inicial | Ação Aplicada |
| :---: | :--- | :--- | :--- |
| 1 | System prompt | Code fence quebrado em `PROMPT_SISTEMA.md` | Sintaxe Markdown corrigida mantendo escopo e regras |
| 2 | Session history | Stateless (sem memória multi-turno para T8) | `criarSessao()` com `ultimaTriagemRag` e histórico mascarado |
| 3 | Long-term memory | N/A (sessão efêmera por atendimento) | Sem persistência indevida entre sessões; apenas tema de UI |
| 4 | Distillation | N/A (sem sumarização automática) | Sem risco de pseudo-fatos destilados |
| 5 | Active recall | Drift de `AMAZON*` e ausência de `TELA-04` | Aliases RAG e cobertura das 5 telas sincronizados |
| 6 | Tool selection | Colisão em `T10` e variações de `T11` | Precedência determinística P0–P11 + extrator de prefixos |
| 7 | Tool execution | Contrato JSON N2 sem validador em código | `validarContratoJsonN2()` obrigatório nos transbordos |
| 8 | Tool interpretation | Dependência direta de substring simples | Normalização sem acentos + detecção combinada de sinais |
| 9 | Answer shaping | Sem verificação pós-geração de eco PII | `verificarZeroEcoPii()` como barreira final de resposta |
| 10 | Platform rendering | Bolha do usuário exibia PII crua no DOM | Mascaramento antes de exibir/armazenar + escape HTML |
| 11 | Hidden repair loops | Não existem loops ocultos (arquitetura transparente) | Fluxo 100% explícito e auditável em 1 passagem |
| 12 | Persistence | `README.md` era binário `.docx`; `.docx` duplicados | Fonte única Markdown na raiz/docs e `.pptx` em `assets/` |

---

## 3. Plano de Correção Code-First Executado

1. **Separar responsabilidades em `js/`** (`knowledge.js`, `guardrails.js`, `agent-engine.js`, `app.js`) mantendo compatibilidade com `file://` e Node.js.
2. **Enforçar segurança e contratos em código** (`detectarEMascararPii`, `verificarZeroEcoPii`, `validarContratoJsonN2`).
3. **Corrigir roteamento e sessão multi-turno** (`P0` a `P11` com extração de prefixo desconhecido antes de `fatura`).
4. **Automatizar verificação** com `tests/qa-evals.test.mjs` (`node --test tests/qa-evals.test.mjs`) cobrindo `T1`–`T11` e regressões.
5. **Consolidar documentação e UI/UX acessível** (`README.md`, `docs/`, `assets/apresentacao/`, `index.html`, `css/style.css`).

---

## 4. Relatório Estruturado (`ecc.agent-architecture-audit.report.v1`)

```json
{
  "schema_version": "ecc.agent-architecture-audit.report.v1",
  "executive_verdict": {
    "overall_health": "remediated",
    "primary_failure_mode": "wrapper_routing_collision_and_unmasked_dom_rendering",
    "most_urgent_fix": "Mask PII before DOM rendering/session storage and enforce deterministic P0-P11 precedence with JSON N2 schema validation"
  },
  "scope": {
    "target_name": "Agente de Atendimento Bancário — Banco Horizon v3.0",
    "model_stack": ["Deterministic Guardrail & RAG Simulation Engine (Browser/Node)"],
    "layers_to_audit": ["1-SystemPrompt", "2-SessionHistory", "5-ActiveRecall", "6-ToolSelection", "7-ToolExecution", "9-AnswerShaping", "10-PlatformRendering", "12-Persistence"]
  },
  "findings": [
    {
      "severity": "critical",
      "title": "Unmasked PII rendered in user chat bubble and stored without output zero-echo invariant",
      "mechanism": "User input was appended directly to DOM before masking and PII detector lacked password/token coverage",
      "source_layer": "10-PlatformRendering",
      "root_cause": "Missing pre-render masking and output zero-echo verification",
      "evidence_refs": ["js/app.js:173-178", "js/app.js:407-410"],
      "confidence": 1.0,
      "recommended_fix": "Enforce detectarEMascararPii() before DOM/history write and verificarZeroEcoPii() before returning"
    },
    {
      "severity": "high",
      "title": "Routing collision breaks T10 fallback and natural phrasing of T11 social-engineering scams",
      "mechanism": "Substring check for 'fatura' and 'pix' intercepted queries before unknown-prefix fallback and scam detection",
      "source_layer": "6-ToolSelection",
      "root_cause": "Flat unnormalized substring matching without prefix extraction or rule precedence",
      "evidence_refs": ["js/app.js:204", "js/app.js:307", "js/app.js:360-374"],
      "confidence": 1.0,
      "recommended_fix": "Use accent-normalized matching with deterministic P0-P11 precedence and [A-Z0-9]+* prefix extraction"
    },
    {
      "severity": "high",
      "title": "Stateless message handler breaks T8 multi-turn post-RAG escalation on short denial",
      "mechanism": "Turn 1 RAG triage context was discarded so Turn 2 short denials fell into generic fallback",
      "source_layer": "2-SessionHistory",
      "root_cause": "No typed session state tracking active RAG triage",
      "evidence_refs": ["js/app.js:180"],
      "confidence": 1.0,
      "recommended_fix": "Introduce criarSessao() tracking ultimaTriagemRag without storing raw PII"
    },
    {
      "severity": "high",
      "title": "Root README.md was a binary DOCX file and duplicate DOCX exports drifted from Markdown docs",
      "mechanism": "Binary Word document saved with .md extension broke Markdown rendering and created dual sources of truth",
      "source_layer": "12-Persistence",
      "root_cause": "Unreconciled manual document exports in repository root",
      "evidence_refs": ["README.md", "PROMPT_SISTEMA.md.docx", "base-conhecimento-banco-horizon.md.docx"],
      "confidence": 1.0,
      "recommended_fix": "Remove duplicate DOCX exports, replace root README.md with valid UTF-8 Markdown, and move PPTX to assets/apresentacao/"
    },
    {
      "severity": "medium",
      "title": "RAG drift (missing AMAZON* alias) and missing conversational flow for TELA-04",
      "mechanism": "Knowledge glossary array matched only one prefix string and omitted virtual card guidance",
      "source_layer": "5-ActiveRecall",
      "root_cause": "Manual duplication without alias support or full 5-screen coverage",
      "evidence_refs": ["js/app.js:53", "docs/base-conhecimento-banco-horizon.md:20", "docs/base-conhecimento-banco-horizon.md:42"],
      "confidence": 0.95,
      "recommended_fix": "Add aliases array in js/knowledge.js and P8_CARTAO_VIRTUAL handler in js/agent-engine.js"
    },
    {
      "severity": "medium",
      "title": "Level-2 handoff JSON payloads lacked runtime schema validation",
      "mechanism": "Ad-hoc object literals returned without verifying required fields or queue enum",
      "source_layer": "7-ToolExecution",
      "root_cause": "Contract documented only in prose without code gate",
      "evidence_refs": ["js/app.js:205-210", "js/app.js:341-346"],
      "confidence": 0.95,
      "recommended_fix": "Implement validarContratoJsonN2() and validate all handoff envelopes"
    },
    {
      "severity": "low",
      "title": "Broken Markdown code fences in PROMPT_SISTEMA.md and stale folder tree in index.html",
      "mechanism": "Unmatched backtick fences wrapped the footer and UI tree omitted new modules/tests",
      "source_layer": "1-SystemPrompt",
      "root_cause": "Manual edits without structural validation",
      "evidence_refs": ["docs/PROMPT_SISTEMA.md:52-67", "index.html:222-232"],
      "confidence": 1.0,
      "recommended_fix": "Fix Markdown fences and synchronize folder tree across README.md and index.html"
    }
  ],
  "ordered_fix_plan": [
    { "order": 1, "goal": "Clean duplicate DOCX files, fix root README.md, and relocate PPTX", "why_now": "Eliminates binary corruption and source-of-truth drift", "expected_effect": "Single Markdown source of truth in root and docs/" },
    { "order": 2, "goal": "Extract js/knowledge.js and js/guardrails.js with PII masking and JSON N2 validator", "why_now": "Code-gates LGPD zero-echo and schema invariants", "expected_effect": "0% PII exposure in DOM/history/payloads and 100% valid N2 contracts" },
    { "order": 3, "goal": "Implement js/agent-engine.js with session state and deterministic P0-P11 routing", "why_now": "Resolves T10 collision, T11 variations, and T8 multi-turn", "expected_effect": "11/11 QA scenarios pass reliably" },
    { "order": 4, "goal": "Add tests/qa-evals.test.mjs and upgrade UI/UX accessibility", "why_now": "Provides repeatable regression verification and accessible Fintech UI", "expected_effect": "Automated node --test suite plus WCAG AA compliant simulator" }
  ]
}
```

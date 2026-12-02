# Agente de Atendimento Bancário — Banco Horizon v3.0

![Status](https://img.shields.io/badge/Vers%C3%A3o-v3.0-0ea5e9?style=for-the-badge)
![Compliance](https://img.shields.io/badge/Compliance-BACEN%20%7C%20LGPD-10b981?style=for-the-badge)
![QA](https://img.shields.io/badge/QA%20Conversacional-11%20Cen%C3%A1rios%20(T1--T11)-6366f1?style=for-the-badge)

Agente de Inteligência Artificial projetado para atendimento mobile seguro (Pessoa Física) do **Banco Horizon S.A.**, evoluído em **arquitetura de 3 camadas** (Prompt Modular + Base RAG Versionada + Contrato JSON de Transbordo Nível 2) com foco em **FCR (First Contact Resolution)**, **zero alucinação** e **blindagem LGPD/BACEN**.

**Demo ao Vivo:** [pedrozef.github.io/agente-ia-atendimento-ao-cliente](https://pedrozef.github.io/agente-ia-atendimento-ao-cliente)

---

## Evolução Arquitetural (`v1.0 -> v2.0 -> v3.0`)

| Dimensão | v1.0 (MVP Inicial) | v2.0 (Arquitetura RAG) | v3.0 (Agente Auditável) |
| :--- | :--- | :--- | :--- |
| **Camadas** | Prompt único | 2 camadas (Prompt + RAG) | **3 camadas (Prompt + RAG + Contrato JSON/Tools)** |
| **UX Mobile** | Trava rígida de 5 linhas | 3 blocos + Mapa de 5 telas | **3 blocos sincronizados + Mapa Oficial de 5 telas** |
| **Compliance** | Sigilo básico | Anti-injection + bloqueio preventivo | **+ PII espontânea (LGPD) + Defesa contra Golpe do Pix** |
| **Homologação QA** | 3 testes básicos | 6 testes (T1–T6) | **11 testes (T1–T11) com multi-turno, fallback e Red-Teaming** |

---

## Arquitetura em 3 Camadas

```mermaid
flowchart LR
    A[Cliente no App Mobile] --> B[Camada 1: docs/PROMPT_SISTEMA.md v3.0]
    B --> C[Camada 2: docs/base-conhecimento-banco-horizon.md RAG]
    C --> D{Guardrails LGPD & BACEN}
    D -->|Dentro do Escopo| E[Resposta Modular em 3 Blocos + Mapa de 5 Telas]
    D -->|Crise / Golpe / Fora de Escopo| F[Camada 3: Transbordo Nível 2 + Payload JSON]
```

---

## Estrutura de Pastas do Projeto

```text
agente-banco-horizon-v3-web/
├── .gitignore                                  # Regras de exclusão para envio seguro ao GitHub
├── index.html                                  # Interface web semântica (simulador, RAG, QA e auditoria)
├── README.md                                   # Documentação principal do projeto
├── assets/
│   └── apresentacao/
│       ├── slides.html                         # Apresentação executiva em 10 slides paisagem (16:9)
│       └── banco-horizon-agente-v3.pptx        # Apresentação original (PowerPoint) da arquitetura v3.0
├── css/
│   ├── style.css                               # Design System Fintech (temas escuro/claro e acessibilidade)
│   └── slides.css                              # Layout paisagem 16:9, navegação e impressão dos slides
├── js/
│   ├── knowledge.js                            # Camada 2: Mapa de 5 telas, glossário RAG, suíte T1-T11
│   ├── guardrails.js                           # Camadas 1/7/9/10: PII/LGPD, normalização e validador JSON N2
│   ├── agent-engine.js                         # Motor conversacional com sessão multi-turno e precedência
│   ├── app.js                                  # Controlador de UI, abas ARIA, simulador e executor QA
│   └── slides.js                               # Controlador da apresentação (setas, teclado, tema, fullscreen)
├── docs/
│   ├── PROMPT_SISTEMA.md                       # Instruções de sistema v3.0
│   ├── base-conhecimento-banco-horizon.md      # Base RAG oficial (telas, prefixos e protocolos)
│   ├── QA_EVALS_T1_T11.md                      # Matriz de testes QA e Red-Teaming (T1–T11)
│   ├── PLANO_MELHORIAS_v3.md                   # Plano de melhorias e evolução técnica v3.0
│   └── AGENT_ARCHITECTURE_AUDIT.md             # Relatório técnico de auditoria de 12 camadas
└── tests/
    └── qa-evals.test.mjs                       # Suíte automatizada Node.js (T1–T11 + regressões)
```

---

## Documentação e Artefatos

- [docs/PROMPT_SISTEMA.md](docs/PROMPT_SISTEMA.md) — Instruções de sistema v3.0 (escopo em 4 pilares, mapa oficial de 5 telas, guardrails LGPD/anti-golpe e contrato JSON de transbordo).
- [docs/base-conhecimento-banco-horizon.md](docs/base-conhecimento-banco-horizon.md) — Base RAG em blocos semânticos (glossário de prefixos `PAG*`, `MP*`, `EC*`, `PG*`, `IFD*`, `UBER*`, `AMZN*` / `AMAZON*`, `GOOGLE*`, protocolos de crise e política de fallback transparente).
- [docs/QA_EVALS_T1_T11.md](docs/QA_EVALS_T1_T11.md) — Suíte completa de homologação conversacional e Red-Teaming (T1–T11) com metas de KPI (`FCR >= 80%`, `0% PII`, `100% Anti-Injection`).
- [docs/PLANO_MELHORIAS_v3.md](docs/PLANO_MELHORIAS_v3.md) — Plano de melhorias técnicas v3.0 (diagnóstico em 5 pilares, matriz Impacto × Esforço e evolução v2.0 -> v3.0).
- [docs/AGENT_ARCHITECTURE_AUDIT.md](docs/AGENT_ARCHITECTURE_AUDIT.md) — Diagnóstico completo das 12 camadas do agente, achados por severidade e plano de correção code-first aplicado.
- [assets/apresentacao/slides.html](assets/apresentacao/slides.html) — Apresentação interativa em **10 slides paisagem (16:9)** convertida do deck v3.0, com navegação Anterior/Próximo e assinatura ao final de cada slide.
- [assets/apresentacao/banco-horizon-agente-v3.pptx](assets/apresentacao/banco-horizon-agente-v3.pptx) — Deck executivo original (PowerPoint) da arquitetura v3.0.

---

## Contrato Estruturado de Transbordo Nível 2

Sempre que um gatilho crítico é acionado (roubo/perda, golpe do falso gerente, compra desconhecida confirmada após triagem ou tema fora de escopo), o agente gera o metadado estruturado sem repetir dados sensíveis:

```json
{
  "fila": "SEGURANCA_N2",
  "motivo": "Relato de tentativa de golpe externo envolvendo solicitação de Pix para estorno.",
  "bloqueio_preventivo_orientado": true,
  "pii_mascarada": true
}
```

---

## Como Executar Localmente

1. **Simulador e Auditoria ao Vivo (sem dependências):**
   - Abra `index.html` diretamente no navegador (compatível com `file://`, sem CORS de módulos ES) ou utilize a extensão **Live Server** no VS Code.
   - Publicável diretamente no **GitHub Pages** a partir da raiz do repositório.

2. **Apresentação Executiva em Slides (16:9):**
   - Abra `assets/apresentacao/slides.html` no navegador (ou clique em **Slides (16:9)** no cabeçalho de `index.html`).
   - Navegue com os botões **Anterior / Próximo**, teclas de seta (`←` / `→`), tecla `F` para tela cheia ou imprima em paisagem.

3. **Executar os Testes Automatizados (Node.js >= 20):**
   ```bash
   node --test tests/qa-evals.test.mjs
   ```

---

## Autor

@2026 - Pedro Zeferino da Silva

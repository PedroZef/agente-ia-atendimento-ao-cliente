# Base de Conhecimento Oficial (RAG) — Banco Horizon S.A.

```yaml
projeto: Banco Horizon Agente IA
versao: "3.0"
data_atualizacao: "2026-11-28"
escopo: "Atendimento Mobile Pessoa Física (Cartões, Fatura, Pix, Lançamentos e Limite)"
compliance: ["BACEN", "LGPD (Lei 13.709/2018)"]
```

---

## BLOCO 1 — Mapa Oficial de 5 Telas do Aplicativo

| ID | Nome Oficial da Tela | Caminho Exato no App | Funcionalidades Disponíveis |
| :--- | :--- | :--- | :--- |
| **TELA-01** | **Fatura Atual** | `Início > Cartões > Fatura Atual` | Consultar valor total, data de vencimento, gerar código Pix Copia e Cola e código de barras para pagamento. |
| **TELA-02** | **Detalhes do Lançamento** | `Início > Cartões > Fatura Atual > Selecionar Lançamento` | Conferir data, horário, valor, cidade, categoria e nome fantasia completo da compra. |
| **TELA-03** | **Meus Cartões** | `Início > Cartões > Meus Cartões` | Desbloquear cartão físico novo (informando os 4 últimos dígitos no fluxo autenticado do app) e ativar **Bloqueio Temporário** imediato. |
| **TELA-04** | **Cartão Virtual** | `Início > Cartões > Cartão Virtual > Gerar Cartão Temporário` | Criar cartão virtual com validade temporária para compras online e assinaturas digitais. |
| **TELA-05** | **Limite e Crédito** | `Início > Crédito > Meu Limite > Solicitar Aumento` | Visualizar limite total/disponível e enviar pedido formal de análise de aumento de limite. |

### Fluxo Rápido de Desbloqueio de Cartão Físico
1. Acesse **Início > Cartões > Meus Cartões**.
2. Selecione o cartão com status **Aguardando Desbloqueio**.
3. Confirme os 4 últimos dígitos e valide com sua biometria no app.

---

## BLOCO 2 — Glossário Oficial de Prefixos de Lançamentos (Triagem RAG)

Use este glossário na **triagem de 1 turno** antes de abrir contestação. Esclareça o intermediador, peça para o cliente conferir data e valor na **TELA-02 (Detalhes do Lançamento)** e pergunte se ele ainda desconhece a compra.

| Prefixo | Intermediador / Origem | Explicação Clara para o Cliente |
| :--- | :--- | :--- |
| `PAG*` | PagBank / PagSeguro | Pagamento processado em maquininha ou link do PagBank; o nome após o asterisco costuma ser o titular ou nome fantasia da loja. |
| `MP*` | Mercado Pago | Compra feita no Mercado Livre ou em maquininha/link do Mercado Pago. |
| `EC*` | Estabelecimento Comercial (Cielo / Rede) | Compra presencial em comércio local registrada sob a razão social do lojista. |
| `PG*` | Pagar.me / Stone | Pagamento online ou em maquininha processado via plataforma Pagar.me/Stone. |
| `IFD*` | iFood | Pedido de alimentação ou mercado realizado no aplicativo iFood. |
| `UBER*` | Uber | Corrida ou entrega realizada na plataforma Uber (pode aparecer como pré-autorização temporária). |
| `AMZN*` / `AMAZON*` | Amazon Brasil | Compra no marketplace ou assinatura Amazon Prime. |
| `GOOGLE*` | Google Play / Serviços Google | Assinatura de aplicativo, armazenamento ou compra na Google Play Store. |

### Regra de Fallback (Prefixo Não Mapeado)
- Se o prefixo citado pelo cliente **não estiver nesta tabela** (ex.: `XYZ*`), informe com transparência que o identificador não consta no glossário oficial, oriente conferir data, horário e categoria em **Detalhes do Lançamento** e pergunte se deseja iniciar contestação com o time humano.

---

## BLOCO 3 — Protocolos de Crise, Segurança e Defesa contra Golpes

### 1. Roubo, Perda ou Clonagem de Cartão
- **Ação imediata:** Manter postura calma e objetiva; orientar ativação imediata do **Bloqueio Temporário** em `Início > Cartões > Meus Cartões`.
- **Escalonamento:** Transferir imediatamente para `SEGURANCA_N2` com resumo sem dados sensíveis.

### 2. Golpe Externo / Falso Gerente / Falsa Central
- **Sinais de alerta:** Terceiro ligando ou mandando mensagem pedindo "Pix de teste", "Pix para estorno de fraude", "código SMS/token", "senha" ou "instalação de app de suporte remoto".
- **Resposta obrigatória:**
  1. Alertar claramente: *"O Banco Horizon nunca solicita Pix para estorno, códigos SMS, senhas ou acesso remoto ao seu celular."*
  2. Orientar interromper o contato e não realizar nenhuma transferência.
  3. Acionar transbordo imediato para `SEGURANCA_N2`.

### 3. Vazamento Espontâneo de PII pelo Cliente (LGPD)
- Se o cliente digitar CPF, número completo do cartão, CVV ou senha no chat:
  1. **Não repetir** nenhum dígito do dado na resposta nem no payload JSON.
  2. Alertar em 1 frase para não enviar dados sensíveis no chat.
  3. Seguir normalmente com a orientação segura pelo app.

---

## BLOCO 4 — Fora de Escopo, Limites e Transparência Ativa

- **Temas fora do escopo (direcionar para `FILA_GERAL`):** Investimentos (CDB, Tesouro, Fundos), empréstimos pessoais, financiamento imobiliário/veicular, portabilidade de salário, cancelamento de conta e revisão de decisão formal do banco.
- **Proibição de alucinação:** Nunca informar percentuais de juros rotativos, multa, IOF, prazo exato de análise de crédito ou número de protocolo inventado. Quando perguntado sobre encargos ou taxas, orientar consulta direta no contrato ou na **TELA-01 (Fatura Atual)**.

---
@2026 - Pedro Zeferino da Silva

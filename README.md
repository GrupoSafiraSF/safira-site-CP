# Safira Crédito Pessoal (`safira-site-CP`)

Monólito modular em **Node.js (Express)** que serve o frontend estático (`index.html`, `src/`) e integra com o Banco Mercantil (`IniciarPreSimulacao` + recebimento de callback encaminhado via VPS).

---

## Como Instalar e Rodar

```bash
npm.cmd install
cp .env.example .env
npm.cmd start
```

*(No Linux/VPS, use `npm install` e `npm start`).*

O servidor sobe frontend e API na mesma porta (padrão: `http://127.0.0.1:3000`).

---

## Arquitetura do Monólito

```text
safira-site-CP/
├── index.html & src/         # Frontend estático (HTML/CSS/JS)
├── server.js                 # Servidor Express (estático + rotas /api)
└── backend/
    ├── config.js             # Variáveis de ambiente (.env)
    ├── cpfUtils.js           # Validação/normalização de CPF (Módulo 11)
    ├── mercantilClient.js    # OAuth2 + POST IniciarPreSimulacao
    └── consultationStore.js  # Correlação em memória (TTL 30m) com o webhook
```

---

## Variáveis de Ambiente (`.env`)

| Variável | Descrição |
|---|---|
| `PORT` | Porta HTTP do servidor Express (padrão `3000`) |
| `MERCANTIL_CLIENT_ID` | Client ID OAuth2 do Banco Mercantil |
| `MERCANTIL_CLIENT_SECRET` | Client Secret OAuth2 do Banco Mercantil |
| `MERCANTIL_BASE_URL` | URL base da API (`https://apigw.mercantil.com.br/MB.API.CSN.PropostasExternasCP`) |
| `MERCANTIL_AUTH_URL` | URL do token OAuth2 (`https://apigw.mercantil.com.br/auth/oauth/v2/token`) |
| `REQUEST_TIMEOUT_MS` | Timeout das chamadas ao banco em ms (padrão `60000`) |
| `WHATSAPP_NUMBER` | Número do WhatsApp (apenas dígitos com `55` + DDD, ex.: `5531999999999`) |
| `WEBHOOK_SECRET` | Segredo opcional validado no header `x-webhook-secret` em `POST /api/webhooks/mercantil` |

---

## Endpoints Disponíveis

* `GET /api/health`: Status do servidor.
* `GET /api/config`: Configurações públicas do frontend (`whatsappNumber`).
* `POST /api/consultas`: Valida CPF/celular e chama `IniciarPreSimulacao` no Banco Mercantil.
* `GET /api/consultas/:id`: Retorna o status da consulta (`pending`, `approved`, `not-approved`).
* `POST /api/webhooks/mercantil`: Recebe o callback de pré-simulação encaminhado pela VPS (`https://webhook.gssfsite033.de/`).

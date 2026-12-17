const path = require("path");
const express = require("express");

const config = require("./backend/config");
const { normalizeCpf, validateCpf } = require("./backend/cpfUtils");
const { MercantilClient, MercantilAPIError } = require("./backend/mercantilClient");
const { ConsultationStore } = require("./backend/consultationStore");

function extractApiError(responseBody) {
  if (!responseBody) return null;
  if (typeof responseBody === "string") return responseBody;
  if (Array.isArray(responseBody.errors) && responseBody.errors.length > 0) {
    return responseBody.errors
      .map((err) => {
        const key = err.key ?? err.Key ?? "";
        const msg = err.message ?? err.Message ?? "";
        return key && msg ? `${key}: ${msg}` : msg || key;
      })
      .filter(Boolean)
      .join("; ");
  }
  return responseBody.message || responseBody.error || JSON.stringify(responseBody);
}

function createApp({ client = new MercantilClient(), store = new ConsultationStore() } = {}) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // Bloqueia acesso público a arquivos internos/sensíveis na raiz
  app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    if (
      reqPath === "/.env" ||
      reqPath === "/.env.example" ||
      reqPath === "/.gitignore" ||
      reqPath === "/server.js" ||
      reqPath === "/package.json" ||
      reqPath === "/package-lock.json" ||
      reqPath.startsWith("/backend") ||
      reqPath.startsWith("/.git")
    ) {
      return res.status(404).json({ error: "Não encontrado" });
    }
    return next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "online" });
  });

  app.get("/api/config", (_req, res) => {
    res.json({
      whatsappNumbers: config.whatsappNumbers,
      whatsappNumber: config.whatsappNumber,
    });
  });

  app.post("/api/consultas", async (req, res) => {
    const { cpf, ddd, numeroCelular, benefit, protocol } = req.body || {};
    const cleanCpf = normalizeCpf(cpf);

    if (!validateCpf(cleanCpf)) {
      return res.status(400).json({ error: "CPF inválido." });
    }

    const dddStr = String(ddd ?? "").replace(/\D/g, "");
    const celStr = String(numeroCelular ?? "").replace(/\D/g, "");
    if (!/^[1-9]{2}$/.test(dddStr) || !/^9\d{8}$/.test(celStr)) {
      return res.status(400).json({ error: "Informe um celular válido com DDD." });
    }

    try {
      const preRes = await client.iniciarPreSimulacao(cleanCpf);
      const propostaId = preRes?.id;
      if (!propostaId) {
        return res.status(502).json({ error: "Resposta inesperada do banco sem ID da proposta." });
      }

      const record = store.createPending({
        propostaId,
        cpf: cleanCpf,
        ddd: Number(dddStr),
        numeroCelular: Number(celStr),
        benefit,
        protocol,
      });

      return res.json({
        propostaId: record.propostaId,
        protocol: record.protocol,
        status: record.status,
      });
    } catch (err) {
      if (err instanceof MercantilAPIError) {
        if (err.statusCode === 400) {
          return res.json({
            status: "not-approved",
            motivoReprova: extractApiError(err.responseBody) || err.message,
          });
        }
        return res.status(err.statusCode || 502).json({
          error: "Erro ao consultar o Banco Mercantil.",
          details: err.toJSON(),
        });
      }
      return res.status(502).json({ error: "Erro inesperado ao iniciar consulta." });
    }
  });

  app.get("/api/consultas/:id", (req, res) => {
    const record = store.getById(req.params.id);
    if (!record) {
      return res.status(404).json({ error: "Consulta não encontrada ou expirada." });
    }
    return res.json({
      propostaId: record.propostaId,
      protocol: record.protocol,
      status: record.status,
      motivoReprova: record.motivoReprova,
    });
  });

  app.post("/api/webhooks/mercantil", (req, res) => {
    if (config.webhookSecret) {
      const headerSecret = String(req.get("x-webhook-secret") || "").trim();
      if (headerSecret !== config.webhookSecret) {
        return res.status(401).json({ error: "Webhook não autorizado." });
      }
    }

    const result = store.applyWebhookPayload(req.body);
    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  // Serve o frontend estático (index.html, src/css/*, src/js/*)
  app.use(express.static(path.resolve(__dirname)));

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Servidor Safira CP rodando em http://127.0.0.1:${config.port}`);
  });
}

module.exports = { createApp };

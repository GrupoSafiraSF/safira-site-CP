const { normalizeCpf } = require("./cpfUtils");

const TTL_MS = 30 * 60 * 1000;

/**
 * Armazena o estado das consultas em memória (com TTL de 30 min) para correlacionar
 * a chamada de pré-simulação com o callback encaminhado pela VPS.
 */
class ConsultationStore {
  constructor() {
    this.byId = new Map();
    this.latestIdByCpf = new Map();

    const timer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    if (typeof timer.unref === "function") {
      timer.unref();
    }
  }

  _normId(id) {
    return id ? String(id).trim().toLowerCase() : "";
  }

  createPending({ propostaId, cpf, ddd, numeroCelular, benefit, protocol }) {
    const normId = this._normId(propostaId);
    const normCpf = normalizeCpf(cpf);
    const now = Date.now();

    const record = {
      propostaId: String(propostaId),
      cpf: normCpf,
      ddd: Number(ddd),
      numeroCelular: Number(numeroCelular),
      benefit: benefit || "INSS",
      protocol: protocol || "",
      status: "pending",
      motivoReprova: null,
      rawWebhook: null,
      createdAt: now,
      updatedAt: now,
    };

    this.byId.set(normId, record);
    if (normCpf) {
      this.latestIdByCpf.set(normCpf, normId);
    }
    return record;
  }

  getById(propostaId) {
    const normId = this._normId(propostaId);
    const record = this.byId.get(normId);
    if (!record) return null;
    if (Date.now() - record.updatedAt > TTL_MS) {
      this.byId.delete(normId);
      return null;
    }
    return record;
  }

  _extractErrorsText(motivoReprova) {
    if (!motivoReprova) return null;
    if (typeof motivoReprova === "string") return motivoReprova;

    const errors = motivoReprova.Errors ?? motivoReprova.errors ?? motivoReprova;
    const list = Array.isArray(errors) ? errors : [errors];
    const parts = list
      .map((item) => {
        if (!item) return "";
        if (typeof item === "string") return item;
        const key = item.key ?? item.Key ?? "";
        const msg = item.Message ?? item.message ?? "";
        if (key && msg) return `${key}: ${msg}`;
        return msg || key;
      })
      .filter(Boolean);

    return parts.length > 0 ? parts.join("; ") : null;
  }

  applyWebhookPayload(payload) {
    if (!payload || typeof payload !== "object") {
      return { ok: false, error: "Payload inválido" };
    }

    const rawId = payload.PropostaProspectId ?? payload.propostaProspectId ?? payload.id ?? "";
    const rawCpf = payload.CpfCliente ?? payload.cpfCliente ?? payload.cpf ?? "";
    const normId = this._normId(rawId);
    const normCpf = normalizeCpf(rawCpf);

    let record = normId ? this.byId.get(normId) : null;
    if (!record && normCpf) {
      const mappedId = this.latestIdByCpf.get(normCpf);
      if (mappedId) {
        record = this.byId.get(mappedId);
      }
    }

    if (!record) {
      const fallbackId = rawId ? String(rawId) : `cpf-${normCpf || Date.now()}`;
      record = this.createPending({
        propostaId: fallbackId,
        cpf: normCpf,
        ddd: 0,
        numeroCelular: 0,
        benefit: "INSS",
        protocol: "",
      });
    }

    const preResultado =
      payload.PreSimulacaoResultado ?? payload.preSimulacaoResultado ?? null;

    let nextStatus = "pending";
    let motivoReprova = null;

    if (preResultado && typeof preResultado === "object") {
      // Formato 1.2 (Notificação de Callback da Pré-Simulação)
      const concluido = preResultado.Concluido ?? preResultado.concluido;
      const aprovado = preResultado.Aprovado ?? preResultado.aprovado;
      const motivoObj = preResultado.MotivoReprova ?? preResultado.motivoReprova;

      if (concluido === false) {
        nextStatus = "pending";
      } else if (aprovado === true) {
        nextStatus = "approved";
      } else {
        nextStatus = "not-approved";
        motivoReprova =
          this._extractErrorsText(motivoObj) || "Pré-simulação reprovada pelo banco.";
      }
    } else if (
      payload.SimulacoesCreditoPessoal !== undefined ||
      payload.simulacoesCreditoPessoal !== undefined ||
      payload.SimulacoesCombinados !== undefined ||
      payload.simulacoesCombinados !== undefined
    ) {
      // Formato 1.3 (Notificação de Callback de Simulações)
      const cpList =
        payload.SimulacoesCreditoPessoal ?? payload.simulacoesCreditoPessoal ?? [];
      const combList =
        payload.SimulacoesCombinados ?? payload.simulacoesCombinados ?? [];

      if (Array.isArray(cpList) && cpList.length > 0) {
        nextStatus = "approved";
      } else if (Array.isArray(combList) && combList.length > 0) {
        nextStatus = "not-approved";
        motivoReprova = "Retornou apenas simulações na modalidade Combinados.";
      } else {
        nextStatus = "not-approved";
        motivoReprova = "Nenhuma simulação disponível para o CPF.";
      }
    } else {
      return { ok: false, error: "Formato de callback não reconhecido" };
    }

    record.status = nextStatus;
    record.motivoReprova = motivoReprova;
    record.rawWebhook = payload;
    record.updatedAt = Date.now();
    this.byId.set(this._normId(record.propostaId), record);

    return {
      ok: true,
      propostaId: record.propostaId,
      status: record.status,
      motivoReprova: record.motivoReprova,
    };
  }

  cleanup() {
    const now = Date.now();
    for (const [id, record] of this.byId.entries()) {
      if (now - record.updatedAt > TTL_MS) {
        this.byId.delete(id);
        if (record.cpf && this.latestIdByCpf.get(record.cpf) === id) {
          this.latestIdByCpf.delete(record.cpf);
        }
      }
    }
  }
}

module.exports = { ConsultationStore };

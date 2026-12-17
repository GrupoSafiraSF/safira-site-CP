const config = require("./config");
const { normalizeCpf, validateCpf } = require("./cpfUtils");

class MercantilAPIError extends Error {
  constructor(message, { statusCode = null, responseBody = null } = {}) {
    super(message);
    this.name = "MercantilAPIError";
    this.statusCode = statusCode;
    this.responseBody = responseBody;
  }

  toJSON() {
    return {
      error: this.message,
      statusCode: this.statusCode,
      responseBody: this.responseBody,
    };
  }
}

/**
 * Cliente enxuto para integração com o Banco Mercantil.
 * Expõe apenas autenticação OAuth2 e Iniciar Pré-Simulação.
 */
class MercantilClient {
  constructor(options = {}) {
    this.clientId = (options.clientId ?? config.clientId).trim();
    this.clientSecret = (options.clientSecret ?? config.clientSecret).trim();
    this.baseUrl = (options.baseUrl ?? config.baseUrl).replace(/\/+$/, "");
    this.authUrl = options.authUrl ?? config.authUrl;
    this.timeoutMs = options.timeoutMs ?? config.requestTimeoutMs;
    this._accessToken = null;
    this._tokenExpiresAt = 0;
  }

  async _safeParseBody(response) {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  async getToken(forceRefresh = false) {
    if (!forceRefresh && this._accessToken && Date.now() < this._tokenExpiresAt - 60_000) {
      return this._accessToken;
    }

    if (!this.clientId || !this.clientSecret) {
      throw new MercantilAPIError("Credenciais OAuth2 não configuradas.");
    }

    const params = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: this.clientId,
      client_secret: this.clientSecret,
    });

    try {
      let response = await fetch(`${this.authUrl}?${params.toString()}`, {
        method: "POST",
        headers: { Accept: "application/json", "User-Agent": "SafiraSiteCP/1.0" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if ((response.status === 400 || response.status === 401) && !response.ok) {
        const altResponse = await fetch(this.authUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            "User-Agent": "SafiraSiteCP/1.0",
          },
          body: params.toString(),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (altResponse.ok) response = altResponse;
      }

      const body = await this._safeParseBody(response);
      if (!response.ok) {
        throw new MercantilAPIError(`Falha na autenticação OAuth2 (HTTP ${response.status})`, {
          statusCode: response.status,
          responseBody: body,
        });
      }

      this._accessToken = body.access_token;
      this._tokenExpiresAt = Date.now() + Number(body.expires_in || 3600) * 1000;
      return this._accessToken;
    } catch (err) {
      if (err instanceof MercantilAPIError) throw err;
      throw new MercantilAPIError(`Erro de conexão na autenticação: ${err.message}`);
    }
  }

  async _post(path, body) {
    const url = `${this.baseUrl}/${String(path).replace(/^\/+/, "")}`;

    const send = async (forceRefresh = false) => {
      const token = await this.getToken(forceRefresh);
      return fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": "SafiraSiteCP/1.0",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    };

    try {
      let response = await send(false);
      if (response.status === 401 || response.status === 403) {
        response = await send(true);
      }

      const responseBody = await this._safeParseBody(response);
      if (!response.ok) {
        throw new MercantilAPIError(`Erro em POST ${path} (HTTP ${response.status})`, {
          statusCode: response.status,
          responseBody,
        });
      }
      return responseBody;
    } catch (err) {
      if (err instanceof MercantilAPIError) throw err;
      throw new MercantilAPIError(`Erro de conexão em ${path}: ${err.message}`);
    }
  }

  async iniciarPreSimulacao(cpf) {
    const cleanCpf = normalizeCpf(cpf);
    if (!validateCpf(cleanCpf)) {
      throw new MercantilAPIError("CPF inválido pelo algoritmo do Módulo 11.", {
        statusCode: 400,
      });
    }
    return this._post("api/Simulacoes/IniciarPreSimulacao", { cpf: Number(cleanCpf) });
  }
}

module.exports = { MercantilClient, MercantilAPIError };

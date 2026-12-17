const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

module.exports = {
  port: Number(process.env.PORT || 3000),
  clientId: (process.env.MERCANTIL_CLIENT_ID || "").trim(),
  clientSecret: (process.env.MERCANTIL_CLIENT_SECRET || "").trim(),
  baseUrl: (
    process.env.MERCANTIL_BASE_URL ||
    "https://apigw.mercantil.com.br/MB.API.CSN.PropostasExternasCP"
  ).replace(/\/+$/, ""),
  authUrl:
    process.env.MERCANTIL_AUTH_URL ||
    "https://apigw.mercantil.com.br/auth/oauth/v2/token",
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS || 60000),
  whatsappNumber: (process.env.WHATSAPP_NUMBER || "5511999999999").replace(/\D/g, ""),
  webhookSecret: (process.env.WEBHOOK_SECRET || "").trim(),
};

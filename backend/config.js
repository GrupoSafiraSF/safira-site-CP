const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

function parseWhatsAppNumbers(rawList, fallbackSingle) {
  const source = rawList || fallbackSingle || "5511999999999";
  const parsed = String(source)
    .split(",")
    .map((item) => item.replace(/\D/g, ""))
    .filter(Boolean);
  return parsed.length > 0 ? parsed : ["5511999999999"];
}

const whatsappNumbers = parseWhatsAppNumbers(
  process.env.WHATSAPP_NUMBERS,
  process.env.WHATSAPP_NUMBER
);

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
  whatsappNumbers,
  whatsappNumber: whatsappNumbers[0],
  webhookSecret: (process.env.WEBHOOK_SECRET || "").trim(),
};

/**
 * Utilitários para normalização e validação de CPF (algoritmo Módulo 11).
 */

function normalizeCpf(cpf) {
  if (cpf === null || cpf === undefined) return "";
  if (typeof cpf === "number") {
    if (!Number.isInteger(cpf) || cpf < 0) return "";
    const digits = String(cpf);
    return digits.length <= 11 ? digits.padStart(11, "0") : digits;
  }
  return String(cpf).replace(/\D/g, "");
}

function validateCpf(cpf) {
  const digits = normalizeCpf(cpf);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  for (let factor = 9; factor < 11; factor += 1) {
    let sum = 0;
    for (let i = 0; i < factor; i += 1) {
      sum += Number(digits[i]) * (factor + 1 - i);
    }
    const expected = ((sum * 10) % 11) % 10;
    if (Number(digits[factor]) !== expected) {
      return false;
    }
  }
  return true;
}

module.exports = { normalizeCpf, validateCpf };

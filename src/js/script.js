(function () {
    "use strict";

    const icons = {
        person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="7.5" r="4"/><path d="M2 21v-1.5a6 6 0 016-6h2a6 6 0 016 6V21M19 8v6M16 11h6"/></svg>',
        document: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.1V12a10 10 0 11-5.9-9.1"/><path d="M22 4L12 14l-3-3"/></svg>',
        x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
        alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>'
    };

    let state = { screen: "start", answers: {}, protocol: "", desiredAmount: "" };
    let whatsappNumbers = ["5511999999999"];
    let whatsappNumber = whatsappNumbers[0];
    let activeConsultId = 0;

    function pickRandomWhatsAppNumber() {
        if (!whatsappNumbers.length) return "5511999999999";
        const idx = Math.floor(Math.random() * whatsappNumbers.length);
        return whatsappNumbers[idx];
    }

    fetch("/api/config")
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
            if (data && Array.isArray(data.whatsappNumbers) && data.whatsappNumbers.length > 0) {
                whatsappNumbers = data.whatsappNumbers
                    .map(n => String(n).replace(/\D/g, ""))
                    .filter(Boolean);
            } else if (data && data.whatsappNumber) {
                whatsappNumbers = [String(data.whatsappNumber).replace(/\D/g, "")];
            }
            whatsappNumber = pickRandomWhatsAppNumber();
            refreshWhatsAppLinks();
        })
        .catch(() => {});

    function $(selector) { return document.querySelector(selector); }

    function setWhatsAppLink(selector, message) {
        const link = $(selector);
        if (!link) return;
        link.dataset.whatsappMessage = message;
        refreshWhatsAppLinks();
    }

    function refreshWhatsAppLinks() {
        document.querySelectorAll(".whatsapp-link[data-whatsapp-message]").forEach(link => {
            link.href = "https://wa.me/" + whatsappNumber + "?text=" +
                encodeURIComponent(link.dataset.whatsappMessage);
        });
    }

    const benefitNames = {
        age: "Aposentadoria por idade",
        time: "Aposentadoria por tempo de contribuição",
        invalid: "Aposentadoria por invalidez",
        pension: "Pensão por morte",
        bpc: "BPC/LOAS",
        other: "Outro benefício"
    };

    function getBenefitLabel() {
        return benefitNames[state.answers.benefit] || "A definir";
    }

    function getDesiredAmountLabel() {
        return state.desiredAmount || "A definir";
    }

    function buildWhatsAppMessage() {
        return (
            "Olá! Vim pelo site do Grupo Safira e quero simular empréstimo para aposentados e pensionistas do INSS.\n" +
            "Protocolo " + state.protocol + "\n" +
            "Valor desejado: " + getDesiredAmountLabel() + "\n" +
            "Benefício: " + getBenefitLabel()
        );
    }

    function configureWhatsAppLinks() {
        const message = buildWhatsAppMessage();
        [
            "#whatsapp-help",
            "#consultationErrorWhatsapp",
            "#whatsapp",
            "#notApprovedWhatsapp",
            "#outInssWhatsapp",
            "#otherBenefitWhatsapp"
        ].forEach(selector => setWhatsAppLink(selector, message));
    }

    function generateProtocol() {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let value = "";
        if (window.crypto && window.crypto.getRandomValues) {
            const bytes = new Uint8Array(6);
            window.crypto.getRandomValues(bytes);
            bytes.forEach(n => value += chars[n % chars.length]);
        } else {
            for (let i = 0; i < 6; i++) value += chars[Math.floor(Math.random() * chars.length)];
        }
        return value;
    }

    function mount() {
        document.querySelectorAll("[data-icon]").forEach(el => {
            el.innerHTML = icons[el.dataset.icon] || "";
        });
        document.querySelectorAll("[data-progress]").forEach(el => {
            const current = Number(el.dataset.progress);
            el.innerHTML = [1, 2, 3].map(n =>
                '<span class="dot ' + (n < current ? "done" : n === current ? "current" : "") + '"></span>'
            ).join("");
        });
    }

    function go(screen) {
        document.querySelectorAll(".passo").forEach(section => {
            section.hidden = section.dataset.screen !== screen;
        });
        state.screen = screen;
        window.scrollTo({ top: 0, behavior: "smooth" });
        const heading = document.querySelector('.passo:not([hidden]) h1, .passo:not([hidden]) h2');
        if (heading && screen !== "start") {
            heading.setAttribute("tabindex", "-1");
            heading.focus({ preventScroll: true });
        }
    }

    function restart() {
        activeConsultId += 1;
        whatsappNumber = pickRandomWhatsAppNumber();
        state = { screen: "start", answers: {}, protocol: generateProtocol(), desiredAmount: "" };
        configureWhatsAppLinks();
        $("#cpf").value = "";
        $("#phone").value = "";
        document.querySelectorAll(".desired-amount-input").forEach(el => { el.value = ""; });
        $("#consent").checked = false;
        $("#formError").hidden = true;
        go("start");
    }

    function previous(screen) {
        return {
            inss: "start",
            benefit: "inss",
            details: "benefit",
            approved: "details",
            "not-approved": "details",
            "consultation-error": "details",
            "other-benefit": "benefit"
        }[screen] || "start";
    }

    function cpfMask(value) {
        const digits = value.replace(/\D/g, "").slice(0, 11);
        return digits
            .replace(/^(\d{3})(\d)/, "$1.$2")
            .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
            .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
    }

    function extractPhoneDigits(value) {
        const raw = String(value || "").trim();
        const withoutPrefix = raw.startsWith("+55") ? raw.slice(3) : raw;
        let digits = withoutPrefix.replace(/\D/g, "");
        if (!raw.startsWith("+55") && digits.length > 11 && digits.startsWith("55")) {
            digits = digits.slice(2);
        }
        return digits.slice(0, 11);
    }

    function phoneMask(value) {
        const digits = extractPhoneDigits(value);
        if (digits.length === 0) return "";
        if (digits.length <= 2) return "+55 (" + digits;
        if (digits.length <= 6) return "+55 (" + digits.slice(0, 2) + ") " + digits.slice(2);
        if (digits.length <= 10) return "+55 (" + digits.slice(0, 2) + ") " + digits.slice(2, 6) + "-" + digits.slice(6);
        return "+55 (" + digits.slice(0, 2) + ") " + digits.slice(2, 7) + "-" + digits.slice(7);
    }

    function validCpf(value) {
        const cpf = value.replace(/\D/g, "");
        if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
        for (let factor = 9; factor < 11; factor++) {
            let sum = 0;
            for (let i = 0; i < factor; i++) sum += Number(cpf[i]) * (factor + 1 - i);
            if (Number(cpf[factor]) !== (sum * 10 % 11) % 10) return false;
        }
        return true;
    }

    function showError(message) {
        const error = $("#formError");
        error.textContent = message;
        error.hidden = false;
    }

    function clearError() {
        $("#formError").hidden = true;
    }

    function currencyMask(value) {
        const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
        if (!digits) return "";
        const num = Number(digits) / 100;
        return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }

    function showNotApproved(reason) {
        const safeReason = typeof reason === "string" ? reason.trim().slice(0, 300) : "";
        $("#notApprovedReason").textContent =
            safeReason || "As condições mudam com frequência. Você pode consultar novamente mais tarde.";
        go("not-approved");
    }

    function showConsultationError(message) {
        $("#consultationErrorMessage").textContent = message;
        go("consultation-error");
    }

    function showApproved() {
        $("#summary").innerHTML =
            "<li><strong>Benefício:</strong> " + getBenefitLabel() + "</li>" +
            "<li><strong>Protocolo:</strong> " + state.protocol + "</li>";
        configureWhatsAppLinks();
        go("approved");
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function consult() {
        const cpf = $("#cpf").value;
        const phone = extractPhoneDigits($("#phone").value);
        if (!validCpf(cpf)) {
            showError("Esse CPF não é válido. Confira os números e tente de novo.");
            $("#cpf").classList.add("invalid");
            $("#cpf").focus();
            return;
        }
        if (!/^[1-9]{2}9\d{8}$/.test(phone)) {
            showError("Informe um celular válido com DDD.");
            $("#phone").classList.add("invalid");
            $("#phone").focus();
            return;
        }
        if (!$("#consent").checked) {
            showError("Marque a autorização para consultar as condições.");
            $("#consent").focus();
            return;
        }
        $("#cpf").classList.remove("invalid");
        $("#phone").classList.remove("invalid");
        clearError();

        const runId = ++activeConsultId;
        go("loading");

        try {
            const startRes = await fetch("/api/consultas", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    cpf: cpf.replace(/\D/g, ""),
                    ddd: phone.slice(0, 2),
                    numeroCelular: phone.slice(2),
                    benefit: state.answers.benefit || "INSS",
                    protocol: state.protocol
                })
            });

            if (runId !== activeConsultId) return;

            const startData = await startRes.json().catch(() => ({}));
            if (!startRes.ok) {
                showConsultationError("O serviço está temporariamente indisponível. Tente novamente ou fale com nossa equipe.");
                return;
            }

            if (startData.status === "approved") {
                showApproved();
                return;
            }
            if (startData.status === "not-approved") {
                showNotApproved(startData.motivoReprova);
                return;
            }

            const propostaId = startData.propostaId;
            if (!propostaId) {
                showConsultationError("Não recebemos a confirmação da consulta. Tente novamente ou fale com nossa equipe.");
                return;
            }

            for (let attempt = 0; attempt < 30; attempt += 1) {
                await sleep(2000);
                if (runId !== activeConsultId || state.screen !== "loading") return;

                const pollRes = await fetch("/api/consultas/" + encodeURIComponent(propostaId));
                if (!pollRes.ok) continue;

                const pollData = await pollRes.json().catch(() => ({}));
                if (pollData.status === "approved") {
                    showApproved();
                    return;
                }
                if (pollData.status === "not-approved") {
                    showNotApproved(pollData.motivoReprova);
                    return;
                }
            }

            if (runId === activeConsultId) {
                showConsultationError("A consulta está demorando mais que o esperado. Tente novamente ou fale com nossa equipe.");
            }
        } catch {
            if (runId === activeConsultId) {
                showConsultationError("Não conseguimos conectar ao serviço de consulta. Verifique sua conexão, tente novamente ou fale com nossa equipe.");
            }
        }
    }

    document.addEventListener("click", function (event) {
        const action = event.target.closest("[data-action]");
        if (action) {
            const name = action.dataset.action;
            if (name === "start") go("inss");
            if (name === "restart") restart();
            if (name === "back") go(previous(state.screen));
            if (name === "consult") consult();
            return;
        }

        const answer = event.target.closest("[data-answer]");
        if (!answer) return;
        const question = answer.dataset.answer;
        const option = answer.dataset.option;
        state.answers[question] = option;
        configureWhatsAppLinks();

        if (question === "inss") {
            setTimeout(() => go(option === "yes" ? "benefit" : "out-inss"), 220);
        } else {
            document.querySelectorAll('[data-answer="benefit"]').forEach(card => card.classList.remove("selected"));
            answer.classList.add("selected");
            setTimeout(() => go(option === "other" ? "other-benefit" : "details"), 220);
        }
    });

    document.addEventListener("input", function (event) {
        if (event.target.id === "cpf") {
            event.target.value = cpfMask(event.target.value);
            event.target.classList.remove("invalid");
            clearError();
        }
        if (event.target.id === "phone") {
            event.target.value = phoneMask(event.target.value);
            event.target.classList.remove("invalid");
            clearError();
        }
        if (event.target.classList.contains("desired-amount-input")) {
            const formatted = currencyMask(event.target.value);
            state.desiredAmount = formatted;
            document.querySelectorAll(".desired-amount-input").forEach(el => {
                el.value = formatted;
            });
            configureWhatsAppLinks();
        }
    });

    document.addEventListener("change", function (event) {
        if (event.target.id === "consent") clearError();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && (event.target.id === "cpf" || event.target.id === "phone")) {
            event.preventDefault();
            consult();
        }
    });

    mount();
    restart();
})();
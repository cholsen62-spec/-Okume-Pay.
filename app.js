"use strict";

(() => {
  const keys = {
    wallets: "okp_v4_wallets",
    transactions: "okp_v4_tx",
    payments: "okp_v4_payments",
    escrows: "okp_v4_escrows",
    agro: "okp_v4_agro",
    beneficiaries: "okp_v4_beneficiaries",
    card: "okp_v4_card",
    config: "okp_v4_config",
    theme: "okp_v4_dark"
  };
  const currencies = {
    XAF: { name: "Franc CFA BEAC", symbol: "FCFA", rate: 1 },
    XOF: { name: "Franc CFA BCEAO", symbol: "FCFA", rate: 1 },
    EUR: { name: "Euro", symbol: "€", rate: 655.957 },
    USD: { name: "Dollar américain", symbol: "$", rate: 605 },
    RWF: { name: "Franc rwandais", symbol: "FRw", rate: 0.46 },
    KES: { name: "Shilling kényan", symbol: "KES", rate: 4.65 }
  };
  const defaultWallets = Object.entries(currencies).map(([code, value]) => ({
    code, name: value.name, symbol: value.symbol, balance: 0
  }));
  const publicChannels = [
    { name: "MTN MoMo / WhatsApp (RW)", channel: "MTN MoMo", contact: "+250796144304" },
    { name: "Airtel Money (GA)", channel: "Airtel Money", contact: "+24177587938" },
    { name: "Moov Money (GA)", channel: "Moov Money", contact: "+24166015732" }
  ];
  const platforms = [
    { name: "PayPal Commerce", desc: "Prestataire à connecter", url: "https://www.paypal.com/business" },
    { name: "Stripe", desc: "Checkout hébergé", url: "https://dashboard.stripe.com" },
    { name: "Flutterwave", desc: "Paiements Afrique", url: "https://dashboard.flutterwave.com" },
    { name: "Paystack", desc: "Paiements régionaux", url: "https://dashboard.paystack.com" },
    { name: "WhatsApp", desc: "Contact professionnel", url: "https://wa.me/250796144304" }
  ];
  const read = (key, fallback, check) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const value = JSON.parse(raw);
      if (!check(value)) throw new TypeError("Format de données local invalide.");
      return value;
    } catch (error) {
      console.warn(`Données locales ${key} ignorées.`, error);
      return fallback;
    }
  };
  const isList = value => Array.isArray(value);
  const state = {
    wallets: read(keys.wallets, defaultWallets, isList),
    transactions: read(keys.transactions, [], isList),
    payments: read(keys.payments, [], isList),
    escrows: read(keys.escrows, [], isList),
    agro: read(keys.agro, [], isList),
    card: read(keys.card, { network: "CARTE DE RÉFÉRENCE · NON ÉMISE", serial: "DEMO-CARD", last4: "0000", exp: "" }, value => value && typeof value === "object" && !Array.isArray(value)),
    config: read(keys.config, {
      holding: "TCO Digital Hub", brand: "OKOUMÉ PAY",
      owner: "TCHIBINDA Chrislain Olsen", pspName: "PayPal Commerce",
      pspCheckoutUrl: "", apiBaseUrl: ""
    }, value => value && typeof value === "object" && !Array.isArray(value))
  };
  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const format = value => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(value) || 0);
  const today = () => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date());
  const makeId = prefix => {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return `${prefix}_${Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  };
  const toast = message => {
    const element = $("toast");
    element.textContent = message;
    element.style.display = "block";
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { element.style.display = "none"; }, 3200);
  };
  const persist = () => {
    try {
      localStorage.setItem(keys.wallets, JSON.stringify(state.wallets));
      localStorage.setItem(keys.transactions, JSON.stringify(state.transactions));
      localStorage.setItem(keys.payments, JSON.stringify(state.payments));
      localStorage.setItem(keys.escrows, JSON.stringify(state.escrows));
      localStorage.setItem(keys.agro, JSON.stringify(state.agro));
      localStorage.setItem(keys.card, JSON.stringify(state.card));
      localStorage.setItem(keys.config, JSON.stringify(state.config));
      return true;
    } catch (error) {
      console.error("Impossible d’enregistrer les données locales.", error);
      toast("Enregistrement local impossible. Vérifiez l’espace disponible du navigateur.");
      return false;
    }
  };
  const wallet = code => state.wallets.find(item => item.code === code);
  const walletMarkup = item => `<div class="wallet-row"><div class="currency"><span class="coin">${escapeHtml(item.code)}</span><div><strong>${escapeHtml(item.name)}</strong><small>Portefeuille ${escapeHtml(item.code)}</small></div></div><div class="wallet-amount">${format(item.balance)} ${escapeHtml(item.symbol)}</div></div>`;
  const transactionMarkup = item => `<tr><td><div class="tx-title">${escapeHtml(item.name)}</div><div class="tx-sub">${escapeHtml(item.detail)}</div></td><td>${escapeHtml(item.date)}</td><td><span class="status">${escapeHtml(item.status)}</span></td><td class="${item.amount >= 0 ? "amount-in" : "amount-out"}">${item.amount >= 0 ? "+" : "−"}${format(Math.abs(item.amount))} ${escapeHtml(item.currency)}</td></tr>`;
  const validPublicUrl = value => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };
  const go = (page, focusCard = false) => {
    const target = $(page);
    if (!target || !target.classList.contains("page")) return;
    document.querySelectorAll(".page").forEach(section => section.classList.toggle("active", section === target));
    document.querySelectorAll(".nav button[data-page]").forEach(button => button.classList.toggle("active", button.dataset.page === page));
    const navButton = document.querySelector(`.nav button[data-page="${page}"]`);
    $("pageTitle").textContent = navButton ? navButton.textContent.trim() : "OKOUMÉ PAY";
    $("sidebar").classList.remove("open");
    render();
    if (focusCard) $("cardPanel").scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const switchRail = mode => {
    $("railMobileBtn").classList.toggle("active", mode === "mobile");
    $("railCardBtn").classList.toggle("active", mode === "card");
  };
  const setTransferMode = mode => {
    $("payModeInput").value = mode;
    $("mobileFields").hidden = mode !== "mobile";
    $("bankFields").hidden = mode !== "bank";
    $("mobileFields").querySelectorAll("input,select").forEach(input => { input.disabled = mode !== "mobile"; });
    $("bankFields").querySelectorAll("input,select").forEach(input => { input.disabled = mode !== "bank"; });
    document.querySelectorAll("[data-transfer-mode]").forEach(button => button.classList.toggle("active", button.dataset.transferMode === mode));
    switchRail(mode === "bank" ? "card" : "mobile");
  };
  const updateFx = () => {
    const from = $("fxFrom").value;
    const to = $("fxTo").value;
    const amount = Math.max(0, Number($("fxAmount").value) || 0);
    $("fxResult").textContent = `${format(amount * currencies[from].rate / currencies[to].rate)} ${to}`;
    $("fxRate").textContent = `1 ${from} ≈ ${format(currencies[from].rate / currencies[to].rate)} ${to} · taux indicatif`;
  };
  const updateMonthStats = () => {
    const credits = state.transactions.filter(item => item.currency === "XAF" && item.amount > 0).reduce((sum, item) => sum + item.amount, 0);
    const debits = state.transactions.filter(item => item.currency === "XAF" && item.amount < 0).reduce((sum, item) => sum + Math.abs(item.amount), 0);
    $("totalIn").textContent = format(credits);
    $("totalOut").textContent = format(debits);
    $("analyticsVolume").textContent = format(credits + debits);
  };
  const render = () => {
    const xaf = wallet("XAF") || { balance: 0 };
    $("totalBalance").textContent = format(xaf.balance);
    $("heroBalance").textContent = `${format(xaf.balance)} FCFA`;
    $("txCount").textContent = String(state.transactions.length);
    $("analyticsCount").textContent = String(state.transactions.length);
    updateMonthStats();
    $("gatewayBadge").textContent = state.config.pspCheckoutUrl ? `${state.config.pspName || "Prestataire"} · URL enregistrée` : "Non connecté";
    $("gatewayBadge").className = state.config.pspCheckoutUrl ? "status" : "status pending";
    $("miniWallets").innerHTML = state.wallets.slice(0, 4).map(walletMarkup).join("");
    $("walletCards").innerHTML = state.wallets.map(item => `<article class="card"><div class="stat-top">${escapeHtml(item.code)}<span class="stat-icon">◉</span></div><div class="stat-value">${format(item.balance)}</div><div class="muted">${escapeHtml(item.name)}</div></article>`).join("");
    $("walletDetails").innerHTML = state.wallets.map(walletMarkup).join("");
    $("visNetwork").textContent = state.card.network || "CARTE DE RÉFÉRENCE · NON ÉMISE";
    $("visNumber").textContent = `•••• •••• •••• ${(String(state.card.last4 || "").replace(/\D/g, "").slice(-4) || "0000")}`;
    $("visHolder").textContent = state.config.owner || "TCO DIGITAL HUB";
    $("visSerial").textContent = state.card.serial || "DEMO-CARD";
    $("visExp").textContent = state.card.exp || "—";
    $("cardProfileForm").elements.network.value = state.card.network || "CARTE DE RÉFÉRENCE · NON ÉMISE";
    $("cardProfileForm").elements.serial.value = state.card.serial || "DEMO-CARD";
    $("cardProfileForm").elements.last4.value = String(state.card.last4 || "0000").slice(-4);
    $("cardProfileForm").elements.exp.value = state.card.exp || "";
    $("recentRows").innerHTML = state.transactions.length ? state.transactions.slice(0, 5).map(transactionMarkup).join("") : '<tr><td colspan="4" class="empty">Aucune opération enregistrée.</td></tr>';
    $("allRows").innerHTML = state.transactions.length ? state.transactions.map((item, index) => `<tr><td><div class="tx-title">${escapeHtml(item.name)}</div><div class="tx-sub">${escapeHtml(item.detail)}</div></td><td>${escapeHtml(item.date)}</td><td>${escapeHtml(item.ref)}</td><td><span class="status">${escapeHtml(item.status)}</span></td><td class="${item.amount >= 0 ? "amount-in" : "amount-out"}">${item.amount >= 0 ? "+" : "−"}${format(Math.abs(item.amount))} ${escapeHtml(item.currency)}</td><td><button class="button danger" type="button" data-delete-tx="${index}">Supprimer</button></td></tr>`).join("") : '<tr><td colspan="6" class="empty">Historique vide.</td></tr>';
    $("paymentRows").innerHTML = state.payments.length ? state.payments.map((item, index) => {
      const checkoutUrl = validPublicUrl(item.checkoutUrl || "");
      return `<tr><td>${escapeHtml(item.ref)}</td><td>${escapeHtml(item.description)}</td><td>${format(item.amount)} ${escapeHtml(item.currency)}</td><td><span class="status pending">Référence non payable</span>${checkoutUrl ? ` <a class="button light" href="${escapeHtml(checkoutUrl)}" target="_blank" rel="noopener noreferrer">Ouvrir PSP</a>` : ""} <button class="button light" type="button" data-copy-ref="${index}">Copier réf.</button> <button class="button danger" type="button" data-delete-payment="${index}">×</button></td></tr>`;
    }).join("") : '<tr><td colspan="4" class="empty">Aucune référence créée.</td></tr>';
    $("escrowList").innerHTML = state.escrows.length ? state.escrows.map((item, index) => `<div class="wallet-row"><div><strong>${escapeHtml(item.description)}</strong><div class="tx-sub">${escapeHtml(item.buyer)} → ${escapeHtml(item.seller)} · Prototype non financé</div></div><div><strong>${format(item.amount)} ${escapeHtml(item.currency)}</strong> <button class="button danger" type="button" data-delete-escrow="${index}">×</button></div></div>`).join("") : '<div class="empty">Aucun dossier de démonstration.</div>';
    $("agroList").innerHTML = state.agro.length ? state.agro.map((item, index) => `<div class="wallet-row agro-row"><div><strong>${escapeHtml(item.commodity)} — ${format(item.quantity)} kg (${escapeHtml(item.region)})</strong><div class="tx-sub">${escapeHtml(item.producer)} · ${escapeHtml(item.id)}</div><div class="hash-full">SHA-256 : ${escapeHtml(item.hash)}</div></div><button class="button danger" type="button" data-delete-lot="${index}">×</button></div>`).join("") : '<div class="empty">Aucun lot enregistré.</div>';
    $("beneficiariesList").innerHTML = publicChannels.map(item => `<div class="wallet-row"><div><strong>${escapeHtml(item.name)}</strong><div class="tx-sub">${escapeHtml(item.channel)} · ${escapeHtml(item.contact)}</div></div><span class="status pending">Non connecté</span></div>`).join("");
    $("platformLinksGrid").innerHTML = platforms.map(item => `<article class="platform-card"><div><strong>${escapeHtml(item.name)}</strong><div class="tx-sub">${escapeHtml(item.desc)}</div></div><a class="button light" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Site du prestataire ↗</a></article>`).join("");
    $("pspName").value = state.config.pspName || "PayPal Commerce";
    $("pspCheckoutUrl").value = state.config.pspCheckoutUrl || "";
    $("apiBaseUrl").value = state.config.apiBaseUrl || "";
    $("setHolding").value = state.config.holding || "TCO Digital Hub";
    $("setBrand").value = state.config.brand || "OKOUMÉ PAY";
    $("setOwner").value = state.config.owner || "TCHIBINDA Chrislain Olsen";
    updateFx();
  };
  const recordTransaction = ({ name, detail, amount, currency, status = "Démo" }) => {
    state.transactions.unshift({ name, detail, amount, currency, status, date: today(), ref: makeId("OKP") });
    return persist();
  };
  const openModal = (title, content) => {
    $("modalTitle").textContent = title;
    $("modalContent").innerHTML = content;
    $("modalBg").classList.add("show");
  };
  const closeModal = () => $("modalBg").classList.remove("show");
  const openEntryModal = () => {
    openModal("Ajouter une opération locale", `<form id="entryForm"><div class="field"><label>Libellé</label><input name="name" maxlength="120" required></div><div class="field"><label>Type</label><select name="type"><option value="in">Entrée (+)</option><option value="out">Sortie (−)</option></select></div><div class="form-grid"><div class="field"><label>Montant de démonstration</label><input name="amount" type="number" step="0.01" min="0.01" required></div><div class="field"><label>Devise</label><select name="currency">${Object.keys(currencies).map(code => `<option>${code}</option>`).join("")}</select></div></div><button class="button" type="submit">Enregistrer localement</button><p class="muted">Cela ne correspond pas à un dépôt ni à un paiement reçu.</p></form>`);
    $("entryForm").addEventListener("submit", event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const amount = Number(fields.get("amount")) * (fields.get("type") === "in" ? 1 : -1);
      if (!Number.isFinite(amount) || amount === 0) return toast("Montant invalide.");
      const item = wallet(fields.get("currency"));
      if (!item) return toast("Devise inconnue.");
      item.balance = Math.max(0, item.balance + amount);
      if (!recordTransaction({ name: fields.get("name"), detail: "Saisie de démonstration locale", amount, currency: item.code })) return;
      closeModal(); render(); toast("Opération locale enregistrée — aucun fonds déplacé.");
    });
    $("btnResetAll").addEventListener("click", () => {
      Object.values(keys).forEach(key => localStorage.removeItem(key));
      location.reload();
    });
  };
  const openPaymentModal = () => {
    openModal("Créer une référence de paiement", `<form id="paymentForm"><div class="field"><label>Description</label><input name="description" maxlength="160" required></div><div class="form-grid"><div class="field"><label>Montant indicatif</label><input name="amount" type="number" min="1" step="0.01" required></div><div class="field"><label>Devise</label><select name="currency"><option>XAF</option><option>EUR</option><option>USD</option></select></div></div><p class="warn">Cette référence n’est pas un lien d’encaissement. Connectez un checkout agréé pour recevoir un paiement.</p><button class="button" type="submit">Créer la référence</button></form>`);
    $("paymentForm").addEventListener("submit", event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      state.payments.unshift({ ref: makeId("PAY"), description: fields.get("description"), amount: Number(fields.get("amount")), currency: fields.get("currency"), checkoutUrl: validPublicUrl(state.config.pspCheckoutUrl) });
      if (!persist()) return;
      closeModal(); render(); toast("Référence locale créée; elle ne peut pas encaisser.");
    });
  };
  const exportCsv = () => {
    const safeCell = value => {
      const text = String(value ?? "");
      return `"${(/^[\s]*[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
    };
    const data = [["Operation", "Date", "Reference", "Status", "Amount", "Currency"], ...state.transactions.map(item => [item.name, item.date, item.ref, item.status, item.amount, item.currency])];
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob(["\ufeff", data.map(row => row.map(safeCell).join(";")).join("\n")], { type: "text/csv;charset=utf-8" }));
    anchor.download = "okoume-pay-transactions.csv";
    anchor.click();
    URL.revokeObjectURL(anchor.href);
  };
  const sha256 = async value => {
    if (!crypto.subtle) throw new Error("Calcul SHA-256 indisponible dans ce contexte. Ouvrez le site sur HTTPS.");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  };

  document.querySelector(".nav").addEventListener("click", event => {
    const button = event.target.closest("button[data-page]");
    if (button) go(button.dataset.page);
  });
  $("menuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));
  $("themeBtn").addEventListener("click", () => {
    const dark = document.body.classList.toggle("dark");
    localStorage.setItem(keys.theme, String(dark));
  });
  if (localStorage.getItem(keys.theme) === "true") document.body.classList.add("dark");
  $("railMobileBtn").addEventListener("click", () => { switchRail("mobile"); go("transfers"); setTransferMode("mobile"); });
  $("railCardBtn").addEventListener("click", () => { switchRail("card"); go("wallets", true); });
  $("btnSwitchToMobile").addEventListener("click", () => { go("transfers"); setTransferMode("mobile"); });
  document.querySelectorAll("[data-transfer-mode]").forEach(button => button.addEventListener("click", () => setTransferMode(button.dataset.transferMode)));
  ["fxAmount", "fxFrom", "fxTo"].forEach(id => $(id).addEventListener("input", updateFx));
  $("modalClose").addEventListener("click", closeModal);
  $("modalBg").addEventListener("click", event => { if (event.target === $("modalBg")) closeModal(); });
  $("langSelect").addEventListener("change", event => {
    if (event.target.value !== "fr") toast("Les traductions seront disponibles dans une prochaine version.");
  });
  document.addEventListener("click", async event => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "entry-modal") openEntryModal();
    if (action === "payment-modal") openPaymentModal();
    if (action === "transfer-modal" || action === "go-transfers") { go("transfers"); setTransferMode("mobile"); }
    if (action === "go-card") { switchRail("card"); go("wallets", true); }
    if (action === "go-connect") go("connect");
    if (action === "go-wallets") go("wallets");
    if (action === "go-transactions") go("transactions");
    if (action === "go-exchange") go("exchange");
    if (action === "go-business") go("business");
    if (action === "go-analytics") go("analytics");
    if (action === "checkout-info") toast("Checkout indisponible avant intégration d’un prestataire.");
    if (action === "subscriptions-info") toast("Abonnements non configurés.");
    if (action === "fx-info") toast("Taux indicatifs uniquement; aucune conversion réelle.");
    if (action === "billing-info") toast("Facturation non connectée à un service.");
    if (action === "export-csv") exportCsv();
    if (action === "reset-local" || action === "reset-all") {
      Object.values(keys).forEach(key => localStorage.removeItem(key));
      location.reload();
    }
  });
  $("walletAdjustForm").addEventListener("submit", event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const item = wallet(fields.get("currency"));
    const balance = Number(fields.get("balance"));
    if (!item || !Number.isFinite(balance) || balance < 0) return toast("Solde ou devise invalide.");
    item.balance = balance;
    if (!persist()) return;
    render(); toast("Solde de démonstration mis à jour localement.");
  });
  $("btnResetWallets").addEventListener("click", () => {
    state.wallets.forEach(item => { item.balance = 0; });
    if (!persist()) return;
    render(); toast("Soldes de démonstration remis à zéro.");
  });
  $("btnClearTx").addEventListener("click", () => {
    state.transactions = [];
    if (!persist()) return;
    render(); toast("Historique local effacé.");
  });
  $("cardProfileForm").addEventListener("submit", event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    state.card = {
      network: String(fields.get("network") || "").replace(/\d+/g, "").slice(0, 60),
      serial: String(fields.get("serial") || "").replace(/\d+/g, "").slice(0, 60),
      last4: String(fields.get("last4") || "").replace(/\D/g, "").slice(-4) || "0000",
      exp: /^(0[1-9]|1[0-2])\/\d{2}$/.test(String(fields.get("exp") || "")) ? String(fields.get("exp")) : ""
    };
    if (!persist()) return;
    render(); toast("Fiche de référence mise à jour; aucun numéro complet stocké.");
  });
  $("transferForm").addEventListener("submit", event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const amount = Number(fields.get("amount"));
    const currency = fields.get("currency");
    if (!Number.isFinite(amount) || amount <= 0 || !currencies[currency]) return toast("Montant ou devise invalide.");
    const bank = fields.get("payMode") === "bank";
    const name = String(fields.get("beneficiary") || "").slice(0, 120);
    const channel = bank ? `Bancaire (${String(fields.get("bankName") || "non configuré").slice(0, 60)})` : String(fields.get("channel") || "Mobile Money");
    const detail = bank ? `${name} · simulation bancaire` : `${name} · ${channel}`;
    if (!recordTransaction({ name: `Simulation ${channel}`, detail, amount: -amount, currency })) return;
    $("transferActionBox").textContent = "Simulation enregistrée localement. Aucun fonds déplacé; aucune donnée bancaire ou de téléphone n’a été conservée.";
    $("transferActionBox").className = "notice";
    event.currentTarget.reset();
    setTransferMode("mobile");
    render(); toast("Simulation enregistrée — aucun transfert réel effectué.");
  });
  $("escrowForm").addEventListener("submit", event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const amount = Number(fields.get("amount"));
    if (!Number.isFinite(amount) || amount <= 0) return toast("Montant invalide.");
    state.escrows.unshift({
      description: String(fields.get("description")).slice(0, 160),
      buyer: String(fields.get("buyer")).slice(0, 100),
      seller: String(fields.get("seller")).slice(0, 100),
      amount, currency: fields.get("currency"), status: "Non financé · Démo"
    });
    if (!persist()) return;
    event.currentTarget.reset(); render(); toast("Dossier local créé; aucun fonds n’est conservé.");
  });
  $("agroForm").addEventListener("submit", async event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    try {
      const id = makeId("LOT");
      const hash = await sha256(`${id}|${fields.get("producer")}|${fields.get("commodity")}|${fields.get("region")}|${fields.get("quantity")}|${Date.now()}`);
      state.agro.unshift({
        id, producer: String(fields.get("producer")).slice(0, 120),
        commodity: fields.get("commodity"), region: String(fields.get("region")).slice(0, 120),
        quantity: Number(fields.get("quantity")), hash
      });
      if (!persist()) return;
      event.currentTarget.reset(); render(); toast("Lot enregistré localement; empreinte calculée.");
    } catch (error) {
      console.error("Échec du calcul SHA-256.", error);
      toast(error.message);
    }
  });
  $("connectForm").addEventListener("submit", async event => {
    event.preventDefault();
    const checkout = $("pspCheckoutUrl").value.trim();
    const apiUrl = $("apiBaseUrl").value.trim();
    if ((checkout && !validPublicUrl(checkout)) || (apiUrl && !validPublicUrl(apiUrl))) return toast("Utilisez des URL HTTPS valides; les identifiants API ne sont pas acceptés.");
    state.config.pspName = $("pspName").value.trim().slice(0, 80) || "PayPal Commerce";
    state.config.pspCheckoutUrl = checkout;
    state.config.apiBaseUrl = apiUrl;
    if (!persist()) return;
    render();
    if (!apiUrl) return toast("URL enregistrées dans ce navigateur. Aucun prestataire connecté.");
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, "")}/api/health`, { method: "GET", mode: "cors" });
      if (!response.ok) throw new Error(`Le backend répond avec le statut ${response.status}.`);
      toast("Backend joignable. Cela ne connecte pas le traitement des paiements.");
    } catch (error) {
      console.error("Vérification du backend impossible.", error);
      toast("URL enregistrées, mais le backend n’est pas joignable depuis cette page.");
    }
  });
  $("profileForm").addEventListener("submit", event => {
    event.preventDefault();
    state.config.holding = $("setHolding").value.trim().slice(0, 120) || "TCO Digital Hub";
    state.config.brand = $("setBrand").value.trim().slice(0, 120) || "OKOUMÉ PAY";
    state.config.owner = $("setOwner").value.trim().slice(0, 120) || "TCHIBINDA Chrislain Olsen";
    if (!persist()) return;
    render(); toast("Profil enregistré localement.");
  });
  $("dateLabel").textContent = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toUpperCase();
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-delete-tx],[data-delete-payment],[data-delete-escrow],[data-delete-lot],[data-copy-ref]");
    if (!button) return;
    if (button.hasAttribute("data-delete-tx")) state.transactions.splice(Number(button.dataset.deleteTx), 1);
    else if (button.hasAttribute("data-delete-payment")) state.payments.splice(Number(button.dataset.deletePayment), 1);
    else if (button.hasAttribute("data-delete-escrow")) state.escrows.splice(Number(button.dataset.deleteEscrow), 1);
    else if (button.hasAttribute("data-delete-lot")) state.agro.splice(Number(button.dataset.deleteLot), 1);
    else if (button.hasAttribute("data-copy-ref")) {
      const item = state.payments[Number(button.dataset.copyRef)];
      if (!item) return;
      navigator.clipboard.writeText(item.ref).then(() => toast("Référence copiée."), error => {
        console.error("Impossible de copier la référence.", error);
        toast(`Référence : ${item.ref}`);
      });
      return;
    }
    if (persist()) render();
  });
  render();
})();

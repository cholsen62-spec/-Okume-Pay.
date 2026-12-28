"use strict";

const state = { user: null, requests: [], view: "overview" };
const byId = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const money = (minor, currency) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency, maximumFractionDigits: ["XAF", "XOF", "RWF"].includes(currency) ? 0 : 2
}).format(minor / (["XAF", "XOF", "RWF"].includes(currency) ? 1 : 100));

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "La requête a échoué.");
  return data;
}

function notify(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove("show"), 3500);
}

function setAuthTab(register) {
  byId("login-form").hidden = register;
  byId("register-form").hidden = !register;
  byId("login-tab").classList.toggle("selected", !register);
  byId("register-tab").classList.toggle("selected", register);
  byId("login-tab").setAttribute("aria-selected", String(!register));
  byId("register-tab").setAttribute("aria-selected", String(register));
}

function renderRequests() {
  if (!state.requests.length) {
    return '<div class="empty">Aucune demande pour le moment. Créez une demande commerciale pour commencer.</div>';
  }
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>LIBELLÉ</th><th>MONTANT</th><th>RÉFÉRENCE</th><th>ÉTAT</th></tr></thead><tbody>${state.requests.map((request) => `
    <tr><td>${escapeHtml(request.description)}</td><td>${money(request.amountMinor, request.currency)}</td>
    <td><button class="link-button" data-copy="${escapeHtml(request.url)}">${escapeHtml(request.id.slice(0, 8).toUpperCase())} · Copier le lien</button></td>
    <td><span class="tag">Non payable</span></td></tr>`).join("")}</tbody></table></div>`;
}

function viewMarkup(view) {
  if (view === "requests") return `
    <section class="panel"><div class="panel-head"><div><h3>Nouvelle demande de paiement</h3><p>Créez une référence et partagez-la. Elle ne permet pas encore d’encaisser.</p></div><span class="tag">SANS PAIEMENT</span></div>
      <form class="request-form" id="request-form">
        <label class="field">Description<input name="description" maxlength="160" required placeholder="Ex. Facture commande #104"></label>
        <label class="field">Montant<input name="amount" type="number" min="1" step="1" required placeholder="Montant en unités mineures"></label>
        <label class="field">Devise<select name="currency"><option>XAF</option><option>XOF</option><option>EUR</option><option>USD</option><option>RWF</option><option>KES</option></select></label>
        <button class="button button-primary" type="submit">Créer la demande ↗</button>
      </form></section>
    <section class="panel"><div class="panel-head"><div><h3>Demandes récentes</h3><p>Liens de référence uniquement — aucun checkout actif.</p></div></div>${renderRequests()}</section>`;
  if (view === "trade") return `
    <div class="trade-grid">
      <article class="trade-card"><small>OKOUME TRADE NETWORK</small><h3>Du producteur au marché.</h3><p>Un espace à construire pour les coopératives, acheteurs et partenaires logistiques au Gabon et en Afrique centrale.</p><span class="tag">Produit en préparation</span></article>
      <article class="panel"><div class="panel-head"><div><h3>Traçabilité des lots</h3><p>Registre de production, qualité et logistique.</p></div></div><span class="tag">Non activé</span></article>
      <article class="panel"><div class="panel-head"><div><h3>Contrats commerciaux</h3><p>Commandes, preuves de livraison et documents d’export.</p></div></div><span class="tag">Non activé</span></article>
    </div>`;
  if (view === "connections") return `
    <section class="panel"><div class="panel-head"><div><h3>Moyens de paiement</h3><p>La disponibilité dépend des contrats, pays desservis et intégrations partenaires.</p></div></div>
      <div class="connection-grid">${[
        ["Cartes bancaires", "Visa · Mastercard", "Partenaire acquéreur requis"],
        ["Mobile Money", "Airtel Money · MTN MoMo", "Contrat opérateur / agrégateur requis"],
        ["Portefeuilles", "PayPal", "Compte marchand et intégration requis"]
      ].map(([name, brands, status]) => `<article class="connection-card"><span class="connection-icon">◇</span><h3>${name}</h3><p>${brands}. Les identifiants et données de carte ne sont jamais collectés dans cette interface.</p><span class="tag">${status}</span></article>`).join("")}</div>
    </section><section class="panel"><h3>Activation sécurisée</h3><p class="muted">Pour activer un moyen de paiement, il faut choisir un prestataire disponible au Gabon, disposer des contrats et comptes marchands correspondants, puis intégrer sa documentation officielle et ses webhooks vérifiés côté serveur.</p></section>`;
  if (view === "settings") return `
    <div class="profile-grid"><section class="panel"><div class="panel-head"><div><h3>Profil de l’espace</h3><p>Informations de connexion</p></div></div>
      <div class="profile-line"><span>Nom</span><strong>${escapeHtml(state.user.name)}</strong></div><div class="profile-line"><span>E-mail</span><strong>${escapeHtml(state.user.email)}</strong></div><div class="profile-line"><span>Portefeuille</span><strong>Non fourni</strong></div></section>
      <section class="panel"><div class="panel-head"><div><h3>Confidentialité & sécurité</h3><p>Principes appliqués à ce MVP.</p></div></div><ul class="security-list"><li>Mot de passe haché côté serveur</li><li>Session HttpOnly, SameSite</li><li>Aucune donnée de carte stockée</li><li>Aucun mouvement de fonds simulé</li></ul></section></div>`;
  return `
    <section class="panel"><div class="panel-head"><div><h3>Demandes récentes</h3><p>Vos références commerciales créées dans cet espace</p></div><button class="button button-quiet" data-view="requests">Tout afficher ↗</button></div>${renderRequests()}</section>
    <div class="connection-grid">
      <article class="connection-card"><span class="connection-icon">↗</span><h3>Préparer un encaissement</h3><p>Créez une demande de paiement et partagez sa référence avec votre client.</p><button class="button button-quiet" data-view="requests">Créer une demande</button></article>
      <article class="connection-card"><span class="connection-icon">◇</span><h3>Connecter un partenaire</h3><p>Les cartes, PayPal et Mobile Money nécessitent une intégration et des contrats.</p><button class="button button-quiet" data-view="connections">Voir les moyens</button></article>
      <article class="connection-card"><span class="connection-icon">⌂</span><h3>Commerce régional</h3><p>Découvrez la feuille de route Okoumé Trade pour les entreprises et coopératives.</p><button class="button button-quiet" data-view="trade">Explorer</button></article>
    </div>`;
}

function renderWorkspace() {
  byId("auth-view").hidden = true;
  byId("workspace").hidden = false;
  byId("logout-button").hidden = false;
  byId("profile-button").textContent = state.user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  byId("welcome-heading").textContent = `Bonjour, ${state.user.name.split(/\s+/)[0]}.`;
  byId("request-count").textContent = String(state.requests.length);
  byId("view-content").innerHTML = viewMarkup(state.view);
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === state.view));
  byId("page-title").textContent = {
    overview: "Vue d’ensemble", requests: "Demandes de paiement", trade: "Commerce & Agro",
    connections: "Connexions de paiement", settings: "Paramètres"
  }[state.view];
  byId("view-content").querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });
  byId("view-content").querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        notify("Lien de référence copié.");
      } catch {
        notify(button.dataset.copy);
      }
    });
  });
  const form = byId("request-form");
  if (form) form.addEventListener("submit", createPaymentRequest);
}

function setView(view) {
  state.view = view;
  renderWorkspace();
}

async function loadWorkspace() {
  const data = await api("/api/dashboard");
  state.user = data.user;
  const requests = await api("/api/payment-requests");
  state.requests = requests.paymentRequests;
  renderWorkspace();
}

async function createPaymentRequest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const currency = fields.get("currency");
  const amount = Number(fields.get("amount"));
  const amountMinor = ["XAF", "XOF", "RWF"].includes(currency) ? amount : Math.round(amount * 100);
  try {
    await api("/api/payment-requests", {
      method: "POST",
      body: JSON.stringify({ description: fields.get("description"), amountMinor, currency })
    });
    state.requests = (await api("/api/payment-requests")).paymentRequests;
    renderWorkspace();
    notify("Demande créée. Elle ne peut pas encore recevoir de paiement.");
  } catch (error) {
    notify(error.message);
  }
}

async function submitAuth(event, register) {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const payload = Object.fromEntries(fields.entries());
  try {
    await api(register ? "/api/auth/register" : "/api/auth/login", {
      method: "POST", body: JSON.stringify(payload)
    });
    form.reset();
    await loadWorkspace();
  } catch (error) {
    notify(error.message);
  }
}

byId("login-tab").addEventListener("click", () => setAuthTab(false));
byId("register-tab").addEventListener("click", () => setAuthTab(true));
byId("login-form").addEventListener("submit", (event) => submitAuth(event, false));
byId("register-form").addEventListener("submit", (event) => submitAuth(event, true));
byId("logout-button").addEventListener("click", async () => {
  try {
    await api("/api/auth/logout", { method: "POST" });
    state.user = null;
    state.requests = [];
    byId("workspace").hidden = true;
    byId("auth-view").hidden = false;
    byId("logout-button").hidden = true;
    setAuthTab(false);
  } catch (error) {
    notify(error.message);
  }
});
document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
byId("menu-button").addEventListener("click", () => byId("sidebar").classList.toggle("open"));
byId("profile-button").addEventListener("click", () => {
  if (state.user) setView("settings");
});
byId("today-label").textContent = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toUpperCase();
byId("year").textContent = String(new Date().getFullYear());

api("/api/me").then((data) => data.user ? loadWorkspace() : null).catch(() => {
  byId("auth-view").hidden = false;
  byId("workspace").hidden = true;
});

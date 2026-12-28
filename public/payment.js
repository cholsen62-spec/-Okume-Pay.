"use strict";

const title = document.getElementById("payment-title");
const amount = document.getElementById("payment-amount");
const notice = document.getElementById("payment-notice");
const token = window.location.pathname.split("/").filter(Boolean).at(-1);

fetch(`/api/payment-requests/${encodeURIComponent(token)}`)
  .then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Demande introuvable.");
    return data;
  })
  .then(({ paymentRequest, notice: paymentNotice }) => {
    title.textContent = paymentRequest.description;
    amount.textContent = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: paymentRequest.currency,
      maximumFractionDigits: ["XAF", "XOF", "RWF"].includes(paymentRequest.currency) ? 0 : 2
    }).format(paymentRequest.amountMinor / (["XAF", "XOF", "RWF"].includes(paymentRequest.currency) ? 1 : 100));
    notice.textContent = paymentNotice;
  })
  .catch((error) => {
    title.textContent = "Demande introuvable";
    amount.textContent = "—";
    notice.textContent = error.message;
  });

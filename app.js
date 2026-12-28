"use strict";

const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const initialWallets=[
 {code:"XAF",name:"Franc CFA BEAC",balance:1250000,symbol:"FCFA"},
 {code:"EUR",name:"Euro",balance:850,symbol:"€"},
 {code:"USD",name:"Dollar américain",balance:1200,symbol:"$"},
 {code:"RWF",name:"Franc rwandais",balance:450000,symbol:"FRw"},
 {code:"KES",name:"Shilling kényan",balance:25000,symbol:"KES"}
];
const initialTx=[
 {name:"Paiement marchand",detail:"Boutique partenaire · Exemple",date:"28 déc. 2026",ref:"OKP-2026-0012",status:"Terminé",amount:-45000,currency:"XAF"},
 {name:"Transfert reçu",detail:"Portefeuille · Exemple",date:"27 déc. 2026",ref:"OKP-2026-0011",status:"Terminé",amount:125000,currency:"XAF"},
 {name:"Conversion indicative",detail:"XAF vers EUR · Exemple",date:"26 déc. 2026",ref:"OKP-2026-0010",status:"Terminé",amount:-25000,currency:"XAF"},
 {name:"Crédit de démonstration",detail:"Opération fictive",date:"25 déc. 2026",ref:"OKP-2026-0009",status:"Terminé",amount:75000,currency:"XAF"}
];
let wallets=JSON.parse(localStorage.getItem("okp_wallets")||"null")||initialWallets;
let transactions=JSON.parse(localStorage.getItem("okp_tx")||"null")||initialTx;
let payments=JSON.parse(localStorage.getItem("okp_payments")||"[]");
let escrows=JSON.parse(localStorage.getItem("okp_escrows")||"[]");
const rates={XAF:1,EUR:655.957,USD:605,RWF:0.46,KES:4.65};
const fmt=(n)=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(n);
function save(){localStorage.setItem("okp_wallets",JSON.stringify(wallets));localStorage.setItem("okp_tx",JSON.stringify(transactions));localStorage.setItem("okp_payments",JSON.stringify(payments));localStorage.setItem("okp_escrows",JSON.stringify(escrows))}
function notify(msg){let t=document.getElementById("toast");t.textContent=msg;t.style.display="block";clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>t.style.display="none",3200)}
function go(page){document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));document.getElementById(page).classList.add("active");document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===page));let label=document.querySelector(`[data-page="${page}"]`);document.getElementById("pageTitle").textContent=label?label.textContent.trim():"OKOUME PAY";document.getElementById("sidebar").classList.remove("open");render()}
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
document.getElementById("menuBtn").onclick=()=>document.getElementById("sidebar").classList.toggle("open");
document.getElementById("themeBtn").onclick=()=>{document.body.classList.toggle("dark");localStorage.setItem("okp_dark",document.body.classList.contains("dark"))};
if(localStorage.getItem("okp_dark")==="true")document.body.classList.add("dark");
function render(){
 const x=wallets.find(w=>w.code==="XAF");
 document.getElementById("totalBalance").textContent=fmt(x.balance);
 document.getElementById("heroBalance").textContent=fmt(x.balance)+" FCFA";
 document.getElementById("txCount").textContent=transactions.length;
 document.getElementById("analyticsCount").textContent=transactions.length;
 document.getElementById("miniWallets").innerHTML=wallets.slice(0,4).map(walletHTML).join("");
 document.getElementById("walletCards").innerHTML=wallets.map(w=>`<div class="card"><div class="stat-top">${esc(w.code)}<span class="stat-icon">◉</span></div><div class="stat-value">${fmt(w.balance)}</div><div class="muted">${esc(w.name)}</div></div>`).join("");
 document.getElementById("walletDetails").innerHTML=wallets.map(walletHTML).join("");
 document.getElementById("recentRows").innerHTML=transactions.slice(0,5).map(txHTML).join("");
 document.getElementById("allRows").innerHTML=transactions.map(t=>`<tr><td><div class="tx-title">${esc(t.name)}</div><div class="tx-sub">${esc(t.detail||"")}</div></td><td>${esc(t.date)}</td><td>${esc(t.ref)}</td><td><span class="status">${esc(t.status)}</span></td><td class="${t.amount>=0?'amount-in':'amount-out'}">${t.amount>=0?"+":"−"}${fmt(Math.abs(t.amount))} ${esc(t.currency)}</td></tr>`).join("");
 document.getElementById("paymentRows").innerHTML=payments.length?payments.map(p=>`<tr><td>${esc(p.ref)}</td><td>${esc(p.description)}</td><td>${fmt(p.amount)} ${esc(p.currency)}</td><td><button class="button light" data-copy="${esc(p.link)}">Copier lien</button></td></tr>`).join(""):'<tr><td colspan="4" class="empty">Aucun lien créé.</td></tr>';
 document.getElementById("paymentRows").querySelectorAll("button[data-copy]").forEach(btn=>btn.onclick=()=>copyText(btn.dataset.copy));
 document.getElementById("escrowList").innerHTML=escrows.length?escrows.map(e=>`<div class="wallet-row"><div><strong>${esc(e.description)}</strong><div class="tx-sub">${esc(e.buyer)} → ${esc(e.seller)}</div></div><div style="text-align:right"><strong>${fmt(e.amount)} XAF</strong><div class="tx-sub"><span class="status pending">Démo · Non financé</span></div></div></div>`).join(""):'<div class="empty">Aucun dossier pour le moment.</div>';
 document.getElementById("fxCurrencies").innerHTML=wallets.map(walletHTML).join("");
 drawChart();calcFX();
}
function walletHTML(w){return `<div class="wallet-row"><div class="currency"><div class="coin">${esc(w.code)}</div><div><strong>${esc(w.name)}</strong><small>Portefeuille ${esc(w.code)}</small></div></div><div class="wallet-amount">${fmt(w.balance)} ${esc(w.symbol)}</div></div>`}
function txHTML(t){return `<tr><td><div class="tx-title">${esc(t.name)}</div><div class="tx-sub">${esc(t.detail||"")}</div></td><td>${esc(t.date)}</td><td><span class="status">${esc(t.status)}</span></td><td class="${t.amount>=0?'amount-in':'amount-out'}">${t.amount>=0?"+":"−"}${fmt(Math.abs(t.amount))} ${esc(t.currency)}</td></tr>`}
function today(){return new Date().toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"})}
function reference(){return "OKP-"+crypto.randomUUID().slice(0,8).toUpperCase()}
function addTx(name,detail,amount,currency){transactions.unshift({name,detail,date:today(),ref:reference(),status:"Démo",amount,currency});save();render()}
document.getElementById("transferForm").addEventListener("submit",e=>{e.preventDefault();let f=new FormData(e.target),amount=Number(f.get("amount")),currency=f.get("currency"),w=wallets.find(x=>x.code===currency);if(!w||amount<=0)return;if(w.balance<amount){notify("Solde de démonstration insuffisant.");return}w.balance-=amount;addTx("Transfert simulé","Vers "+f.get("beneficiary"),-amount,currency);e.target.reset();notify("Simulation enregistrée. Aucun transfert réel effectué.")});
function openModal(type){let title="",html="";
 if(type==="transfer"){title="Nouveau transfert";html='<p class="muted">Rendez-vous dans la section Transferts pour remplir le formulaire complet.</p><button class="button" id="goTransferBtn">Ouvrir les transferts</button>'}
 if(type==="payment"){title="Créer un lien de paiement";html=`<form id="paymentForm"><div class="field"><label>Description</label><input name="description" required placeholder="Facture / commande"></div><div class="form-grid"><div class="field"><label>Montant</label><input name="amount" type="number" min="1" required></div><div class="field"><label>Devise</label><select name="currency"><option>XAF</option><option>EUR</option><option>USD</option></select></div></div><button class="button" type="submit">Générer le lien de démo</button></form>`}
 document.getElementById("modalTitle").textContent=title;document.getElementById("modalContent").innerHTML=html;document.getElementById("modalBg").classList.add("show");
 let gt=document.getElementById("goTransferBtn");if(gt)gt.onclick=()=>{closeModal();go("transfers")};
 let form=document.getElementById("paymentForm");if(form)form.onsubmit=e=>{e.preventDefault();let f=new FormData(form),origin=location.origin==="null"?"https://okoumepay.demo":location.origin,p={description:f.get("description"),amount:Number(f.get("amount")),currency:f.get("currency"),ref:reference(),link:origin+"/demo-payment/"+reference()};payments.unshift(p);save();closeModal();render();notify("Lien de démonstration créé.")};
}
function closeModal(){document.getElementById("modalBg").classList.remove("show")}
document.getElementById("modalBg").addEventListener("click",e=>{if(e.target.id==="modalBg")closeModal()});
document.getElementById("escrowForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);escrows.unshift({description:f.get("description"),buyer:f.get("buyer"),seller:f.get("seller"),amount:Number(f.get("amount"))});save();render();e.target.reset();notify("Dossier de démonstration créé.")};
function calcFX(){let amount=Number(document.getElementById("fxAmount").value)||0,from=document.getElementById("fxFrom").value,to=document.getElementById("fxTo").value;let result=amount*rates[from]/rates[to];document.getElementById("fxResult").textContent=fmt(result)+" "+to;document.getElementById("fxRate").textContent="1 "+from+" ≈ "+fmt(rates[from]/rates[to])+" "+to+" · taux fictif"}
["fxAmount","fxFrom","fxTo"].forEach(id=>document.getElementById(id).addEventListener("input",calcFX));
function drawChart(){let values=[35,48,40,65,52,78,60,88,72,95,70,83],months=["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Août","Sep","Oct","Nov","Déc"];document.getElementById("chart").innerHTML=values.map((v,i)=>`<div class="bar-wrap"><div class="bar" style="height:${v}%"></div><small>${months[i]}</small></div>`).join("")}
function copyText(text){if(navigator.clipboard){navigator.clipboard.writeText(text).then(()=>notify("Lien copié."))}else notify(text)}
function exportCSV(){let rows=[["Operation","Date","Reference","Status","Amount","Currency"],...transactions.map(t=>[t.name,t.date,t.ref,t.status,t.amount,t.currency])];let csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(";")).join("\n");let a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download="okoume-pay-transactions.csv";a.click();URL.revokeObjectURL(a.href);notify("Export CSV téléchargé.");}
document.getElementById("dateLabel").textContent=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).toUpperCase();
render();

document.addEventListener("click",(event)=>{
 const action=event.target.closest("[data-action]")?.dataset.action;
 if(!action)return;
 const actions={
  "notifications":()=>notify("Aucune nouvelle notification."),
  "transfer-modal":()=>openModal("transfer"),
  "payment-modal":()=>openModal("payment"),
  "go-wallets":()=>go("wallets"),
  "go-transactions":()=>go("transactions"),
  "go-exchange":()=>go("exchange"),
  "go-business":()=>go("business"),
  "go-analytics":()=>go("analytics"),
  "checkout-info":()=>notify("Module Checkout : intégration prestataire requise."),
  "subscriptions-info":()=>notify("Abonnements : fonctionnalité à connecter à un prestataire."),
  "export-csv":()=>exportCSV(),
  "fx-info":()=>notify("La conversion réelle nécessite un prestataire FX agréé."),
  "billing-info":()=>notify("La facturation sera activée dans le module serveur."),
  "reset-local":()=>{localStorage.clear();location.reload()},
  "close-modal":()=>closeModal()
 };
 actions[action]?.();
});

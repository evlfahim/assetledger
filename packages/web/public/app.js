const state = { ledger: null, log: null, verify: null };

const $ = (id) => document.getElementById(id);

async function load() {
  const res = await fetch("/api/ledger");
  if (!res.ok) throw new Error(await res.text());
  const data = await res.json();
  state.ledger = data.ledger;
  state.log = data.log;
  populateLicenseFilter();
  render();
}

function populateLicenseFilter() {
  const sel = $("f-license");
  const licenses = [...new Set(state.ledger.assets.map((a) => a.license))].sort();
  sel.innerHTML = '<option value="">All licenses</option>' + licenses.map((l) => `<option>${escapeHtml(l)}</option>`).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function filtered() {
  const q = $("search").value.trim().toLowerCase();
  const license = $("f-license").value;
  const fidelity = $("f-fidelity").value;
  const decision = $("f-decision").value;
  const aiOnly = $("f-ai").checked;
  return state.ledger.assets.filter((a) => {
    if (license && a.license !== license) return false;
    if (fidelity && a.fidelity !== fidelity) return false;
    if (decision === "none" && a.decision) return false;
    if (decision && decision !== "none" && a.decision !== decision) return false;
    if (aiOnly && !a.ai_generated) return false;
    if (q) {
      const hay = `${a.id} ${a.path} ${a.source ?? ""} ${a.kind ?? ""} ${a.license}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function render() {
  const list = filtered();
  const el = $("assets");
  if (!list.length) { el.innerHTML = '<div class="empty">No assets match filters.</div>'; }
  else {
    el.innerHTML = list.map((a) => `
      <div class="card" data-id="${escapeHtml(a.id)}">
        <div class="card-head"><h3>${escapeHtml(a.id)}</h3></div>
        <div class="badges">
          <span class="badge">${escapeHtml(a.license)}</span>
          <span class="badge">${escapeHtml(a.fidelity)}</span>
          ${a.ai_generated ? '<span class="badge ai">AI</span>' : ""}
          ${a.decision ? `<span class="badge decision-${a.decision}">${a.decision}</span>` : ""}
        </div>
        <div class="card-meta">${escapeHtml(a.path)}${a.kind ? " · " + escapeHtml(a.kind) : ""}${a.source ? " · " + escapeHtml(a.source) : ""}</div>
        ${a.rationale ? `<div class="card-meta">“${escapeHtml(a.rationale)}”${a.reviewer ? " — " + escapeHtml(a.reviewer) : ""}${a.date ? " (" + escapeHtml(a.date) + ")" : ""}</div>` : ""}
        <div class="card-actions">
          <button class="small" data-act="accepted">Accept</button>
          <button class="small" data-act="rejected">Reject</button>
          <button class="small" data-act="replaced">Replace</button>
        </div>
      </div>`).join("");
    el.querySelectorAll("button[data-act]").forEach((btn) => {
      btn.addEventListener("click", () => decide(btn.closest(".card").dataset.id, btn.dataset.act));
    });
  }
  renderLog();
}

function renderLog() {
  const tbody = document.querySelector("#log tbody");
  const entries = [...(state.log?.entries ?? [])].reverse();
  tbody.innerHTML = entries.map((e) => `<tr><td>${escapeHtml(e.date)}</td><td>${escapeHtml(e.decision)}</td><td>${escapeHtml(e.asset_id)}</td><td>${escapeHtml(e.reviewer ?? "")}</td><td>${escapeHtml(e.rationale ?? "")}</td></tr>`).join("") || '<tr><td colspan="5" class="empty">No decisions yet.</td></tr>';
}

async function decide(assetId, decision) {
  const rationale = prompt(`Rationale for ${decision} (optional):`, "") ?? "";
  const reviewer = prompt("Reviewer (optional):", "") ?? "";
  let res;
  try {
    res = await fetch("/api/decide", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ assetId, decision, rationale, reviewer }) });
  } catch (e) { alert("Failed: " + e.message); return; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { alert("Failed: " + (data.error || res.statusText)); return; }
  if (data.issues && data.issues.length) alert("Recorded, but consistency issues:\n" + data.issues.join("\n"));
  await load();
}

async function verify() {
  $("verify-btn").disabled = true;
  $("verify-btn").textContent = "Verifying…";
  try {
    const res = await fetch("/api/verify", { method: "POST" });
    const report = await res.json();
    state.verify = report;
    $("verify-summary").textContent = `${report.passed} pass · ${report.warned} warn · ${report.failed} fail`;
    $("verify-summary").style.color = report.failed ? "#f08a94" : report.warned ? "#e7c86e" : "#6ee7a0";
    const box = $("verify-report");
    box.classList.remove("hidden");
    box.innerHTML = `<strong>${report.ok ? "PASS" : "FAIL"}</strong> — ${report.total} checks (${report.passed} pass / ${report.warned} warn / ${report.failed} fail)<ul>${report.checks.filter((c) => c.status !== "pass").map((c) => `<li class="${c.status}">[${c.check}] ${escapeHtml(c.assetId)}: ${escapeHtml(c.message)}</li>`).join("")}</ul>`;
  } finally {
    $("verify-btn").disabled = false;
    $("verify-btn").textContent = "Verify";
  }
}

$("verify-btn").addEventListener("click", verify);
["search", "f-license", "f-fidelity", "f-decision", "f-ai"].forEach((id) => $(id).addEventListener("input", render));
$("f-ai").addEventListener("change", render);

load().catch((e) => { $("assets").innerHTML = `<div class="empty">Failed to load ledger: ${escapeHtml(e.message)}</div>`; });

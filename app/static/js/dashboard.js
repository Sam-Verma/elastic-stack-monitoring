/* ==========================================================================
   Elastic Stack Monitoring Dashboard - JavaScript
   ========================================================================== */

const API_BASE = "/api/v1";

const Auth = {
  getToken() { return localStorage.getItem('es_monitor_token'); },
  getUser() { return localStorage.getItem('es_monitor_user') || 'user'; },
  setToken(t, u) { localStorage.setItem('es_monitor_token', t); localStorage.setItem('es_monitor_user', u); },
  clear() { localStorage.removeItem('es_monitor_token'); localStorage.removeItem('es_monitor_user'); },
  isLoggedIn() { return !!this.getToken(); },
  logout() { this.clear(); window.location.href = '/login'; },
  authHeaders() { const t = this.getToken(); return t ? { 'Authorization': 'Bearer ' + t } : {}; },
};

const Utils = {
  async fetchJSON(path) {
    const resp = await fetch(API_BASE + path, { headers: Auth.authHeaders() });
    if (resp.status === 401) { Auth.logout(); throw new Error("Session expired"); }
    if (!resp.ok) {
      let detail = resp.statusText;
      try { const b = await resp.json(); detail = b.detail || b.message || JSON.stringify(b); } catch (_) {}
      throw new Error(detail);
    }
    const json = await resp.json();
    if (json.success === false) throw new Error(json.message || "API failure");
    return json.data;
  },
  async postJSON(path, body) {
    const opts = { method: "POST", headers: Auth.authHeaders() };
    if (body !== undefined && body !== null) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const resp = await fetch(API_BASE + path, opts);
    if (resp.status === 401) { Auth.logout(); throw new Error("Session expired"); }
    if (!resp.ok) {
      let detail = resp.statusText;
      try { const b = await resp.json(); detail = b.detail || b.message || JSON.stringify(b); } catch (_) {}
      throw new Error(detail);
    }
    const json = await resp.json();
    if (json.success === false) throw new Error(json.message || "API failure");
    return json.data;
  },
  async deleteJSON(path) {
    const resp = await fetch(API_BASE + path, { method: "DELETE", headers: Auth.authHeaders() });
    if (resp.status === 401) { Auth.logout(); throw new Error("Session expired"); }
    if (!resp.ok) {
      let detail = resp.statusText;
      try { const b = await resp.json(); detail = b.detail || b.message || JSON.stringify(b); } catch (_) {}
      throw new Error(detail);
    }
    const json = await resp.json();
    if (json.success === false) throw new Error(json.message || "API failure");
    return json.data;
  },
  formatBytes(b) {
    if (b === null || b === undefined) return "—";
    if (typeof b === "string") { b = parseInt(b, 10); if (isNaN(b)) return "—"; }
    if (b === 0) return "0 B";
    const u = ["B", "KB", "MB", "GB", "TB", "PB"];
    const i = Math.floor(Math.log(b) / Math.log(1024));
    return (b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1) + " " + u[i];
  },
  formatNumber(n) {
    if (n === null || n === undefined) return "—";
    if (typeof n === "string") { n = parseInt(n, 10); if (isNaN(n)) return "—"; }
    return n.toLocaleString();
  },
  formatDuration(ms) {
    if (ms === null || ms === undefined || isNaN(ms)) return "—";
    if (ms < 1000) return Math.round(ms) + "ms";
    const s = ms / 1000; if (s < 60) return s.toFixed(1) + "s";
    const m = s / 60; if (m < 60) return m.toFixed(1) + "m";
    const h = m / 60; if (h < 24) return h.toFixed(1) + "h";
    return (h / 24).toFixed(1) + "d";
  },
  formatUptime(ms) { return ms ? Utils.formatDuration(ms) : "—"; },
  relativeTime(ep) {
    if (!ep) return "—";
    const d = Date.now() - ep;
    if (d < 60000) return Math.floor(d / 1000) + "s ago";
    if (d < 3600000) return Math.floor(d / 60000) + "m ago";
    if (d < 86400000) return Math.floor(d / 3600000) + "h ago";
    return Math.floor(d / 86400000) + "d ago";
  },
  truncate(s, l) { if (!s) return "—"; return s.length <= l ? s : s.substring(0, l) + "…"; },
  escapeHtml(s) { if (s === null || s === undefined) return ""; const d = document.createElement("div"); d.textContent = String(s); return d.innerHTML; },
  jsonHighlight(o) {
    let j = JSON.stringify(o, null, 2).replace(/\x26/g, "\x26amp;").replace(/</g, "\x26lt;").replace(/>/g, "\x26gt;");
    return j.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, function (m) {
      let c = "text-yellow";
      if (/^"/.test(m)) c = /:$/.test(m) ? "text-blue" : "text-green";
      else if (/true|false/.test(m)) c = "text-purple";
      else if (/null/.test(m)) c = "text-tertiary";
      return '<span class="' + c + '">' + m + "</span>";
    });
  },
};

const Toast = {
  show(msg, type, dur) {
    type = type || "info"; dur = dur || 4000;
    const c = document.getElementById("toastContainer");
    const t = document.createElement("div"); t.className = "toast " + type;
    const ic = { success: "✓", error: "✕", warning: "⚠", info: "ℹ" };
    t.innerHTML = '<span class="toast-icon">' + (ic[type] || ic.info) + "</span><span>" + Utils.escapeHtml(msg) + "</span>";
    c.appendChild(t);
    setTimeout(function () { t.style.opacity = "0"; t.style.transform = "translateX(100%)"; t.style.transition = "all 0.3s ease"; setTimeout(function () { t.remove(); }, 300); }, dur);
  },
  success(m, d) { Toast.show(m, "success", d); },
  error(m, d) { Toast.show(m, "error", d || 6000); },
  warning(m, d) { Toast.show(m, "warning", d); },
  info(m, d) { Toast.show(m, "info", d); },
};

const Modal = {
  show(title, body, footer) {
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = body || "";
    document.getElementById("modalFooter").innerHTML = footer || "";
    document.getElementById("modalOverlay").classList.add("active");
  },
  hide() { document.getElementById("modalOverlay").classList.remove("active"); },
  confirm(title, message) {
    return new Promise(function (resolve, reject) {
      Modal.show(title, '<div class="confirm-dialog"><p class="confirm-message">'
        + Utils.escapeHtml(message || "Are you sure?") + '</p></div>',
        '<button class="btn" onclick="Modal._confirmReject()">Cancel</button> '
        + '<button class="btn btn-danger" onclick="Modal._confirmResolve()">Confirm</button>');
      Modal._confirmResolve = function () { Modal.hide(); resolve(true); };
      Modal._confirmReject = function () { Modal.hide(); reject(new Error("cancelled")); };
    });
  },
};

var Theme = {
  cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); },
  current() { return document.documentElement.getAttribute("data-theme") || "dark"; },
  apply(t) { document.documentElement.setAttribute("data-theme", t); try { localStorage.setItem("es_theme", t); } catch (e) { } },
  toggle() { var n = this.current() === "light" ? "dark" : "light"; this.apply(n); return n; }
};

var ChartTheme = {
  get textColor() { return Theme.cssVar("--text-secondary"); },
  get gridColor() { return Theme.cssVar("--chart-grid"); },
  get palette() {
    return Theme.current() === "light"
      ? ["#0969da", "#1a7f37", "#9a6700", "#cf222e", "#8250df", "#1b7c83", "#bc4c00", "#bf3989"]
      : ["#58a6ff", "#3fb950", "#d29922", "#f85149", "#bc8cff", "#39c5cf", "#db6d28", "#f778ba"];
  },
  base() {
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: this.textColor, font: { size: 11 } } }, tooltip: { backgroundColor: Theme.cssVar("--bg-card"), borderColor: Theme.cssVar("--border-default"), borderWidth: 1, titleColor: Theme.cssVar("--text-primary"), bodyColor: Theme.cssVar("--text-secondary") } },
      scales: { x: { ticks: { color: this.textColor, font: { size: 10 } }, grid: { color: this.gridColor } }, y: { ticks: { color: this.textColor, font: { size: 10 } }, grid: { color: this.gridColor } } },
    };
  },
};

var Charts = {
  inst: {},
  destroy(n) { if (this.inst[n]) { this.inst[n].destroy(); delete this.inst[n]; } },
  create(n, id, cfg) { this.destroy(n); const c = document.getElementById(id); if (!c) return null; this.inst[n] = new Chart(c, cfg); return this.inst[n]; },
};

var Cache = { health: null, clusterInfo: null, clusterStats: null, nodesInfo: null, nodesStats: null, indicesStats: null, indicesCat: null, shards: null, allocation: null, unassigned: null, jvm: null, tasks: null, repositories: null, snapshots: null, snapshotStatus: null, templates: null, pendingTasks: null, trendData: { labels: [], docs: [], size: [] }, catData: null };

var CAT_TABS = [
  { id: "health", label: "Health", path: "/cat/health", cols: ["epoch","timestamp","cluster","status","node.total","node.data","shards","pri","relo","init","unassign","pending_tasks","max_task_wait_time","active_shards_percent"] },
  { id: "nodes", label: "Nodes", path: "/cat/nodes?bytes=b", cols: ["name","ip","heap.percent","ram.percent","cpu","load_1m","disk.used_percent","node.role","master","uptime"] },
  { id: "aliases", label: "Aliases", path: "/cat/aliases", cols: ["alias","index","filter","routing.index","routing.search","is_write_index"] },
  { id: "thread_pool", label: "Thread Pool", path: "/cat/thread_pool", cols: ["node_name","name","active","queue","rejected","completed","core","max"] },
  { id: "plugins", label: "Plugins", path: "/cat/plugins", cols: ["name","component","version","description","java_version","extended_plugins"] },
  { id: "pending_tasks", label: "Pending Tasks", path: "/cat/pending_tasks", cols: ["insertOrder","timeInQueue","priority","source"] },
  { id: "master", label: "Master", path: "/cat/master", cols: ["id","host","ip","node"] },
  { id: "nodeattrs", label: "Node Attrs", path: "/cat/nodeattrs", cols: ["node","host","ip","attr","value"] },
  { id: "repositories", label: "Repositories", path: "/cat/repositories", cols: ["id","type"] },
  { id: "snapshots", label: "Snapshots", path: "/cat/snapshots", cols: ["id","repository","status","start_time","duration","indices","failed_shards","total_shards","reason"] },
  { id: "tasks", label: "Tasks", path: "/cat/tasks", cols: ["id","action","node_name","type","start_time","running_time","description"] },
  { id: "templates", label: "Templates", path: "/cat/templates", cols: ["name","index_patterns","order","version","composed_of"] },
  { id: "fielddata", label: "Fielddata", path: "/cat/fielddata?bytes=b", cols: ["node_name","host","ip","field","size"] },
  { id: "count", label: "Count", path: "/cat/count", cols: ["epoch","timestamp","count"] },
];

var Dashboard = {
  currentSection: "overview", refreshTimer: null, refreshInterval: 10,

  init() {
    if (!Auth.isLoggedIn()) { window.location.href = "/login"; return; }
    document.body.dataset.section = this.currentSection;
    this.restoreSidebarState(); this.bindEvents(); this.updateUserDisplay(); this.updateThemeToggle(); this.startAutoRefresh(); this.refreshAll();
  },

  updateUserDisplay() {
    const el = document.getElementById("currentUser");
    if (el) el.textContent = Auth.getUser();
  },

  updateThemeToggle() {
    var icon = document.getElementById("themeToggleIcon");
    var btn = document.getElementById("themeToggleBtn");
    var t = Theme.current();
    if (icon) icon.textContent = t === "light" ? "☾" : "☀";
    if (btn) btn.title = t === "light" ? "Switch to dark theme" : "Switch to light theme";
  },

  toggleTheme() {
    Theme.toggle();
    this.updateThemeToggle();
    // Re-render the current section so charts pick up the new theme colors.
    this.loadSectionData(this.currentSection);
  },

  bindEvents() {
    const self = this;
    document.querySelectorAll(".nav-item").forEach(function (b) { b.addEventListener("click", function () { self.switchSection(b.dataset.section); }); });
    document.getElementById("refreshBtn").addEventListener("click", function () { self.refreshAll(); });
    document.getElementById("refreshInterval").addEventListener("change", function (e) { self.refreshInterval = parseInt(e.target.value, 10); self.startAutoRefresh(); });
    document.getElementById("modalClose").addEventListener("click", function () { Modal.hide(); });
    document.getElementById("modalOverlay").addEventListener("click", function (e) { if (e.target.id === "modalOverlay") Modal.hide(); });
    document.getElementById("settingsBtn").addEventListener("click", function () { self.showSettings(); });
    var tt = document.getElementById("themeToggleBtn"); if (tt) tt.addEventListener("click", function () { self.toggleTheme(); });
    const lo = document.getElementById("logoutBtn"); if (lo) lo.addEventListener("click", function () { Auth.logout(); });
    const la = document.getElementById("loadAllocationBtn"); if (la) la.addEventListener("click", function () { self.loadAllocationExplain(); });
    const rt = document.getElementById("refreshTasksBtn"); if (rt) rt.addEventListener("click", function () { self.loadTasks(); });
    const ns = document.getElementById("nodeSearch"); if (ns) ns.addEventListener("input", function () { self.renderNodesTable(); });
    const is = document.getElementById("indexSearch"); if (is) is.addEventListener("input", function () { self.renderIndicesTable(); });
    const ihf = document.getElementById("indexHealthFilter"); if (ihf) ihf.addEventListener("change", function () { self.renderIndicesTable(); });
    const ss = document.getElementById("shardSearch"); if (ss) ss.addEventListener("input", function () { self.renderShardsTable(); });
    const ts = document.getElementById("taskSearch"); if (ts) ts.addEventListener("input", function () { self.renderTasksTable(null); });
    const jns = document.getElementById("jvmNodeSelect"); if (jns) jns.addEventListener("change", function () { self.renderJVM(); });
    const cs = document.getElementById("catSearch"); if (cs) cs.addEventListener("input", function () { self.filterCatTable(); });
    const rcb = document.getElementById("refreshCatBtn"); if (rcb) rcb.addEventListener("click", function () { self.loadCatApi(); });
    const st = document.getElementById("sidebarToggle"); if (st) st.addEventListener("click", function () { self.toggleSidebar(); });
    const hb = document.getElementById("hamburgerBtn"); if (hb) hb.addEventListener("click", function () { self.toggleSidebar(); });
    const so = document.getElementById("sidebarOverlay"); if (so) so.addEventListener("click", function () { self.toggleSidebar(); });
  },

  restoreSidebarState() {
    if (localStorage.getItem("es_sidebar_collapsed") === "true") {
      var sb = document.querySelector(".sidebar"), mc = document.querySelector(".main-content");
      if (sb) sb.classList.add("collapsed");
      if (mc) mc.classList.add("sidebar-collapsed");
      var btn = document.getElementById("sidebarToggle");
      if (btn) btn.textContent = "›";
    }
  },

  toggleSidebar() {
    var sb = document.querySelector(".sidebar"), mc = document.querySelector(".main-content");
    if (!sb) return;
    if (window.innerWidth <= 768) {
      sb.classList.toggle("mobile-open");
      var ov = document.getElementById("sidebarOverlay");
      if (ov) ov.classList.toggle("active");
    } else {
      sb.classList.toggle("collapsed");
      if (mc) mc.classList.toggle("sidebar-collapsed");
      localStorage.setItem("es_sidebar_collapsed", sb.classList.contains("collapsed"));
      var btn = document.getElementById("sidebarToggle");
      if (btn) btn.textContent = sb.classList.contains("collapsed") ? "›" : "‹";
    }
  },

  updateLastRefreshed() {
    var el = document.getElementById("lastRefreshed");
    if (el) el.textContent = "Updated " + new Date().toLocaleTimeString();
  },

  switchSection(s) {
    this.currentSection = s;
    document.body.dataset.section = s;
    document.querySelectorAll(".page-section").forEach(function (x) { x.classList.remove("active"); });
    const el = document.getElementById("section-" + s); if (el) el.classList.add("active");
    document.querySelectorAll(".nav-item").forEach(function (x) { x.classList.remove("active"); });
    const nb = document.querySelector('.nav-item[data-section="' + s + '"]'); if (nb) nb.classList.add("active");
    const titles = { overview: "Overview", cluster: "Cluster", nodes: "Nodes", indices: "Indices", shards: "Shards", jvm: "JVM", tasks: "Tasks", snapshots: "Snapshots", cat: "Cat API" };
    document.getElementById("topbarTitle").textContent = titles[s] || s;
    this.loadSectionData(s);
  },

  loadSectionData(s) {
    switch (s) {
      case "overview": this.loadOverview(); break; case "cluster": this.loadClusterSection(); break;
      case "nodes": this.loadNodes(); break; case "indices": this.loadIndices(); break;
      case "shards": this.loadShards(); break; case "jvm": this.loadJVM(); break;
      case "tasks": this.loadTasks(); break; case "snapshots": this.loadSnapshots(); break; case "cat": this.loadCatApi(); break;
    }
  },

  startAutoRefresh() {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    const ind = document.getElementById("refreshIndicator");
    if (this.refreshInterval === 0) { ind.style.display = "none"; return; }
    ind.style.display = "inline";
    const self = this;
    this.refreshTimer = setInterval(function () { self.refreshAll(true); }, this.refreshInterval * 1000);
  },

  refreshAll(silent) {
    const self = this; const ind = document.getElementById("refreshIndicator");
    if (ind) ind.style.color = "var(--color-green)";
    this.loadCoreData().then(function () { self.updateGlobalUI(); self.loadSectionData(self.currentSection); self.updateLastRefreshed(); if (!silent) Toast.success("Dashboard refreshed"); }).catch(function (err) { self.showConnectionError(err.message); });
    setTimeout(function () { if (ind) ind.style.color = ""; }, 1000);
  },

  loadCoreData() {
    const self = this;
    return Promise.all([Utils.fetchJSON("/cluster/health").catch(function () { return null; }), Utils.fetchJSON("/cluster/info").catch(function () { return null; }), Utils.fetchJSON("/nodes/stats").catch(function () { return null; })]).then(function (r) {
      Cache.health = r[0]; Cache.clusterInfo = r[1]; Cache.nodesStats = r[2]; self.hideConnectionError();
    });
  },

  updateGlobalUI() {
    const h = Cache.health;
    if (!h) { this.setSidebarStatus("gray", "No data", "—"); this.setTopbarStatus("gray", "Unknown"); return; }
    const st = h.status || "unknown";
    const sc = st === "green" ? "green" : st === "yellow" ? "yellow" : st === "red" ? "red" : "gray";
    this.setSidebarStatus(sc, st.charAt(0).toUpperCase() + st.slice(1), h.cluster_name || "—");
    this.setTopbarStatus(sc, st.charAt(0).toUpperCase() + st.slice(1));
    this.setBadge("navNodesBadge", h.number_of_nodes || 0);
    if (h.unassigned_shards > 0) { const b = document.getElementById("navClusterBadge"); if (b) { b.style.display = "inline-block"; b.textContent = "!"; b.className = "nav-badge danger"; } }
    else { const b = document.getElementById("navClusterBadge"); if (b) b.style.display = "none"; }
  },

  setBadge(id, v) { const e = document.getElementById(id); if (e) e.textContent = v; },
  setSidebarStatus(c, t, n) { const d = document.getElementById("sidebarStatusDot"), x = document.getElementById("sidebarStatusText"), cn = document.getElementById("sidebarClusterName"); if (d) d.className = "status-dot " + c; if (x) x.textContent = t; if (cn) cn.textContent = n; },
  setTopbarStatus(c, t) { const b = document.getElementById("topbarStatusBadge"); if (b) { b.className = "status-badge " + c; b.innerHTML = '<span class="status-dot ' + c + '"></span> ' + Utils.escapeHtml(t); } const m = document.getElementById("metricClusterStatus"); if (m) m.className = "metric-card " + (c === "gray" ? "" : c); },
  showConnectionError(m) { const b = document.getElementById("connectionBanner"), t = document.getElementById("connectionBannerText"); b.className = "connection-banner error"; t.textContent = "Cannot connect to Elasticsearch: " + m; this.setSidebarStatus("red", "Error", "—"); this.setTopbarStatus("red", "Error"); },
  hideConnectionError() { document.getElementById("connectionBanner").className = "connection-banner"; },

  showSettings() {
    Modal.show("Dashboard Settings", '<div class="flex-col gap-3"><div><label class="metric-label">API Base URL</label><div class="text-mono text-sm mt-2">' + API_BASE + '</div></div><div><label class="metric-label">Auto-Refresh</label><select class="filter-select mt-2 w-full" onchange="document.getElementById(\'refreshInterval\').value=this.value;document.getElementById(\'refreshInterval\').dispatchEvent(new Event(\'change\'));"><option value="0">Off</option><option value="5">5s</option><option value="10" selected>10s</option><option value="30">30s</option><option value="60">1m</option><option value="300">5m</option></select></div><div><label class="metric-label">About</label><p class="text-sm text-secondary mt-2">Elastic Stack Monitoring Dashboard v1.0.0<br>Powered by FastAPI.</p></div></div>');
  },

  pct(v, w) { const c = v >= w ? "red" : v >= w * 0.7 ? "yellow" : "green"; return '<span class="text-' + c + ' text-bold">' + v + '%</span>'; },

  loadOverview() { const self = this; if (!Cache.health) return; Utils.fetchJSON("/cluster/stats").catch(function () { return null; }).then(function (s) { Cache.clusterStats = s; Utils.fetchJSON("/cluster/pending_tasks").catch(function () { return null; }).then(function (pt) { Cache.pendingTasks = pt; Utils.fetchJSON("/indices/stats").catch(function () { return null; }).then(function (ix) { Cache.indicesStats = ix; self.renderOverview(); }); }); }); },

  renderOverview() {
    const h = Cache.health, s = Cache.clusterStats, st = h.status || "unknown";
    document.getElementById("ovStatus").innerHTML = '<span class="status-badge ' + st + '"><span class="status-dot ' + st + '"></span> ' + st.toUpperCase() + "</span>";
    document.getElementById("ovClusterName").textContent = h.cluster_name || "—";
    document.getElementById("ovNodeCount").textContent = Utils.formatNumber(h.number_of_nodes);
    document.getElementById("ovDataNodes").textContent = Utils.formatNumber(h.number_of_data_nodes) + " data nodes";
    if (s) { const ic = (s.indices && s.indices.count) || 0; document.getElementById("ovIndexCount").textContent = Utils.formatNumber(ic); document.getElementById("ovShardCount").textContent = Utils.formatNumber(h.active_shards) + " shards"; document.getElementById("ovDocCount").textContent = Utils.formatNumber((s.indices && s.indices.docs && s.indices.docs.count) || 0); document.getElementById("ovStoreSize").textContent = Utils.formatBytes((s.indices && s.indices.store && s.indices.store.size_in_bytes) || 0); const fs = (s.nodes && s.nodes.fs) || {}; const dt = fs.total_in_bytes || 0, df = fs.free_in_bytes || 0; document.getElementById("ovDiskUsed").textContent = Utils.formatBytes(dt - df); document.getElementById("ovDiskTotal").textContent = "of " + Utils.formatBytes(dt); this.setBadge("navIndicesBadge", ic); }
    document.getElementById("ovPendingTasks").textContent = Utils.formatNumber(h.number_of_pending_tasks);
    document.getElementById("ovUnassignedShards").textContent = Utils.formatNumber(h.unassigned_shards) + " unassigned";
    document.getElementById("hsActive").textContent = Utils.formatNumber(h.active_shards);
    document.getElementById("hsRelocating").textContent = Utils.formatNumber(h.relocating_shards);
    document.getElementById("hsInitializing").textContent = Utils.formatNumber(h.initializing_shards);
    document.getElementById("hsActivePrimary").textContent = Utils.formatNumber(h.active_primary_shards);
    document.getElementById("hsUnassigned").textContent = Utils.formatNumber(h.unassigned_shards);
    document.getElementById("hsActivePercent").textContent = (h.active_shards_percent_as_number || 0).toFixed(1) + "%";
    const ptb = document.getElementById("navTasksBadge"); if (ptb && h.number_of_pending_tasks > 0) { ptb.textContent = h.number_of_pending_tasks; ptb.className = "nav-badge warning"; }
    this.updateTrendData(); this.renderTrendChart(); this.renderClusterInfo(); this.renderPendingTasks(); this.renderOverviewNodesTable();
  },

  updateTrendData() { const s = Cache.clusterStats, now = new Date().toLocaleTimeString(); const docs = (s && s.indices && s.indices.docs && s.indices.docs.count) || 0; const size = (s && s.indices && s.indices.store && s.indices.store.size_in_bytes) || 0; Cache.trendData.labels.push(now); Cache.trendData.docs.push(docs); Cache.trendData.size.push(Math.round(size / 1048576)); if (Cache.trendData.labels.length > 30) { Cache.trendData.labels.shift(); Cache.trendData.docs.shift(); Cache.trendData.size.shift(); } },

  renderTrendChart() { Charts.create("trend", "trendChart", { type: "line", data: { labels: Cache.trendData.labels, datasets: [{ label: "Documents", data: Cache.trendData.docs, borderColor: ChartTheme.palette[0], backgroundColor: "rgba(88,166,255,0.1)", yAxisID: "y", tension: 0.3, pointRadius: 2 }, { label: "Storage (MB)", data: Cache.trendData.size, borderColor: ChartTheme.palette[1], backgroundColor: "rgba(63,185,80,0.1)", yAxisID: "y1", tension: 0.3, pointRadius: 2 }] }, options: Object.assign({}, ChartTheme.base(), { scales: { x: { ticks: { color: ChartTheme.textColor, font: { size: 9 } }, grid: { color: ChartTheme.gridColor } }, y: { type: "linear", position: "left", ticks: { color: ChartTheme.palette[0], font: { size: 9 } }, grid: { color: ChartTheme.gridColor } }, y1: { type: "linear", position: "right", ticks: { color: ChartTheme.palette[1], font: { size: 9 } }, grid: { drawOnChartArea: false } } } }) }); },

  renderClusterInfo() { const i = Cache.clusterInfo, b = document.getElementById("clusterInfoBody"); if (!i) { b.innerHTML = '<div class="empty-state"><div class="text">No cluster info available</div></div>'; return; } b.innerHTML = '<table class="w-full"><tr><td class="text-secondary" style="width:140px">Cluster Name</td><td class="text-bold">' + Utils.escapeHtml(i.cluster_name) + '</td></tr><tr><td class="text-secondary">Node Name</td><td class="text-bold">' + Utils.escapeHtml(i.name) + '</td></tr><tr><td class="text-secondary">Cluster UUID</td><td class="text-mono text-sm">' + Utils.escapeHtml(i.cluster_uuid) + '</td></tr><tr><td class="text-secondary">Version</td><td>' + Utils.escapeHtml(i.version && i.version.number) + '</td></tr><tr><td class="text-secondary">Build Flavor</td><td>' + Utils.escapeHtml(i.version && i.version.build_flavor) + '</td></tr><tr><td class="text-secondary">Lucene Version</td><td>' + Utils.escapeHtml(i.version && i.version.lucene_version) + '</td></tr><tr><td class="text-secondary">Tagline</td><td class="text-tertiary text-sm">' + Utils.escapeHtml(i.tagline) + '</td></tr></table>'; },

  renderPendingTasks() { const tb = document.getElementById("pendingTasksTbody"), cb = document.getElementById("pendingTasksCount"), ts = (Cache.pendingTasks && Cache.pendingTasks.tasks) || []; if (cb) cb.textContent = ts.length; if (ts.length === 0) { tb.innerHTML = '<tr><td colspan="5" class="text-center text-tertiary">No pending tasks 🎉</td></tr>'; return; } tb.innerHTML = ts.map(function (t, i) { return '<tr><td>' + (i + 1) + '</td><td class="mono">' + (t.insert_order || "—") + '</td><td><span class="tag ' + (t.priority === "URGENT" ? "red" : t.priority === "HIGH" ? "yellow" : "blue") + '">' + Utils.escapeHtml(t.priority || "—") + '</span></td><td class="text-mono text-sm">' + Utils.escapeHtml(Utils.truncate(t.source, 80)) + '</td><td>' + Utils.formatDuration(t.time_in_queue_millis) + '</td></tr>'; }).join(""); },

  renderOverviewNodesTable() { const tb = document.getElementById("overviewNodesTbody"), self = this, st = Cache.nodesStats; if (!st || !st.nodes) { tb.innerHTML = '<tr><td colspan="6" class="text-center text-tertiary">No node data</td></tr>'; return; } const ns = Object.entries(st.nodes).slice(0, 10); tb.innerHTML = ns.map(function (e) { const n = e[1]; const roles = (n.roles || []).join(", ") || "—"; const hp = (n.jvm && n.jvm.mem && n.jvm.mem.heap_used_percent) || 0; const cpu = (n.process && n.process.cpu && n.process.cpu.percent) || 0; let disk = 0; if (n.fs && n.fs.total && n.fs.total.total_in_bytes) disk = Math.round(((n.fs.total.total_in_bytes - (n.fs.total.free_in_bytes || 0)) / n.fs.total.total_in_bytes) * 100); const load = (n.os && n.os.load_average && n.os.load_average[0]) || "—"; return '<tr style="cursor:pointer" onclick="Dashboard.switchSection(\'nodes\')"><td class="text-bold">' + Utils.escapeHtml(n.name) + '</td><td class="text-sm text-secondary">' + Utils.escapeHtml(Utils.truncate(roles, 30)) + '</td><td>' + self.pct(hp, 85) + '</td><td>' + self.pct(cpu, 80) + '</td><td>' + self.pct(disk, 85) + '</td><td>' + (typeof load === "number" ? load.toFixed(2) : load) + '</td></tr>'; }).join(""); },

  loadClusterSection() { const self = this, h = Cache.health, info = Cache.clusterInfo; if (h) { document.getElementById("clName").textContent = h.cluster_name || "—"; const st = h.status || "unknown"; document.getElementById("clStatus").innerHTML = '<span class="status-badge ' + st + '"><span class="status-dot ' + st + '"></span> ' + st.toUpperCase() + "</span>"; } if (info) { document.getElementById("clVersion").textContent = (info.version && info.version.number) || "—"; document.getElementById("clUuid").textContent = info.cluster_uuid || "—"; } const sp = Cache.clusterStats ? Promise.resolve(Cache.clusterStats) : Utils.fetchJSON("/cluster/stats").catch(function () { return null; }); sp.then(function (s) { Cache.clusterStats = s; self.renderClusterStats(); }); Utils.fetchJSON("/cluster/pending_tasks").catch(function () { return null; }).then(function (pt) { Cache.pendingTasks = pt; self.renderPendingTasks(); }); this.renderShardAllocationChart(); },

  renderClusterStats() { const b = document.getElementById("clusterStatsBody"), s = Cache.clusterStats; if (!s) { b.innerHTML = '<div class="empty-state"><div class="text">No stats available</div></div>'; return; } const n = s.nodes || {}, ix = s.indices || {}; b.innerHTML = '<table class="w-full"><tr><td class="text-secondary" style="width:50%">Total Nodes</td><td class="text-bold">' + Utils.formatNumber(n.count && n.count.total) + '</td></tr><tr><td class="text-secondary">Data Nodes</td><td class="text-bold">' + Utils.formatNumber(n.count && n.count.data) + '</td></tr><tr><td class="text-secondary">Master Nodes</td><td class="text-bold">' + Utils.formatNumber(n.count && n.count.master) + '</td></tr><tr><td class="text-secondary">Total Disk</td><td class="text-bold">' + Utils.formatBytes(n.fs && n.fs.total_in_bytes) + '</td></tr><tr><td class="text-secondary">Free Disk</td><td class="text-bold">' + Utils.formatBytes(n.fs && n.fs.free_in_bytes) + '</td></tr><tr><td class="text-secondary">Heap Used</td><td class="text-bold">' + Utils.formatBytes(n.jvm && n.jvm.mem && n.jvm.mem.heap_used_in_bytes) + '</td></tr><tr><td class="text-secondary">Heap Max</td><td class="text-bold">' + Utils.formatBytes(n.jvm && n.jvm.mem && n.jvm.mem.heap_max_in_bytes) + '</td></tr><tr><td class="text-secondary">Total Indices</td><td class="text-bold">' + Utils.formatNumber(ix.count) + '</td></tr><tr><td class="text-secondary">Total Shards</td><td class="text-bold">' + Utils.formatNumber(ix.shards && ix.shards.total) + '</td></tr><tr><td class="text-secondary">Total Docs</td><td class="text-bold">' + Utils.formatNumber(ix.docs && ix.docs.count) + '</td></tr><tr><td class="text-secondary">Total Size</td><td class="text-bold">' + Utils.formatBytes(ix.store && ix.store.size_in_bytes) + '</td></tr></table>'; },

  renderShardAllocationChart() { const h = Cache.health; if (!h) return; Charts.create("shardAlloc", "shardAllocationChart", { type: "doughnut", data: { labels: ["Active", "Relocating", "Initializing", "Unassigned"], datasets: [{ data: [h.active_shards || 0, h.relocating_shards || 0, h.initializing_shards || 0, h.unassigned_shards || 0], backgroundColor: ["#3fb950", "#d29922", "#d29922", "#f85149"], borderColor: Theme.cssVar("--bg-card"), borderWidth: 2 }] }, options: Object.assign({}, ChartTheme.base(), { scales: {} }) }); },

  loadAllocationExplain() { const v = document.getElementById("allocationExplainViewer"); v.innerHTML = '<div class="loading-spinner"><div class="spinner"></div><span>Loading…</span></div>'; Utils.fetchJSON("/cluster/allocation").then(function (d) { v.innerHTML = Utils.jsonHighlight(d); }).catch(function (e) { v.innerHTML = '<div class="error-state"><div class="icon">⚠</div><div class="text">' + Utils.escapeHtml(e.message) + '</div></div>'; }); },

  loadNodes() { const self = this; const sp = Cache.nodesStats ? Promise.resolve(Cache.nodesStats) : Utils.fetchJSON("/nodes/stats").catch(function () { return null; }); sp.then(function (st) { Cache.nodesStats = st; Utils.fetchJSON("/nodes/info").catch(function () { return null; }).then(function (info) { Cache.nodesInfo = info; self.renderNodes(); }); }); },

  renderNodes() { const self = this, st = Cache.nodesStats, ns = (st && st.nodes) || {}; const ne = Object.entries(ns); let dn = 0, mn = 0, cn = 0; ne.forEach(function (e) { const r = e[1].roles || []; if (r.indexOf("data") >= 0) dn++; if (r.indexOf("master") >= 0) mn++; if (r.indexOf("ingest") >= 0 || r.length === 0) cn++; }); document.getElementById("ndTotal").textContent = Utils.formatNumber(ne.length); document.getElementById("ndData").textContent = Utils.formatNumber(dn); document.getElementById("ndMaster").textContent = Utils.formatNumber(mn); document.getElementById("ndCoord").textContent = Utils.formatNumber(cn); this.setBadge("navNodesBadge", ne.length); this.renderNodeCpuChart(ne); this.renderNodeHeapChart(ne); this.renderNodesTable(); },

  renderNodeCpuChart(ne) { const lb = ne.map(function (e) { return e[1].name || e[0]; }), d = ne.map(function (e) { return (e[1].process && e[1].process.cpu && e[1].process.cpu.percent) || 0; }); Charts.create("nodeCpu", "nodeCpuChart", { type: "bar", data: { labels: lb, datasets: [{ label: "CPU %", data: d, backgroundColor: d.map(function (v) { return v > 80 ? "#f85149" : v > 60 ? "#d29922" : "#58a6ff"; }), borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { plugins: Object.assign({}, ChartTheme.base().plugins, { legend: { display: false } }) }) }); },

  renderNodeHeapChart(ne) { const lb = ne.map(function (e) { return e[1].name || e[0]; }), u = ne.map(function (e) { return (e[1].jvm && e[1].jvm.mem && e[1].jvm.mem.heap_used_in_bytes) || 0; }), m = ne.map(function (e) { return (e[1].jvm && e[1].jvm.mem && e[1].jvm.mem.heap_max_in_bytes) || 0; }); Charts.create("nodeHeap", "nodeHeapChart", { type: "bar", data: { labels: lb, datasets: [{ label: "Heap Used", data: u, backgroundColor: "rgba(88,166,255,0.7)", borderRadius: 4 }, { label: "Heap Max", data: m, backgroundColor: "rgba(110,118,129,0.3)", borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { plugins: Object.assign({}, ChartTheme.base().plugins, { tooltip: Object.assign({}, ChartTheme.base().plugins.tooltip, { callbacks: { label: function (c) { return c.dataset.label + ": " + Utils.formatBytes(c.raw); } } }) }) }) }); },

  renderNodesTable() { const self = this, tb = document.getElementById("nodesTbody"), sc = (document.getElementById("nodeSearch") && document.getElementById("nodeSearch").value || "").toLowerCase(), st = Cache.nodesStats; if (!st || !st.nodes) { tb.innerHTML = '<tr><td colspan="9" class="text-center text-tertiary">No node data</td></tr>'; return; } let ns = Object.entries(st.nodes); if (sc) ns = ns.filter(function (e) { const n = e[1]; return (n.name || "").toLowerCase().indexOf(sc) >= 0 || (n.host || "").toLowerCase().indexOf(sc) >= 0; }); if (ns.length === 0) { tb.innerHTML = '<tr><td colspan="9" class="text-center text-tertiary">No matching nodes</td></tr>'; return; } const masterId = (Cache.nodesInfo && Cache.nodesInfo.master_node) || null; ns.sort(function (a, b) { if (a[0] === masterId) return -1; if (b[0] === masterId) return 1; return (a[1].name || a[0]).localeCompare(b[1].name || b[0]); }); tb.innerHTML = ns.map(function (e) { const id = e[0], n = e[1]; const isMaster = id === masterId; const roles = (n.roles || []).map(function (r) { if (r === "master" && isMaster) return '<span class="tag master-elected">👑 ' + r + "</span>"; return '<span class="tag blue">' + r + "</span>"; }).join(" ") || '<span class="tag">none</span>'; const hu = (n.jvm && n.jvm.mem && n.jvm.mem.heap_used_in_bytes) || 0, hp = (n.jvm && n.jvm.mem && n.jvm.mem.heap_used_percent) || 0, cpu = (n.process && n.process.cpu && n.process.cpu.percent) || 0, load = n.os && n.os.load_average && n.os.load_average[0]; let du = 0; if (n.fs && n.fs.total && n.fs.total.total_in_bytes) du = n.fs.total.total_in_bytes - (n.fs.total.free_in_bytes || 0); const up = (n.jvm && n.jvm.uptime_in_millis) || 0; return '<tr' + (isMaster ? ' class="master-row"' : "") + '><td class="text-bold">' + (isMaster ? "👑 " : "") + Utils.escapeHtml(n.name) + '</td><td class="text-mono text-sm">' + Utils.escapeHtml(n.host || "—") + '</td><td>' + roles + '</td><td>' + Utils.formatBytes(hu) + ' <span class="text-tertiary">(' + hp + '%)</span></td><td>' + self.pct(cpu, 80) + '</td><td>' + (typeof load === "number" ? load.toFixed(2) : "—") + '</td><td>' + Utils.formatBytes(du) + '</td><td class="text-sm">' + Utils.formatUptime(up) + '</td><td><button class="btn btn-sm" onclick="Dashboard.showNodeDetail(\'' + id + '\')">Detail</button></td></tr>'; }).join(""); },

  showNodeDetail(id) { Modal.show("Node Detail", '<div class="loading-spinner"><div class="spinner"></div><span>Loading…</span></div>'); Promise.all([Utils.fetchJSON("/nodes/" + encodeURIComponent(id) + "/info"), Utils.fetchJSON("/nodes/" + encodeURIComponent(id) + "/stats")]).then(function (r) { const ni = (r[0] && r[0].nodes && r[0].nodes[id]) || {}, nst = (r[1] && r[1].nodes && r[1].nodes[id]) || {}; Modal.show("Node: " + (ni.name || id), '<div class="flex-col gap-3"><table class="w-full"><tr><td class="text-secondary" style="width:150px">Name</td><td class="text-bold">' + Utils.escapeHtml(ni.name) + '</td></tr><tr><td class="text-secondary">Host</td><td class="text-mono">' + Utils.escapeHtml(ni.host) + '</td></tr><tr><td class="text-secondary">IP</td><td class="text-mono">' + Utils.escapeHtml(ni.ip) + '</td></tr><tr><td class="text-secondary">Version</td><td>' + Utils.escapeHtml(ni.version) + '</td></tr><tr><td class="text-secondary">Roles</td><td>' + (ni.roles || []).join(", ") + '</td></tr><tr><td class="text-secondary">Uptime</td><td>' + Utils.formatUptime(nst.jvm && nst.jvm.uptime_in_millis) + '</td></tr><tr><td class="text-secondary">Heap Used</td><td>' + Utils.formatBytes(nst.jvm && nst.jvm.mem && nst.jvm.mem.heap_used_in_bytes) + ' (' + (nst.jvm && nst.jvm.mem && nst.jvm.mem.heap_used_percent) + '%)</td></tr><tr><td class="text-secondary">Heap Max</td><td>' + Utils.formatBytes(nst.jvm && nst.jvm.mem && nst.jvm.mem.heap_max_in_bytes) + '</td></tr><tr><td class="text-secondary">CPU</td><td>' + ((nst.process && nst.process.cpu && nst.process.cpu.percent) || 0) + '%</td></tr><tr><td class="text-secondary">Load (1m)</td><td>' + ((nst.os && nst.os.load_average && nst.os.load_average[0]) || 0).toFixed(2) + '</td></tr></table><div class="metric-label mt-3">Raw Stats JSON</div><div class="json-viewer">' + Utils.jsonHighlight(nst) + '</div></div>', '<button class="btn" onclick="Modal.hide()">Close</button>'); }).catch(function (e) { Modal.show("Node Detail", '<div class="error-state"><div class="icon">⚠</div><div class="text">' + Utils.escapeHtml(e.message) + '</div></div>'); }); },

  loadIndices() { const self = this; Promise.all([Utils.fetchJSON("/indices/stats").catch(function () { return null; }), Utils.fetchJSON("/indices/cat").catch(function () { return null; })]).then(function (r) { Cache.indicesStats = r[0]; Cache.indicesCat = r[1]; self.renderIndices(); }); },

  renderIndices() { const self = this, st = Cache.indicesStats, al = (st && st._all) || {}, ix = (st && st.indices) || {}; const ic = Object.keys(ix).length; const dc = (al.total && al.total.docs && al.total.docs.count) || (al.primaries && al.primaries.docs && al.primaries.docs.count) || 0; const ss = (al.total && al.total.store && al.total.store.size_in_bytes) || (al.primaries && al.primaries.store && al.primaries.store.size_in_bytes) || 0; const sc = (st && st._shards && st._shards.total) || 0; document.getElementById("ixTotal").textContent = Utils.formatNumber(ic); document.getElementById("ixDocs").textContent = Utils.formatNumber(dc); document.getElementById("ixSize").textContent = Utils.formatBytes(ss); document.getElementById("ixShards").textContent = Utils.formatNumber(sc); this.setBadge("navIndicesBadge", ic); this.renderTopIndicesChart(ix); this.renderTopIndicesSizeChart(ix); this.renderIndicesTable(); },

  renderTopIndicesChart(ix) { const es = Object.entries(ix).map(function (e) { return { name: e[0], docs: (e[1].total && e[1].total.docs && e[1].total.docs.count) || (e[1].primaries && e[1].primaries.docs && e[1].primaries.docs.count) || 0 }; }).sort(function (a, b) { return b.docs - a.docs; }).slice(0, 10); Charts.create("topIx", "topIndicesChart", { type: "bar", data: { labels: es.map(function (e) { return e.name; }), datasets: [{ label: "Documents", data: es.map(function (e) { return e.docs; }), backgroundColor: ChartTheme.palette[0], borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { indexAxis: "y", plugins: Object.assign({}, ChartTheme.base().plugins, { legend: { display: false } }) }) }); },

  renderTopIndicesSizeChart(ix) { const es = Object.entries(ix).map(function (e) { return { name: e[0], size: (e[1].total && e[1].total.store && e[1].total.store.size_in_bytes) || (e[1].primaries && e[1].primaries.store && e[1].primaries.store.size_in_bytes) || 0 }; }).sort(function (a, b) { return b.size - a.size; }).slice(0, 10); Charts.create("topIxSz", "topIndicesSizeChart", { type: "bar", data: { labels: es.map(function (e) { return e.name; }), datasets: [{ label: "Size", data: es.map(function (e) { return e.size; }), backgroundColor: ChartTheme.palette[5], borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { indexAxis: "y", plugins: Object.assign({}, ChartTheme.base().plugins, { legend: { display: false }, tooltip: Object.assign({}, ChartTheme.base().plugins.tooltip, { callbacks: { label: function (c) { return "Size: " + Utils.formatBytes(c.raw); } } }) }) }) }); },

  renderIndicesTable() { const self = this, tb = document.getElementById("indicesTbody"), sc = (document.getElementById("indexSearch") && document.getElementById("indexSearch").value || "").toLowerCase(), hf = (document.getElementById("indexHealthFilter") && document.getElementById("indexHealthFilter").value) || ""; const cat = Cache.indicesCat; if (!cat || !Array.isArray(cat)) { tb.innerHTML = '<tr><td colspan="9" class="text-center text-tertiary">No index data</td></tr>'; return; } let rows = cat; if (sc) rows = rows.filter(function (r) { return (r.index || "").toLowerCase().indexOf(sc) >= 0; }); if (hf) rows = rows.filter(function (r) { return (r.health || "unknown") === hf; }); if (rows.length === 0) { tb.innerHTML = '<tr><td colspan="9" class="text-center text-tertiary">No matching indices</td></tr>'; return; } rows.sort(function (a, b) { return (b.docs_count || 0) - (a.docs_count || 0); }); tb.innerHTML = rows.map(function (r) { const nm = r.index || "", hl = r.health || "unknown", st2 = r.status || "—", docs = r.docs_count || 0, sz = r.store_size || 0, pr = r.primaries || 0, rp = r.replicas || 0, sh = pr + rp; return '<tr><td class="text-bold">' + Utils.escapeHtml(nm) + '</td><td><span class="status-badge ' + hl + '"><span class="status-dot ' + hl + '"></span>' + hl + '</span></td><td>' + Utils.escapeHtml(st2) + '</td><td>' + Utils.formatNumber(docs) + '</td><td>' + Utils.formatBytes(sz) + '</td><td>' + sh + '</td><td>' + pr + '</td><td>' + rp + '</td><td><button class="btn btn-sm" onclick="Dashboard.showIndexDetail(\'' + Utils.escapeHtml(nm) + '\')">Detail</button></td></tr>'; }).join(""); },

  showIndexDetail(nm) { Modal.show("Index: " + nm, '<div class="loading-spinner"><div class="spinner"></div><span>Loading…</span></div>'); Promise.all([Utils.fetchJSON("/indices/" + encodeURIComponent(nm) + "/stats").catch(function () { return null; }), Utils.fetchJSON("/indices/" + encodeURIComponent(nm) + "/settings").catch(function () { return null; }), Utils.fetchJSON("/indices/" + encodeURIComponent(nm) + "/mappings").catch(function () { return null; })]).then(function (r) { Modal.show("Index: " + nm, '<div class="flex-col gap-3"><div class="metric-label">Statistics</div><div class="json-viewer">' + Utils.jsonHighlight(r[0]) + '</div><div class="metric-label mt-3">Settings</div><div class="json-viewer">' + Utils.jsonHighlight(r[1]) + '</div><div class="metric-label mt-3">Mappings</div><div class="json-viewer">' + Utils.jsonHighlight(r[2]) + '</div></div>', '<button class="btn" onclick="Modal.hide()">Close</button>'); }).catch(function (e) { Modal.show("Index Detail", '<div class="error-state"><div class="icon">⚠</div><div class="text">' + Utils.escapeHtml(e.message) + '</div></div>'); }); },

  loadShards() { const self = this; Promise.all([Utils.fetchJSON("/shards/?bytes=b"), Utils.fetchJSON("/shards/allocation?bytes=b"), Utils.fetchJSON("/shards/unassigned")]).then(function (r) { Cache.shards = r[0]; Cache.allocation = r[1]; Cache.unassigned = r[2]; self.renderShards(); }).catch(function (e) { Toast.error("Failed to load shards: " + e.message); }); },

  renderShards() { const self = this, sh = Cache.shards || [], c = { STARTED: 0, RELOCATING: 0, INITIALIZING: 0, UNASSIGNED: 0 }; let t = 0, p = 0; sh.forEach(function (s) { const st = (s.state || "UNKNOWN").toUpperCase(); c[st] = (c[st] || 0) + 1; t++; if (s.prirep === "p") p++; }); document.getElementById("shStarted").textContent = Utils.formatNumber(c.STARTED); document.getElementById("shRelocating").textContent = Utils.formatNumber(c.RELOCATING); document.getElementById("shInitializing").textContent = Utils.formatNumber(c.INITIALIZING); document.getElementById("shUnassigned").textContent = Utils.formatNumber(c.UNASSIGNED); document.getElementById("shTotal").textContent = Utils.formatNumber(t); document.getElementById("shPrimaries").textContent = Utils.formatNumber(p); this.setBadge("navShardsBadge", t); this.renderShardStateChart(c); this.renderAllocationTable(); this.renderUnassignedTable(); this.renderShardsTable(); },

  renderShardStateChart(c) { Charts.create("shardState", "shardStateChart", { type: "pie", data: { labels: ["Started", "Relocating", "Initializing", "Unassigned"], datasets: [{ data: [c.STARTED, c.RELOCATING, c.INITIALIZING, c.UNASSIGNED], backgroundColor: ["#3fb950", "#d29922", "#39c5cf", "#f85149"], borderColor: Theme.cssVar("--bg-card"), borderWidth: 2 }] }, options: Object.assign({}, ChartTheme.base(), { scales: {} }) }); },

  renderAllocationTable() { const tb = document.getElementById("allocationTbody"), al = Cache.allocation || []; if (al.length === 0) { tb.innerHTML = '<tr><td colspan="5" class="text-center text-tertiary">No allocation data</td></tr>'; return; } tb.innerHTML = al.map(function (a) { const u = parseInt(a.disk_used || 0, 10), av = parseInt(a.disk_avail || 0, 10), tt = u + av, pc = tt > 0 ? Math.round((u / tt) * 100) : 0, cl = pc >= 85 ? "red" : pc >= 70 ? "yellow" : "green"; return '<tr><td class="text-bold">' + Utils.escapeHtml(a.node || "—") + '</td><td>' + Utils.escapeHtml(a.shards || "—") + '</td><td>' + Utils.formatBytes(u) + '</td><td>' + Utils.formatBytes(av) + '</td><td style="min-width:120px"><div class="progress-label"><span>' + pc + '%</span></div><div class="progress-bar"><div class="progress-fill ' + cl + '" style="width:' + pc + '%"></div></div></td></tr>'; }).join(""); },

  renderUnassignedTable() { const tb = document.getElementById("unassignedTbody"), cb = document.getElementById("unassignedCount"), un = Cache.unassigned || []; if (cb) cb.textContent = un.length; if (un.length === 0) { tb.innerHTML = '<tr><td colspan="5" class="text-center text-green">No unassigned shards 🎉</td></tr>'; return; } tb.innerHTML = un.map(function (s) { return '<tr><td class="text-bold">' + Utils.escapeHtml(s.index) + '</td><td>' + Utils.escapeHtml(s.shard) + '</td><td>' + Utils.escapeHtml(s.prirep) + '</td><td><span class="status-badge red"><span class="status-dot red"></span>' + Utils.escapeHtml(s.state) + '</span></td><td class="text-sm">' + Utils.escapeHtml(s.unassigned_reason || "—") + '</td></tr>'; }).join(""); },

  renderShardsTable() { const tb = document.getElementById("shardsTbody"), sc = (document.getElementById("shardSearch") && document.getElementById("shardSearch").value || "").toLowerCase(); let sh = Cache.shards || []; if (sc) sh = sh.filter(function (s) { return (s.index || "").toLowerCase().indexOf(sc) >= 0 || (s.node || "").toLowerCase().indexOf(sc) >= 0; }); if (sh.length === 0) { tb.innerHTML = '<tr><td colspan="7" class="text-center text-tertiary">No matching shards</td></tr>'; return; } const dp = sh.slice(0, 200); tb.innerHTML = dp.map(function (s) { const st = (s.state || "unknown").toLowerCase(), cl = st === "started" ? "green" : st === "unassigned" ? "red" : "yellow"; return '<tr><td class="text-bold">' + Utils.escapeHtml(s.index) + '</td><td>' + Utils.escapeHtml(s.shard) + '</td><td>' + (s.prirep === "p" ? '<span class="tag blue">primary</span>' : '<span class="tag">replica</span>') + '</td><td><span class="status-badge ' + cl + '"><span class="status-dot ' + cl + '"></span>' + Utils.escapeHtml(s.state) + '</span></td><td class="text-sm">' + Utils.escapeHtml(s.node || "—") + '</td><td>' + Utils.formatNumber(s.docs) + '</td><td>' + Utils.formatBytes(s.store) + '</td></tr>'; }).join(""); if (sh.length > 200) tb.innerHTML += '<tr><td colspan="7" class="text-center text-tertiary">… and ' + (sh.length - 200) + ' more</td></tr>'; },

  loadJVM() { const self = this; Utils.fetchJSON("/jvm/").then(function (d) { Cache.jvm = d; self.populateJvmNodeSelect(); self.renderJVM(); self.loadJvmTrend(); }).catch(function (e) { Toast.error("Failed to load JVM: " + e.message); }); },

  loadJvmTrend() {
    const self = this;
    const range = (document.getElementById("jvmTrendRange") && document.getElementById("jvmTrendRange").value) || "24h";
    const interval = (document.getElementById("jvmTrendInterval") && document.getElementById("jvmTrendInterval").value) || "hour";
    let node = (document.getElementById("jvmTrendNode") && document.getElementById("jvmTrendNode").value) || "";
    if (!node) node = "";

    const qs = "?interval=" + encodeURIComponent(interval) + "&range=" + encodeURIComponent(range) + (node ? "&node_id=" + encodeURIComponent(node) : "");
    Utils.fetchJSON("/jvm/memory/trend" + qs).then(function (d) { self.populateJvmTrendNodeSelect(d); self.renderJvmTrend(d); }).catch(function (e) {
      const meta = document.getElementById("jvmTrendMeta");
      if (meta) meta.textContent = "Failed to load trend: " + e.message;
    });
  },

  populateJvmTrendNodeSelect(d) {
    const sel = document.getElementById("jvmTrendNode");
    if (!sel || !d || !d.nodes) return;
    const cv = sel.value;
    sel.innerHTML = '<option value="">All Nodes</option>';
    d.nodes.forEach(function (n) {
      const o = document.createElement("option");
      o.value = n.node_id;
      o.textContent = n.node_name || n.node_id;
      sel.appendChild(o);
    });
    sel.value = cv;
  },

  renderJvmTrend(d) {
    var self = this;
    const meta = document.getElementById("jvmTrendMeta");
    const buckets = (d && d.buckets) || [];
    if (buckets.length === 0) {
      Charts.destroy("jvmHeapTrend");
      if (meta) meta.textContent = "No historical data for the selected range. Data is collected every 60s — wait a minute for the first data point.";
      return;
    }

    // Pretty-print the bucket labels
    const labels = buckets.map(function (b) { return self._formatBucketLabel(b.bucket, d.interval); });
    var r1 = function (v) { return v !== null && v !== undefined ? Math.round(v * 10) / 10 : null; };

    const minData = buckets.map(function (b) { return b.min_heap_percent !== null ? r1(b.min_heap_percent) : null; });
    const avgData = buckets.map(function (b) { return b.avg_heap_percent !== null ? r1(b.avg_heap_percent) : null; });
    const maxData = buckets.map(function (b) { return b.max_heap_percent !== null ? r1(b.max_heap_percent) : null; });

    Charts.create("jvmHeapTrend", "jvmHeapTrendChart", {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          { label: "Max %", data: maxData, borderColor: "rgba(248,81,73,0.7)", backgroundColor: "rgba(248,81,73,0.08)", fill: "+1", tension: 0.3, pointRadius: 2, borderWidth: 1.5 },
          { label: "Avg %", data: avgData, borderColor: "#58a6ff", backgroundColor: "rgba(88,166,255,0.12)", fill: "+1", tension: 0.3, pointRadius: 2, borderWidth: 2 },
          { label: "Min %", data: minData, borderColor: "rgba(63,185,80,0.7)", backgroundColor: "rgba(63,185,80,0.08)", fill: false, tension: 0.3, pointRadius: 2, borderWidth: 1.5 }
        ]
      },
      options: Object.assign({}, ChartTheme.base(), {
        scales: Object.assign({}, ChartTheme.base().scales, {
          y: Object.assign({}, ChartTheme.base().scales.y, { min: 0, max: 100, title: { display: true, text: "Heap %", color: ChartTheme.textColor } })
        }),
        plugins: Object.assign({}, ChartTheme.base().plugins, {
          tooltip: Object.assign({}, ChartTheme.base().plugins.tooltip, {
            callbacks: {
              afterBody: function (ctx) {
                const idx = ctx[0].dataIndex;
                const b = buckets[idx];
                const lines = [];
                if (b.avg_heap_used_bytes) lines.push("Used (avg): " + Utils.formatBytes(b.avg_heap_used_bytes));
                if (b.avg_heap_max_bytes) lines.push("Max (avg): " + Utils.formatBytes(b.avg_heap_max_bytes));
                if (b.samples) lines.push("Samples: " + b.samples);
                return lines;
              }
            }
          })
        })
      })
    });

    if (meta) {
      const total = buckets.reduce(function (s, b) { return s + (b.samples || 0); }, 0);
      meta.textContent = (buckets.length + " buckets • " + total + " samples • latest: " + (d.latest_snapshot || "—"));
    }
  },

  _formatBucketLabel(bucket, interval) {
    // bucket looks like "2024-06-20T14:00Z" (hour), "2024-06-20T14:05Z" (minute), or "2024-06-20" (day)
    if (!bucket) return "—";
    try {
      if (interval === "day") {
        return bucket; // YYYY-MM-DD
      }
      // Replace T with space, strip seconds/Z for readability
      return bucket.replace("T", " ").replace(/:00Z$/, "").replace("Z", "");
    } catch (_) { return bucket; }
  },

  populateJvmNodeSelect() { const sel = document.getElementById("jvmNodeSelect"), j = Cache.jvm; if (!sel || !j || !j.nodes) return; const cv = sel.value; sel.innerHTML = '<option value="">All Nodes</option>'; Object.entries(j.nodes).forEach(function (e) { const o = document.createElement("option"); o.value = e[0]; o.textContent = e[1].name || e[0]; sel.appendChild(o); }); sel.value = cv; },

  renderJVM() { const self = this, j = Cache.jvm; if (!j || !j.nodes) return; const sn = (document.getElementById("jvmNodeSelect") && document.getElementById("jvmNodeSelect").value) || ""; let ns = Object.entries(j.nodes); if (sn) ns = ns.filter(function (e) { return e[0] === sn; }); ns.sort(function (a, b) { return (a[1].name || a[0]).localeCompare(b[1].name || b[0]); }); this.renderJvmHeapChart(ns); this.renderJvmHeapBytesChart(ns); this.renderJvmGcChart(ns); this.renderJvmThreadsChart(ns); const tb = document.getElementById("jvmTbody"); if (ns.length === 0) { tb.innerHTML = '<tr><td colspan="9" class="text-center text-tertiary">No JVM data</td></tr>'; return; } tb.innerHTML = ns.map(function (e) { const n = e[1], jj = n.jvm || {}, mem = jj.mem || {}, gc = jj.gc || {}, og = (gc.collectors && gc.collectors.old) || {}, th = jj.threads || {}; return '<tr><td class="text-bold">' + Utils.escapeHtml(n.name) + '</td><td>' + Utils.formatBytes(mem.heap_used_in_bytes) + '</td><td>' + Utils.formatBytes(mem.heap_max_in_bytes) + '</td><td>' + self.pct(mem.heap_used_percent || 0, 85) + '</td><td>' + Utils.formatBytes(mem.non_heap_used_in_bytes) + '</td><td>' + Utils.formatNumber(th.count) + '</td><td class="text-sm">' + Utils.formatUptime(jj.uptime_in_millis) + '</td><td>' + Utils.formatNumber(og.collection_count) + '</td><td class="text-sm">' + Utils.formatDuration(og.collection_time_in_millis) + '</td></tr>'; }).join(""); },

  renderJvmHeapChart(ns) { const lb = ns.map(function (e) { return e[1].name || e[0]; }), d = ns.map(function (e) { return (e[1].jvm && e[1].jvm.mem && e[1].jvm.mem.heap_used_percent) || 0; }); Charts.create("jvmHeap", "jvmHeapChart", { type: "bar", data: { labels: lb, datasets: [{ label: "Heap %", data: d, backgroundColor: d.map(function (v) { return v >= 85 ? "#f85149" : v >= 70 ? "#d29922" : "#3fb950"; }), borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { plugins: Object.assign({}, ChartTheme.base().plugins, { legend: { display: false } }), scales: Object.assign({}, ChartTheme.base().scales, { y: Object.assign({}, ChartTheme.base().scales.y, { max: 100 }) }) }) }); },

  renderJvmHeapBytesChart(ns) { const lb = ns.map(function (e) { return e[1].name || e[0]; }), u = ns.map(function (e) { return (e[1].jvm && e[1].jvm.mem && e[1].jvm.mem.heap_used_in_bytes) || 0; }), m = ns.map(function (e) { return (e[1].jvm && e[1].jvm.mem && e[1].jvm.mem.heap_max_in_bytes) || 0; }); Charts.create("jvmHeapB", "jvmHeapBytesChart", { type: "bar", data: { labels: lb, datasets: [{ label: "Used", data: u, backgroundColor: "rgba(88,166,255,0.7)", borderRadius: 4 }, { label: "Max", data: m, backgroundColor: "rgba(110,118,129,0.3)", borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { plugins: Object.assign({}, ChartTheme.base().plugins, { tooltip: Object.assign({}, ChartTheme.base().plugins.tooltip, { callbacks: { label: function (c) { return c.dataset.label + ": " + Utils.formatBytes(c.raw); } } }) }) }) }); },

  renderJvmGcChart(ns) { const lb = ns.map(function (e) { return e[1].name || e[0]; }), yc = ns.map(function (e) { return (e[1].jvm && e[1].jvm.gc && e[1].jvm.gc.collectors && e[1].jvm.gc.collectors.young && e[1].jvm.gc.collectors.young.collection_count) || 0; }), oc = ns.map(function (e) { return (e[1].jvm && e[1].jvm.gc && e[1].jvm.gc.collectors && e[1].jvm.gc.collectors.old && e[1].jvm.gc.collectors.old.collection_count) || 0; }); Charts.create("jvmGc", "jvmGcChart", { type: "bar", data: { labels: lb, datasets: [{ label: "Young GC", data: yc, backgroundColor: ChartTheme.palette[0], borderRadius: 4 }, { label: "Old GC", data: oc, backgroundColor: ChartTheme.palette[3], borderRadius: 4 }] }, options: ChartTheme.base() }); },

  renderJvmThreadsChart(ns) { const lb = ns.map(function (e) { return e[1].name || e[0]; }), d = ns.map(function (e) { return (e[1].jvm && e[1].jvm.threads && e[1].jvm.threads.count) || 0; }); Charts.create("jvmTh", "jvmThreadsChart", { type: "bar", data: { labels: lb, datasets: [{ label: "Threads", data: d, backgroundColor: ChartTheme.palette[5], borderRadius: 4 }] }, options: Object.assign({}, ChartTheme.base(), { plugins: Object.assign({}, ChartTheme.base().plugins, { legend: { display: false } }) }) }); },

  loadTasks() { Utils.fetchJSON("/tasks/").then(function (d) { Cache.tasks = d; Dashboard.renderTasks(); }).catch(function (e) { Toast.error("Failed to load tasks: " + e.message); }); },

  renderTasks() { const td = Cache.tasks || {}, nd = td.nodes || {}, at = []; Object.entries(nd).forEach(function (e) { const ni = e[1], ts = ni.tasks || {}; Object.entries(ts).forEach(function (te) { at.push(Object.assign({}, te[1], { taskId: te[0], nodeId: e[0], nodeName: ni.name || e[0] })); }); }); document.getElementById("tkTotal").textContent = Utils.formatNumber(at.length); document.getElementById("tkRunning").textContent = Utils.formatNumber(at.length); document.getElementById("tkNodes").textContent = Utils.formatNumber(Object.keys(nd).length); if (at.length > 0) { const lg = at.reduce(function (m, t) { return (t.running_time_in_nanos || 0) > (m.running_time_in_nanos || 0) ? t : m; }); document.getElementById("tkLongest").textContent = Utils.formatDuration((lg.running_time_in_nanos || 0) / 1000000); } else { document.getElementById("tkLongest").textContent = "—"; } const b = document.getElementById("navTasksBadge"); if (b) { if (at.length > 0) { b.textContent = at.length; b.style.display = "inline-block"; } else b.style.display = "none"; } this.renderTasksTable(at); },

  renderTasksTable(allTasks) { const tb = document.getElementById("tasksTbody"), sc = (document.getElementById("taskSearch") && document.getElementById("taskSearch").value || "").toLowerCase(); if (!allTasks) { const td = Cache.tasks || {}, nd = td.nodes || {}; allTasks = []; Object.entries(nd).forEach(function (e) { const ni = e[1], ts = ni.tasks || {}; Object.entries(ts).forEach(function (te) { allTasks.push(Object.assign({}, te[1], { taskId: te[0], nodeId: e[0], nodeName: ni.name || e[0] })); }); }); } if (sc) allTasks = allTasks.filter(function (t) { return (t.action || "").toLowerCase().indexOf(sc) >= 0 || (t.description || "").toLowerCase().indexOf(sc) >= 0 || (t.nodeName || "").toLowerCase().indexOf(sc) >= 0; }); allTasks.sort(function (a, b) { return (b.running_time_in_nanos || 0) - (a.running_time_in_nanos || 0); }); if (allTasks.length === 0) { tb.innerHTML = '<tr><td colspan="7" class="text-center text-green">No running tasks 🎉</td></tr>'; return; } tb.innerHTML = allTasks.map(function (t) { const ms = (t.running_time_in_nanos || 0) / 1000000, cl = ms > 60000 ? "text-red" : ms > 10000 ? "text-yellow" : "text-green"; return '<tr><td class="text-mono text-sm">' + Utils.escapeHtml(t.action || "—") + '</td><td class="text-sm">' + Utils.escapeHtml(t.nodeName) + '</td><td class="text-mono text-sm">' + Utils.escapeHtml(t.taskId || t.id || "—") + '</td><td class="' + cl + ' text-bold">' + Utils.formatDuration(ms) + '</td><td class="text-sm">' + Utils.escapeHtml(Utils.truncate(t.description || "—", 60)) + '</td><td class="text-sm text-tertiary">' + (t.start_time_in_millis ? Utils.relativeTime(t.start_time_in_millis) : "—") + '</td><td><button class="btn btn-sm btn-danger" onclick="Dashboard.cancelTask(\'' + Utils.escapeHtml(t.nodeId) + ':' + Utils.escapeHtml(t.id) + '\')">Cancel</button></td></tr>'; }).join(""); },

  cancelTask(id) { const self = this; if (!confirm("Cancel task " + id + "?")) return; Utils.postJSON("/tasks/" + encodeURIComponent(id) + "/cancel").then(function () { Toast.success("Task " + id + " cancelled"); self.loadTasks(); }).catch(function (e) { Toast.error("Failed to cancel task: " + e.message); }); },

  loadCatApi() {
    if (!document.getElementById("catTabs").children.length) this.renderCatTabs();
    if (this.catActiveTab) { this.fetchCatTab(this.catActiveTab); }
    else { this.switchCatTab(CAT_TABS[0].id); }
  },

  renderCatTabs() {
    const c = document.getElementById("catTabs"); c.innerHTML = "";
    CAT_TABS.forEach(function (t) {
      const b = document.createElement("button");
      b.className = "cat-tab"; b.textContent = t.label; b.dataset.tab = t.id;
      b.addEventListener("click", function () { Dashboard.switchCatTab(t.id); });
      c.appendChild(b);
    });
  },

  switchCatTab(id) {
    this.catActiveTab = id;
    document.querySelectorAll(".cat-tab").forEach(function (b) { b.classList.toggle("active", b.dataset.tab === id); });
    const tab = CAT_TABS.find(function (t) { return t.id === id; });
    if (tab) { const tEl = document.getElementById("catTitle"); if (tEl) tEl.textContent = tab.label + "  ·  _cat/" + tab.id; }
    this.fetchCatTab(id);
  },

  fetchCatTab(id) {
    const self = this, tab = CAT_TABS.find(function (t) { return t.id === id; });
    if (!tab) return;
    const tb = document.getElementById("catTbody"), th = document.getElementById("catThead");
    th.innerHTML = ""; tb.innerHTML = '<tr><td class="text-center text-tertiary">Loading…</td></tr>';
    Utils.fetchJSON(tab.path).then(function (rows) {
      Cache.catData = Array.isArray(rows) ? rows : [];
      self.renderCatTable();
    }).catch(function (e) {
      Cache.catData = [];
      th.innerHTML = ""; tb.innerHTML = '<tr><td class="text-center text-red">Error: ' + Utils.escapeHtml(e.message) + '</td></tr>';
    });
  },

  renderCatTable() {
    const self = this, tab = CAT_TABS.find(function (t) { return t.id === self.catActiveTab; });
    if (!tab) return;
    const rows = Cache.catData || [];
    const sc = (document.getElementById("catSearch") && document.getElementById("catSearch").value || "").toLowerCase();
    let keys = [];
    if (rows.length) {
      const sample = rows[0];
      keys = tab.cols.filter(function (k) { return Object.prototype.hasOwnProperty.call(sample, k); });
      if (!keys.length) keys = Object.keys(sample);
    }
    const th = document.getElementById("catThead"), tb = document.getElementById("catTbody");
    th.innerHTML = keys.length ? "<tr>" + keys.map(function (k) { return "<th>" + Utils.escapeHtml(k) + "</th>"; }).join("") + "</tr>" : "";
    let filtered = rows;
    if (sc) filtered = rows.filter(function (r) { return keys.some(function (k) { return String(r[k] != null ? r[k] : "").toLowerCase().indexOf(sc) >= 0; }); });
    this.catFiltered = filtered;
    if (!filtered.length) { const span = keys.length || 1; tb.innerHTML = '<tr><td colspan="' + span + '" class="text-center text-tertiary">' + (rows.length ? "No matching rows" : "No data") + '</td></tr>'; return; }
    const mono = ["id", "ip", "host", "epoch", "timestamp", "node.role", "index_patterns", "composed_of", "routing.index", "routing.search", "insertOrder", "timeInQueue", "priority"];
    tb.innerHTML = filtered.map(function (r, i) {
      return '<tr class="cat-row-clickable" onclick="Dashboard.showCatRow(' + i + ')">' + keys.map(function (k) {
        const v = r[k]; const disp = (v === null || v === undefined) ? "—" : (typeof v === "object") ? JSON.stringify(v) : String(v);
        const cls = "text-sm" + (mono.indexOf(k) >= 0 ? " text-mono" : "");
        return '<td class="' + cls + '">' + Utils.escapeHtml(Utils.truncate(disp, 80)) + '</td>';
      }).join("") + "</tr>";
    }).join("");
  },

  showCatRow(idx) {
    const rows = this.catFiltered || [];
    if (!rows[idx]) return;
    const tab = CAT_TABS.find(function (t) { return t.id === Dashboard.catActiveTab; });
    Modal.show((tab ? tab.label : "Cat") + " — Row " + (idx + 1), '<div class="json-viewer">' + Utils.jsonHighlight(rows[idx]) + '</div>');
  },

  filterCatTable() { this.renderCatTable(); },

  loadSnapshots() {
    const self = this;
    Promise.all([
      Utils.fetchJSON("/snapshots/repositories").catch(function () { return {}; }),
      Utils.fetchJSON("/snapshots/").catch(function () { return { snapshots: [] }; }),
      Utils.fetchJSON("/snapshots/status").catch(function () { return {}; }),
      Promise.all([
        Utils.fetchJSON("/snapshots/templates/index").catch(function () { return {}; }),
        Utils.fetchJSON("/snapshots/templates/component").catch(function () { return {}; }),
        Utils.fetchJSON("/snapshots/templates/legacy").catch(function () { return {}; })
      ]).then(function (t) { return { index: t[0], component: t[1], legacy: t[2] }; }).catch(function () { return {}; })
    ]).then(function (r) {
      Cache.repositories = r[0]; Cache.snapshots = r[1];
      Cache.snapshotStatus = r[2]; Cache.templates = r[3];
      self.renderSnapshots(); self.renderTemplates(); self.renderSnapshotStatus();
    }).catch(function (e) { Toast.error("Failed to load snapshots: " + e.message); });
  },

  filterSnapshots(v) { this.snapshotFilter = v; this.renderSnapshots(); },

  renderSnapshots() {
    const rp = Cache.repositories || {}, sd = Cache.snapshots || {};
    const rl = Object.keys(rp), sl = sd.snapshots || [];
    const sc = sl.filter(function (s) { return s.state === "SUCCESS"; }).length;
    const fc = sl.filter(function (s) { return s.state === "FAILED"; }).length;
    const ipc = sl.filter(function (s) { return s.state === "IN_PROGRESS"; }).length;
    let totalSize = 0; sl.forEach(function (s) { totalSize += (s.total_size_in_bytes || 0); });
    document.getElementById("snRepos").textContent = Utils.formatNumber(rl.length);
    document.getElementById("snTotal").textContent = Utils.formatNumber(sl.length);
    document.getElementById("snSuccess").textContent = Utils.formatNumber(sc);
    document.getElementById("snFailed").textContent = Utils.formatNumber(fc);
    document.getElementById("snInProgress").textContent = Utils.formatNumber(ipc);
    document.getElementById("snTotalSize").textContent = Utils.formatBytes(totalSize);
    const rtb = document.getElementById("reposTbody");
    if (rl.length === 0) rtb.innerHTML = '<tr><td colspan="6" class="text-center text-tertiary">No repositories configured</td></tr>';
    else rtb.innerHTML = rl.map(function (nm) {
      const r = rp[nm];
      const loc = r.settings && r.settings.location ? Utils.escapeHtml(r.settings.location) : "—";
      const uuid = r.uuid ? Utils.escapeHtml(r.uuid) : "—";
      const setObj = r.settings || {}, setKeys = Object.keys(setObj);
      const settingsHtml = setKeys.length === 0 ? "—" : setKeys.map(function (k) {
        return '<div class="text-sm"><span class="text-tertiary">' + Utils.escapeHtml(k) + ':</span> <span class="text-mono">' + Utils.escapeHtml(String(setObj[k])) + '</span></div>';
      }).join("");
      return '<tr><td class="text-bold">' + Utils.escapeHtml(nm) + '</td>'
        + '<td><span class="tag blue">' + Utils.escapeHtml(r.type || "—") + '</span></td>'
        + '<td class="text-mono text-sm text-tertiary" title="' + uuid + '">' + Utils.truncate(uuid, 14) + '</td>'
        + '<td class="text-sm">' + loc + '</td>'
        + '<td>' + settingsHtml + '</td>'
        + '<td nowrap><button class="btn btn-sm" onclick="Dashboard.verifyRepository(\'' + Utils.escapeHtml(nm) + '\')">Verify</button> '
        + '<button class="btn btn-sm" onclick="Dashboard.cleanupRepository(\'' + Utils.escapeHtml(nm) + '\')">Cleanup</button> '
        + '<button class="btn btn-sm" onclick="Dashboard.showRepoDetail(\'' + Utils.escapeHtml(nm) + '\')">Detail</button> '
        + '<button class="btn btn-sm btn-danger" onclick="Dashboard.deleteRepository(\'' + Utils.escapeHtml(nm) + '\')">Delete</button></td></tr>';
    }).join("");
    const filter = (this.snapshotFilter || "").toLowerCase();
    const fsl = filter ? sl.filter(function (s) {
      return (s.snapshot || "").toLowerCase().indexOf(filter) >= 0
        || (s.repository || "").toLowerCase().indexOf(filter) >= 0;
    }) : sl;
    const stb = document.getElementById("snapshotsTbody");
    if (fsl.length === 0) {
      stb.innerHTML = '<tr><td colspan="11" class="text-center text-tertiary">' + (sl.length === 0 ? "No snapshots found" : "No snapshots match filter") + '</td></tr>';
    } else {
      fsl.sort(function (a, b) { return (b.start_time_in_millis || 0) - (a.start_time_in_millis || 0); });
      stb.innerHTML = fsl.map(function (s) {
        const st = (s.state || "unknown").toUpperCase();
        const cl = st === "SUCCESS" ? "green" : st === "IN_PROGRESS" ? "yellow" : st === "FAILED" ? "red" : "gray";
        const ix = Array.isArray(s.indices) ? s.indices.length : (s.indices || 0);
        const ds = Array.isArray(s.data_streams) ? s.data_streams.length : 0;
        const du = s.duration_in_millis ? Utils.formatDuration(s.duration_in_millis) : "—";
        const sz = s.total_size_in_bytes ? Utils.formatBytes(s.total_size_in_bytes) : "—";
        const ver = s.version ? Utils.escapeHtml(s.version) : "—";
        const sh = s.shards || {}, shTotal = sh.total || 0, shOk = sh.successful || 0, shFail = sh.failed || 0;
        const shHtml = shTotal > 0
          ? (shFail > 0 ? '<span class="status-badge red"><span class="status-dot red"></span>' + shOk + '/' + shTotal + '</span>'
            : '<span class="text-sm nowrap"><span class="status-dot green"></span> ' + shOk + '/' + shTotal + '</span>')
          : "—";
        const failCount = (s.failures && s.failures.length) || 0;
        const failBadge = failCount > 0 ? ' <span class="tag red" title="' + failCount + ' failure(s)">⚠ ' + failCount + '</span>' : "";
        const canManage = st !== "IN_PROGRESS";
        const rp2 = Utils.escapeHtml(s.repository || "");
        const sn2 = Utils.escapeHtml(s.snapshot || "");
        return '<tr><td class="text-bold">' + Utils.escapeHtml(s.snapshot || "—") + '</td>'
          + '<td class="text-sm">' + Utils.escapeHtml(s.repository || "—") + '</td>'
          + '<td nowrap><span class="status-badge ' + cl + '"><span class="status-dot ' + cl + '"></span>' + st + '</span>' + failBadge + '</td>'
          + '<td class="text-sm text-mono">' + ver + '</td>'
          + '<td>' + Utils.formatNumber(ix) + '</td>'
          + '<td>' + (ds > 0 ? Utils.formatNumber(ds) : "—") + '</td>'
          + '<td>' + shHtml + '</td>'
          + '<td class="text-sm text-tertiary" title="' + Utils.escapeHtml(s.start_time || "") + '">' + (s.start_time_in_millis ? Utils.relativeTime(s.start_time_in_millis) : "—") + '</td>'
          + '<td>' + du + '</td><td>' + sz + '</td>'
          + '<td nowrap><button class="btn btn-sm" onclick="Dashboard.showSnapshotDetail(\'' + rp2 + '\',\'' + sn2 + '\')">Detail</button>'
          + (canManage
            ? ' <button class="btn btn-sm" onclick="Dashboard.showRestoreModal(\'' + rp2 + '\',\'' + sn2 + '\')">Restore</button>'
            + ' <button class="btn btn-sm" onclick="Dashboard.showCloneModal(\'' + rp2 + '\',\'' + sn2 + '\')">Clone</button>'
            + ' <button class="btn btn-sm btn-danger" onclick="Dashboard.deleteSnapshot(\'' + rp2 + '\',\'' + sn2 + '\')">Delete</button>'
            : ' <span class="tag yellow">In progress</span>')
          + '</td></tr>';
      }).join("");
    }
  },
  verifyRepository(nm) {
    Toast.info("Verifying repository " + nm + "…");
    Utils.postJSON("/snapshots/repositories/" + encodeURIComponent(nm) + "/verify").then(function () {
      Toast.success("Repository " + nm + " verified");
      Dashboard.loadSnapshots();
    }).catch(function (e) { Toast.error("Verification failed: " + e.message); });
  },

  cleanupRepository(nm) {
    Toast.info("Cleaning up repository " + nm + "…");
    Utils.postJSON("/snapshots/repositories/" + encodeURIComponent(nm) + "/cleanup").then(function (d) {
      const deleted = (d.results && d.results.deleted_blob_count) || 0;
      Toast.success("Repository " + nm + " cleaned up: " + deleted + " blobs deleted");
    }).catch(function (e) { Toast.error("Cleanup failed: " + e.message); });
  },

  deleteRepository(nm) {
    Modal.confirm("Delete repository '" + nm + "'?",
      "This will remove the repository registration. Snapshots on disk are not deleted.")
      .then(function () {
        Utils.deleteJSON("/snapshots/repositories/" + encodeURIComponent(nm)).then(function () {
          Toast.success("Repository " + nm + " deleted");
          Dashboard.loadSnapshots();
        }).catch(function (e) { Toast.error("Delete failed: " + e.message); });
      }).catch(function () {});
  },

  showCreateRepoModal() {
    Modal.show("Create Repository",
      '<div class="modal-form">'
      + '<label>Repository Name</label>'
      + '<input type="text" id="mfRepoName" class="form-input" placeholder="my-backup-repo">'
      + '<label>Type</label>'
      + '<select id="mfRepoType" class="form-input" onchange="Dashboard.toggleRepoSettings()">'
      + '<option value="fs">fs (shared file system)</option>'
      + '<option value="url">url (read-only URL)</option>'
      + '<option value="s3">s3</option>'
      + '<option value="gcs">gcs</option>'
      + '<option value="azure">azure</option>'
      + '<option value="source">source</option>'
      + '</select>'
      + '<label>Location (for fs / url type)</label>'
      + '<input type="text" id="mfRepoLocation" class="form-input" placeholder="/mnt/backups">'
      + '<label>Additional Settings (JSON, optional)</label>'
      + '<textarea id="mfRepoSettings" class="form-input" rows="3" placeholder=\'{"compress": true}\'></textarea>'
      + '<label class="checkbox-label"><input type="checkbox" id="mfRepoVerify" checked> Verify repository after creation</label>'
      + '</div>',
      '<button class="btn" onclick="Modal.hide()">Cancel</button> '
      + '<button class="btn btn-primary" onclick="Dashboard.createRepository()">Create</button>');
  },

  toggleRepoSettings() {
    const t = document.getElementById("mfRepoType").value;
    const loc = document.getElementById("mfRepoLocation");
    if (loc) loc.disabled = (t !== "fs" && t !== "url");
  },
  createRepository() {
    const nm = document.getElementById("mfRepoName").value.trim();
    if (!nm) { Toast.error("Repository name is required"); return; }
    const type = document.getElementById("mfRepoType").value;
    const settings = {};
    const loc = document.getElementById("mfRepoLocation").value.trim();
    if ((type === "fs" || type === "url") && loc) settings.location = loc;
    const extra = document.getElementById("mfRepoSettings").value.trim();
    if (extra) {
      try { Object.assign(settings, JSON.parse(extra)); }
      catch (e) { Toast.error("Invalid JSON in settings: " + e.message); return; }
    }
    const verify = document.getElementById("mfRepoVerify").checked;
    Modal.hide();
    Toast.info("Creating repository " + nm + "…");
    Utils.postJSON("/snapshots/repositories/" + encodeURIComponent(nm),
      { type: type, settings: settings, verify: verify }).then(function () {
      Toast.success("Repository " + nm + " created");
      Dashboard.loadSnapshots();
    }).catch(function (e) { Toast.error("Create failed: " + e.message); });
  },

  showRepoDetail(nm) {
    const r = (Cache.repositories || {})[nm] || {};
    const html = '<div class="detail-grid">'
      + '<div class="detail-row"><span class="detail-label">Name</span><span class="detail-val">' + Utils.escapeHtml(nm) + '</span></div>'
      + '<div class="detail-row"><span class="detail-label">Type</span><span class="detail-val"><span class="tag blue">' + Utils.escapeHtml(r.type || "—") + '</span></span></div>'
      + '<div class="detail-row"><span class="detail-label">Location</span><span class="detail-val text-mono text-sm">' + Utils.escapeHtml((r.settings && r.settings.location) || "—") + '</span></div>'
      + '</div>'
      + '<h4 class="modal-subtitle">Raw JSON</h4>'
      + '<div class="json-viewer">' + Utils.jsonHighlight(r) + '</div>';
    Modal.show("Repository: " + nm, html, '<button class="btn" onclick="Modal.hide()">Close</button>');
  },

  showSnapshotDetail(rp, sn) {
    Modal.show("Snapshot: " + sn, '<div class="loading-spinner"><div class="spinner"></div><span>Loading…</span></div>');
    Utils.fetchJSON("/snapshots/" + encodeURIComponent(rp) + "/" + encodeURIComponent(sn)).then(function (d) {
      const s = (d.snapshots && d.snapshots[0]) || d;
      const st = (s.state || "unknown").toUpperCase();
      const cl = st === "SUCCESS" ? "green" : st === "IN_PROGRESS" ? "yellow" : st === "FAILED" ? "red" : "gray";
      const ix = Array.isArray(s.indices) ? s.indices.length : (s.indices || 0);
      const ds = Array.isArray(s.data_streams) ? s.data_streams.length : 0;
      const sh = s.shards || {}, shTotal = sh.total || 0, shOk = sh.successful || 0, shFail = sh.failed || 0;
      let html = '<div class="detail-grid">'
        + '<div class="detail-row"><span class="detail-label">Snapshot</span><span class="detail-val text-bold">' + Utils.escapeHtml(s.snapshot || sn) + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Repository</span><span class="detail-val">' + Utils.escapeHtml(rp) + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">UUID</span><span class="detail-val text-mono text-sm">' + Utils.escapeHtml(s.uuid || "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">State</span><span class="detail-val"><span class="status-badge ' + cl + '"><span class="status-dot ' + cl + '"></span>' + st + '</span></span></div>'
        + '<div class="detail-row"><span class="detail-label">Version</span><span class="detail-val text-mono text-sm">' + Utils.escapeHtml(s.version || "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Indices</span><span class="detail-val">' + Utils.formatNumber(ix) + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Data Streams</span><span class="detail-val">' + (ds > 0 ? Utils.formatNumber(ds) : "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Shards</span><span class="detail-val">' + (shTotal > 0 ? Utils.formatNumber(shOk) + " / " + Utils.formatNumber(shTotal) + " successful" + (shFail > 0 ? ' <span style="color:var(--color-red)">(' + shFail + " failed)</span>" : "") : "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Start Time</span><span class="detail-val text-sm">' + Utils.escapeHtml(s.start_time || "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">End Time</span><span class="detail-val text-sm">' + Utils.escapeHtml(s.end_time || "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Duration</span><span class="detail-val">' + (s.duration_in_millis ? Utils.formatDuration(s.duration_in_millis) : "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Total Size</span><span class="detail-val">' + (s.total_size_in_bytes ? Utils.formatBytes(s.total_size_in_bytes) : "—") + '</span></div>'
        + '<div class="detail-row"><span class="detail-label">Global State</span><span class="detail-val">' + (s.include_global_state ? "Yes" : "No") + '</span></div>';
      if (s.metadata && Object.keys(s.metadata).length) {
        html += '<div class="detail-row"><span class="detail-label">Metadata</span><span class="detail-val text-mono text-sm">' + Utils.escapeHtml(JSON.stringify(s.metadata)) + '</span></div>';
      }
      if (s.failures && s.failures.length) {
        html += '<div class="detail-row"><span class="detail-label">Failures</span><span class="detail-val text-sm" style="color:var(--color-red)">' + s.failures.length + ' failure(s)</span></div>';
      }
      html += '</div>';
      if (Array.isArray(s.data_streams) && s.data_streams.length) {
        html += '<h4 class="modal-subtitle">Data Streams (' + s.data_streams.length + ')</h4><div class="tag-cloud">'
          + s.data_streams.slice(0, 50).map(function (i) { return '<span class="tag gray">' + Utils.escapeHtml(i) + '</span>'; }).join("")
          + (s.data_streams.length > 50 ? '<span class="tag gray">+' + (s.data_streams.length - 50) + ' more</span>' : "")
          + '</div>';
      }
      if (Array.isArray(s.feature_states) && s.feature_states.length) {
        html += '<h4 class="modal-subtitle">Feature States (' + s.feature_states.length + ')</h4><div class="tag-cloud">'
          + s.feature_states.map(function (f) { return '<span class="tag blue">' + Utils.escapeHtml(f.feature_name || "—") + '</span>'; }).join("")
          + '</div>';
      }
      if (s.failures && s.failures.length) {
        html += '<h4 class="modal-subtitle">Failures Detail</h4><div class="json-viewer">' + Utils.jsonHighlight(s.failures) + '</div>';
      }
      if (Array.isArray(s.indices) && s.indices.length) {
        html += '<h4 class="modal-subtitle">Indices (' + s.indices.length + ')</h4><div class="tag-cloud">'
          + s.indices.slice(0, 50).map(function (i) { return '<span class="tag gray">' + Utils.escapeHtml(i) + '</span>'; }).join("")
          + (s.indices.length > 50 ? '<span class="tag gray">+' + (s.indices.length - 50) + ' more</span>' : "")
          + '</div>';
      }
      html += '<h4 class="modal-subtitle">Raw JSON</h4><div class="json-viewer">' + Utils.jsonHighlight(d) + '</div>';
      Modal.show("Snapshot: " + sn, html, '<button class="btn" onclick="Modal.hide()">Close</button>');
    }).catch(function (e) {
      Modal.show("Snapshot Detail", '<div class="error-state"><div class="icon">⚠</div><div class="text">' + Utils.escapeHtml(e.message) + '</div></div>');
    });
  },
  showCreateSnapshotModal() {
    const repos = Object.keys(Cache.repositories || {});
    if (repos.length === 0) { Toast.error("No repositories available. Create a repository first."); return; }
    const repoOpts = repos.map(function (r) { return '<option value="' + Utils.escapeHtml(r) + '">' + Utils.escapeHtml(r) + '</option>'; }).join("");
    Modal.show("Create Snapshot",
      '<div class="modal-form">'
      + '<label>Repository</label>'
      + '<select id="mfSnapRepo" class="form-input">' + repoOpts + '</select>'
      + '<label>Snapshot Name</label>'
      + '<input type="text" id="mfSnapName" class="form-input" placeholder="snap_2024_01_15">'
      + '<label>Indices (comma-separated, or * for all)</label>'
      + '<input type="text" id="mfSnapIndices" class="form-input" value="*" placeholder="index1,index2 or *">'
      + '<label class="checkbox-label"><input type="checkbox" id="mfSnapGlobalState" checked> Include global state</label>'
      + '<label class="checkbox-label"><input type="checkbox" id="mfSnapPartial"> Allow partial</label>'
      + '<label class="checkbox-label"><input type="checkbox" id="mfSnapWait" checked> Wait for completion</label>'
      + '<label>Metadata (JSON, optional)</label>'
      + '<textarea id="mfSnapMeta" class="form-input" rows="3" placeholder=\'{"taken_by": "admin"}\'></textarea>'
      + '</div>',
      '<button class="btn" onclick="Modal.hide()">Cancel</button> '
      + '<button class="btn btn-primary" onclick="Dashboard.createSnapshot()">Create</button>');
  },

  createSnapshot() {
    const repo = document.getElementById("mfSnapRepo").value;
    const nm = document.getElementById("mfSnapName").value.trim();
    if (!nm) { Toast.error("Snapshot name is required"); return; }
    const indices = document.getElementById("mfSnapIndices").value.trim() || "*";
    const includeGlobalState = document.getElementById("mfSnapGlobalState").checked;
    const partial = document.getElementById("mfSnapPartial").checked;
    const wait = document.getElementById("mfSnapWait").checked;
    let metadata = undefined;
    const metaStr = document.getElementById("mfSnapMeta").value.trim();
    if (metaStr) {
      try { metadata = JSON.parse(metaStr); }
      catch (e) { Toast.error("Invalid metadata JSON: " + e.message); return; }
    }
    Modal.hide();
    Toast.info("Creating snapshot " + nm + "…");
    Utils.postJSON("/snapshots/" + encodeURIComponent(repo) + "/" + encodeURIComponent(nm), {
      indices: indices, include_global_state: includeGlobalState,
      partial: partial, wait_for_completion: wait, metadata: metadata
    }).then(function () {
      Toast.success("Snapshot " + nm + " created");
      Dashboard.loadSnapshots();
    }).catch(function (e) { Toast.error("Create failed: " + e.message); });
  },

  deleteSnapshot(rp, sn) {
    Modal.confirm("Delete snapshot '" + sn + "'?",
      "This permanently deletes the snapshot from repository '" + rp + "'. This cannot be undone.")
      .then(function () {
        Utils.deleteJSON("/snapshots/" + encodeURIComponent(rp) + "/" + encodeURIComponent(sn)).then(function () {
          Toast.success("Snapshot " + sn + " deleted");
          Dashboard.loadSnapshots();
        }).catch(function (e) { Toast.error("Delete failed: " + e.message); });
      }).catch(function () {});
  },

  showRestoreModal(rp, sn) {
    Modal.show("Restore Snapshot: " + sn,
      '<div class="modal-form">'
      + '<p class="text-tertiary text-sm" style="margin-bottom:12px">Restoring from <strong>' + Utils.escapeHtml(rp) + "/" + Utils.escapeHtml(sn) + '</strong></p>'
      + '<label>Indices (comma-separated, or * for all in snapshot)</label>'
      + '<input type="text" id="mfRstIndices" class="form-input" value="*" placeholder="index1,index2">'
      + '<label>Rename Pattern (optional, regex)</label>'
      + '<input type="text" id="mfRstPattern" class="form-input" placeholder="old_index_(.+)">'
      + '<label>Rename Replacement (optional)</label>'
      + '<input type="text" id="mfRstReplacement" class="form-input" placeholder="restored_index_$1">'
      + '<label class="checkbox-label"><input type="checkbox" id="mfRstGlobalState"> Include global state</label>'
      + '<label class="checkbox-label"><input type="checkbox" id="mfRstAliases" checked> Include aliases</label>'
      + '<label class="checkbox-label"><input type="checkbox" id="mfRstWait" checked> Wait for completion</label>'
      + '</div>',
      '<button class="btn" onclick="Modal.hide()">Cancel</button> '
      + '<button class="btn btn-primary" onclick="Dashboard.restoreSnapshot(\'' + Utils.escapeHtml(rp) + '\',\'' + Utils.escapeHtml(sn) + '\')">Restore</button>');
  },
  restoreSnapshot(rp, sn) {
    const indices = document.getElementById("mfRstIndices").value.trim() || "*";
    const pattern = document.getElementById("mfRstPattern").value.trim() || null;
    const replacement = document.getElementById("mfRstReplacement").value.trim() || null;
    const includeGlobalState = document.getElementById("mfRstGlobalState").checked;
    const includeAliases = document.getElementById("mfRstAliases").checked;
    const wait = document.getElementById("mfRstWait").checked;
    Modal.hide();
    Toast.info("Restoring snapshot " + sn + "…");
    Utils.postJSON("/snapshots/" + encodeURIComponent(rp) + "/" + encodeURIComponent(sn) + "/restore", {
      indices: indices, include_global_state: includeGlobalState,
      include_aliases: includeAliases, rename_pattern: pattern,
      rename_replacement: replacement, wait_for_completion: wait
    }).then(function () {
      Toast.success("Restore of " + sn + " completed");
      Dashboard.loadSnapshots();
    }).catch(function (e) { Toast.error("Restore failed: " + e.message); });
  },

  showCloneModal(rp, sn) {
    Modal.show("Clone Snapshot: " + sn,
      '<div class="modal-form">'
      + '<p class="text-tertiary text-sm" style="margin-bottom:12px">Cloning from <strong>' + Utils.escapeHtml(rp) + "/" + Utils.escapeHtml(sn) + '</strong></p>'
      + '<label>Target Snapshot Name</label>'
      + '<input type="text" id="mfCloneTarget" class="form-input" placeholder="snap_2024_01_15_copy">'
      + '<label>Indices (comma-separated, required)</label>'
      + '<input type="text" id="mfCloneIndices" class="form-input" placeholder="index1,index2">'
      + '</div>',
      '<button class="btn" onclick="Modal.hide()">Cancel</button> '
      + '<button class="btn btn-primary" onclick="Dashboard.cloneSnapshot(\'' + Utils.escapeHtml(rp) + '\',\'' + Utils.escapeHtml(sn) + '\')">Clone</button>');
  },

  cloneSnapshot(rp, sn) {
    const target = document.getElementById("mfCloneTarget").value.trim();
    if (!target) { Toast.error("Target snapshot name is required"); return; }
    const indices = document.getElementById("mfCloneIndices").value.trim();
    if (!indices) { Toast.error("Indices are required for cloning"); return; }
    Modal.hide();
    Toast.info("Cloning snapshot " + sn + "…");
    Utils.postJSON("/snapshots/" + encodeURIComponent(rp) + "/" + encodeURIComponent(sn) + "/clone", {
      target_snapshot: target, indices: indices
    }).then(function () {
      Toast.success("Snapshot " + sn + " cloned to " + target);
      Dashboard.loadSnapshots();
    }).catch(function (e) { Toast.error("Clone failed: " + e.message); });
  },
  renderTemplates() {
    const tp = Cache.templates || {};
    const it = tp.index || {}, ct = tp.component || {}, lt = tp.legacy || {};
    const idxNames = Object.keys(it), compNames = Object.keys(ct), legNames = Object.keys(lt);
    const itb = document.getElementById("indexTemplatesTbody");
    if (itb) {
      if (idxNames.length === 0) itb.innerHTML = '<tr><td colspan="3" class="text-center text-tertiary">No index templates</td></tr>';
      else itb.innerHTML = idxNames.map(function (nm) {
        const t = it[nm];
        const it0 = (t.index_templates && t.index_templates[0]) || {};
        const patterns = Array.isArray(it0.index_patterns) ? it0.index_patterns.join(", ") : (it0.index_patterns || "—");
        const prio = it0.priority || "—";
        return '<tr><td class="text-bold">' + Utils.escapeHtml(nm) + '</td>'
          + '<td class="text-sm text-mono">' + Utils.escapeHtml(patterns) + '</td>'
          + '<td class="text-sm">' + prio + '</td></tr>';
      }).join("");
    }
    const ctb = document.getElementById("componentTemplatesTbody");
    if (ctb) {
      if (compNames.length === 0) ctb.innerHTML = '<tr><td colspan="2" class="text-center text-tertiary">No component templates</td></tr>';
      else ctb.innerHTML = compNames.map(function (nm) {
        return '<tr><td class="text-bold">' + Utils.escapeHtml(nm) + '</td>'
          + '<td><button class="btn btn-sm" onclick="Dashboard.showTemplateDetail(\'component\',\'' + Utils.escapeHtml(nm) + '\')">Detail</button></td></tr>';
      }).join("");
    }
    const ltb = document.getElementById("legacyTemplatesTbody");
    if (ltb) {
      if (legNames.length === 0) ltb.innerHTML = '<tr><td colspan="3" class="text-center text-tertiary">No legacy templates</td></tr>';
      else ltb.innerHTML = legNames.map(function (nm) {
        const t = lt[nm];
        const patterns = Array.isArray(t.index_patterns) ? t.index_patterns.join(", ") : (t.index_patterns || "—");
        return '<tr><td class="text-bold">' + Utils.escapeHtml(nm) + '</td>'
          + '<td class="text-sm text-mono">' + Utils.escapeHtml(patterns) + '</td>'
          + '<td class="text-sm">' + (t.order !== undefined ? t.order : "—") + '</td></tr>';
      }).join("");
    }
  },

  showTemplateDetail(type, nm) {
    const tp = Cache.templates || {};
    const data = (type === "component" ? tp.component : type === "legacy" ? tp.legacy : tp.index) || {};
    const d = data[nm] || {};
    Modal.show(Utils.escapeHtml(type) + " Template: " + nm,
      '<div class="json-viewer">' + Utils.jsonHighlight(d) + '</div>',
      '<button class="btn" onclick="Modal.hide()">Close</button>');
  },

  renderSnapshotStatus() {
    const ss = Cache.snapshotStatus || {};
    const snaps = ss.snapshots || {};
    const repos = Object.keys(snaps);
    const el = document.getElementById("snapshotStatusContent");
    const card = document.getElementById("snapshotStatusCard");
    if (!el) return;
    if (card) card.style.display = repos.length > 0 ? "" : "none";
    if (repos.length === 0) {
      el.innerHTML = '<div class="empty-state text-tertiary text-sm">No snapshots currently in progress</div>';
      return;
    }
    el.innerHTML = repos.map(function (repo) {
      const repoData = snaps[repo] || {};
      const snapList = repoData.snapshots || [];
      return '<div class="status-card">'
        + '<div class="status-card-header"><span class="text-bold">' + Utils.escapeHtml(repo) + '</span> '
        + '<span class="tag yellow">IN PROGRESS</span></div>'
        + snapList.map(function (s) {
          const stats = s.stats || {}, tot = stats.total || {}, proc = stats.processed || {};
          const totalFiles = tot.file_count || 0, procFiles = proc.file_count || 0;
          const totalBytes = tot.size_in_bytes || 0, procBytes = proc.size_in_bytes || 0;
          const pct = totalFiles > 0 ? Math.round(procFiles / totalFiles * 100) : 0;
          const sh = s.shards || {}, ix = Array.isArray(s.indices) ? s.indices.length : 0;
          return '<div class="status-item">'
            + '<span class="text-bold">' + Utils.escapeHtml(s.snapshot || "—") + '</span> '
            + '<span class="text-sm text-tertiary">State: ' + Utils.escapeHtml(s.state || "—") + '</span>'
            + '<div class="text-sm text-tertiary">' + Utils.formatNumber(ix) + " indices"
            + (sh.total ? " · " + sh.successful + "/" + sh.total + " shards" : "") + "</div>"
            + '<div class="progress-bar"><div class="progress-fill" style="width:' + pct + '%"></div></div>'
            + '<span class="text-sm text-tertiary">' + pct + "% — " + Utils.formatNumber(procFiles) + "/" + Utils.formatNumber(totalFiles) + " files"
            + (totalBytes > 0 ? " · " + Utils.formatBytes(procBytes) + "/" + Utils.formatBytes(totalBytes) : "")
            + "</span>"
            + '</div>';
        }).join("")
        + '</div>';
    }).join("");
  }
};

document.addEventListener("DOMContentLoaded", function () { Dashboard.init(); });
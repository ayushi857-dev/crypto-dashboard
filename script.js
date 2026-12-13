const API = "https://api.coingecko.com/api/v3";
const REFRESH_MS = 60000;

const state = {
  coins: [],
  currency: "usd",
  selectedId: null,
  query: "",
};

const els = {
  grid: document.getElementById("grid"),
  search: document.getElementById("search"),
  currency: document.getElementById("currency"),
  banner: document.getElementById("banner"),
  chartTitle: document.getElementById("chart-title"),
  canvas: document.getElementById("chart"),
};

let chart = null;

// ---------- Helpers ----------
function formatMoney(value, currency) {
  if (value == null) return "—";
  const locale = currency === "inr" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: value < 1 ? 6 : 2,
  }).format(value);
}

function formatCompact(value, currency) {
  if (value == null) return "—";
  const locale = currency === "inr" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function showBanner(message) {
  els.banner.textContent = message;
  els.banner.classList.remove("hidden");
}
function hideBanner() {
  els.banner.classList.add("hidden");
}

// Demo data so the UI still works if the API is blocked or rate-limited
const DEMO_COINS = [
  { id: "bitcoin", symbol: "btc", name: "Bitcoin", image: "", current_price: 95000, price_change_percentage_24h: 1.2, market_cap: 1.9e12, market_cap_rank: 1 },
  { id: "ethereum", symbol: "eth", name: "Ethereum", image: "", current_price: 3400, price_change_percentage_24h: -0.8, market_cap: 4.1e11, market_cap_rank: 2 },
  { id: "solana", symbol: "sol", name: "Solana", image: "", current_price: 210, price_change_percentage_24h: 3.4, market_cap: 1e11, market_cap_rank: 5 },
  { id: "dogecoin", symbol: "doge", name: "Dogecoin", image: "", current_price: 0.38, price_change_percentage_24h: -2.1, market_cap: 5.5e10, market_cap_rank: 8 },
];

function demoChart(basePrice) {
  const points = [];
  let p = basePrice;
  const now = Date.now();
  for (let i = 0; i < 168; i++) {
    p = p * (1 + (Math.random() - 0.5) * 0.02);
    points.push([now - (168 - i) * 3600e3, p]);
  }
  return points;
}

// ---------- API ----------
async function fetchCoins() {
  const url = `${API}/coins/markets?vs_currency=${state.currency}&order=market_cap_desc&per_page=20&page=1&sparkline=false&price_change_percentage=24h`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.json();
}

async function fetchChart(id) {
  const url = `${API}/coins/${id}/market_chart?vs_currency=${state.currency}&days=7`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Chart error ${res.status}`);
  const data = await res.json();
  return data.prices;
}

// ---------- Render ----------
function renderGrid() {
  const q = state.query.trim().toLowerCase();
  const list = state.coins.filter(
    (c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q)
  );

  if (!list.length) {
    els.grid.innerHTML = `<div class="empty">No coins match "${escapeHtml(state.query)}"</div>`;
    return;
  }

  els.grid.innerHTML = list
    .map((c, i) => {
      const change = c.price_change_percentage_24h ?? 0;
      const dir = change >= 0 ? "up" : "down";
      const arrow = change >= 0 ? "▲" : "▼";
      const active = c.id === state.selectedId ? "active" : "";
      return `
        <article class="coin ${active}" data-id="${c.id}" data-name="${escapeHtml(c.name)}" style="--delay:${i * 0.05}s">
          <div class="coin-top">
            ${c.image ? `<img src="${c.image}" alt="${escapeHtml(c.name)}" />` : `<div class="logo" style="width:40px;height:40px;font-size:18px">${escapeHtml(c.symbol.charAt(0).toUpperCase())}</div>`}
            <div>
              <div class="coin-name">${escapeHtml(c.name)}</div>
              <div class="coin-symbol">${escapeHtml(c.symbol)}</div>
            </div>
            <span class="coin-rank">#${c.market_cap_rank ?? "-"}</span>
          </div>
          <div class="price">${formatMoney(c.current_price, state.currency)}</div>
          <span class="change ${dir}">${arrow} ${Math.abs(change).toFixed(2)}%</span>
          <div class="mcap">Market cap: ${formatCompact(c.market_cap, state.currency)}</div>
        </article>`;
    })
    .join("");
}

function showSkeletons() {
  els.grid.innerHTML = Array.from({ length: 8 })
    .map(() => `<div class="skeleton"></div>`)
    .join("");
}

function drawChart(points, title) {
  if (typeof Chart === "undefined") { els.chartTitle.textContent = title + " (chart library unavailable)"; return; }
  els.chartTitle.textContent = title;
  const labels = points.map((p) => {
    const d = new Date(p[0]);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  });
  const values = points.map((p) => p[1]);

  const ctx = els.canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 280);
  gradient.addColorStop(0, "rgba(124, 92, 255, 0.45)");
  gradient.addColorStop(1, "rgba(124, 92, 255, 0)");

  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: `Price (${state.currency.toUpperCase()})`,
          data: values,
          borderColor: "#a78bfa",
          backgroundColor: gradient,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
          borderWidth: 2.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 900, easing: "easeOutQuart" },
      interaction: { intersect: false, mode: "index" },
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#8a93a8", maxTicksLimit: 7 }, grid: { display: false } },
        y: { ticks: { color: "#8a93a8" }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

// ---------- Actions ----------
async function selectCoin(id, name) {
  state.selectedId = id;
  document.querySelectorAll(".coin").forEach((el) => {
    el.classList.toggle("active", el.dataset.id === id);
  });
  els.chartTitle.textContent = `${name} — loading...`;
  const coin = state.coins.find((c) => c.id === id);
  try {
    const prices = await fetchChart(id);
    drawChart(prices, `${name} — 7 day price`);
  } catch (err) {
    showBanner("Could not load chart, showing demo data. " + err.message);
    drawChart(demoChart(coin?.current_price ?? 100), `${name} — demo data`);
  }
}

async function loadAll(isRefresh = false) {
  if (!isRefresh) showSkeletons();
  try {
    state.coins = await fetchCoins();
    hideBanner();
  } catch (err) {
    showBanner("Live data unavailable (" + err.message + "). Showing demo prices.");
    state.coins = DEMO_COINS.map((c) => ({ ...c, current_price: convertDemo(c.current_price) }));
  }
  renderGrid();

  // Keep the selected coin, or pick the first one on first load
  if (!state.selectedId && state.coins.length) {
    state.selectedId = state.coins[0].id;
  }
  const selected = state.coins.find((c) => c.id === state.selectedId);
  if (selected && !isRefresh) selectCoin(selected.id, selected.name);
}

function convertDemo(usd) {
  return state.currency === "inr" ? usd * 83 : usd;
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------- Events ----------
els.grid.addEventListener("click", (e) => {
  const card = e.target.closest(".coin");
  if (card) selectCoin(card.dataset.id, card.dataset.name);
});

els.search.addEventListener("input", (e) => {
  state.query = e.target.value;
  renderGrid();
});

els.currency.addEventListener("change", (e) => {
  state.currency = e.target.value;
  loadAll();
});

// Auto refresh
setInterval(() => loadAll(true), REFRESH_MS);

loadAll();

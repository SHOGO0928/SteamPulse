
const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

const $ = (id) => document.getElementById(id);

let allGames = [];

async function api(path) {
  const response = await fetch(`${API_URL}${path}`);

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error);
  }

  return data;
}

function formatPlaytime(minutes) {
  const hours = Math.floor((minutes || 0) / 60);
  return `${hours.toLocaleString("ja-JP")} 時間`;
}

function setStatus(status) {
  const statusElement = $("status");
  const dot = $("status-dot");

  statusElement.textContent = status || "Unknown";
  dot.className = "status-dot";

  if (status === "Offline") {
    dot.classList.add("offline");
  } else if (status === "Busy") {
    dot.classList.add("busy");
  } else if (["Away", "Snooze"].includes(status)) {
    dot.classList.add("away");
  } else {
    dot.classList.add("online");
  }
}

async function loadProfile() {
  try {
    const profile = await api("/profile");

    $("username").textContent = profile.name || "Unknown";
    $("avatar").src = profile.avatar || "";
    $("profile-link").href = profile.profileUrl || "#";

    setStatus(profile.status);
  } catch (error) {
    $("username").textContent = "プロフィール取得失敗";
    setStatus("Offline");
    console.error("Profile error:", error);
  }
}

async function loadLevel() {
  try {
    const data = await api("/level");
    $("steam-level").textContent = data.level ?? "--";
  } catch (error) {
    $("steam-level").textContent = "--";
    console.error("Level error:", error);
  }
}

function renderGames(games) {
  const list = $("game-list");

  if (!games.length) {
    list.innerHTML = '<p class="empty-message">ゲームが見つかりません。</p>';
    return;
  }

  list.innerHTML = games.map(game => {
    const image = `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header.jpg`;

    return `
      <article class="game-card">
        <img
          class="game-image"
          src="${image}"
          alt=""
          loading="lazy"
          onerror="this.style.visibility='hidden'"
        >

        <div class="game-info">
          <h3>${escapeHTML(game.name || "Unknown Game")}</h3>
          <p>プレイ時間：${formatPlaytime(game.playtime_forever)}</p>
        </div>

        <div class="game-actions">
          <button
            class="achievement-button"
            data-appid="${Number(game.appid)}"
            data-name="${escapeHTML(game.name || "Unknown Game")}"
          >
            実績を見る
          </button>
        </div>
      </article>
    `;
  }).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

async function loadGames() {
  try {
    const data = await api("/games");

    allGames = data.games || [];

    $("total-games").textContent =
      (data.totalGames ?? allGames.length).toLocaleString("ja-JP");

    $("total-hours").textContent =
      formatPlaytime(data.totalPlaytimeMinutes);

    allGames.sort((a, b) =>
      (b.playtime_forever || 0) - (a.playtime_forever || 0)
    );

    renderGames(allGames);
  } catch (error) {
    $("game-list").innerHTML =
      '<p class="error-message">ゲーム一覧を取得できませんでした。</p>';

    console.error("Games error:", error);
  }
}

async function loadAchievements(appid, gameName) {
  const panel = $("achievement-panel");

  panel.innerHTML =
    '<p class="loading">実績を読み込んでいます...</p>';

  try {
    const data = await api(`/achievements?appid=${appid}`);

    const achievements = data.achievements || [];

    $("total-achievements").textContent =
      Number(data.totalUnlocked || 0).toLocaleString("ja-JP");

    if (!achievements.length) {
      panel.innerHTML =
        '<p class="empty-message">このゲームの実績情報は取得できませんでした。</p>';
      return;
    }

    const unlocked = achievements.filter(item => item.achieved);

    panel.innerHTML = `
      <h3>${escapeHTML(gameName)}</h3>
      <p class="stat-label">
        ${unlocked.length} / ${achievements.length} 実績解除
      </p>

      <div class="achievement-list">
        ${achievements.map(item => `
          <div class="achievement-item ${item.achieved ? "" : "locked"}">
            <img
              src="${escapeHTML(item.icon || item.icongray || "")}"
              alt=""
              loading="lazy"
            >

            <div>
              <strong>${escapeHTML(item.displayName || item.name)}</strong>
              <p>${escapeHTML(item.description || (item.achieved ? "解除済み" : "未解除"))}</p>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  } catch (error) {
    panel.innerHTML =
      '<p class="error-message">実績を取得できませんでした。プロフィールの公開設定などを確認してください。</p>';

    console.error("Achievements error:", error);
  }
}

$("game-search").addEventListener("input", event => {
  const keyword = event.target.value.trim().toLowerCase();

  const filtered = allGames.filter(game =>
    (game.name || "").toLowerCase().includes(keyword)
  );

  renderGames(filtered);
});

$("game-list").addEventListener("click", event => {
  const button = event.target.closest(".achievement-button");

  if (!button) return;

  const appid = button.dataset.appid;
  const name = button.dataset.name;

  loadAchievements(appid, name);
});

async function initialize() {
  await Promise.all([
    loadProfile(),
    loadLevel(),
    loadGames()
  ]);
}

initialize();

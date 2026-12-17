
const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

const $ = id => document.getElementById(id);

const FAVORITES_KEY = "steampulse_favorites";
const ACTIVITY_KEY = "steampulse_activity";
const SETTINGS_KEY = "steampulse_settings";

let allGames = [];
let currentProfile = null;
let currentAchievements = [];
let currentGameName = "";
let isRefreshing = false;
let autoRefreshTimer = null;
let playingStartedAt = null;

const defaultSettings = {
  theme: "blue",
  background: "default",
  autoRefresh: true,
  refreshInterval: 60000,
  animations: true,
  showHomeStats: true
};

let settings = {
  ...defaultSettings,
  ...loadSavedSettings()
};

function loadSavedSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

async function api(path) {
  const response = await fetch(`${API_URL}${path}`);

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Invalid API response: ${response.status}`);
  }

  if (!response.ok) {
    throw new Error(data.error || `API error: ${response.status}`);
  }

  return data;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function formatPlaytime(minutes) {
  const hours = (Number(minutes) || 0) / 60;
  return `${hours.toFixed(1)}時間`;
}

function showToast(message, type = "") {
  const container = $("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => toast.remove(), 3500);
}

function animateNumber(element, target) {
  if (!element) return;
  element.textContent = Number(target || 0).toLocaleString("ja-JP");
}

function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.dataset.page === pageName);
  });

  document.querySelectorAll("[data-page-link]").forEach(button => {
    button.classList.toggle("active", button.dataset.pageLink === pageName);
  });

  const names = {
    home: "ホーム",
    library: "ライブラリ",
    achievements: "実績",
    statistics: "統計",
    settings: "設定"
  };

  if ($("page-title")) {
    $("page-title").textContent = names[pageName] || "ホーム";
  }

  $("sidebar")?.classList.remove("open");
}

document.addEventListener("click", event => {
  const link = event.target.closest("[data-page-link]");
  if (link) {
    event.preventDefault();
    showPage(link.dataset.pageLink);
  }
});

$("menu-toggle")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

function applyTheme(theme) {
  document.body.dataset.theme = theme;

  document.querySelectorAll("[data-theme]").forEach(button => {
    button.classList.toggle("active", button.dataset.theme === theme);
  });
}

function applyBackground(value) {
  document.body.dataset.background = value;
}

function applyAnimationSetting() {
  document.body.classList.toggle("no-animations", !settings.animations);
}

function applySettings() {
  applyTheme(settings.theme);
  applyBackground(settings.background);
  applyAnimationSetting();

  if ($("auto-refresh-toggle")) {
    $("auto-refresh-toggle").checked = settings.autoRefresh;
  }

  if ($("animation-toggle")) {
    $("animation-toggle").checked = settings.animations;
  }

  if ($("background-style")) {
    $("background-style").value = settings.background;
  }

  if ($("show-home-stats")) {
    $("show-home-stats").checked = settings.showHomeStats;
  }

  if ($("refresh-interval")) {
    $("refresh-interval").value = String(settings.refreshInterval);
  }

  applyHomeVisibility();
  setupAutoRefresh();
}

function applyHomeVisibility() {
  const stats = document.querySelector(".stats-grid");
  if (stats) stats.hidden = !settings.showHomeStats;
}

document.querySelectorAll("[data-theme]").forEach(button => {
  button.addEventListener("click", () => {
    settings.theme = button.dataset.theme;
    saveSettings();
    applyTheme(settings.theme);
  });
});

$("background-style")?.addEventListener("change", event => {
  settings.background = event.target.value;
  saveSettings();
  applyBackground(settings.background);
});

$("show-home-stats")?.addEventListener("change", event => {
  settings.showHomeStats = event.target.checked;
  saveSettings();
  applyHomeVisibility();
});

$("animation-toggle")?.addEventListener("change", event => {
  settings.animations = event.target.checked;
  saveSettings();
  applyAnimationSetting();
});

function setStatus(status) {
  const online = status && status !== "Offline";

  if ($("status")) {
    $("status").textContent = status || "不明";
  }

  ["status-dot", "activity-status-dot"].forEach(id => {
    const dot = $(id);
    if (dot) dot.className = `status-dot ${online ? "online" : "offline"}`;
  });

  if ($("activity-status")) {
    $("activity-status").textContent = status || "不明";
  }
}

function renderActivityStatus(profile) {
  if (!$("offline-duration")) return;

  if (profile.status === "Offline" && profile.lastlogoff) {
    const elapsed = Math.max(0, Date.now() - profile.lastlogoff * 1000);
    const hours = Math.floor(elapsed / 3600000);
    const minutes = Math.floor((elapsed % 3600000) / 60000);

    $("offline-duration").textContent =
      `最終オンラインから ${hours}時間 ${minutes}分`;
  } else {
    $("offline-duration").textContent = "現在Steamに接続しています";
  }
}

function renderCurrentlyPlaying(profile) {
  const playing = profile.gameName;

  if (!playing) {
    playingStartedAt = null;

    if ($("playing-name")) $("playing-name").textContent = "現在プレイしていません";
    if ($("playing-description")) $("playing-description").textContent = "Steamのプレイ状況";
    if ($("playing-elapsed")) $("playing-elapsed").textContent = "ゲーム起動を待っています";
    return;
  }

  if (!playingStartedAt || currentProfile?.gameName !== playing) {
    playingStartedAt = Date.now();
  }

  if ($("playing-name")) $("playing-name").textContent = playing;
  if ($("playing-description")) $("playing-description").textContent = "現在プレイ中";
  updatePlayingElapsed();
}

function updatePlayingElapsed() {
  if (!playingStartedAt || !$("playing-elapsed")) return;

  const seconds = Math.floor((Date.now() - playingStartedAt) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  $("playing-elapsed").textContent =
    `このセッション: ${hours}時間 ${minutes % 60}分`;
}

function renderProfileDetails(profile = currentProfile) {
  const container = $("profile-details");
  if (!container || !profile) return;

  const details = [
    ["プロフィール状態", profile.status || "不明"],
    ["Steam ID", profile.steamid || profile.steamId || "取得不可"],
    ["アカウント名", profile.name || "不明"],
    ["最終ログイン", profile.lastlogoff
      ? new Date(profile.lastlogoff * 1000).toLocaleString("ja-JP")
      : "不明"]
  ];

  container.innerHTML = details.map(([label, value]) => `
    <div class="detail-card">
      <span class="detail-label">${escapeHTML(label)}</span>
      <strong class="detail-value">${escapeHTML(value)}</strong>
    </div>
  `).join("");
}

async function loadProfileItems() {
  try {
    const data = await api("/profile-items");

    const frame = data.avatarFrame;
    const avatar = data.animatedAvatar;

    const wrapper = document.querySelector(".steampulse-avatar-wrap");
    if (!wrapper) return;

    wrapper.querySelectorAll(".steampulse-avatar-frame, .steampulse-avatar-video").forEach(el => el.remove());

    const avatarPath =
      avatar?.movieWebm ||
      avatar?.movieMp4 ||
      "";

    const framePath =
      frame?.imageSmall ||
      frame?.imageLarge ||
      "";

    if (avatarPath) {
      const video = document.createElement("video");
      video.className = "steampulse-avatar-video";
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;

      const source = document.createElement("source");
      source.src = avatarPath;
      source.type = avatarPath.endsWith(".webm") ? "video/webm" : "video/mp4";
      video.appendChild(source);

      wrapper.appendChild(video);
      video.play().catch(() => {});
    }

    if (framePath) {
      const image = document.createElement("img");
      image.className = "steampulse-avatar-frame";
      image.alt = "";
      image.src = framePath.startsWith("http")
        ? framePath
        : `https://shared.fastly.steamstatic.com/community_assets/images/${framePath}`;

      wrapper.appendChild(image);
    }
  } catch (error) {
    console.error("Profile items error:", error);
  }
}

async function loadProfile() {
  try {
    const profile = await api("/profile");
    currentProfile = profile;

    if ($("username")) $("username").textContent = profile.name || "Unknown";

    if ($("avatar") && profile.avatar) {
      $("avatar").style.visibility = "visible";
      $("avatar").src = profile.avatar;
      $("avatar").onerror = () => {
        $("avatar").style.visibility = "hidden";
      };
    }

    if ($("profile-link")) {
      $("profile-link").href = profile.profileUrl || "#";
    }

    setStatus(profile.status);
    renderActivityStatus(profile);
    renderCurrentlyPlaying(profile);
    renderProfileDetails(profile);

    await loadProfileItems();
  } catch (error) {
    console.error("Profile error:", error);
    showToast("プロフィールを取得できませんでした", "error");
  }
}

async function loadLevel() {
  try {
    const data = await api("/level");
    if ($("steam-level")) $("steam-level").textContent = data.level ?? "--";
  } catch (error) {
    console.error("Level error:", error);
  }
}

function imageForGame(game) {
  if (game.header_image) return game.header_image;

  if (game.appid) {
    return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${Number(game.appid)}/header.jpg`;
  }

  return "";
}

function renderRecentGames(games) {
  const list = $("recent-games-list");
  if (!list) return;

  if (!games.length) {
    list.innerHTML = `<p class="empty-message">最近プレイしたゲームはありません。</p>`;
    return;
  }

  list.innerHTML = games.map(game => {
    const image = imageForGame(game);

    return `
      <article class="recent-game-item">
        ${image
          ? `<img class="recent-game-image" src="${escapeHTML(image)}" alt="" loading="lazy">`
          : `<div class="recent-game-image"></div>`}
        <div class="recent-game-info">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <span>直近2週間：${formatPlaytime(game.playtime_2weeks)}</span>
          <span>総プレイ時間：${formatPlaytime(game.playtime_forever)}</span>
        </div>
      </article>
    `;
  }).join("");
}

async function loadRecentGames() {
  try {
    const data = await api("/recent-games");
    renderRecentGames(data.games || []);
  } catch (error) {
    console.error("Recent games error:", error);
    if ($("recent-games-list")) {
      $("recent-games-list").innerHTML =
        `<p class="empty-message">最近のゲームを取得できませんでした。</p>`;
    }
  }
}

function getFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(saved) ? saved.map(Number) : [];
  } catch {
    return [];
  }
}

function saveFavorites(favorites) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
}

function renderGames(games) {
  const list = $("game-list");
  if (!list) return;

  if (!games.length) {
    list.innerHTML = `<p class="empty-message">ゲームが見つかりません。</p>`;
    return;
  }

  const favorites = getFavorites();

  list.innerHTML = games.map(game => {
    const appid = Number(game.appid);
    const favorite = favorites.includes(appid);
    const image = imageForGame(game);

    return `
      <article class="game-item">
        ${image
          ? `<img class="game-image" src="${escapeHTML(image)}" alt="" loading="lazy">`
          : `<div class="game-image"></div>`}
        <div class="game-info">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <span>プレイ時間：${formatPlaytime(game.playtime_forever)}</span>
        </div>
        <div class="game-actions">
          <button class="favorite-button ${favorite ? "active" : ""}" data-favorite="${appid}">
            ${favorite ? "★" : "☆"}
          </button>
          <button class="achievement-button" data-appid="${appid}" data-name="${escapeHTML(game.name || "")}">
            実績を見る
          </button>
        </div>
      </article>
    `;
  }).join("");
}

function renderFavoriteGames() {
  const list = $("favorite-games-list");
  if (!list) return;

  const favorites = getFavorites();
  const games = allGames.filter(game => favorites.includes(Number(game.appid)));

  if (!games.length) {
    list.innerHTML = `<p class="empty-message">まだお気に入りがありません。</p>`;
    return;
  }

  list.innerHTML = games.map(game => {
    const image = imageForGame(game);

    return `
      <article class="favorite-game-item">
        ${image
          ? `<img class="favorite-game-image" src="${escapeHTML(image)}" alt="">`
          : `<div class="favorite-game-image"></div>`}
        <div class="favorite-game-info">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <span>${formatPlaytime(game.playtime_forever)}</span>
        </div>
        <button class="favorite-button active" data-favorite="${Number(game.appid)}">★</button>
      </article>
    `;
  }).join("");
}

function toggleFavorite(appid) {
  let favorites = getFavorites();

  if (favorites.includes(Number(appid))) {
    favorites = favorites.filter(id => id !== Number(appid));
    showToast("お気に入りから削除しました");
  } else {
    favorites.push(Number(appid));
    showToast("お気に入りに追加しました", "success");
  }

  saveFavorites(favorites);
  renderFilteredGames();
  renderFavoriteGames();
}

function renderTopRanking(games) {
  const list = $("ranking-list");
  if (!list) return;

  const ranking = [...games]
    .filter(game => Number(game.playtime_forever) > 0)
    .sort((a, b) => Number(b.playtime_forever) - Number(a.playtime_forever))
    .slice(0, 10);

  if (!ranking.length) {
    list.innerHTML = `<p class="empty-message">ランキング対象のゲームがありません。</p>`;
    return;
  }

  const maxMinutes = Number(ranking[0].playtime_forever) || 1;

  list.innerHTML = ranking.map((game, index) => {
    const minutes = Number(game.playtime_forever) || 0;
    const percent = Math.max(1, minutes / maxMinutes * 100);

    return `
      <article class="ranking-item">
        <span class="ranking-number">${index + 1}</span>
        <div class="ranking-game">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <div class="ranking-bar">
            <div class="ranking-bar-fill" style="width:${percent}%"></div>
          </div>
        </div>
        <span class="ranking-time">${formatPlaytime(minutes)}</span>
      </article>
    `;
  }).join("");
}

function getActivityData() {
  try {
    return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveActivityData(data) {
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify(data));
}

function recordActivitySnapshot() {
  if (!allGames.length) return;

  const today = new Date().toLocaleDateString("sv-SE");
  const current = {};

  allGames.forEach(game => {
    current[game.appid] = Number(game.playtime_forever) || 0;
  });

  const data = getActivityData();
  const previous = data.lastSnapshot || {};
  let minutesPlayed = 0;

  for (const appid in current) {
    const oldMinutes = Number(previous[appid]) || 0;
    minutesPlayed += Math.max(0, current[appid] - oldMinutes);
  }

  if (Object.keys(previous).length > 0 && minutesPlayed > 0) {
    data.days = data.days || {};
    data.days[today] = (Number(data.days[today]) || 0) + minutesPlayed;
  }

  data.lastSnapshot = current;
  data.updatedAt = new Date().toISOString();
  saveActivityData(data);
}

function renderActivityCalendar() {
  const container = $("activity-calendar");
  if (!container) return;

  const days = getActivityData().days || {};
  const today = new Date();
  const calendarDays = [];

  for (let i = 83; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);

    const key = date.toLocaleDateString("sv-SE");
    calendarDays.push({ key, minutes: Number(days[key]) || 0 });
  }

  const maxMinutes = Math.max(1, ...calendarDays.map(day => day.minutes));

  container.innerHTML = `
    <div class="calendar-grid">
      ${calendarDays.map(day => {
        let level = 0;
        if (day.minutes > 0) {
          const ratio = day.minutes / maxMinutes;
          if (ratio < .25) level = 1;
          else if (ratio < .5) level = 2;
          else if (ratio < .75) level = 3;
          else level = 4;
        }

        return `<div class="calendar-day level-${level}" title="${day.key}: ${formatPlaytime(day.minutes)}"></div>`;
      }).join("")}
    </div>
  `;
}

function renderPlaytimeChart() {
  const container = $("playtime-chart");
  if (!container) return;

  const days = getActivityData().days || {};
  const range = Number($("chart-range")?.value || 30);
  const data = [];

  for (let i = range - 1; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = date.toLocaleDateString("sv-SE");
    data.push({ key, minutes: Number(days[key]) || 0 });
  }

  const total = data.reduce((sum, day) => sum + day.minutes, 0);
  const max = Math.max(1, ...data.map(day => day.minutes));

  if ($("chart-total")) {
    $("chart-total").textContent = formatPlaytime(total);
  }

  container.innerHTML = data.map(day => {
    const height = Math.max(3, day.minutes / max * 145);
    const label = day.key.slice(5);

    return `
      <div class="chart-column" title="${day.key}: ${formatPlaytime(day.minutes)}">
        <div class="chart-bar" style="height:${height}px"></div>
        <span class="chart-label">${label}</span>
      </div>
    `;
  }).join("");
}

$("chart-range")?.addEventListener("change", () => {
  renderPlaytimeChart();
});

function sortGames(games) {
  const mode = $("game-sort")?.value || "playtime";
  const sorted = [...games];

  if (mode === "name") {
    sorted.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  } else if (mode === "recent") {
    sorted.sort((a, b) =>
      Number(b.playtime_2weeks || 0) - Number(a.playtime_2weeks || 0)
    );
  } else {
    sorted.sort((a, b) =>
      Number(b.playtime_forever || 0) - Number(a.playtime_forever || 0)
    );
  }

  return sorted;
}

function renderFilteredGames() {
  const keyword = $("game-search")?.value.trim().toLowerCase() || "";

  const filtered = allGames.filter(game =>
    (game.name || "").toLowerCase().includes(keyword)
  );

  renderGames(sortGames(filtered));
}

$("game-search")?.addEventListener("input", renderFilteredGames);
$("game-sort")?.addEventListener("change", renderFilteredGames);

async function loadGames() {
  try {
    const data = await api("/games");
    allGames = data.games || [];

    if ($("total-games")) {
      animateNumber($("total-games"), data.totalGames ?? allGames.length);
    }

    const totalMinutes = allGames.reduce(
      (sum, game) => sum + (Number(game.playtime_forever) || 0),
      0
    );

    if ($("total-hours")) {
      $("total-hours").textContent =
        formatPlaytime(data.totalPlaytimeMinutes ?? totalMinutes);
    }

    renderFilteredGames();
    renderFavoriteGames();
    renderTopRanking(allGames);

    recordActivitySnapshot();
    renderActivityCalendar();
    renderPlaytimeChart();
  } catch (error) {
    console.error("Games error:", error);
    showToast("ゲーム一覧を取得できませんでした", "error");
  }
}

async function loadAchievements(appid, gameName) {
  const panel = $("achievement-panel");
  if (!panel) return;

  panel.innerHTML = `<p class="loading">実績を読み込んでいます...</p>`;

  try {
    const data = await api(`/achievements?appid=${encodeURIComponent(appid)}`);
    currentAchievements = data.achievements || [];
    currentGameName = gameName;

    const unlocked = currentAchievements.filter(item => Boolean(item.achieved));
    const total = currentAchievements.length;
    const unlockedCount = unlocked.length;
    const percentage = total ? Math.round(unlockedCount / total * 100) : 0;

    if ($("total-achievements")) {
      animateNumber($("total-achievements"), unlockedCount);
    }

    renderAchievements("all");
    showPage("achievements");
  } catch (error) {
    console.error("Achievements error:", error);
    panel.innerHTML = `<p class="empty-message">実績を取得できませんでした。</p>`;
    showToast("実績を取得できませんでした", "error");
  }
}

function renderAchievements(filter = "all") {
  const panel = $("achievement-panel");
  if (!panel) return;

  const achievements = currentAchievements;
  const unlocked = achievements.filter(item => Boolean(item.achieved));
  const total = achievements.length;
  const unlockedCount = unlocked.length;
  const percentage = total ? Math.round(unlockedCount / total * 100) : 0;

  const filtered = achievements.filter(item => {
    if (filter === "unlocked") return Boolean(item.achieved);
    if (filter === "locked") return !item.achieved;

    // 本当の全体解除率データが取得できない場合、
    // レア判定を推測で表示しない。
    if (filter === "rare") return false;

    return true;
  });

  panel.innerHTML = `
    <h3>${escapeHTML(currentGameName)}</h3>

    <div class="achievement-summary">
      <div class="achievement-summary-card"><span>解除済み</span><strong>${unlockedCount}</strong></div>
      <div class="achievement-summary-card"><span>全実績</span><strong>${total}</strong></div>
      <div class="achievement-summary-card"><span>達成率</span><strong>${percentage}%</strong></div>
    </div>

    <div class="achievement-progress">
      <div class="achievement-progress-fill" style="width:${percentage}%"></div>
    </div>

    <div class="achievement-list">
      ${filtered.map(item => {
        const icon = item.achieved
          ? (item.icon || item.icongray || "")
          : (item.icongray || item.icon || "");

        return `
          <article class="achievement-item">
            ${icon
              ? `<img src="${escapeHTML(icon)}" alt="" loading="lazy">`
              : `<div class="achievement-icon-placeholder">🏆</div>`}
            <div>
              <strong>${escapeHTML(item.displayName || item.name || "Unknown Achievement")}</strong>
              <p>${escapeHTML(item.description || (item.achieved ? "解除済み" : "未解除"))}</p>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;

  if (!filtered.length) {
    panel.innerHTML += `<p class="empty-message">この条件に該当する実績はありません。</p>`;
  }
}

document.querySelectorAll("[data-achievement-filter]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-achievement-filter]").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    renderAchievements(button.dataset.achievementFilter);
  });
});

document.addEventListener("click", event => {
  const favoriteButton = event.target.closest("[data-favorite]");
  if (favoriteButton) {
    toggleFavorite(Number(favoriteButton.dataset.favorite));
    return;
  }

  const achievementButton = event.target.closest(".achievement-button");
  if (achievementButton) {
    loadAchievements(
      achievementButton.dataset.appid,
      achievementButton.dataset.name
    );
  }
});

async function refreshAll(showMessage = true) {
  if (isRefreshing) return;

  isRefreshing = true;

  const button = $("refresh-button");
  if (button) {
    button.classList.add("refreshing");
    button.disabled = true;
  }

  try {
    await Promise.all([
      loadProfile(),
      loadLevel(),
      loadGames(),
      loadRecentGames()
    ]);

    if (showMessage) {
      showToast("SteamPulseを更新しました", "success");
    }
  } finally {
    isRefreshing = false;

    if (button) {
      button.classList.remove("refreshing");
      button.disabled = false;
    }
  }
}

$("refresh-button")?.addEventListener("click", () => refreshAll(true));

function setupAutoRefresh() {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }

  if (!settings.autoRefresh) return;

  autoRefreshTimer = setInterval(() => {
    refreshAll(false);
  }, Math.max(30000, Number(settings.refreshInterval) || 60000));
}

$("auto-refresh-toggle")?.addEventListener("change", event => {
  settings.autoRefresh = event.target.checked;
  saveSettings();
  setupAutoRefresh();
});

$("refresh-interval")?.addEventListener("change", event => {
  settings.refreshInterval = Number(event.target.value) || 60000;
  saveSettings();
  setupAutoRefresh();
});

async function initialize() {
  applySettings();
  renderActivityCalendar();
  renderPlaytimeChart();

  await refreshAll(false);

  showPage("home");
}

initialize();

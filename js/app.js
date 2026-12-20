const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

const $ = id => document.getElementById(id);

const FAVORITES_KEY = "steampulse_favorites";
const ACTIVITY_KEY = "steampulse_activity";
const SETTINGS_KEY = "steampulse_settings";
const PLAYING_SESSION_KEY = "steampulse_playing_session";

const RARE_ACHIEVEMENT_LIMIT = 10;

let allGames = [];
let currentProfile = null;
let currentAchievements = [];
let currentGameName = "";
let isRefreshing = false;
let autoRefreshTimer = null;
let playingStartedAt = null;
let lastPlayingName = "";
let playingTimer = null;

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

// =====================================
// API
// =====================================

async function api(path) {
  const response = await fetch(`${API_URL}${path}`, {
    cache: "no-store"
  });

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

// =====================================
// HELPERS
// =====================================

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

// =====================================
// PAGE NAVIGATION
// =====================================

function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle(
      "active",
      page.dataset.page === pageName
    );
  });

  document.querySelectorAll("[data-page-link]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.pageLink === pageName
    );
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

// =====================================
// SETTINGS
// =====================================

function applyTheme(theme) {
  document.body.dataset.theme = theme;

  document.querySelectorAll("[data-theme]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.theme === theme
    );
  });
}

function applyBackground(value) {
  document.body.dataset.background = value;
}

function applyAnimationSetting() {
  document.body.classList.toggle(
    "no-animations",
    !settings.animations
  );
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

  if (stats) {
    stats.hidden = !settings.showHomeStats;
  }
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

// =====================================
// PROFILE STATUS
// =====================================

function normalizeSteamStatus(profileOrStatus) {
  const raw = profileOrStatus && typeof profileOrStatus === "object"
    ? (profileOrStatus.status ?? profileOrStatus.personastate)
    : profileOrStatus;

  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return "Unknown";
  }

  if (
    typeof raw === "number" ||
    /^\d+$/.test(String(raw).trim())
  ) {
    const state = Number(raw);

    if (state === 0) return "Offline";
    if (state >= 1 && state <= 6) return "Online";

    return "Unknown";
  }

  const value = String(raw).trim().toLowerCase();

  if (value === "offline") return "Offline";

  if (
    value === "online" ||
    value === "busy" ||
    value === "away" ||
    value === "snooze" ||
    value === "looking to trade" ||
    value === "looking to play"
  ) {
    return "Online";
  }

  return "Unknown";
}

function setStatus(status) {
  status = normalizeSteamStatus(status);

  const online = status === "Online";

  if ($("status")) {
    $("status").textContent = status;
  }

  ["status-dot", "activity-status-dot"].forEach(id => {
    const dot = $(id);

    if (dot) {
      dot.className = `status-dot ${online ? "online" : "offline"}`;
    }
  });

  if ($("activity-status")) {
    $("activity-status").textContent = status;
  }
}

function renderActivityStatus(profile) {
  if (!$("offline-duration")) return;

  const status = normalizeSteamStatus(profile);

  if (status === "Offline" && profile.lastlogoff) {
    const elapsed = Math.max(
      0,
      Date.now() - profile.lastlogoff * 1000
    );

    const hours = Math.floor(elapsed / 3600000);
    const minutes = Math.floor(
      (elapsed % 3600000) / 60000
    );

    $("offline-duration").textContent =
      `最終オンラインから ${hours}時間 ${minutes}分`;

  } else if (status === "Online") {
    $("offline-duration").textContent =
      "現在Steamに接続しています";
  } else {
    $("offline-duration").textContent =
      "Steamの状態を取得できません";
  }
}

// =====================================
// CURRENTLY PLAYING
// =====================================

function getPlayingSession() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(PLAYING_SESSION_KEY) || "null"
    );

    if (
      saved &&
      typeof saved.startedAt === "number" &&
      saved.gameName
    ) {
      return saved;
    }

    return null;

  } catch {
    return null;
  }
}

function savePlayingSession(gameId, gameName, startedAt) {
  try {
    localStorage.setItem(
      PLAYING_SESSION_KEY,
      JSON.stringify({
        gameId: String(gameId || ""),
        gameName,
        startedAt
      })
    );
  } catch (error) {
    console.warn("Could not save playing session:", error);
  }
}

function clearPlayingSession() {
  playingStartedAt = null;
  lastPlayingName = "";

  try {
    localStorage.removeItem(PLAYING_SESSION_KEY);
  } catch (error) {
    console.warn("Could not clear playing session:", error);
  }
}

function getCurrentGameImage(profile) {
  if (profile.gameImage) {
    return profile.gameImage;
  }

  const gameId = Number(profile.gameId || profile.gameid);

  if (!gameId || !Number.isFinite(gameId)) {
    return "";
  }

  return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${gameId}/header.jpg`;
}

function renderPlayingImage(profile) {
  const content = $("playing-content");

  if (!content) return;

  let image = content.querySelector(".playing-game-image");
  const placeholder = content.querySelector(".playing-placeholder");

  const imageUrl = getCurrentGameImage(profile);

  if (!imageUrl) {
    image?.remove();

    if (placeholder) {
      placeholder.style.display = "";
    }

    return;
  }

  if (!image) {
    image = document.createElement("img");
    image.className = "playing-game-image";
    image.alt = "";
    image.loading = "lazy";

    image.style.width = "110px";
    image.style.height = "62px";
    image.style.objectFit = "cover";
    image.style.borderRadius = "8px";
    image.style.flexShrink = "0";

    content.insertBefore(
      image,
      content.querySelector(".playing-info")
    );
  }

  if (placeholder) {
    placeholder.style.display = "none";
  }

  if (image.src !== imageUrl) {
    image.src = imageUrl;
  }

  image.onerror = () => {
    image.remove();

    if (placeholder) {
      placeholder.style.display = "";
    }
  };
}

function renderCurrentlyPlaying(profile) {
  const playing = profile.gameName || "";
  const gameId = String(profile.gameId || profile.gameid || "");

  if (!playing) {
    clearPlayingSession();

    const content = $("playing-content");

    if (content) {
      content.querySelector(".playing-game-image")?.remove();

      const placeholder = content.querySelector(".playing-placeholder");

      if (placeholder) {
        placeholder.style.display = "";
      }
    }

    if ($("playing-name")) {
      $("playing-name").textContent = "現在プレイしていません";
    }

    if ($("playing-description")) {
      $("playing-description").textContent = "Steamのプレイ状況";
    }

    if ($("playing-elapsed")) {
      $("playing-elapsed").textContent = "ゲーム起動を待っています";
    }

    return;
  }

  const saved = getPlayingSession();

  const sameGame =
    saved &&
    saved.gameName === playing &&
    String(saved.gameId || "") === gameId;

  if (sameGame) {
    playingStartedAt = saved.startedAt;
  } else {
    playingStartedAt = Date.now();

    savePlayingSession(
      gameId,
      playing,
      playingStartedAt
    );
  }

  lastPlayingName = playing;

  if ($("playing-name")) {
    $("playing-name").textContent = playing;
  }

  if ($("playing-description")) {
    $("playing-description").textContent = "現在プレイ中";
  }

  renderPlayingImage(profile);
  updatePlayingElapsed();
}

function updatePlayingElapsed() {
  if (!playingStartedAt || !$("playing-elapsed")) return;

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - playingStartedAt) / 1000)
  );

  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  $("playing-elapsed").textContent =
    `このセッション: ${hours}時間 ${remainingMinutes}分`;
}

function startPlayingTimer() {
  if (playingTimer) {
    clearInterval(playingTimer);
  }

  playingTimer = setInterval(() => {
    updatePlayingElapsed();
  }, 1000);
}

// =====================================
// PROFILE DETAILS
// =====================================

function renderProfileDetails(profile = currentProfile) {
  const container = $("profile-details");

  if (!container || !profile) return;

  const details = [
    ["プロフィール状態", normalizeSteamStatus(profile)],
    ["Steam ID", profile.steamid || profile.steamId || "取得不可"],
    ["アカウント名", profile.name || "不明"],
    [
      "最終ログイン",
      profile.lastlogoff
        ? new Date(profile.lastlogoff * 1000).toLocaleString("ja-JP")
        : "不明"
    ]
  ];

  container.innerHTML = details.map(([label, value]) => `
    <div class="detail-card">
      <span class="detail-label">${escapeHTML(label)}</span>
      <strong class="detail-value">${escapeHTML(value)}</strong>
    </div>
  `).join("");
}

// =====================================
// AVATAR URL
// =====================================

function normalizeProfileImageUrl(path) {
  if (!path) return "";

  const value = String(path).trim();

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  const clean = value.replace(/^\/+/, "");

  if (clean.startsWith("community_assets/")) {
    return `https://shared.fastly.steamstatic.com/${clean}`;
  }

  if (clean.startsWith("images/")) {
    return `https://shared.fastly.steamstatic.com/community_assets/${clean}`;
  }

  return (
    "https://shared.fastly.steamstatic.com/" +
    "community_assets/images/" +
    clean
  );
}

// =====================================
// ANIMATED AVATAR + FRAME
// =====================================

async function loadProfileItems() {
  try {
    const data = await api("/profile-items");

    const frame = data.avatarFrame;
    const avatar = data.animatedAvatar;

    const wrapper = document.querySelector(
      ".steampulse-avatar-wrap"
    );

    if (!wrapper) return;

    wrapper.querySelectorAll(
      ".steampulse-avatar-frame, .steampulse-avatar-video"
    ).forEach(el => el.remove());

    const avatarPath =
      avatar?.movieMp4 ||
      avatar?.movieWebm ||
      "";

    const framePath =
      frame?.imageSmall ||
      frame?.imageLarge ||
      "";

    wrapper.style.position = "relative";
    wrapper.style.overflow = "visible";

    const staticAvatar = $("avatar");

    if (staticAvatar) {
      staticAvatar.style.position = "relative";
      staticAvatar.style.zIndex = "1";
    }

    // ANIMATED AVATAR
    if (avatarPath) {
      const video = document.createElement("video");

      video.className = "steampulse-avatar-video";

      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;

      video.setAttribute("playsinline", "");
      video.setAttribute("muted", "");
      video.setAttribute("autoplay", "");

      video.style.position = "absolute";
      video.style.inset = "0";
      video.style.width = "100%";
      video.style.height = "100%";
      video.style.objectFit = "cover";
      video.style.borderRadius = "50%";
      video.style.zIndex = "2";
      video.style.pointerEvents = "none";

      const sources = [
        {
          src: avatar?.movieMp4,
          type: "video/mp4"
        },
        {
          src: avatar?.movieWebm,
          type: "video/webm"
        }
      ].filter(source => source.src);

      sources.forEach(sourceData => {
        const source = document.createElement("source");

        source.src = sourceData.src;
        source.type = sourceData.type;

        video.appendChild(source);
      });

      video.addEventListener("error", () => {
        console.warn("Animated avatar could not be loaded.");
        video.remove();
      }, { once: true });

      wrapper.appendChild(video);

      video.play().catch(error => {
        console.warn("Avatar autoplay was blocked:", error);
      });
    }

    // AVATAR FRAME
    if (framePath) {
      const image = document.createElement("img");

      image.className = "steampulse-avatar-frame";
      image.alt = "";
      image.draggable = false;

      image.src = normalizeProfileImageUrl(framePath);

      image.style.position = "absolute";
      image.style.inset = "-14%";
      image.style.width = "128%";
      image.style.height = "128%";
      image.style.objectFit = "contain";
      image.style.zIndex = "3";
      image.style.pointerEvents = "none";

      image.addEventListener("error", () => {
        console.warn("Avatar frame image could not be loaded.");
        image.remove();
      }, { once: true });

      wrapper.appendChild(image);
    }

  } catch (error) {
    console.error("Profile items error:", error);
  }
}

// =====================================
// LOAD PROFILE
// =====================================

async function loadProfile() {
  try {
    const profile = await api("/profile");

    profile.status = normalizeSteamStatus(profile);

    currentProfile = profile;

    if ($("username")) {
      $("username").textContent = profile.name || "Unknown";
    }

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

// =====================================
// STEAM LEVEL
// =====================================

async function loadLevel() {
  try {
    const data = await api("/level");

    if ($("steam-level")) {
      $("steam-level").textContent = data.level ?? "--";
    }

  } catch (error) {
    console.error("Level error:", error);
  }
}

// =====================================
// GAME IMAGES
// =====================================

function imageForGame(game) {
  if (game.header_image) {
    return game.header_image;
  }

  if (game.appid) {
    return (
      "https://shared.fastly.steamstatic.com/" +
      `store_item_assets/steam/apps/${Number(game.appid)}/header.jpg`
    );
  }

  return "";
}

// =====================================
// RECENT GAMES
// =====================================

function renderRecentGames(games) {
  const list = $("recent-games-list");

  if (!list) return;

  if (!games.length) {
    list.innerHTML = `
      <p class="empty-message">
        最近プレイしたゲームはありません。
      </p>
    `;

    return;
  }

  list.innerHTML = games.map(game => {
    const image = imageForGame(game);

    return `
      <article class="recent-game-item">
        ${
          image
            ? `<img class="recent-game-image" src="${escapeHTML(image)}" alt="" loading="lazy">`
            : `<div class="recent-game-image"></div>`
        }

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
      $("recent-games-list").innerHTML = `
        <p class="empty-message">
          最近のゲームを取得できませんでした。
        </p>
      `;
    }
  }
}

// =====================================
// FAVORITES
// =====================================

function getFavorites() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(FAVORITES_KEY) || "[]"
    );

    return Array.isArray(saved)
      ? saved.map(Number)
      : [];

  } catch {
    return [];
  }
}

function saveFavorites(favorites) {
  localStorage.setItem(
    FAVORITES_KEY,
    JSON.stringify(favorites)
  );
}

function renderGames(games) {
  const list = $("game-list");

  if (!list) return;

  if (!games.length) {
    list.innerHTML = `
      <p class="empty-message">
        ゲームが見つかりません。
      </p>
    `;

    return;
  }

  const favorites = getFavorites();

  list.innerHTML = games.map(game => {
    const appid = Number(game.appid);
    const favorite = favorites.includes(appid);
    const image = imageForGame(game);

    return `
      <article class="game-item">
        ${
          image
            ? `<img class="game-image" src="${escapeHTML(image)}" alt="" loading="lazy">`
            : `<div class="game-image"></div>`
        }

        <div class="game-info">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <span>プレイ時間：${formatPlaytime(game.playtime_forever)}</span>
        </div>

        <div class="game-actions">
          <button
            class="favorite-button ${favorite ? "active" : ""}"
            data-favorite="${appid}"
          >
            ${favorite ? "★" : "☆"}
          </button>

          <button
            class="achievement-button"
            data-appid="${appid}"
            data-name="${escapeHTML(game.name || "")}"
          >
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

  const games = allGames.filter(game =>
    favorites.includes(Number(game.appid))
  );

  if (!games.length) {
    list.innerHTML = `
      <p class="empty-message">
        まだお気に入りがありません。
      </p>
    `;

    return;
  }

  list.innerHTML = games.map(game => {
    const image = imageForGame(game);

    return `
      <article class="favorite-game-item">
        ${
          image
            ? `<img class="favorite-game-image" src="${escapeHTML(image)}" alt="">`
            : `<div class="favorite-game-image"></div>`
        }

        <div class="favorite-game-info">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <span>${formatPlaytime(game.playtime_forever)}</span>
        </div>

        <button
          class="favorite-button active"
          data-favorite="${Number(game.appid)}"
        >
          ★
        </button>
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

// =====================================
// PLAYTIME RANKING
// =====================================

function renderTopRanking(games) {
  const list = $("ranking-list");

  if (!list) return;

  const ranking = [...games]
    .filter(game => Number(game.playtime_forever) > 0)
    .sort((a, b) =>
      Number(b.playtime_forever) - Number(a.playtime_forever)
    )
    .slice(0, 10);

  if (!ranking.length) {
    list.innerHTML = `
      <p class="empty-message">
        ランキング対象のゲームがありません。
      </p>
    `;

    return;
  }

  const maxMinutes =
    Number(ranking[0].playtime_forever) || 1;

  list.innerHTML = ranking.map((game, index) => {
    const minutes =
      Number(game.playtime_forever) || 0;

    const percent = Math.max(
      1,
      minutes / maxMinutes * 100
    );

    return `
      <article class="ranking-item">
        <span class="ranking-number">${index + 1}</span>

        <div class="ranking-game">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>

          <div class="ranking-bar">
            <div
              class="ranking-bar-fill"
              style="width:${percent}%"
            ></div>
          </div>
        </div>

        <span class="ranking-time">
          ${formatPlaytime(minutes)}
        </span>
      </article>
    `;
  }).join("");
}

// =====================================
// ACTIVITY HISTORY
// =====================================

function getActivityData() {
  try {
    return JSON.parse(
      localStorage.getItem(ACTIVITY_KEY) || "{}"
    );

  } catch {
    return {};
  }
}

function saveActivityData(data) {
  localStorage.setItem(
    ACTIVITY_KEY,
    JSON.stringify(data)
  );
}

function recordActivitySnapshot() {
  if (!allGames.length) return;

  const today = new Date().toLocaleDateString("sv-SE");

  const current = {};

  allGames.forEach(game => {
    current[game.appid] =
      Number(game.playtime_forever) || 0;
  });

  const data = getActivityData();
  const previous = data.lastSnapshot || {};

  let minutesPlayed = 0;

  for (const appid in current) {
    const oldMinutes =
      Number(previous[appid]) || 0;

    minutesPlayed += Math.max(
      0,
      current[appid] - oldMinutes
    );
  }

  if (
    Object.keys(previous).length > 0 &&
    minutesPlayed > 0
  ) {
    data.days = data.days || {};

    data.days[today] =
      (Number(data.days[today]) || 0) + minutesPlayed;
  }

  data.lastSnapshot = current;
  data.updatedAt = new Date().toISOString();

  saveActivityData(data);
}

// =====================================
// ACTIVITY CALENDAR
// =====================================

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

    calendarDays.push({
      key,
      minutes: Number(days[key]) || 0
    });
  }

  const maxMinutes = Math.max(
    1,
    ...calendarDays.map(day => day.minutes)
  );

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

        return `
          <div
            class="calendar-day level-${level}"
            title="${day.key}: ${formatPlaytime(day.minutes)}"
          ></div>
        `;
      }).join("")}
    </div>
  `;
}

// =====================================
// PLAYTIME CHART
// =====================================

function renderPlaytimeChart() {
  const container = $("playtime-chart");

  if (!container) return;

  const days = getActivityData().days || {};

  const range = Number(
    $("chart-range")?.value || 30
  );

  const data = [];

  for (let i = range - 1; i >= 0; i--) {
    const date = new Date();

    date.setDate(date.getDate() - i);

    const key = date.toLocaleDateString("sv-SE");

    data.push({
      key,
      minutes: Number(days[key]) || 0
    });
  }

  const total = data.reduce(
    (sum, day) => sum + day.minutes,
    0
  );

  const max = Math.max(
    1,
    ...data.map(day => day.minutes)
  );

  if ($("chart-total")) {
    $("chart-total").textContent =
      formatPlaytime(total);
  }

  container.innerHTML = data.map(day => {
    const height = Math.max(
      3,
      day.minutes / max * 145
    );

    const label = day.key.slice(5);

    return `
      <div
        class="chart-column"
        title="${day.key}: ${formatPlaytime(day.minutes)}"
      >
        <div
          class="chart-bar"
          style="height:${height}px"
        ></div>

        <span class="chart-label">${label}</span>
      </div>
    `;
  }).join("");
}

$("chart-range")?.addEventListener("change", () => {
  renderPlaytimeChart();
});

// =====================================
// GAME SORT / SEARCH
// =====================================

function sortGames(games) {
  const mode = $("game-sort")?.value || "playtime";

  const sorted = [...games];

  if (mode === "name") {
    sorted.sort((a, b) =>
      (a.name || "").localeCompare(b.name || "")
    );

  } else if (mode === "recent") {
    sorted.sort((a, b) =>
      Number(b.playtime_2weeks || 0) -
      Number(a.playtime_2weeks || 0)
    );

  } else {
    sorted.sort((a, b) =>
      Number(b.playtime_forever || 0) -
      Number(a.playtime_forever || 0)
    );
  }

  return sorted;
}

function renderFilteredGames() {
  const keyword =
    $("game-search")?.value.trim().toLowerCase() || "";

  const filtered = allGames.filter(game =>
    (game.name || "").toLowerCase().includes(keyword)
  );

  renderGames(sortGames(filtered));
}

$("game-search")?.addEventListener(
  "input",
  renderFilteredGames
);

$("game-sort")?.addEventListener(
  "change",
  renderFilteredGames
);

// =====================================
// LOAD GAME LIBRARY
// =====================================

async function loadGames() {
  try {
    const data = await api("/games");

    allGames = data.games || [];

    if ($("total-games")) {
      animateNumber(
        $("total-games"),
        data.totalGames ?? allGames.length
      );
    }

    const totalMinutes = allGames.reduce(
      (sum, game) =>
        sum + (Number(game.playtime_forever) || 0),
      0
    );

    if ($("total-hours")) {
      $("total-hours").textContent =
        formatPlaytime(
          data.totalPlaytimeMinutes ?? totalMinutes
        );
    }

    renderFilteredGames();
    renderFavoriteGames();
    renderTopRanking(allGames);

    recordActivitySnapshot();
    renderActivityCalendar();
    renderPlaytimeChart();

  } catch (error) {
    console.error("Games error:", error);

    showToast(
      "ゲーム一覧を取得できませんでした",
      "error"
    );
  }
}

// =====================================
// ACHIEVEMENTS
// =====================================

async function loadAchievements(appid, gameName) {
  const panel = $("achievement-panel");

  if (!panel) return;

  panel.innerHTML = `
    <p class="loading">
      実績を読み込んでいます...
    </p>
  `;

  try {
    const data = await api(
      `/achievements?appid=${encodeURIComponent(appid)}`
    );

    currentAchievements = data.achievements || [];
    currentGameName = gameName;

    const unlocked = currentAchievements.filter(
      item => Boolean(item.achieved)
    );

    const total = currentAchievements.length;
    const unlockedCount = unlocked.length;

    const percentage = total
      ? Math.round(unlockedCount / total * 100)
      : 0;

    if ($("total-achievements")) {
      animateNumber(
        $("total-achievements"),
        unlockedCount
      );
    }

    renderAchievements("all");
    showPage("achievements");

  } catch (error) {
    console.error("Achievements error:", error);

    panel.innerHTML = `
      <p class="empty-message">
        実績を取得できませんでした。
      </p>
    `;

    showToast(
      "実績を取得できませんでした",
      "error"
    );
  }
}

// =====================================
// ACHIEVEMENT RARITY
// =====================================

function getAchievementGlobalPercent(item) {
  if (
    item.globalPercent === null ||
    item.globalPercent === undefined ||
    item.globalPercent === ""
  ) {
    return null;
  }

  const value = Number(item.globalPercent);

  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100
  ) {
    return null;
  }

  return value;
}

function isRareAchievement(item) {
  const percent = getAchievementGlobalPercent(item);

  if (percent === null) {
    return false;
  }

  return percent <= RARE_ACHIEVEMENT_LIMIT;
}

function formatGlobalPercent(item) {
  const percent = getAchievementGlobalPercent(item);

  if (percent === null) {
    return "全体解除率: 取得不可";
  }

  return `全体解除率: ${percent.toFixed(1)}%`;
}

// =====================================
// RENDER ACHIEVEMENTS
// =====================================

function renderAchievements(filter = "all") {
  const panel = $("achievement-panel");

  if (!panel) return;

  const achievements = currentAchievements;

  const unlocked = achievements.filter(
    item => Boolean(item.achieved)
  );

  const total = achievements.length;
  const unlockedCount = unlocked.length;

  const percentage = total
    ? Math.round(unlockedCount / total * 100)
    : 0;

  const rareCount = achievements.filter(
    item => isRareAchievement(item)
  ).length;

  const hasGlobalData = achievements.some(
    item => getAchievementGlobalPercent(item) !== null
  );

  const filtered = achievements.filter(item => {
    if (filter === "unlocked") {
      return Boolean(item.achieved);
    }

    if (filter === "locked") {
      return !item.achieved;
    }

    if (filter === "rare") {
      return isRareAchievement(item);
    }

    return true;
  });

  panel.innerHTML = `
    <h3>${escapeHTML(currentGameName)}</h3>

    <div class="achievement-summary">
      <div class="achievement-summary-card">
        <span>解除済み</span>
        <strong>${unlockedCount}</strong>
      </div>

      <div class="achievement-summary-card">
        <span>全実績</span>
        <strong>${total}</strong>
      </div>

      <div class="achievement-summary-card">
        <span>達成率</span>
        <strong>${percentage}%</strong>
      </div>

      <div class="achievement-summary-card">
        <span>レア実績</span>
        <strong>${rareCount}</strong>
      </div>
    </div>

    <div class="achievement-progress">
      <div
        class="achievement-progress-fill"
        style="width:${percentage}%"
      ></div>
    </div>

    <div class="achievement-rarity-info">
      <span>レア実績の基準</span>
      <strong>全体解除率 ${RARE_ACHIEVEMENT_LIMIT}%以下</strong>
    </div>

    ${
      filter === "rare" && !hasGlobalData
        ? `
          <p class="empty-message">
            Steamから全体解除率を取得できませんでした。
            このゲームではレア判定できません。
          </p>
        `
        : ""
    }

    <div class="achievement-list">
      ${filtered.map(item => {
        const icon = item.achieved
          ? (item.icon || item.icongray || "")
          : (item.icongray || item.icon || "");

        const rare = isRareAchievement(item);
        const percent = formatGlobalPercent(item);

        return `
          <article class="achievement-item">

            ${
              icon
                ? `
                  <img
                    class="achievement-icon"
                    src="${escapeHTML(icon)}"
                    alt=""
                    loading="lazy"
                  >
                `
                : `
                  <div class="achievement-icon-placeholder">
                    🏆
                  </div>
                `
            }

            <div class="achievement-info">

              <div class="achievement-title-row">
                <strong>
                  ${escapeHTML(
                    item.displayName ||
                    item.name ||
                    "Unknown Achievement"
                  )}
                </strong>

                ${
                  rare
                    ? `
                      <span
                        class="achievement-rarity-badge"
                        style="
                          display:inline-block;
                          margin-left:6px;
                          padding:3px 7px;
                          border-radius:5px;
                          background:rgba(245,158,11,.16);
                          color:#f5b942;
                          font-size:11px;
                          font-weight:700;
                        "
                      >
                        RARE
                      </span>
                    `
                    : ""
                }
              </div>

              <p>
                ${escapeHTML(
                  item.description ||
                  (item.achieved ? "解除済み" : "未解除")
                )}
              </p>

              <div
                class="achievement-global-percent"
                style="
                  margin-top:5px;
                  font-size:12px;
                  color:var(--muted);
                "
              >
                ${escapeHTML(percent)}
              </div>

              <div
                class="achievement-state"
                style="
                  margin-top:4px;
                  font-size:11px;
                  color:${item.achieved ? "#71c98b" : "var(--muted)"};
                "
              >
                ${item.achieved ? "✓ 解除済み" : "未解除"}
              </div>

            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;

  if (!filtered.length) {
    const message =
      filter === "rare"
        ? "全体解除率10%以下のレア実績はありません。"
        : "この条件に該当する実績はありません。";

    const list = panel.querySelector(".achievement-list");

    if (list) {
      list.innerHTML = `
        <p class="empty-message">
          ${escapeHTML(message)}
        </p>
      `;
    }
  }

  panel.querySelectorAll(".achievement-icon").forEach(image => {
    image.addEventListener("error", () => {
      const placeholder = document.createElement("div");

      placeholder.className =
        "achievement-icon-placeholder";

      placeholder.textContent = "🏆";

      image.replaceWith(placeholder);
    }, { once: true });
  });
}

// =====================================
// ACHIEVEMENT FILTERS
// =====================================

document.querySelectorAll(
  "[data-achievement-filter]"
).forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(
      "[data-achievement-filter]"
    ).forEach(item => {
      item.classList.toggle(
        "active",
        item === button
      );
    });

    renderAchievements(
      button.dataset.achievementFilter
    );
  });
});

// =====================================
// BUTTON EVENTS
// =====================================

document.addEventListener("click", event => {
  const favoriteButton =
    event.target.closest("[data-favorite]");

  if (favoriteButton) {
    toggleFavorite(
      Number(favoriteButton.dataset.favorite)
    );

    return;
  }

  const achievementButton =
    event.target.closest(".achievement-button");

  if (achievementButton) {
    loadAchievements(
      achievementButton.dataset.appid,
      achievementButton.dataset.name
    );
  }
});

// =====================================
// REFRESH
// =====================================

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
      showToast(
        "SteamPulseを更新しました",
        "success"
      );
    }

  } finally {
    isRefreshing = false;

    if (button) {
      button.classList.remove("refreshing");
      button.disabled = false;
    }
  }
}

$("refresh-button")?.addEventListener("click", () => {
  refreshAll(true);
});

// =====================================
// AUTO REFRESH
// =====================================

function setupAutoRefresh() {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }

  if (!settings.autoRefresh) return;

  autoRefreshTimer = setInterval(() => {
    refreshAll(false);
  }, Math.max(
    30000,
    Number(settings.refreshInterval) || 60000
  ));
}

$("auto-refresh-toggle")?.addEventListener("change", event => {
  settings.autoRefresh = event.target.checked;

  saveSettings();
  setupAutoRefresh();
});

$("refresh-interval")?.addEventListener("change", event => {
  settings.refreshInterval =
    Number(event.target.value) || 60000;

  saveSettings();
  setupAutoRefresh();
});

// =====================================
// INITIALIZE
// =====================================

async function initialize() {
  applySettings();

  renderActivityCalendar();
  renderPlaytimeChart();

  startPlayingTimer();

  await refreshAll(false);

  showPage("home");
}

initialize();

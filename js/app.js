
const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

const $ = id => document.getElementById(id);

let allGames = [];
let currentLastLogoff = 0;
let offlineTimer = null;

const FAVORITES_KEY = "steampulse_favorites_v1";
const ACTIVITY_KEY = "steampulse_activity_v1";

// ========================================
// API
// ========================================

async function api(path) {
  const response = await fetch(`${API_URL}${path}`);

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(`API response error: ${response.status}`);
  }

  if (!response.ok || data.error) {
    throw new Error(
      data.details || data.error || `API error: ${response.status}`
    );
  }

  return data;
}

// ========================================
// HTML安全化
// ========================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// ========================================
// プレイ時間
// ========================================

function formatPlaytime(minutes) {
  const value = Number(minutes) || 0;

  if (value < 60) {
    return `${Math.round(value)}分`;
  }

  return `${(value / 60).toFixed(1)}時間`;
}

// ========================================
// ステータス
// ========================================

function setStatus(status) {
  const element = $("status");
  const dot = $("status-dot");

  if (!element || !dot) return;

  const offline = status === "Offline";

  element.textContent = offline ? "Offline" : "Online";

  dot.className = `status-dot ${offline ? "offline" : "online"}`;
}

function formatOfflineDuration(timestamp) {
  const lastLogoff = Number(timestamp);

  if (!lastLogoff) {
    return "最終ログイン時刻を取得できません";
  }

  const seconds = Math.max(
    0,
    Math.floor(Date.now() / 1000 - lastLogoff)
  );

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) return `最終ログインから ${days}日 ${hours}時間前`;
  if (hours > 0) return `最終ログインから ${hours}時間 ${minutes}分前`;
  if (minutes > 0) return `最終ログインから ${minutes}分前`;

  return "最終ログインから1分未満";
}

function renderActivityStatus(profile) {
  const status = profile.status || "Offline";
  const offline = status === "Offline";

  const statusElement = $("activity-status");
  const dot = $("activity-status-dot");
  const description = $("offline-duration");

  if (!statusElement || !dot || !description) return;

  statusElement.textContent = offline ? "オフライン" : "オンライン";

  dot.className = `status-dot ${offline ? "offline" : "online"}`;

  currentLastLogoff = Number(profile.lastlogoff) || 0;

  if (offlineTimer) {
    clearInterval(offlineTimer);
    offlineTimer = null;
  }

  if (offline) {
    description.textContent =
      formatOfflineDuration(currentLastLogoff);

    offlineTimer = setInterval(() => {
      description.textContent =
        formatOfflineDuration(currentLastLogoff);
    }, 60000);
  } else {
    description.textContent = "Steamに接続しています";
  }
}

// ========================================
// 現在プレイ中
// ========================================

function renderCurrentlyPlaying(profile) {
  const content = $("playing-content");

  if (!content) return;

  if (!profile.gameName) {
    content.innerHTML = `
      <div class="playing-placeholder">🎮</div>
      <div class="playing-info">
        <strong>現在プレイ中のゲームはありません</strong>
        <p>ゲームを起動するとここに表示されます</p>
      </div>
    `;
    return;
  }

  const image = profile.gameImage
    ? `<img class="playing-image" src="${escapeHTML(profile.gameImage)}" alt="">`
    : `<div class="playing-placeholder">🎮</div>`;

  content.innerHTML = `
    ${image}
    <div class="playing-info">
      <strong>${escapeHTML(profile.gameName)}</strong>
      <p>現在プレイ中</p>
    </div>
  `;

  const img = content.querySelector("img");

  if (img) {
    img.addEventListener("error", () => {
      const placeholder = document.createElement("div");
      placeholder.className = "playing-placeholder";
      placeholder.textContent = "🎮";
      img.replaceWith(placeholder);
    }, { once: true });
  }
}

// ========================================
// プロフィール詳細
// ========================================

function renderProfileDetails(profile = {}) {
  const container = $("profile-details");

  if (!container) return;

  const totalMinutes = allGames.reduce(
    (sum, game) => sum + (Number(game.playtime_forever) || 0),
    0
  );

  const details = [
    ["Steamユーザー名", profile.name || "不明"],
    ["Steam ID", profile.steamid || "非公開"],
    ["アカウント状態", profile.status === "Offline" ? "オフライン" : "オンライン"],
    ["Steamレベル", $("steam-level")?.textContent || "--"],
    ["所有ゲーム数", allGames.length.toLocaleString("ja-JP")],
    ["総プレイ時間", formatPlaytime(totalMinutes)]
  ];

  container.innerHTML = details.map(([label, value]) => `
    <div class="detail-card">
      <span class="detail-label">${escapeHTML(label)}</span>
      <strong class="detail-value">${escapeHTML(value)}</strong>
    </div>
  `).join("");
}

// ========================================
// プロフィール取得
// ========================================

async function loadProfile() {
  try {
    const profile = await api("/profile");

    $("username").textContent = profile.name || "Unknown";

    const avatar = $("avatar");

    if (avatar) {
      avatar.style.visibility = "visible";
      avatar.src = profile.avatar || "";

      avatar.onerror = () => {
        avatar.style.visibility = "hidden";
      };
    }

    const profileLink = $("profile-link");

    if (profileLink) {
      profileLink.href = profile.profileUrl || "#";
    }

    setStatus(profile.status);
    renderActivityStatus(profile);
    renderCurrentlyPlaying(profile);
    renderProfileDetails(profile);

    await loadProfileItems();

  } catch (error) {
    console.error("Profile error:", error);

    $("username").textContent = "プロフィール取得失敗";
    setStatus("Offline");

    if ($("activity-status")) {
      $("activity-status").textContent = "取得できません";
    }

    if ($("offline-duration")) {
      $("offline-duration").textContent =
        "Steamプロフィールを取得できませんでした";
    }
  }
}

// ========================================
// Steamレベル
// ========================================

async function loadLevel() {
  try {
    const data = await api("/level");

    $("steam-level").textContent = data.level ?? "--";

  } catch (error) {
    console.error("Level error:", error);
    $("steam-level").textContent = "--";
  }
}

// ========================================
// アニメーションアバター・フレーム
// ========================================

async function loadProfileItems() {
  const avatar = $("avatar");

  if (!avatar) return;

  try {
    const data = await api("/profile-items");

    const animatedAvatar = data.animatedAvatar || {};
    const avatarFrame = data.avatarFrame || {};

    const wrapper = avatar.closest(".steampulse-avatar-wrap");

    if (!wrapper) return;

    wrapper.querySelectorAll(
      ".steampulse-avatar-video, .steampulse-avatar-frame"
    ).forEach(element => {
      if (element.tagName === "VIDEO") {
        element.pause();
      }
      element.remove();
    });

    // アニメーションアバター

    const avatarVideo =
      animatedAvatar.movieMp4 ||
      animatedAvatar.movieWebm ||
      animatedAvatar.movieMp4Small ||
      animatedAvatar.movieWebmSmall ||
      "";

    if (avatarVideo) {
      const video = document.createElement("video");

      video.className = "steampulse-avatar-video";
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;

      const source = document.createElement("source");
      source.src = avatarVideo;
      source.type = avatarVideo.includes(".webm")
        ? "video/webm"
        : "video/mp4";

      video.appendChild(source);
      wrapper.appendChild(video);

      video.play().catch(() => {});
    }

    // プロフィールフレーム

    const frameVideo =
      avatarFrame.movieMp4 ||
      avatarFrame.movieWebm ||
      avatarFrame.movieMp4Small ||
      avatarFrame.movieWebmSmall ||
      "";

    const framePath =
      avatarFrame.imageSmall ||
      avatarFrame.imageLarge ||
      "";

    function showStaticFrame() {
      if (!framePath) return;

      const frame = document.createElement("img");

      frame.className = "steampulse-avatar-frame";
      frame.alt = "";
      frame.setAttribute("aria-hidden", "true");

      frame.src = framePath.startsWith("http")
        ? framePath
        : `https://shared.fastly.steamstatic.com/community_assets/images/${framePath}`;

      frame.onerror = () => frame.remove();

      wrapper.appendChild(frame);
    }

    if (frameVideo) {
      const video = document.createElement("video");

      video.className = "steampulse-avatar-frame";
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;

      const source = document.createElement("source");
      source.src = frameVideo;
      source.type = frameVideo.includes(".webm")
        ? "video/webm"
        : "video/mp4";

      video.appendChild(source);

      video.addEventListener("error", () => {
        video.remove();
        showStaticFrame();
      }, { once: true });

      wrapper.appendChild(video);
      video.play().catch(() => {});
    } else {
      showStaticFrame();
    }

  } catch (error) {
    console.error("Profile items error:", error);
  }
}

// ========================================
// 最近プレイしたゲーム
// ========================================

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

  list.innerHTML = games.map(game => `
    <article class="recent-game-item">
      ${
        game.header_image
          ? `<img class="recent-game-image" src="${escapeHTML(game.header_image)}" alt="" loading="lazy">`
          : `<div class="recent-game-image"></div>`
      }

      <div class="recent-game-info">
        <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
        <span>直近2週間：${formatPlaytime(game.playtime_2weeks)}</span>
        <span>総プレイ時間：${formatPlaytime(game.playtime_forever)}</span>
      </div>
    </article>
  `).join("");

  list.querySelectorAll("img").forEach(img => {
    img.addEventListener("error", () => {
      img.style.visibility = "hidden";
    }, { once: true });
  });
}

async function loadRecentGames() {
  const list = $("recent-games-list");

  try {
    const data = await api("/recent-games");

    renderRecentGames(data.games || []);

  } catch (error) {
    console.error("Recent games error:", error);

    if (list) {
      list.innerHTML = `
        <p class="empty-message">
          最近のゲームを取得できませんでした。
        </p>
      `;
    }
  }
}

// ========================================
// プレイ時間ランキング TOP10
// ========================================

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
      <p class="empty-message">ランキング対象のゲームがありません。</p>
    `;
    return;
  }

  const maxMinutes =
    Number(ranking[0].playtime_forever) || 1;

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

// ========================================
// お気に入り
// ========================================

function getFavorites() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(FAVORITES_KEY) || "[]"
    );

    return Array.isArray(saved) ? saved.map(Number) : [];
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

function toggleFavorite(appid) {
  let favorites = getFavorites();

  if (favorites.includes(Number(appid))) {
    favorites = favorites.filter(id => id !== Number(appid));
  } else {
    favorites.push(Number(appid));
  }

  saveFavorites(favorites);

  renderGames(allGames);
  renderFavoriteGames();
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
      <p class="empty-message">まだお気に入りがありません。</p>
    `;
    return;
  }

  list.innerHTML = games.map(game => `
    <article class="favorite-game-item">
      ${
        game.header_image
          ? `<img class="favorite-game-image" src="${escapeHTML(game.header_image)}" alt="">`
          : `<div class="favorite-game-image"></div>`
      }

      <div class="favorite-game-info">
        <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
        <span>${formatPlaytime(game.playtime_forever)}</span>
      </div>

      <button
        class="favorite-button active"
        data-favorite="${Number(game.appid)}"
        aria-label="お気に入り解除"
      >★</button>
    </article>
  `).join("");
}

// ========================================
// ゲーム一覧
// ========================================

function renderGames(games) {
  const list = $("game-list");

  if (!list) return;

  if (!games.length) {
    list.innerHTML = `
      <p class="empty-message">ゲームが見つかりません。</p>
    `;
    return;
  }

  const favorites = getFavorites();

  list.innerHTML = games.map(game => {
    const appid = Number(game.appid);
    const isFavorite = favorites.includes(appid);

    return `
      <article class="game-item">
        ${
          game.header_image
            ? `<img class="game-image" src="${escapeHTML(game.header_image)}" alt="" loading="lazy">`
            : `<div class="game-image"></div>`
        }

        <div class="game-info">
          <strong>${escapeHTML(game.name || "Unknown Game")}</strong>
          <span>プレイ時間：${formatPlaytime(game.playtime_forever)}</span>
        </div>

        <div class="game-actions">
          <button
            class="favorite-button ${isFavorite ? "active" : ""}"
            data-favorite="${appid}"
            aria-label="お気に入り"
          >${isFavorite ? "★" : "☆"}</button>

          <button
            class="achievement-button"
            data-appid="${appid}"
            data-name="${escapeHTML(game.name || "Unknown Game")}"
          >実績を見る</button>
        </div>
      </article>
    `;
  }).join("");

  list.querySelectorAll("img").forEach(img => {
    img.addEventListener("error", () => {
      img.style.visibility = "hidden";
    }, { once: true });
  });
}

// ========================================
// プレイ履歴カレンダー
// ========================================

function getActivityData() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(ACTIVITY_KEY) || "{}"
    );

    return saved && typeof saved === "object" ? saved : {};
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

  const today = new Date().toISOString().slice(0, 10);

  const current = {};

  allGames.forEach(game => {
    current[game.appid] =
      Number(game.playtime_forever) || 0;
  });

  const data = getActivityData();
  const previous = data.lastSnapshot || {};

  let minutesPlayed = 0;

  for (const appid in current) {
    const oldMinutes = Number(previous[appid]) || 0;
    const newMinutes = current[appid] || 0;

    minutesPlayed += Math.max(0, newMinutes - oldMinutes);
  }

  if (Object.keys(previous).length > 0 && minutesPlayed > 0) {
    data.days = data.days || {};
    data.days[today] =
      (Number(data.days[today]) || 0) + minutesPlayed;
  }

  data.lastSnapshot = current;
  data.updatedAt = new Date().toISOString();

  saveActivityData(data);
}

function renderActivityCalendar() {
  const container = $("activity-calendar");

  if (!container) return;

  const data = getActivityData();
  const days = data.days || {};

  const today = new Date();
  const calendarDays = [];

  for (let i = 83; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);

    const key = date.toISOString().slice(0, 10);
    const minutes = Number(days[key]) || 0;

    calendarDays.push({ key, minutes });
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

          if (ratio < 0.25) level = 1;
          else if (ratio < 0.5) level = 2;
          else if (ratio < 0.75) level = 3;
          else level = 4;
        }

        return `
          <div
            class="calendar-day level-${level}"
            title="${day.key}: ${formatPlaytime(day.minutes)}"
            aria-label="${day.key}: ${formatPlaytime(day.minutes)}"
          ></div>
        `;
      }).join("")}
    </div>
  `;
}

// ========================================
// ゲーム取得
// ========================================

async function loadGames() {
  try {
    const data = await api("/games");

    allGames = data.games || [];

    const totalGames = $("total-games");

    if (totalGames) {
      totalGames.textContent =
        (data.totalGames ?? allGames.length)
          .toLocaleString("ja-JP");
    }

    const totalMinutes = allGames.reduce(
      (sum, game) =>
        sum + (Number(game.playtime_forever) || 0),
      0
    );

    const totalHours = $("total-hours");

    if (totalHours) {
      totalHours.textContent = formatPlaytime(
        data.totalPlaytimeMinutes ?? totalMinutes
      );
    }

    allGames.sort((a, b) =>
      Number(b.playtime_forever || 0) -
      Number(a.playtime_forever || 0)
    );

    renderGames(allGames);
    renderTopRanking(allGames);
    renderFavoriteGames();

    recordActivitySnapshot();
    renderActivityCalendar();
    renderProfileDetails();

  } catch (error) {
    console.error("Games error:", error);

    $("game-list").innerHTML = `
      <p class="empty-message">ゲーム一覧を取得できませんでした。</p>
    `;

    $("ranking-list").innerHTML = `
      <p class="empty-message">ランキングを取得できませんでした。</p>
    `;
  }
}

// ========================================
// 実績
// ========================================

async function loadAchievements(appid, gameName) {
  const panel = $("achievement-panel");

  if (!panel) return;

  panel.innerHTML = `
    <p class="loading">実績を読み込んでいます...</p>
  `;

  try {
    const data = await api(
      `/achievements?appid=${encodeURIComponent(appid)}`
    );

    const achievements = data.achievements || [];

    const unlocked = achievements.filter(
      item => Boolean(item.achieved)
    );

    const total = achievements.length;
    const unlockedCount = unlocked.length;

    const percentage = total
      ? Math.round(unlockedCount / total * 100)
      : 0;

    $("total-achievements").textContent =
      unlockedCount.toLocaleString("ja-JP");

    if (!total) {
      panel.innerHTML = `
        <p class="empty-message">
          このゲームの実績情報はありません。
        </p>
      `;
      return;
    }

    panel.innerHTML = `
      <h3>${escapeHTML(gameName)}</h3>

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
      </div>

      <div class="achievement-progress">
        <div
          class="achievement-progress-fill"
          style="width:${percentage}%"
        ></div>
      </div>

      <div class="achievement-list">
        ${achievements.map(item => {
          const icon = item.achieved
            ? (item.icon || item.icongray || "")
            : (item.icongray || item.icon || "");

          return `
            <article class="achievement-item">
              ${
                icon
                  ? `<img src="${escapeHTML(icon)}" alt="" loading="lazy">`
                  : `<div class="achievement-icon-placeholder">🏆</div>`
              }

              <div>
                <strong>${escapeHTML(item.displayName || item.name || "Unknown Achievement")}</strong>
                <p>${escapeHTML(item.description || (item.achieved ? "解除済み" : "未解除"))}</p>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;

  } catch (error) {
    console.error("Achievements error:", error);

    panel.innerHTML = `
      <p class="empty-message">
        実績を取得できませんでした。
      </p>
    `;
  }
}

// ========================================
// イベント
// ========================================

// ゲーム検索

const gameSearch = $("game-search");

if (gameSearch) {
  gameSearch.addEventListener("input", event => {
    const keyword = event.target.value
      .trim()
      .toLowerCase();

    const filtered = allGames.filter(game =>
      (game.name || "").toLowerCase().includes(keyword)
    );

    renderGames(filtered);
  });
}

// お気に入りボタン

document.addEventListener("click", event => {
  const favoriteButton =
    event.target.closest("[data-favorite]");

  if (!favoriteButton) return;

  const appid = Number(favoriteButton.dataset.favorite);

  if (appid) {
    toggleFavorite(appid);
  }
});

// 実績ボタン

const gameList = $("game-list");

if (gameList) {
  gameList.addEventListener("click", event => {
    const button =
      event.target.closest(".achievement-button");

    if (!button) return;

    loadAchievements(
      button.dataset.appid,
      button.dataset.name
    );
  });
}

// ========================================
// 初期化
// ========================================

async function initialize() {
  renderActivityCalendar();

  await Promise.all([
    loadProfile(),
    loadLevel(),
    loadGames(),
    loadRecentGames()
  ]);
}

initialize();

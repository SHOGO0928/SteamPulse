
const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

const $ = id => document.getElementById(id);

let allGames = [];

// API
async function api(path) {
  const response = await fetch(`${API_URL}${path}`);

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(`Invalid API response: ${response.status}`);
  }

  if (!response.ok || data.error) {
    throw new Error(
      data.details || data.error || `API error: ${response.status}`
    );
  }

  return data;
}

// HTML安全化
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// プレイ時間
function formatPlaytime(minutes) {
  const hours = Math.floor((minutes || 0) / 60);
  const remainingMinutes = (minutes || 0) % 60;

  if (hours === 0) {
    return `${remainingMinutes}分`;
  }

  return `${hours.toLocaleString("ja-JP")}時間`;
}

// ステータス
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

// プロフィール
async function loadProfile() {
  try {
    const profile = await api("/profile");

    $("username").textContent = profile.name || "Unknown";

    const avatar = $("avatar");
    avatar.src = profile.avatar || "";
    avatar.onerror = () => {
      avatar.style.visibility = "hidden";
    };

    $("profile-link").href = profile.profileUrl || "#";

    setStatus(profile.status);

  } catch (error) {
    $("username").textContent = "プロフィール取得失敗";
    setStatus("Offline");

    console.error("Profile error:", error);
  }
}

// Steamレベル
async function loadLevel() {
  try {
    const data = await api("/level");

    $("steam-level").textContent = data.level ?? "--";

  } catch (error) {
    $("steam-level").textContent = "--";

    console.error("Level error:", error);
  }
}

// ゲーム画像のフォールバック
function setupGameImages() {
  document.querySelectorAll(".game-image[data-image]").forEach(img => {
    img.addEventListener("error", () => {
      const stage = Number(img.dataset.stage || 0);

      const icon = img.dataset.icon;
      const logo = img.dataset.logo;

      if (stage === 0 && icon) {
        img.dataset.stage = "1";
        img.src = icon;
        return;
      }

      if (stage <= 1 && logo) {
        img.dataset.stage = "2";
        img.src = logo;
        return;
      }

      const placeholder = document.createElement("div");

      placeholder.className = "game-image game-image-placeholder";
      placeholder.textContent = "NO IMAGE";
      placeholder.setAttribute("aria-label", "画像なし");

      img.replaceWith(placeholder);

    }, { once: true });
  });
}

// ゲーム一覧表示
function renderGames(games) {
  const list = $("game-list");

  if (!games.length) {
    list.innerHTML =
      '<p class="empty-message">ゲームが見つかりません。</p>';
    return;
  }

  list.innerHTML = games.map(game => {
    const appid = Number(game.appid);

    const header =
      `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;

    const icon = game.img_icon_url
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appid}/${encodeURIComponent(game.img_icon_url)}.jpg`
      : "";

    const logo = game.img_logo_url
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appid}/${encodeURIComponent(game.img_logo_url)}.jpg`
      : "";

    return `
      <article class="game-card">

        <img
          class="game-image"
          data-image="true"
          data-stage="0"
          data-icon="${escapeHTML(icon)}"
          data-logo="${escapeHTML(logo)}"
          src="${header}"
          alt="${escapeHTML(game.name || "Game")}"
          loading="lazy"
        >

        <div class="game-info">
          <h3>${escapeHTML(game.name || "Unknown Game")}</h3>

          <p>
            プレイ時間：
            ${formatPlaytime(game.playtime_forever)}
          </p>
        </div>

        <div class="game-actions">
          <button
            class="achievement-button"
            data-appid="${appid}"
            data-name="${escapeHTML(game.name || "Unknown Game")}"
          >
            実績を見る
          </button>
        </div>

      </article>
    `;
  }).join("");

  setupGameImages();
}

// ゲーム一覧取得
async function loadGames() {
  try {
    const data = await api("/games");

    allGames = data.games || [];

    $("total-games").textContent =
      (data.totalGames ?? allGames.length).toLocaleString("ja-JP");

    $("total-hours").textContent =
      formatPlaytime(data.totalPlaytimeMinutes);

    allGames.sort((a, b) =>
      (b.playtime_forever || 0) -
      (a.playtime_forever || 0)
    );

    renderGames(allGames);

  } catch (error) {
    $("game-list").innerHTML =
      '<p class="error-message">ゲーム一覧を取得できませんでした。</p>';

    console.error("Games error:", error);
  }
}

// 実績アイコンのフォールバック

function setupAchievementImages() {
  document.querySelectorAll(".achievement-image").forEach(img => {
    img.addEventListener("error", () => {
      const failedUrl = img.src;

      const placeholder = document.createElement("div");
      placeholder.className = "achievement-icon-placeholder";

      const trophy = document.createElement("span");
      trophy.textContent = "🏆";

      const link = document.createElement("a");
      link.href = failedUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "画像URLを確認";

      link.style.display = "block";
      link.style.fontSize = "11px";
      link.style.marginTop = "5px";

      placeholder.append(trophy, link);
      img.replaceWith(placeholder);

      console.error("Achievement image failed:", failedUrl);
    }, { once: true });
  });
}


// 実績取得
async function loadAchievements(appid, gameName) {
  const panel = $("achievement-panel");

  panel.innerHTML =
    '<p class="loading">実績を読み込んでいます...</p>';

  try {
    const data = await api(
      `/achievements?appid=${encodeURIComponent(appid)}`
    );

    const achievements = data.achievements || [];

    $("total-achievements").textContent =
      Number(data.totalUnlocked || 0).toLocaleString("ja-JP");

    if (!achievements.length) {
      panel.innerHTML =
        '<p class="empty-message">このゲームの実績情報はありません。</p>';
      return;
    }

    const unlocked = achievements.filter(item => item.achieved);

    panel.innerHTML = `
      <h3>${escapeHTML(gameName)}</h3>

      <p class="achievement-progress">
        ${unlocked.length} / ${achievements.length} 実績解除
      </p>

      <div class="achievement-list">

        ${achievements.map(item => {
          const icon = item.icon || item.icongray || "";
         
          console.log("実績アイコンURL:", item.icon);
          
          return `
            <div class="achievement-item ${item.achieved ? "" : "locked"}">

              ${
                icon
                  ? `<img
                      class="achievement-image"
                      src="${escapeHTML(icon)}"
                      alt=""
                      loading="lazy"
                    >`
                  : `<div class="achievement-icon-placeholder">🏆</div>`
              }

              <div>
                <strong>
                  ${escapeHTML(item.displayName || item.name)}
                </strong>

                <p>
                  ${escapeHTML(
                    item.description ||
                    (item.achieved ? "解除済み" : "未解除")
                  )}
                </p>
              </div>

            </div>
          `;
        }).join("")}

      </div>
    `;

    setupAchievementImages();

  } catch (error) {
    panel.innerHTML = `
      <p class="error-message">
        実績を取得できませんでした。
        ${escapeHTML(error.message)}
      </p>
    `;

    console.error("Achievements error:", error);
  }
}

// ゲーム検索
$("game-search").addEventListener("input", event => {
  const keyword = event.target.value.trim().toLowerCase();

  const filtered = allGames.filter(game =>
    (game.name || "").toLowerCase().includes(keyword)
  );

  renderGames(filtered);
});

// 実績ボタン
$("game-list").addEventListener("click", event => {
  const button = event.target.closest(".achievement-button");

  if (!button) return;

  const appid = button.dataset.appid;
  const name = button.dataset.name;

  loadAchievements(appid, name);
});

// 初期化
async function initialize() {
  await Promise.all([
    loadProfile(),
    loadLevel(),
    loadGames()
  ]);
}

initialize();

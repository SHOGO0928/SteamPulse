
const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

const $ = id => document.getElementById(id);

let allGames = [];

// =================================
// API
// =================================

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

// =================================
// HTML安全化
// =================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// =================================
// プレイ時間
// =================================

function formatPlaytime(minutes) {
  const totalMinutes = Number(minutes) || 0;

  if (totalMinutes < 60) {
    return `${totalMinutes}分`;
  }

  const hours = Number((totalMinutes / 60).toFixed(1));

  return `${hours.toLocaleString("ja-JP")}時間`;
}

// =================================
// ステータス
// =================================

function setStatus(status) {
  const statusElement = $("status");
  const dot = $("status-dot");

  if (!statusElement || !dot) return;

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

// =================================
// Steamポイントショップ装備
// =================================

async function loadProfileItems() {
  const avatar = $("avatar");

  if (!avatar) return;

  try {
    const data = await api("/profile-items");

    console.log("PROFILE ITEMS:", data);

    let wrapper = document.querySelector(
      ".steampulse-avatar-wrap"
    );

    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = "steampulse-avatar-wrap";

      avatar.parentNode.insertBefore(wrapper, avatar);
      wrapper.appendChild(avatar);
    }

    // デバッグ情報
    let debugBox = document.getElementById(
      "profile-items-debug"
    );

    if (!debugBox) {
      debugBox = document.createElement("pre");
      debugBox.id = "profile-items-debug";

      debugBox.style.cssText = `
        margin: 15px;
        padding: 15px;
        background: #101820;
        color: #71c98b;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 11px;
        border: 1px solid #66c0f4;
        border-radius: 8px;
      `;

      wrapper.parentNode.insertBefore(
        debugBox,
        wrapper.nextSibling
      );
    }

    debugBox.textContent = JSON.stringify(data, null, 2);

    const animatedAvatar = data.animatedAvatar || null;
    const avatarFrame = data.avatarFrame || null;

    avatar.classList.add("steampulse-avatar-image");

    // 古い動画を削除
    wrapper.querySelectorAll(
      ".steampulse-avatar-video"
    ).forEach(video => {
      video.pause();
      video.remove();
    });

    // 古いフレームを削除
    wrapper.querySelectorAll(
      ".steampulse-avatar-frame"
    ).forEach(frame => {
      if (frame.tagName === "VIDEO") {
        frame.pause();
      }

      frame.remove();
    });

    // -----------------------------
    // アニメーションアバター
    // -----------------------------

    if (animatedAvatar) {
      const videoUrl =
        animatedAvatar.movieMp4 ||
        animatedAvatar.movieWebm ||
        animatedAvatar.movieMp4Small ||
        animatedAvatar.movieWebmSmall ||
        "";

      if (videoUrl) {
        const video = document.createElement("video");

        video.className = "steampulse-avatar-video";
        video.autoplay = true;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;

        const source = document.createElement("source");

        source.src = videoUrl;
        source.type = videoUrl.includes(".webm")
          ? "video/webm"
          : "video/mp4";

        video.appendChild(source);

        video.addEventListener("error", () => {
          console.error("Avatar video failed:", videoUrl);
          video.remove();
        }, { once: true });

        wrapper.appendChild(video);

        video.play().catch(error => {
          console.warn(
            "Avatar autoplay unavailable:",
            error
          );
        });
      }
    }

    // -----------------------------
    // アバターフレーム
    // -----------------------------

    if (avatarFrame) {
      const videoUrl =
        avatarFrame.movieMp4 ||
        avatarFrame.movieWebm ||
        avatarFrame.movieMp4Small ||
        avatarFrame.movieWebmSmall ||
        "";

      // 静止画フレーム
      function showStaticFrame() {
        const frame = document.createElement("img");

        frame.className = "steampulse-avatar-frame";
        frame.alt = "";
        frame.setAttribute("aria-hidden", "true");

        // imageSmallを優先する
        const framePath =
          avatarFrame.imageSmall ||
          avatarFrame.imageLarge ||
          "";

        if (!framePath) return;

        frame.src = framePath.startsWith("http")
          ? framePath
          : `https://shared.fastly.steamstatic.com/community_assets/images/${framePath}`;

        frame.onerror = () => {
          console.error("FRAME IMAGE FAILED:", frame.src);
          frame.remove();
        };

        wrapper.appendChild(frame);
      }

      // 動画フレーム
      if (videoUrl) {
        const video = document.createElement("video");

        video.className = "steampulse-avatar-frame";
        video.autoplay = true;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;

        const source = document.createElement("source");

        source.src = videoUrl;
        source.type = videoUrl.includes(".webm")
          ? "video/webm"
          : "video/mp4";

        video.appendChild(source);

        video.addEventListener("error", () => {
          console.error("Frame video failed:", videoUrl);

          video.remove();
          showStaticFrame();
        }, { once: true });

        wrapper.appendChild(video);

        video.play().catch(error => {
          console.warn(
            "Frame autoplay unavailable:",
            error
          );
        });
      } else {
        showStaticFrame();
      }
    }

  } catch (error) {
    console.error("Profile items error:", error);
  }
}

// =================================
// プロフィール
// =================================

async function loadProfile() {
  try {
    const profile = await api("/profile");

    $("username").textContent =
      profile.name || "Unknown";

    const avatar = $("avatar");

    avatar.src = profile.avatar || "";

    avatar.onerror = () => {
      avatar.style.visibility = "hidden";
    };

    $("profile-link").href =
      profile.profileUrl || "#";

    setStatus(profile.status);

    // ポイントショップの装備を取得
    await loadProfileItems();

  } catch (error) {
    $("username").textContent = "プロフィール取得失敗";

    setStatus("Offline");

    console.error("Profile error:", error);
  }
}

// =================================
// Steamレベル
// =================================

async function loadLevel() {
  try {
    const data = await api("/level");

    $("steam-level").textContent =
      data.level ?? "--";

  } catch (error) {
    $("steam-level").textContent = "--";

    console.error("Level error:", error);
  }
}

// =================================
// ゲーム画像のフォールバック
// =================================

function setupGameImages() {
  document.querySelectorAll(
    ".game-image[data-image]"
  ).forEach(img => {
    img.addEventListener("error", () => {
      const stage = Number(img.dataset.stage || 0);

      const nextStage = stage + 1;
      const nextImage =
        img.dataset[`fallback${nextStage}`];

      if (nextImage) {
        img.dataset.stage = String(nextStage);
        img.src = nextImage;
        return;
      }

      const placeholder = document.createElement("div");

      placeholder.className =
        "game-image game-image-placeholder";

      placeholder.textContent = "NO IMAGE";
      placeholder.setAttribute("aria-label", "画像なし");

      img.replaceWith(placeholder);
    });
  });
}

// =================================
// ゲーム一覧表示
// =================================

function renderGames(games) {
  const list = $("game-list");

  if (!list) return;

  if (!games.length) {
    list.innerHTML =
      '<p class="empty-message">ゲームが見つかりません。</p>';

    return;
  }

  list.innerHTML = games.map(game => {
    const appid = Number(game.appid);

    const storeHeader = game.header_image || "";

    const legacyHeader =
      `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;

    const icon = game.img_icon_url
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appid}/${encodeURIComponent(game.img_icon_url)}.jpg`
      : "";

    const logo = game.img_logo_url
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appid}/${encodeURIComponent(game.img_logo_url)}.jpg`
      : "";

    const images = [
      storeHeader,
      legacyHeader,
      icon,
      logo
    ].filter((value, index, array) =>
      value && array.indexOf(value) === index
    );

    return `
      <article class="game-card">

        <img
          class="game-image"
          data-image="true"
          data-stage="0"
          data-fallback1="${escapeHTML(images[1] || "")}"
          data-fallback2="${escapeHTML(images[2] || "")}"
          data-fallback3="${escapeHTML(images[3] || "")}"
          src="${escapeHTML(images[0] || "")}"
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

// =================================
// ゲーム一覧取得
// =================================

async function loadGames() {
  try {
    const data = await api("/games");

    allGames = data.games || [];

    $("total-games").textContent =
      (data.totalGames ?? allGames.length)
        .toLocaleString("ja-JP");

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

// =================================
// 実績アイコンのフォールバック
// =================================

function setupAchievementImages() {
  document.querySelectorAll(
    ".achievement-image"
  ).forEach(img => {
    img.addEventListener("error", () => {
      const placeholder = document.createElement("div");

      placeholder.className =
        "achievement-icon-placeholder";

      placeholder.textContent = "🏆";

      img.replaceWith(placeholder);
    }, { once: true });
  });
}

// =================================
// 実績取得
// =================================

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
      Number(data.totalUnlocked || 0)
        .toLocaleString("ja-JP");

    if (!achievements.length) {
      panel.innerHTML =
        '<p class="empty-message">このゲームの実績情報はありません。</p>';

      return;
    }

    const unlocked = achievements.filter(
      item => item.achieved
    );

    panel.innerHTML = `
      <h3>${escapeHTML(gameName)}</h3>

      <p class="achievement-progress">
        ${unlocked.length} / ${achievements.length} 実績解除
      </p>

      <div class="achievement-list">

        ${achievements.map(item => {
          const icon = item.icon || item.icongray || "";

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

// =================================
// ゲーム検索
// =================================

const gameSearch = $("game-search");

if (gameSearch) {
  gameSearch.addEventListener("input", event => {
    const keyword =
      event.target.value.trim().toLowerCase();

    const filtered = allGames.filter(game =>
      (game.name || "").toLowerCase().includes(keyword)
    );

    renderGames(filtered);
  });
}

// =================================
// 実績ボタン
// =================================

const gameList = $("game-list");

if (gameList) {
  gameList.addEventListener("click", event => {
    const button =
      event.target.closest(".achievement-button");

    if (!button) return;

    const appid = button.dataset.appid;
    const name = button.dataset.name;

    loadAchievements(appid, name);
  });
}

// =================================
// 初期化
// =================================

async function initialize() {
  await Promise.all([
    loadProfile(),
    loadLevel(),
    loadGames()
  ]);
}

initialize();


const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

document.addEventListener("DOMContentLoaded", () => {
  const gameList = document.getElementById("game-list");
  const searchInput = document.getElementById("game-search");
  const sortSelect = document.getElementById("game-sort");
  const errorArea = document.getElementById("error-area");

  let steamData = null;
  let currentPage = "dashboard";

  // HTMLへの不正な文字列の混入を防ぐ
  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatHours(minutes) {
    return (Number(minutes || 0) / 60).toFixed(1);
  }

  function showError(message) {
    errorArea.hidden = false;
    document.getElementById("error-message").textContent =
      "データを取得できませんでした: " + message;
  }

  function hideError() {
    errorArea.hidden = true;
  }

  async function loadSteamData() {
    gameList.innerHTML =
      '<div class="loading">Steamデータを取得しています...</div>';

    hideError();

    try {
      const response = await fetch(API_URL + "/games", {
        method: "GET",
        cache: "no-store"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "API接続エラー");
      }

      if (!Array.isArray(data.games)) {
        throw new Error("APIのデータ形式が正しくありません");
      }

      steamData = data;

      updateStatistics();
      renderGames();
    } catch (error) {
      gameList.innerHTML =
        '<div class="empty-state">Steamデータを読み込めませんでした。</div>';

      showError(error.message || "不明なエラー");
    }
  }

  function updateStatistics() {
    if (!steamData) return;

    document.getElementById("total-hours").textContent =
      formatHours(steamData.totalPlaytimeMinutes);

    document.getElementById("total-games").textContent =
      Number(steamData.totalGames ?? steamData.games.length).toLocaleString();

    document.getElementById("achievement-count").textContent = "--";
  }

  function renderGames() {
    if (!steamData) return;

    let games = [...steamData.games];

    const keyword = searchInput.value.trim().toLowerCase();

    if (keyword) {
      games = games.filter(game =>
        String(game.name || "").toLowerCase().includes(keyword)
      );
    }

    if (sortSelect.value === "name") {
      games.sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""))
      );
    } else {
      games.sort((a, b) =>
        Number(b.playtime_forever || 0) -
        Number(a.playtime_forever || 0)
      );
    }

    if (currentPage === "ranking") {
      games.sort((a, b) =>
        Number(b.playtime_forever || 0) -
        Number(a.playtime_forever || 0)
      );
    }

    if (games.length === 0) {
      gameList.innerHTML =
        '<div class="empty-state">該当するゲームがありません。</div>';

      document.getElementById("game-count").textContent = "";
      return;
    }

    gameList.innerHTML = games.map((game, index) => {
      const appId = Number(game.appid);
      const validAppId = Number.isInteger(appId) && appId > 0;

      const imageURL = validAppId
        ? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`
        : "";

      const playtime = Number(game.playtime_forever || 0);

      const title = escapeHTML(game.name || "名称不明");

      const rank = currentPage === "ranking"
        ? `<span class="game-meta">#${index + 1} プレイ時間ランキング</span>`
        : "";

      const image = validAppId
        ? `<img
             class="game-thumb"
             src="${imageURL}"
             alt="${title}"
             loading="lazy"
             onerror="this.outerHTML='<div class=&quot;game-thumb game-thumb-fallback&quot;>?</div>'"
           >`
        : '<div class="game-thumb game-thumb-fallback">?</div>';

      return `
        <article class="game-row">
          ${image}

          <div class="game-details">
            <h3 class="game-title">${title}</h3>
            ${rank}
            <div class="game-meta">Steamライブラリ</div>
          </div>

          <div class="game-playtime">
            ${formatHours(playtime)} 時間
            <small>${playtime.toLocaleString()} 分</small>
          </div>
        </article>
      `;
    }).join("");

    document.getElementById("game-count").textContent =
      `${games.length} / ${steamData.games.length} GAMES`;
  }

  function changePage(page) {
    currentPage = page;

    document.querySelectorAll(".topnav a").forEach(link => {
      link.classList.toggle(
        "active",
        link.dataset.page === page
      );
    });

    const titles = {
      dashboard: "ゲームライブラリ",
      games: "ゲーム一覧",
      ranking: "プレイ時間ランキング"
    };

    document.getElementById("section-title").textContent =
      titles[page] || "ゲームライブラリ";

    if (page === "dashboard") {
      sortSelect.value = "time";
    }

    if (page === "ranking") {
      sortSelect.value = "time";
    }

    renderGames();

    document.querySelector(".section-block").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  document.querySelectorAll("[data-page]").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      changePage(link.dataset.page);
    });
  });

  searchInput.addEventListener("input", renderGames);
  sortSelect.addEventListener("change", renderGames);

  document.getElementById("retry-button")
    .addEventListener("click", loadSteamData);

  loadSteamData();
});

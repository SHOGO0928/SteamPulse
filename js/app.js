const DATA_URL = "data/steam.json";
const state = { games: [], favorites: new Set(JSON.parse(localStorage.getItem("steampulse_favorites_v3") || "[]")) };
const $ = (selector) => document.querySelector(selector);

function formatPlaytime(minutes = 0) {
  const hours = Number(minutes) / 60;
  return hours >= 100 ? hours.toFixed(0) + " 時間" : hours.toFixed(1) + " 時間";
}
function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function getVisibleGames() {
  const query = $("#search").value.trim().toLocaleLowerCase();
  const filter = $("#filter").value;
  const sort = $("#sort").value;
  let games = state.games.filter((game) => {
    const matches = String(game.name || "").toLocaleLowerCase().includes(query);
    const favorite = state.favorites.has(String(game.appid));
    const played = Number(game.playtime_forever || 0) > 0;
    return matches && (filter === "all" || (filter === "favorites" && favorite) || (filter === "played" && played));
  });
  games.sort((a,b) => {
    if (sort === "name") return String(a.name).localeCompare(String(b.name), "ja");
    if (sort === "recent") return Number(b.rtime_last_played || 0) - Number(a.rtime_last_played || 0);
    return Number(b.playtime_forever || 0) - Number(a.playtime_forever || 0);
  });
  return games;
}
function render() {
  const games = getVisibleGames();
  $("#game-count").textContent = state.games.length;
  $("#result-label").textContent = state.games.length ? `${games.length} 件を表示中` : "ゲームデータはまだありません";
  const list = $("#game-list");
  if (!games.length) {
    const title = state.games.length ? "ゲームが見つかりません" : "ライブラリは準備中です";
    const message = state.games.length ? "検索条件やフィルターを変えてみてください。" : "Steamのゲーム情報をここに表示する準備ができています。次のステップでGitHub Actionsからデータを自動取得します。";
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">▤</div><h3>${title}</h3><p>${message}</p></div>`;
    return;
  }
  list.innerHTML = games.map((game) => {
    const id = String(game.appid);
    const favorite = state.favorites.has(id);
    const art = game.header_image || `https://cdn.cloudflare.steamstatic.com/steam/apps/${encodeURIComponent(id)}/header.jpg`;
    const last = game.rtime_last_played ? new Date(Number(game.rtime_last_played) * 1000).toLocaleDateString("ja-JP") : "未プレイ";
    return `<article class="game-row">
      <img class="game-art" src="${safeText(art)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="game-info"><div class="game-title">${safeText(game.name)}</div><div class="game-meta">STEAM GAME · ${safeText(id)}</div></div>
      <div class="playtime-block"><div class="playtime-label">TOTAL PLAYTIME</div><div class="playtime-value">${formatPlaytime(game.playtime_forever)}</div></div>
      <div class="last-played">${last}</div>
      <button class="favorite ${favorite ? "is-favorite" : ""}" data-favorite="${safeText(id)}" aria-label="お気に入り切り替え" title="お気に入り">${favorite ? "★" : "☆"}</button>
    </article>`;
  }).join("");
}
async function init() {
  try {
    const response = await fetch(DATA_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("data unavailable");
    const data = await response.json();
    state.games = Array.isArray(data.games) ? data.games : [];
    if (data.playerName) $("#player-name").textContent = data.playerName;
  } catch (error) {
    $("#result-label").textContent = "データの読み込みに失敗しました";
  }
  render();
}
$("#search").addEventListener("input", render);
$("#sort").addEventListener("change", render);
$("#filter").addEventListener("change", render);
$("#game-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-favorite]");
  if (!button) return;
  const id = button.dataset.favorite;
  if (state.favorites.has(id)) state.favorites.delete(id); else state.favorites.add(id);
  localStorage.setItem("steampulse_favorites_v3", JSON.stringify([...state.favorites]));
  render();
});
init();
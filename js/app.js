
const API_URL = "https://steampulse-api.s-sawano-2025.workers.dev";

document.addEventListener("DOMContentLoaded", () => {
    const main = document.querySelector(".main");
    const links = document.querySelectorAll(".sidebar a");

    let steamData = null;
    let apiError = "";

    async function loadSteamData() {
        main.innerHTML = "<h2>Steamデータを取得中...</h2>";

        try {
            const response = await fetch(API_URL + "/games");
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "API接続エラー");
            }

            steamData = data;
            apiError = "";
            showDashboard();

        } catch (error) {
            apiError = error.message;
            main.innerHTML = `
                <h2>接続エラー</h2>
                <p>${apiError}</p>
                <button id="retry">再接続</button>
            `;

            document.querySelector("#retry")
                .addEventListener("click", loadSteamData);
        }
    }

    function showDashboard() {
        const hours = (
            steamData.totalPlaytimeMinutes / 60
        ).toFixed(1);

        main.innerHTML = `
            <h2>ダッシュボード</h2>

            <section class="stats">
                <div class="stat-card">
                    <h3>総プレイ時間</h3>
                    <p>${hours} 時間</p>
                </div>

                <div class="stat-card">
                    <h3>所有ゲーム数</h3>
                    <p>${steamData.totalGames} 本</p>
                </div>

                <div class="stat-card">
                    <h3>最近遊んだゲーム</h3>
                    <p>別途対応予定</p>
                </div>
            </section>

            <section class="game-section">
                <h2>Steam接続状態</h2>
                <p>Steamデータ取得成功！</p>
            </section>
        `;
    }

    function showGames(ranking = false) {
        if (!steamData) {
            main.innerHTML = "<h2>データ待機中</h2>";
            return;
        }

        const games = [...steamData.games].sort(
            (a, b) => b.playtime_forever - a.playtime_forever
        );

        const rows = games.map((game, index) => `
            <div class="stat-card">
                <h3>${ranking ? (index + 1) + ". " : ""}${game.name}</h3>
                <p>${(game.playtime_forever / 60).toFixed(1)} 時間</p>
            </div>
        `).join("");

        main.innerHTML = `
            <h2>${ranking ? "プレイ時間ランキング" : "ゲーム一覧"}</h2>
            <section class="stats">${rows}</section>
        `;
    }

    links.forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();

            const name = link.textContent.trim();

            if (name === "ダッシュボード") showDashboard();
            if (name === "ゲーム一覧") showGames();
            if (name === "ランキング") showGames(true);
            if (name === "設定") {
                main.innerHTML = "<h2>設定</h2><p>SteamPulse設定</p>";
            }
        });
    });

    loadSteamData();
});

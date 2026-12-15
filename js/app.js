
document.addEventListener("DOMContentLoaded", () => {
    const links = document.querySelectorAll(".sidebar a");
    const main = document.querySelector(".main");

    const pages = {
        "ダッシュボード": `
            <h2>ダッシュボード</h2>
            <section class="stats">
                <div class="stat-card">
                    <h3>総プレイ時間</h3>
                    <p>-- 時間</p>
                </div>
                <div class="stat-card">
                    <h3>所有ゲーム数</h3>
                    <p>-- 本</p>
                </div>
                <div class="stat-card">
                    <h3>最近遊んだゲーム</h3>
                    <p>データ待機中</p>
                </div>
            </section>
        `,
        "ゲーム一覧": `
            <h2>ゲーム一覧</h2>
            <p>登録されたゲームはまだありません。</p>
        `,
        "ランキング": `
            <h2>プレイ時間ランキング</h2>
            <p>ランキングデータはまだありません。</p>
        `,
        "設定": `
            <h2>設定</h2>
            <p>SteamPulseの設定画面です。</p>
        `
    };

    links.forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();

            const pageName = link.textContent.trim();

            if (pages[pageName]) {
                main.innerHTML = pages[pageName];

                links.forEach(item => {
                    item.classList.remove("active");
                });

                link.classList.add("active");
            }
        });
    });
});

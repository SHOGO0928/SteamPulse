
// SteamPulse Game Database

const games = [
    {
        name: "Garry's Mod",
        playtime: 120,
        category: "Sandbox",
        status: "登録済み"
    },
    {
        name: "Baldi's Basics",
        playtime: 85,
        category: "Horror",
        status: "登録済み"
    },
    {
        name: "Grand Theft Auto V",
        playtime: 64,
        category: "Action",
        status: "登録済み"
    },
    {
        name: "Portal 2",
        playtime: 32,
        category: "Puzzle",
        status: "登録済み"
    },
    {
        name: "Left 4 Dead 2",
        playtime: 18,
        category: "Action",
        status: "登録済み"
    }
];

// 総プレイ時間
function getTotalPlaytime() {
    return games.reduce((total, game) => {
        return total + game.playtime;
    }, 0);
}

// プレイ時間ランキング
function getGameRanking() {
    return [...games].sort((a, b) => {
        return b.playtime - a.playtime;
    });
}

// ゲーム検索
function searchGames(keyword) {
    return games.filter(game =>
        game.name.toLowerCase().includes(keyword.toLowerCase())
    );
}

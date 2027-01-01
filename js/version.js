// One place for the version and the offline file list. Used by the page and by sw.js.
// Change `v` on every update: installed phones then fetch the new files.
self.APP = {
  name: 'ChessMate AI', v: '2.2.1',
  files: ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/pieces.css', 'fonts/bricolage.woff2', 'fonts/instrument.woff2',
    'icons/crown.svg', 'icons/mark.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'docs/qr.png',
    'js/version.js', 'js/app.js', 'js/shorts.js', 'js/icons.js', 'js/board.js', 'js/chess.js', 'js/store.js', 'js/engine.js', 'js/util.js', 'js/book.js', 'js/game.js', 'js/puzzles.js',
    'js/lessons.js', 'js/classics.js', 'js/coach.js', 'js/gameplay.js', 'js/llm.js', 'js/llm-worker.js', 'data/pack.json',
    'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm'],
};

/** Traditional Chinese UI strings */

export const t = {
  statusReady: '選一格開始',
  statusGenerating: '準備中…',
  statusPlaying: '遊戲開始',
  statusWon: '恭喜過關！',
  statusLost: '踩到地雷了！',
  statusGenFailed: '無法開始，請再點一次棋盤。',
  cellCovered: (r, c) => `第 ${r} 列第 ${c} 行，未翻開`,
  cellFlagged: (r, c) => `第 ${r} 列第 ${c} 行，已插旗`,
  cellEmpty: (r, c) => `第 ${r} 列第 ${c} 行，空白`,
  cellNumber: (r, c, n) => `第 ${r} 列第 ${c} 行，${n} 枚相鄰地雷`,
  cellMine: (r, c) => `第 ${r} 列第 ${c} 行，地雷`,
  cellWrongFlag: (r, c) => `第 ${r} 列第 ${c} 行，誤插旗`,
};

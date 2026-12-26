// WEEKLY_EDITORとして公開する関数の一覧。
// 旧editor.jsを機能ごとに分けたもの。index.htmlの読み込み順で
// 1つのスクリプトとしてつながる（ビルドなし）。順番を変えないこと。

window.WEEKLY_EDITOR = {
  importAIInputText,
  importAnnualUnitsText,
  parseAnnualCSV,
  serializeAnnualCSV,
  importAnnualCSVText,
  restoreAutoBackupFromSettings,
  importNationalHolidays,
  makeNextWeek,
  openCopyWeekModal,
  applyCopyWeekSelection,
  setViewMode,
  getViewMode,
  setArmedSubjectStamp,
  getArmedSubjectStamp,
  stampSubjectToCell,
  bindEditorEvents,
  getSelectedCell,
  clearSelection,
  renderAllWithSelection
};

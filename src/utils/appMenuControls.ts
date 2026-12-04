import {
  DEFAULT_TABLE_ACTION_ITEMS,
  normalizeTableActionsConfig,
  type TableActionMenuItemConfig,
} from './tableActionsConfig';

export interface AppMenuControlsConfig {
  // 1. Navbar elements
  showNotifications: boolean;
  showSoundToggle: boolean;
  showThemeToggle: boolean;
  showProfilePill: boolean;
  showQuickAddDropdown: boolean;
  showQuickAddButton: boolean;
  showBreadcrumb: boolean;

  // 2. Sidebar & Submenus
  showInputSubmenus: boolean;
  showInputQuickAddButton: boolean;
  showTableSubmenus: boolean;
  showManageSidebarShortcut: boolean;

  // 3. Data Barang Table Toolbar
  showCategoryTabs: boolean;
  showCategoryQuickAddButton: boolean;
  showViewModeSwitcher: boolean;
  showQrLayoutSwitcher: boolean;
  showDensityToggle: boolean;
  showActionsCustomizeButton: boolean;
  showAdvancedSearch: boolean;
  showSortDropdown: boolean;
  showStatusFilterTabs: boolean;
  showBulkActionsBar: boolean;
  showToolbarExport: boolean;
  showSeedSamplesButton: boolean;

  // 4. Table Row Action Buttons configuration (synced globally)
  tableActionItems: TableActionMenuItemConfig[];

  // 5. Export & Printable Report features
  showPdfButton: boolean;
  showCsvButton: boolean;
  showQrZipButton: boolean;
  showPrintButton: boolean;
  showGoogleSheetsShortcut: boolean;
  showLetterheadPanel: boolean;
  allowUserEditLetterhead: boolean;

  // 6. Form Inputan & Modul-Modul
  inputShowCategoryCards: boolean;
  inputShowRecentItems: boolean;
  inputShowViewTableLink: boolean;
  inputAllowCamera: boolean;
  inputAllowTemplateReuse: boolean;
  inputAllowKeepAdding: boolean;
  inputShowQrPreview: boolean;
  categoriesShowRestoreDefaults: boolean;
  categoriesShowQuickAdd: boolean;
  statusesShowRestoreDefaults: boolean;
  qrShowReorderReset: boolean;
  sheetsShowPreviewTab: boolean;
  sheetsShowExportTab: boolean;
  sheetsShowImportTab: boolean;
  sheetsAllowAutoSync: boolean;
  dbAllowBackup: boolean;
  dbAllowRestore: boolean;
  dbAllowFormat: boolean;

  // 7. Modul Pergerakan & Distribusi Barang + Master Lokasi (Menu Baru)
  movementShowRecordButton: boolean;
  movementShowCategoryTab: boolean;
  movementShowHistoryTab: boolean;
  movementShowTimelineTab: boolean;
  movementShowLocationsTab: boolean;
  movementShowUserPermissionsTab: boolean;
  movementShowLocationQuickPicker: boolean;
  movementAllowLocationCrud: boolean;
  movementAllowCsvExport: boolean;
  movementAllowBastPrint: boolean;
  movementAllowDeleteHistory: boolean;
}

export const DEFAULT_APP_MENU_CONTROLS: AppMenuControlsConfig = {
  showNotifications: true,
  showSoundToggle: true,
  showThemeToggle: true,
  showProfilePill: true,
  showQuickAddDropdown: true,
  showQuickAddButton: true,
  showBreadcrumb: true,

  showInputSubmenus: true,
  showInputQuickAddButton: true,
  showTableSubmenus: true,
  showManageSidebarShortcut: true,

  showCategoryTabs: true,
  showCategoryQuickAddButton: true,
  showViewModeSwitcher: true,
  showQrLayoutSwitcher: true,
  showDensityToggle: true,
  showActionsCustomizeButton: true,
  showAdvancedSearch: true,
  showSortDropdown: true,
  showStatusFilterTabs: true,
  showBulkActionsBar: true,
  showToolbarExport: true,
  showSeedSamplesButton: true,

  tableActionItems: DEFAULT_TABLE_ACTION_ITEMS.map((item) => ({ ...item })),

  showPdfButton: true,
  showCsvButton: true,
  showQrZipButton: true,
  showPrintButton: true,
  showGoogleSheetsShortcut: true,
  showLetterheadPanel: true,
  allowUserEditLetterhead: true,

  inputShowCategoryCards: true,
  inputShowRecentItems: true,
  inputShowViewTableLink: true,
  inputAllowCamera: true,
  inputAllowTemplateReuse: true,
  inputAllowKeepAdding: true,
  inputShowQrPreview: true,
  categoriesShowRestoreDefaults: true,
  categoriesShowQuickAdd: true,
  statusesShowRestoreDefaults: true,
  qrShowReorderReset: true,
  sheetsShowPreviewTab: true,
  sheetsShowExportTab: true,
  sheetsShowImportTab: true,
  sheetsAllowAutoSync: true,
  dbAllowBackup: true,
  dbAllowRestore: true,
  dbAllowFormat: true,

  movementShowRecordButton: true,
  movementShowCategoryTab: true,
  movementShowHistoryTab: true,
  movementShowTimelineTab: true,
  movementShowLocationsTab: true,
  movementShowUserPermissionsTab: true,
  movementShowLocationQuickPicker: true,
  movementAllowLocationCrud: true,
  movementAllowCsvExport: true,
  movementAllowBastPrint: true,
  movementAllowDeleteHistory: true,
};

export function normalizeAppMenuControlsConfig(raw: unknown): AppMenuControlsConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APP_MENU_CONTROLS, tableActionItems: DEFAULT_TABLE_ACTION_ITEMS.map(i => ({...i})) };
  }
  const r = raw as Record<string, unknown>;

  const tableActionItems = normalizeTableActionsConfig(r.tableActionItems);

  return {
    showNotifications: typeof r.showNotifications === 'boolean' ? r.showNotifications : true,
    showSoundToggle: typeof r.showSoundToggle === 'boolean' ? r.showSoundToggle : true,
    showThemeToggle: typeof r.showThemeToggle === 'boolean' ? r.showThemeToggle : true,
    showProfilePill: typeof r.showProfilePill === 'boolean' ? r.showProfilePill : true,
    showQuickAddDropdown: typeof r.showQuickAddDropdown === 'boolean' ? r.showQuickAddDropdown : true,
    showQuickAddButton: typeof r.showQuickAddButton === 'boolean' ? r.showQuickAddButton : true,
    showBreadcrumb: typeof r.showBreadcrumb === 'boolean' ? r.showBreadcrumb : true,

    showInputSubmenus: typeof r.showInputSubmenus === 'boolean' ? r.showInputSubmenus : true,
    showInputQuickAddButton: typeof r.showInputQuickAddButton === 'boolean' ? r.showInputQuickAddButton : true,
    showTableSubmenus: typeof r.showTableSubmenus === 'boolean' ? r.showTableSubmenus : true,
    showManageSidebarShortcut: typeof r.showManageSidebarShortcut === 'boolean' ? r.showManageSidebarShortcut : true,

    showCategoryTabs: typeof r.showCategoryTabs === 'boolean' ? r.showCategoryTabs : true,
    showCategoryQuickAddButton: typeof r.showCategoryQuickAddButton === 'boolean' ? r.showCategoryQuickAddButton : true,
    showViewModeSwitcher: typeof r.showViewModeSwitcher === 'boolean' ? r.showViewModeSwitcher : true,
    showQrLayoutSwitcher: typeof r.showQrLayoutSwitcher === 'boolean' ? r.showQrLayoutSwitcher : true,
    showDensityToggle: typeof r.showDensityToggle === 'boolean' ? r.showDensityToggle : true,
    showActionsCustomizeButton: typeof r.showActionsCustomizeButton === 'boolean' ? r.showActionsCustomizeButton : true,
    showAdvancedSearch: typeof r.showAdvancedSearch === 'boolean' ? r.showAdvancedSearch : true,
    showSortDropdown: typeof r.showSortDropdown === 'boolean' ? r.showSortDropdown : true,
    showStatusFilterTabs: typeof r.showStatusFilterTabs === 'boolean' ? r.showStatusFilterTabs : true,
    showBulkActionsBar: typeof r.showBulkActionsBar === 'boolean' ? r.showBulkActionsBar : true,
    showToolbarExport: typeof r.showToolbarExport === 'boolean' ? r.showToolbarExport : true,
    showSeedSamplesButton: typeof r.showSeedSamplesButton === 'boolean' ? r.showSeedSamplesButton : true,

    tableActionItems,

    showPdfButton: typeof r.showPdfButton === 'boolean' ? r.showPdfButton : true,
    showCsvButton: typeof r.showCsvButton === 'boolean' ? r.showCsvButton : true,
    showQrZipButton: typeof r.showQrZipButton === 'boolean' ? r.showQrZipButton : true,
    showPrintButton: typeof r.showPrintButton === 'boolean' ? r.showPrintButton : true,
    showGoogleSheetsShortcut: typeof r.showGoogleSheetsShortcut === 'boolean' ? r.showGoogleSheetsShortcut : true,
    showLetterheadPanel: typeof r.showLetterheadPanel === 'boolean' ? r.showLetterheadPanel : true,
    allowUserEditLetterhead: typeof r.allowUserEditLetterhead === 'boolean' ? r.allowUserEditLetterhead : true,

    inputShowCategoryCards: typeof r.inputShowCategoryCards === 'boolean' ? r.inputShowCategoryCards : true,
    inputShowRecentItems: typeof r.inputShowRecentItems === 'boolean' ? r.inputShowRecentItems : true,
    inputShowViewTableLink: typeof r.inputShowViewTableLink === 'boolean' ? r.inputShowViewTableLink : true,
    inputAllowCamera: typeof r.inputAllowCamera === 'boolean' ? r.inputAllowCamera : true,
    inputAllowTemplateReuse: typeof r.inputAllowTemplateReuse === 'boolean' ? r.inputAllowTemplateReuse : true,
    inputAllowKeepAdding: typeof r.inputAllowKeepAdding === 'boolean' ? r.inputAllowKeepAdding : true,
    inputShowQrPreview: typeof r.inputShowQrPreview === 'boolean' ? r.inputShowQrPreview : true,
    categoriesShowRestoreDefaults: typeof r.categoriesShowRestoreDefaults === 'boolean' ? r.categoriesShowRestoreDefaults : true,
    categoriesShowQuickAdd: typeof r.categoriesShowQuickAdd === 'boolean' ? r.categoriesShowQuickAdd : true,
    statusesShowRestoreDefaults: typeof r.statusesShowRestoreDefaults === 'boolean' ? r.statusesShowRestoreDefaults : true,
    qrShowReorderReset: typeof r.qrShowReorderReset === 'boolean' ? r.qrShowReorderReset : true,
    sheetsShowPreviewTab: typeof r.sheetsShowPreviewTab === 'boolean' ? r.sheetsShowPreviewTab : true,
    sheetsShowExportTab: typeof r.sheetsShowExportTab === 'boolean' ? r.sheetsShowExportTab : true,
    sheetsShowImportTab: typeof r.sheetsShowImportTab === 'boolean' ? r.sheetsShowImportTab : true,
    sheetsAllowAutoSync: typeof r.sheetsAllowAutoSync === 'boolean' ? r.sheetsAllowAutoSync : true,
    dbAllowBackup: typeof r.dbAllowBackup === 'boolean' ? r.dbAllowBackup : true,
    dbAllowRestore: typeof r.dbAllowRestore === 'boolean' ? r.dbAllowRestore : true,
    dbAllowFormat: typeof r.dbAllowFormat === 'boolean' ? r.dbAllowFormat : true,

    movementShowRecordButton: typeof r.movementShowRecordButton === 'boolean' ? r.movementShowRecordButton : true,
    movementShowCategoryTab: typeof r.movementShowCategoryTab === 'boolean' ? r.movementShowCategoryTab : true,
    movementShowHistoryTab: typeof r.movementShowHistoryTab === 'boolean' ? r.movementShowHistoryTab : true,
    movementShowTimelineTab: typeof r.movementShowTimelineTab === 'boolean' ? r.movementShowTimelineTab : true,
    movementShowLocationsTab: typeof r.movementShowLocationsTab === 'boolean' ? r.movementShowLocationsTab : true,
    movementShowUserPermissionsTab: typeof r.movementShowUserPermissionsTab === 'boolean' ? r.movementShowUserPermissionsTab : true,
    movementShowLocationQuickPicker: typeof r.movementShowLocationQuickPicker === 'boolean' ? r.movementShowLocationQuickPicker : true,
    movementAllowLocationCrud: typeof r.movementAllowLocationCrud === 'boolean' ? r.movementAllowLocationCrud : true,
    movementAllowCsvExport: typeof r.movementAllowCsvExport === 'boolean' ? r.movementAllowCsvExport : true,
    movementAllowBastPrint: typeof r.movementAllowBastPrint === 'boolean' ? r.movementAllowBastPrint : true,
    movementAllowDeleteHistory: typeof r.movementAllowDeleteHistory === 'boolean' ? r.movementAllowDeleteHistory : true,
  };
}

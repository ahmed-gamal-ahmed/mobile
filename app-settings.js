/**
 * app-settings.js
 * Include this in <head> on every page — BEFORE page styles.
 * It immediately applies saved CSS variables from localStorage to avoid
 * any flash of wrong scale / font / density.
 * It also exposes window.AppSettings with save/load helpers for
 * Firestore persistence (called after auth resolves on each page).
 */
(function () {
  'use strict';

  const SETTINGS_KEY = 'appSettings';

  const DEFAULTS = {
    fontSize: 'medium',        // 'small' | 'medium' | 'large'
    tableDensity: 'normal',    // 'compact' | 'normal' | 'large'
    scale: 1,                  // 0.7 – 1.3
    zebra: true,
    language: 'ar',            // 'ar' | 'en'  ← Arabic is default
    columnFilterEnabled: false,
    tabbedScanningMode: false,
    showReceivedQtyColumn: true,
    showPacksColumn: true,
    enableManualInput: true,
    fixedInputBar: false,
    logNotFoundBarcode: false,
    useTalabatLink: false,
    voiceMode: 'off',           // 'off' | 'en' | 'ar'
    fitTableToScreen: false,    // When true, table rows wrap to fit viewport width
    focusEnabled: true,
    remainingNotesColumnVisible: false,
    searchColumnVisible: true,
    timestampColumnVisible: true,
    compactView: false,
    scannedCompactMode: false,
    desktopViewMode: false,       // Desktop-style layout on mobile (Chrome "Desktop site"-like)
    pcView: false,                // Legacy alias — synced with desktopViewMode
    alphabetBrowseMode: false,    // A–Z browse: PC layout + letter filter + last-4 scan
    doubleTapMoveEnabled: false   // Double-tap remaining row to move to scanned
  };

  /* ── CSS value maps ──────────────────────────────────────────────────── */
  const FS_MAP  = { small: '13px', medium: '15px', large: '18px' };
  const TD_MAP  = { compact: '0.2rem', normal: '0.5rem', large: '0.9rem' };

  /* ── Load persisted settings ─────────────────────────────────────────── */
  let _settings = Object.assign({}, DEFAULTS);
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    Object.assign(_settings, stored);
  } catch (_) {}

  /** Migrate legacy keys and standalone desktopViewMode flag */
  function _normalizeDesktopViewSettings(s) {
    if (s.desktopViewMode === undefined) {
      const legacyFlag = localStorage.getItem('desktopViewMode');
      if (legacyFlag === 'true' || legacyFlag === 'false') {
        s.desktopViewMode = legacyFlag === 'true';
      } else if (s.pcView !== undefined) {
        s.desktopViewMode = !!s.pcView;
      } else {
        s.desktopViewMode = false;
      }
    }
    s.desktopViewMode = !!s.desktopViewMode;
    s.pcView = s.desktopViewMode;
    return s;
  }

  _normalizeDesktopViewSettings(_settings);

  const MOBILE_VIEWPORT = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
  /** device-width keeps tables adaptive; layout is desktop-style via CSS, not viewport zoom */
  const DESKTOP_VIEWPORT = 'width=device-width, initial-scale=1.0, maximum-scale=3.0, user-scalable=yes';

  const DV_TIER_NARROW = 768;
  const DV_TIER_WIDE = 1024;

  function _isDesktopViewEnabled(s) {
    return !!(s && s.desktopViewMode);
  }

  function _persistDesktopViewFlag(enabled) {
    try {
      localStorage.setItem('desktopViewMode', enabled ? 'true' : 'false');
    } catch (_) {}
  }

  function _applyViewport(desktopEnabled) {
    const vp = document.querySelector('meta[name="viewport"]');
    if (!vp) return;
    if (desktopEnabled) {
      if (!vp.dataset.mobileViewport) {
        vp.dataset.mobileViewport = vp.getAttribute('content') || MOBILE_VIEWPORT;
      }
      vp.setAttribute('content', DESKTOP_VIEWPORT);
    } else {
      vp.setAttribute('content', vp.dataset.mobileViewport || MOBILE_VIEWPORT);
    }
  }

  function _physicalScreenWidth() {
    if (typeof window.visualViewport !== 'undefined' && window.visualViewport.width > 0) {
      return Math.round(window.visualViewport.width);
    }
    if (window.screen && window.screen.width) {
      return window.screen.width;
    }
    return window.innerWidth || 0;
  }

  function _applyDesktopViewAdaptiveScale() {
    const root = document.documentElement;
    const on = root.classList.contains('desktop-view-root');
    if (!on) {
      root.classList.remove('dv-tier-narrow', 'dv-tier-medium', 'dv-tier-wide');
      root.style.removeProperty('--dv-screen-px');
      return;
    }
    const w = _physicalScreenWidth();
    root.style.setProperty('--dv-screen-px', String(w));
    root.classList.toggle('dv-tier-narrow', w < DV_TIER_NARROW);
    root.classList.toggle('dv-tier-medium', w >= DV_TIER_NARROW && w < DV_TIER_WIDE);
    root.classList.toggle('dv-tier-wide', w >= DV_TIER_WIDE);
  }

  let _dvResizeTimer;
  function _scheduleDesktopViewAdaptiveScale() {
    clearTimeout(_dvResizeTimer);
    _dvResizeTimer = setTimeout(_applyDesktopViewAdaptiveScale, 100);
  }

  if (!window.__dvAdaptiveScaleBound) {
    window.__dvAdaptiveScaleBound = true;
    window.addEventListener('resize', _scheduleDesktopViewAdaptiveScale);
    window.addEventListener('orientationchange', _scheduleDesktopViewAdaptiveScale);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', _scheduleDesktopViewAdaptiveScale);
    }
  }

  function _isDesktopViewSidebarCollapsed() {
    try {
      return sessionStorage.getItem('desktopViewSidebarCollapsed') === 'true';
    } catch (_) {
      return false;
    }
  }

  function _setDesktopViewSidebarCollapsed(collapsed) {
    if (!document.body) return;
    try {
      sessionStorage.setItem('desktopViewSidebarCollapsed', collapsed ? 'true' : 'false');
    } catch (_) {}
    document.body.classList.toggle('desktop-view-sidebar-collapsed', collapsed);
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.classList.toggle('open', !collapsed);
    }
    if (collapsed) {
      document.body.classList.remove('sidebar-open');
    }
  }

  function _applyDesktopViewDom(s) {
    const on = _isDesktopViewEnabled(s);
    const root = document.documentElement;
    root.classList.toggle('desktop-view-root', on);
    root.classList.toggle('pc-view-root', on);
    _applyDesktopViewAdaptiveScale();

    if (!document.body) return;

    document.body.classList.toggle('desktop-view', on);
    document.body.classList.toggle('pc-view', on);
    document.body.classList.toggle('desktop-view-sidebar-pinned', on);

    const sidebar = document.getElementById('sidebar');

    if (on) {
      const collapsed = _isDesktopViewSidebarCollapsed();
      document.body.classList.toggle('desktop-view-sidebar-collapsed', collapsed);
      document.body.classList.remove('sidebar-open');
      if (sidebar) {
        sidebar.classList.toggle('open', !collapsed);
      }
    } else {
      document.body.classList.remove('desktop-view-sidebar-collapsed');
      if (sidebar && !document.body.classList.contains('sidebar-open')) {
        sidebar.classList.remove('open');
      }
    }

    const fsBtn = document.getElementById('desktopViewFullscreenBtn');
    if (fsBtn) {
      fsBtn.classList.toggle('d-none', !on);
    }
  }

  /* ── Apply CSS variables & direction immediately ─────────────────────── */
  function _apply(s) {
    _normalizeDesktopViewSettings(s);
    _persistDesktopViewFlag(s.desktopViewMode);

    const root = document.documentElement;
    root.style.setProperty('--app-font-size',      FS_MAP[s.fontSize]      || '15px');
    root.style.setProperty('--app-table-density',  TD_MAP[s.tableDensity]  || '0.5rem');
    root.style.setProperty('--app-scale',          s.scale                 || 1);
    root.dir  = s.language === 'ar' ? 'rtl' : 'ltr';
    root.lang = s.language || 'ar';
    _applyViewport(_isDesktopViewEnabled(s));

    function applyBodyClasses() {
      document.body.classList.toggle('fit-table-screen', !!s.fitTableToScreen);
      document.body.classList.toggle('scanned-compact-mode', !!s.scannedCompactMode);
      document.body.classList.toggle('alphabet-browse-mode', !!s.alphabetBrowseMode);
      document.body.classList.toggle('double-tap-move-mode', !!s.doubleTapMoveEnabled);
      _applyDesktopViewDom(s);
      if (window.RemainingAlphabetFilter && typeof RemainingAlphabetFilter.onBrowseModeChange === 'function') {
        RemainingAlphabetFilter.onBrowseModeChange(!!s.alphabetBrowseMode);
      }
    }

    if (document.body) {
      applyBodyClasses();
    } else {
      document.addEventListener('DOMContentLoaded', applyBodyClasses, { once: true });
    }
  }

  _apply(_settings); // ← runs immediately, before DOM paint

  /* ── Public API ──────────────────────────────────────────────────────── */
  window.AppSettings = {

    /** Returns a copy of current settings */
    get: function () { return Object.assign({}, _settings); },

    /** Re-apply desktop-view DOM classes, sidebar, and adaptive table scale */
    refreshDesktopViewLayout: function () {
      _applyDesktopViewDom(_settings);
    },

    /** Open or collapse the sidebar in Desktop View Mode */
    setDesktopViewSidebarCollapsed: function (collapsed) {
      if (!_isDesktopViewEnabled(_settings)) return;
      _setDesktopViewSidebarCollapsed(!!collapsed);
    },

    isDesktopViewSidebarCollapsed: function () {
      return _isDesktopViewSidebarCollapsed();
    },

    /** Defaults for external use */
    DEFAULTS: DEFAULTS,

    /**
     * Save settings locally + apply CSS vars + notify other tabs.
     * Optionally pass db+uid to also persist to Firestore.
     */
    save: async function (newSettings, db, uid) {
      Object.assign(_settings, newSettings);
      _normalizeDesktopViewSettings(_settings);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(_settings));
      _apply(_settings);
      // Dispatch event so the local window also reacts (storage event only fires for OTHER windows)
      window.dispatchEvent(new CustomEvent('appSettingsChanged', { detail: _settings }));
      
      // Fire-and-forget Firestore write (non-blocking for the UI)
      if (db && uid) {
        await this._writeFirestore(db, uid, _settings);
      }
    },

    /**
     * After auth resolves, load from Firestore and sync locally.
     * Any Firestore value wins over localStorage (server is source of truth).
     */
    loadFromFirestore: async function (db, uid) {
      try {
        const ref  = db.collection('users').doc(uid)
                       .collection('preferences').doc('settings');
        const snap = await ref.get();
        if (snap.exists) {
          Object.assign(_settings, snap.data());
          _normalizeDesktopViewSettings(_settings);
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(_settings));
          _apply(_settings);
        } else {
          // First login on this account — write defaults to Firestore
          await this._writeFirestore(db, uid, _settings);
        }
      } catch (err) {
        console.warn('[AppSettings] Firestore load failed (using localStorage):', err.message);
      }
      return Object.assign({}, _settings);
    },

    /** Write to Firestore (fire-and-forget) */
    _writeFirestore: async function (db, uid, s) {
      try {
        await db.collection('users').doc(uid)
                .collection('preferences').doc('settings')
                .set(s, { merge: true });
      } catch (err) {
        console.warn('[AppSettings] Firestore save failed:', err.message);
      }
    },

    /** Shared Translations Engine **/
    baseTranslations: {
      "Product Inventory": "جرد المنتجات",
      "Settings": "الإعدادات",
      "Barcode Manager": "إدارة الباركود",
      "Saved Operations": "العمليات المحفوظة",
      "Data Import": "استيراد البيانات",
      "Inventory Menu": "قائمة الجرد",
      "Statistics": "الإحصائيات",
      "File Name": "اسم الملف",
      "No file uploaded": "لم يتم رفع ملف",
      "Total": "الإجمالي",
      "Remaining": "المتبقي",
      "Scanned": "الممسوح",
      "New inventory assigned by admin": "جرد جديد تم تعيينه من قبل المسؤول",
      "Admin assigned a new inventory order — saving your current work automatically...": "المسؤول قام بتعيين جرد جديد — يتم حفظ عملك الحالي تلقائياً...",
      "New inventory loaded by admin.": "تم تحميل الجرد الجديد بنجاح من قبل المسؤول.",
      "Your work was saved and new inventory loaded by admin.": "تم حفظ عملك وتحميل الجرد الجديد من قبل المسؤول.",
      "Total Items": "إجمالي العناصر",
      "Progress:": "التقدم:",
      "Enter Barcode": "أدخل الباركود",
      "Barcode not found": "الباركود غير موجود",
      "Scanned Products": "المنتجات الممسوحة",
      "Remaining Products": "المنتجات المتبقية",
      "Clear Storage": "مسح التخزين",
      "Export Products": "تصدير المنتجات",
      "Save JSON": "حفظ كـ JSON",
      "Load JSON": "تحميل JSON",
      "Save Review Operation": "حفظ عملية المراجعة",
      "No description available for search.": "لا يوجد وصف متاح للبحث.",
      "Add New Mapping": "إضافة تعيين جديد",
      "Original Barcode (correct)": "الباركود الأصلي (الصحيح)",
      "Edited Barcode (scanned)": "الباركود المعدل (الممسوح)",
      "Save": "حفظ",
      "Search mappings by barcode...": "بحث في التعيينات بالباركود...",
      "Original Barcode": "الباركود الأصلي",
      "Edited Barcode": "الباركود المعدل",
      "Actions": "إجراءات",
      "Ignore first 3 rows of the file": "تجاهل أول 3 صفوف من الملف",
      "Offline Import (Excel / CSV)": "استيراد بدون اتصال (Excel / CSV)",
      "Upload Excel or CSV File": "رفع ملف Excel أو CSV",
      "Online Import (Google Sheets)": "استيراد متصل (جداول جوجل)",
      "Import from Google Sheets": "استيراد من جداول جوجل",
      "Paste public link": "ضع الرابط العام هنا",
      "Load Worksheets": "تحميل أوراق العمل",
      "Search worksheets...": "البحث في أوراق العمل...",
      "No sheets found.": "لا توجد أوراق عمل.",
      "Worksheet Name": "اسم ورقة العمل",
      "Number of Items": "عدد العناصر",
      "Total Operations:": "إجمالي العمليات:",
      "Total Scanned:": "إجمالي الممسوح:",
      "Delete Selected": "حذف المحدد",
      "Merge Selected": "دمج المحدد",
      "Extract Selected": "استخراج المحدد",
      "Search operations...": "بحث في العمليات...",
      "Operation Name": "اسم العملية",
      "Auditors": "المراجعون",
      "Date & Time": "التاريخ والوقت",
      "Total Products": "إجمالي المنتجات",
      "Back to Inventory": "العودة للجرد",
      "Appearance Settings": "إعدادات المظهر",
      "Font Size": "حجم الخط",
      "Table Density": "كثافة الجدول",
      "Global UI Scale": "حجم واجهة المستخدم",
      "Zebra Striped Tables": "الجداول المخططة",
      "Language": "اللغة",
      "Feature Toggles & UI Elements": "إعدادات ميزات واجهة المستخدم",
      "Column Visibility": "عرض الأعمدة",
      "Add Empty Column (Remaining)": "إضافة عمود فارغ (المتبقي)",
      "Toggle Search Column (Remaining)": "تبديل عمود البحث (المتبقي)",
      "Toggle Action Column": "تبديل عمود الإجراءات",
      "Toggle Scan Time": "تبديل وقت المسح",
      "Behavioral Settings": "إعدادات السلوك",
      "Input Mode": "وضع الإدخال",
      "Scan Mode": "وضع المسح",
      "Search": "بحث",
      "Misc Toggles": "مفاتيح متنوعة",
      "Focus on Added: On": "التركيز التلقائي: قيد التشغيل",
      "Voice: Off": "الصوت: معطل",
      "Driver": "السائق",
      "Driver Name": "اسم السائق",
      "Enable Tabbed View": "تفعيل عرض التبويبات",
      "Tabbed View allows switching between Scan and Remaining screens": "يتيح عرض التبويبات التبديل بين شاشة الفحص والمتبقي",
      "Show Received Quantity Column": "عرض عمود الكمية المستلمة",
      "Displays the Received Qty column in the Scanned Products table": "يعرض عمود الكمية المستلمة في جدول المنتجات الممسوحة",
      "Show Packs Column": "عرض عمود العبوات",
      "Displays the Packs column in both tables": "يعرض عمود العبوات في كلا الجدولين",
      "Packs": "العبوات",
      "Packs Manager": "إدارة العبوات",
      "PCS per Pack": "قطع/العبوة",
      "Product Barcode": "باركود المنتج",
      "Packs Column": "عمود العبوات",
      "Search products by barcode or description...": "بحث في المنتجات بالباركود أو الوصف...",
      "Add/Update Pack Size": "إضافة/تعديل حجم العبوة",
      "Enable Manual Input": "تفعيل الإدخال اليدوي",
      "Allows typing numbers directly into the Received Qty column": "يسمح بكتابة الأرقام مباشرة في عمود الكمية المستلمة",
      "Log Not Found Barcodes": "تسجيل الباركود غير الموجود",
      "When ON, barcodes that are not found will be temporarily shown in red in the scanned table.": "عند التفعيل، سيتم عرض الباركود غير الموجود بشكل مؤقت باللون الأحمر في جدول الممسوحات.",
      "Reset to Default Settings": "إعادة تعيين للافتراضي",
      "Close Sidebar": "إغلاق القائمة الجانبية",
      "Open Data Import": "استيراد البيانات",
      "Open Barcode Manager": "إدارة الباركود",
      "Open Settings": "الإعدادات",
      "Show/Hide Remaining Products": "إظهار/إخفاء المتبقي",
      "Clear Local Storage": "مسح مساحة التخزين المحلية",
      "Export Scanned Products": "تصدير المنتجات الممسوحة",
      "Export Session (JSON)": "تصدير الجلسة (JSON)",
      "Import Session (JSON)": "استيراد الجلسة (JSON)",
      "Open Sidebar": "فتح القائمة الجانبية",
      "Small": "صغير",
      "Medium": "متوسط",
      "Large": "كبير",
      "Compact": "مضغوط",
      "Normal": "طبيعي",
      "Import": "استيراد",
      "Delete": "حذف",
      "Move": "نقل",
      "Return": "استرجاع",
      "Scan": "مسح",
      "English (LTR)": "الإنجليزية (LTR)",
      "Arabic (RTL)": "العربية (RTL)",
      "English": "الإنجليزية",
      "Arabic": "العربية",
      "Source": "المصدر",
      "Scan Time": "وقت المسح",
      "Action": "إجراء",
      "Notes": "ملاحظات",
      "Write here...": "اكتب هنا...",
      "Remove Empty Column (Remaining)": "إزالة عمود فارغ (المتبقي)",
      "Show Search Column (Remaining)": "إظهار عمود البحث (المتبقي)",
      "Hide Search Column (Remaining)": "إخفاء عمود البحث (المتبقي)",
      "Select": "اختر",
      "Missing": "مفقود",
      "Damage": "تالف",
      "Missing on DC": "مفقود من DC",
      "Note...": "ملاحظة...",
      "Use Talabat Product Link": "استخدم رابط منتج طلبات",
      "When enabled, the search button in remaining products opens the product on Talabat using the Item Number / ID from the 4th column.": "عند التمكين، سيفتح زر البحث في المنتجات المتبقية المنتج على موقع طلبات باستخدام رقم العنصر / المعرف من العمود الرابع.",

      // Admin & Tracker Page Additions
      "Admin Dashboard": "لوحة تحكم المسؤول",
      "Shipment Tracker": "متتبع الشحنات",
      "Users": "المستخدمون",
      "Operations": "العمليات",
      "Import Assignment": "تعيين الاستيراد",
      "Create New User": "إنشاء مستخدم جديد",
      "Display Name": "الاسم الكامل",
      "Email": "البريد الإلكتروني",
      "Phone": "الهاتف",
      "Role": "الصلاحية",
      "Created At": "تاريخ الإنشاء",
      "Logout": "تسجيل خروج",
      "Back to App": "رجوع للتطبيق",
      "Loading Admin Dashboard...": "جاري تحميل لوحة المسؤول...",
      "Loading Shipment Tracker...": "جاري تحميل متتبع الشحنات...",
      "Total Operations": "إجمالي العمليات",
      "Total Operations:": "إجمالي العمليات:",
      "Search by operation or user name...": "بحث باسم العملية أو المستخدم...",
      "Filter by auditor name...": "تصفية بمدقق...",
      "Clear Filters": "مسح الفلاتر",
      "Select File": "اختر ملف",
      "Sheet URL": "رابط الجدول",
      "Assign to User": "تعيين للمستخدم",
      "Force Assignment": "فرض التعيين",
      "Select a user": "اختر مستخدم",

      // Driver management (admin + index)
      "Drivers": "السائقين",
      "Add Driver": "إضافة سائق",
      "Add driver name": "اسم السائق",
      "Edit Driver": "تعديل السائق",
      "Deactivate": "تعطيل",
      "Restore": "استعادة",
      "Remove permanently": "حذف نهائي",
      "Show deleted drivers": "عرض السائقين المحذوفين",
      "No drivers yet. Add one above.": "لا يوجد سائقون بعد. أضف سائقاً أعلاه.",
      "— Select —": "— اختر —",
      "Select driver": "اختر السائق",
      "Enter driver name (offline)": "أدخل اسم السائق (بدون اتصال)",
      "Driver name (offline / manual)": "اسم السائق (يدوي / بدون اتصال)",
      "Saving…": "جاري الحفظ…",
      "Saved": "تم الحفظ",
      "Driver updated": "تم تحديث السائق",
      "Failed to save driver": "فشل حفظ السائق",
      "Driver deactivated": "تم تعطيل السائق",
      "Driver restored": "تمت استعادة السائق",
      "Permanently delete this driver?": "حذف هذا السائق نهائياً؟",
      "Driver removed": "تم حذف السائق",
      "Enter driver name": "أدخل اسم السائق",
      "Please select a driver.": "يرجى اختيار سائق.",
      "Deactivate this driver? They will be hidden from dropdowns.": "تعطيل هذا السائق؟ سيُخفى من القوائم.",
      "Driver added.": "تمت إضافة السائق.",
      "PC View: On": "عرض الكمبيوتر: تشغيل",
      "PC View: Off": "عرض الكمبيوتر: إيقاف",
      "PC View": "عرض الكمبيوتر",
      "Switch to desktop-style layout (wider tables, PC viewport)": "التبديل إلى تخطيط سطح المكتب (جداول أوسع، عرض الكمبيوتر)",
      "Desktop View Mode": "وضع عرض سطح المكتب",
      "Desktop View Mode: On": "وضع عرض سطح المكتب: تشغيل",
      "Desktop View Mode: Off": "وضع عرض سطح المكتب: إيقاف",
      "A-Z Browse Mode": "وضع تصفح A-Z",
      "A-Z Browse Mode: On": "وضع تصفح A-Z: تشغيل",
      "A-Z Browse Mode: Off": "وضع تصفح A-Z: إيقاف",
      "Double-Tap Move: On": "النقر المزدوج للنقل: تشغيل",
      "Double-Tap Move: Off": "النقر المزدوج للنقل: إيقاف",
      "Scan last 4 digits of barcode": "امسح آخر 4 أرقام من الباركود",
      "Desktop layout active": "تخطيط سطح المكتب مفعّل",
      "Force desktop-style layout on mobile (wide tables, pinned sidebar, horizontal scroll). Not page zoom.": "فرض تخطيط سطح المكتب على الجوال (جداول عريضة، قائمة جانبية ثابتة، تمرير أفقي). ليس تكبير الصفحة.",
      "Enter fullscreen (tables)": "ملء الشاشة (الجداول)",
      "Exit fullscreen": "الخروج من ملء الشاشة",
      "Desc + Qty Only: On": "الوصف والكمية فقط: تشغيل",
      "Desc + Qty Only: Off": "الوصف والكمية فقط: إيقاف",
      "Show only Description and Quantity columns in scanned and remaining tables": "عرض عمود الوصف والكمية فقط في جداول الممسوح والمتبقي"
    },

    translationObserver: null,

    getDictionary: function () {
      const isAr = _settings.language === "ar";
      if (isAr) return this.baseTranslations;
      return Object.fromEntries(Object.entries(this.baseTranslations).map(([k, v]) => [v, k]));
    },

    applyTranslations: function () {
      if (!_settings || !_settings.language) return;
      const isAr = _settings.language === "ar";
      document.documentElement.dir = isAr ? "rtl" : "ltr";
      document.documentElement.lang = isAr ? "ar" : "en";
      const dict = this.getDictionary();

      if (this.translationObserver) {
        this.translationObserver.disconnect();
      }

      function walkTextNodes(node) {
        if (node.nodeType === 3) {
           let text = node.nodeValue.trim();
           if (text && dict[text]) {
             node.nodeValue = node.nodeValue.replace(text, dict[text]);
           }
        } else if (node.nodeType === 1 && node.nodeName !== 'SCRIPT' && node.nodeName !== 'STYLE') {
           if (node.hasAttribute && node.hasAttribute('placeholder')) {
             let holder = node.getAttribute('placeholder').trim();
             if (dict[holder]) node.setAttribute('placeholder', dict[holder]);
           }
           if (node.hasAttribute && node.hasAttribute('title')) {
             let titleAttr = node.getAttribute('title').trim();
             if (dict[titleAttr]) node.setAttribute('title', dict[titleAttr]);
           }
           if (node.tagName === 'INPUT' && (node.type === 'button' || node.type === 'submit')) {
             let val = node.value.trim();
             if (dict[val]) node.value = dict[val];
           }
           let children = Array.from(node.childNodes);
           for (let i = 0; i < children.length; i++) {
             walkTextNodes(children[i]);
           }
        }
      }
      
      walkTextNodes(document.body);

      this.translationObserver = new MutationObserver((mutations) => {
        this.translationObserver.disconnect();
        mutations.forEach(m => {
          m.addedNodes.forEach(added => {
            if (added.nodeType === 1 || added.nodeType === 3) walkTextNodes(added);
          });
          if (m.type === 'characterData') {
             let text = m.target.nodeValue.trim();
             if (text && dict[text]) {
               m.target.nodeValue = m.target.nodeValue.replace(text, dict[text]);
             }
          }
        });
        this.translationObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
      });
      this.translationObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  };

  /* ── Listen for changes from other tabs/iframes ──────────────────────── */
  window.addEventListener('storage', function (e) {
    if (e.key === SETTINGS_KEY && e.newValue) {
      try {
        const newSettings = JSON.parse(e.newValue);
        Object.assign(_settings, newSettings);
        _apply(_settings);
        if (window.AppSettings.applyTranslations) {
          window.AppSettings.applyTranslations();
        }
        window.dispatchEvent(new CustomEvent('appSettingsChanged', { detail: _settings }));
      } catch (err) {
        console.warn('[AppSettings] storage event parse failed:', err);
      }
    }
  });

})();

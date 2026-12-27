export const ar = {
  nav: {
    dashboard: "لوحة القيادة",
    products: "المنتجات",
    pos_sales: "مبيعات نقاط البيع",
    restaurant: "مطعم",
    sales: "المبيعات",
    purchases: "المشتريات",
    opening_stock: "المخزون الافتتاحي",
    expenses: "المصروفات",
    customers: "العملاء",
    suppliers: "الموردين",
    reports: "التقارير",
    admin: "المشرف",
    day_closure: "إغلاق اليوم",
    dispose: "إتلاف الأصناف",
    sign_out: "تسجيل الخروج",
  },
  admin: {
    title: "لوحة المشرف",
    subtitle: "إدارة المستخدمين والمتاجر وأجهزة نقاط البيع",
    tabs: {
      users: "المستخدمين",
      stores: "المتاجر",
      terminals: "أجهزة نقاط البيع",
      license: "الرخصة",
      menus: "القوائم",
      settings: "الإعدادات",
      scales: "الموازين",
      tools: "مكتب الأدوات"
    },
    tools_desk: {
      subtitle: "أدوات إدارية متفرقة. اختر أداة للبدء.",
      back: "الرجوع إلى مكتب الأدوات",
      tools: {
        reactivate_product: {
          title: "إعادة تفعيل منتج",
          description: "أعد منتجًا معطّلاً سابقًا إلى نقاط البيع والمشتريات وقوائم المخزون."
        },
        this_terminal: {
          title: "هذا الجهاز",
          description: "اربط هذا الجهاز الفعلي بسجل جهاز، واختر طابعة الإيصالات الخاصة بهذا الجهاز."
        },
        linkly: {
          title: "مدفوعات البطاقات عبر Linkly",
          description: "شغّل أو أوقف الدفع عبر جهاز البطاقات على هذا الجهاز، واختبر الاتصال."
        }
      },
      reactivate: {
        search_placeholder: "ابحث عن المنتجات المعطّلة بالاسم أو رمز SKU أو الباركود...",
        searching: "جارٍ البحث...",
        empty_title: "لا توجد منتجات معطّلة مطابقة",
        empty_description: "جرّب اسمًا أو رمز SKU أو باركود مختلفًا.",
        reactivate_button: "إعادة تفعيل",
        reactivating: "جارٍ إعادة التفعيل...",
        confirm: "إعادة تفعيل \"{{name}}\"؟ سيظهر مجددًا في نقاط البيع والمشتريات والمخزون الافتتاحي.",
        success: "تمت إعادة تفعيل \"{{name}}\" بنجاح",
        error: "فشلت إعادة تفعيل المنتج",
        load_failed: "فشل البحث عن المنتجات المعطّلة"
      },
      this_terminal: {
        paired_as: "مرتبط باسم",
        not_paired: "هذا الجهاز غير مرتبط بجهاز نقطة بيع بعد",
        not_paired_hint: "أنشئ رمز ربط من إدارة ← الأجهزة على الخادم، ثم أدخله أدناه.",
        pairing_code_placeholder: "أدخل رمز الربط",
        pair_button: "ربط",
        pairing: "جارٍ الربط...",
        pair_success: "تم الربط كجهاز \"{{name}}\"",
        pair_error: "فشل ربط الجهاز",
        last_seen: "آخر نبضة اتصال",
        printer_label: "طابعة الإيصالات (لهذا الجهاز فقط)",
        printer_helper: "يختار كل جهاز طابعته الخاصة — يبقى هذا الاختيار على هذا الجهاز ولا يُشارك مع أجهزة أخرى.",
        printer_default: "طابعة النظام الافتراضية",
        desktop_only: "الربط متاح فقط في تطبيق سطح المكتب."
      }
    },
    settings: {
      title: "إعدادات المنصة",
      language: "اللغة",
      english: "الإنجليزية",
      arabic: "العربية"
    },
    scales: {
      loading: "جارٍ التحميل...",
      cancel: "إلغاء",
      save: "حفظ",
      load_failed: "فشل تحميل إعدادات الموازين",
      save_failed: "فشل الحفظ",
      devices_title: "أجهزة الموازين",
      devices_hint: "{{count}} منتج(ات) لديها رمز PLU وسيتم إرسالها إلى الموازين عند المزامنة.",
      no_devices: "لا توجد موازين مسجلة",
      no_devices_desc: "أضف ميزان الملصقات المتصل بالشبكة لإرسال المنتجات (الاسم والسعر) إليه. تعمل قراءة الملصقات حتى بدون تسجيل جهاز — قم بإعداد صيغ الباركود أدناه.",
      add_device: "إضافة ميزان",
      edit_device: "تعديل الميزان",
      device_created: "تمت إضافة الميزان",
      device_updated: "تم تحديث الميزان",
      device_deleted: "تم حذف الميزان",
      confirm_delete_device: "حذف هذا الميزان؟",
      name_required: "اسم الميزان مطلوب",
      host_port_required: "عنوان IP والمنفذ مطلوبان للمزامنة عبر الشبكة",
      test: "اختبار",
      sync: "مزامنة",
      test_failed: "فشل اختبار الاتصال",
      sync_failed: "فشلت المزامنة",
      export_csv: "تصدير PLU CSV",
      export_failed: "فشل التصدير",
      col_name: "الاسم",
      col_brand: "العلامة التجارية",
      col_connection: "الاتصال",
      col_last_sync: "آخر مزامنة",
      col_status: "الحالة",
      col_layout: "التنسيق",
      col_value: "يشفّر",
      active: "نشط",
      inactive: "غير نشط",
      device_name: "اسم الميزان",
      brand: "العلامة / الموديل",
      driver: "طريقة المزامنة",
      driver_tcp: "إرسال عبر الشبكة (TCP)",
      driver_csv: "ملف CSV (أداة الشركة المصنّعة)",
      host: "عنوان IP",
      port: "المنفذ",
      department: "القسم",
      record_template: "قالب السجل",
      csv_header: "سطر عناوين CSV",
      formats_title: "صيغ باركود الملصقات",
      formats_hint: "كيفية فك ترميز الباركود المطبوع على ملصقات الموازين عند الكاشير. P = أرقام PLU، V = السعر، W = الوزن، Q = الكمية، C = رقم التحقق. باركود المنتج المطابق تمامًا له الأولوية دائمًا.",
      add_format: "إضافة صيغة",
      edit_format: "تعديل الصيغة",
      format_created: "تمت إضافة الصيغة",
      format_updated: "تم تحديث الصيغة",
      format_deleted: "تم حذف الصيغة",
      confirm_delete_format: "حذف هذه الصيغة؟",
      format_fields_required: "الاسم والبادئات مطلوبة",
      format_name: "اسم الصيغة",
      prefixes: "البادئات المقبولة",
      check_digit: "رقم التحقق",
      none: "بدون",
      plu_length: "أرقام PLU",
      value_length: "أرقام القيمة",
      value_type: "القيمة تمثل",
      value_divisor: "المقسوم عليه",
      value_type_price: "السعر",
      value_type_weight: "الوزن",
      value_type_quantity: "الكمية",
      value_type_none: "لا شيء",
      layout_preview: "التنسيق",
      priority: "الأولوية",
      test_label_title: "اختبار ملصق — امسحه هنا",
      test_label_placeholder: "امسح أو اكتب باركود الملصق...",
      decode: "فك الترميز",
      test_no_match: "لا توجد صيغة نشطة مطابقة لهذا الباركود ({{count}} صيغة نشطة)",
      test_no_product: "تم فك الترميز، لكن لا يوجد منتج يحمل رمز PLU هذا",
      qty: "الكمية",
      total: "الإجمالي"
    },
    users: {
      search: "البحث عن مستخدمين...",
      all_roles: "جميع الأدوار",
      cashier: "كاشير",
      manager: "مدير",
      admin: "مشرف",
      self_checkout: "دفع ذاتي",
      add_user: "+ إضافة مستخدم",
      users_count: "المستخدمين",
      filtered_results: "تم الفلترة: {{count}} نتيجة",
      no_users: "لا يوجد مستخدمين",
      try_adjusting: "حاول تعديل الفلاتر",
      get_started: "ابدأ بإضافة أول مستخدم",
      username: "اسم المستخدم",
      full_name: "الاسم الكامل",
      role: "الدور",
      status: "الحالة",
      actions: "الإجراءات",
      active: "نشط",
      inactive: "غير نشط",
      edit: "تعديل",
      delete: "حذف",
      showing: "عرض",
      to: "إلى",
      of: "من",
      previous: "السابق",
      next: "التالي",
      page: "صفحة",
      edit_user: "تعديل المستخدم",
      save_changes: "حفظ التغييرات",
      create_user: "إنشاء مستخدم",
      cancel: "إلغاء",
      fields_required: "الحقول المميزة بـ * مطلوبة",
      password: "كلمة المرور",
      leave_blank_password: "اتركه فارغًا للاحتفاظ بكلمة المرور الحالية",
      min_6_chars: "على الأقل 6 أحرف",
      username_cannot_change: "لا يمكن تغيير اسم المستخدم بعد إنشائه",
      role_cashier_desc: "الوصول لنقاط البيع فقط",
      role_manager_desc: "التقارير والمخزون",
      role_admin_desc: "وصول كامل",
      role_self_checkout_desc: "نقاط بيع الخدمة الذاتية فقط",
      account_active: "الحساب نشط",
      inactive_user_desc: "المستخدمون غير النشطين لا يمكنهم تسجيل الدخول إلى نقاط البيع"
    },
    stores: {
      edit_store: "تعديل المتجر",
      add_store: "إضافة متجر",
      identity: "البيانات الأساسية",
      regional: "إقليمي",
      pos_receipts: "نقاط البيع والفواتير",
      inventory: "المخزون",
      settings: "الإعدادات",
      backup: "النسخ الاحتياطي",
      cancel: "إلغاء",
      save_changes: "حفظ التغييرات",
      create_store: "إنشاء متجر",
      code: "رمز المتجر",
      name: "اسم المتجر",
      address: "العنوان",
      phone: "الهاتف",
      status: "الحالة",
      store_active: "المتجر نشط",
      ui_resolution: 'دقة واجهة المستخدم',
      ui_resolution_helper: 'يفرض واجهة المستخدم على مقياس معين',
      receipt_printer: 'طابعة الإيصالات',
      receipt_printer_helper: 'اختر الطابعة المخصصة للإيصالات. اتركها على الطابعة الافتراضية للنظام لاستخدام طابعة الكمبيوتر الافتراضية.',
      round_lbp_to_1000: 'تقريب الليرة إلى أقرب ألف',
      round_lbp_hint: 'مثال: 125,200 تصبح 126,000'
    },
    terminals: {
      search: "البحث عن الأجهزة...",
      all_stores: "جميع المتاجر",
      add_terminal: "+ إضافة جهاز",
      terminals_count: "الأجهزة",
      filtered_results: "تم الفلترة: {{count}} نتيجة",
      no_terminals: "لا توجد أجهزة",
      try_adjusting: "حاول تعديل الفلاتر",
      get_started: "ابدأ بإضافة أول جهاز",
      terminal_name: "اسم الجهاز",
      status: "الحالة",
      edit_terminal: "تعديل الجهاز",
      create_terminal: "إنشاء جهاز",
      cancel: "إلغاء",
      save_changes: "حفظ التغييرات",
      terminal_active: "الجهاز نشط"
    },
    menus: {
      search: "البحث عن قوائم...",
      add_menu: "+ إضافة قائمة",
      menus_count: "القوائم",
      no_menus: "لا توجد قوائم",
      menu_name: "اسم القائمة",
      description: "الوصف",
      status: "الحالة",
      edit_menu: "تعديل القائمة",
      create_menu: "إنشاء قائمة",
      cancel: "إلغاء"
    }
  },
  receipt: {
    receipt_no: "إيصال رقم",
    po_no: "أمر شراء رقم",
    invoice_no: "رقم الفاتورة",
    date: "التاريخ",
    customer: "العميل",
    description: "الوصف",
    qty: "الكمية",
    price: "السعر",
    total: "المجموع",
    subtotal: "المجموع الفرعي",
    discount: "الخصم",
    tax: "الضريبة",
    net_total: "الصافي",
    net_total_lbp: "الصافي (ل.ل)",
    change: "الباقي",
    payment: "دفع {{method}}",
    table: "طاولة",
    guests: "الضيوف",
    seated: "الجلوس",
    bill: "الفاتورة",
    service_fee: "رسوم الخدمة ({{rate}}٪)",
    notes: "ملاحظات",
    phone: "الهاتف",
    address: "العنوان",
    order_type: "الطلب",
    expected_delivery: "التسليم المتوقع",
    status: "الحالة",
    supplier: "المورد",
    thank_you_sale: "شكراً لتعاملكم معنا!",
    thank_you_restaurant: "شكراً لزيارتكم!",
    by_cubiq: "By Cubiq Solutions",
    delivery: "التوصيل",
    not_in_drawer: "ليس في الدرج",
  },
  pos_sales: {
    quick_add: "فئات الإضافة السريعة",
    items: "المنتجات",
    find_products: "البحث عن منتجات",
    barcode_scan: "مسح الباركود",
    scan_placeholder: "امسح الباركود ثم اضغط Enter...",
    or: "أو",
    search_by: "البحث بالاسم أو الرمز (SKU)",
    search_placeholder: "مثال: الخيميائي...",
    in_stock: "متوفر",
    searching: "جاري البحث...",
    cart: "سلة المشتريات",
    item_v: "عنصر",
    items_v: "عناصر",
    unit: "وحدة",
    units: "وحدات",
    no_items: "لا يوجد عناصر بعد",
    scan_to_add: "قم بمسح باركود أو البحث لإضافة عناصر",
    each: "للواحدة",
    stock: "المخزون",
    tax: "الضريبة",
    customer: "العميل",
    customer_placeholder: "عميل غير مسمى",
    add_customer: "إضافة عميل",
    totals: "المجاميع",
    subtotal: "المجموع الفرعي:",
    subtotal_tax_inc: "المجموع الفرعي (الأسعار تشمل الضريبة):",
    tax_inc_prices: "الضريبة (مشمولة في الأسعار):",
    tax_exc: "الضريبة:",
    net_merch: "صافي البضائع ${{net}} + الضريبة ${{tax}} = ${{gross}}",
    discount_pct: "نسبة الخصم %:",
    discount_amount: "قيمة الخصم:",
    total_due: "الإجمالي المطلوب",
    process_payment: "المتابعة للدفع",
    add_item: "إضافة عنصر",
    cancel: "إلغاء",
    clear: "مسح السلة",
    clear_cart: "مسح سلة المشتريات",
    confirm_clear_cart: "هل أنت متأكد أنك تريد مسح سلة المشتريات الحالية؟",
    close: "إغلاق",
    done: "تم",
    add_to_cart: "إضافة للسلة",
    quantity: "الكمية",
    total_price: "السعر الإجمالي ($)",
    selected_amount: "الكمية المحددة:",
    select_customer: "اختيار العميل",
    search_customers: "البحث عن عملاء...",
    no_customers_found: "لم يتم العثور على عملاء",
    try_different_search: "حاول مصطلح بحث مختلف",
    search_for_customers: "البحث عن عملاء",
    start_typing: "ابدأ الكتابة للبحث",
    process_payment_title: "معالجة الدفع",
    cancel_processing: "إلغاء المعالجة",
    complete_sale: "إتمام البيع",
    payment_method: "طريقة الدفع",
    cash: "نقدي",
    card: "بطاقة",
    voucher: "قسيمة",
    other: "استرداد",
    payment_amount: "المبلغ المدفوع",
    grand_total: "الإجمالي الكلي",
    change_due: "الباقي للعميل",
    processing: "جاري المعالجة...",
    please_wait: "يرجى الانتظار بينما نقوم بمعالجة البيع...",
    print_receipt: "طباعة الفاتورة",
    new_sale: "عملية بيع جديدة",
    loading_store: "جاري تحميل إعدادات المتجر…",
    load_failed: "تعذر تحميل إعدادات المتجر. تحقق من الاتصال وحاول مرة أخرى.",
    retry: "إعادة المحاولة",
    exchange_rate_title: "سعر صرف الليرة",
    exchange_rate_value: "{{amount}} ليرة لكل 1 {{currency}}",
    exchange_rate_not_set: "غير محدد",
    exchange_rate_hint: "عيّن السعر من المسؤول → المتجر → إقليمي.",
    lbp_field_hint: "عيّن سعر صرف الليرة من المسؤول → المتجر → إقليمي لتفعيل هذا الحقل",
    no_items_category: "لا توجد منتجات في هذه الفئة بعد!",
    try_another_category: "جرّب اختيار فئة مختلفة"
  },
  restaurant_pos: {
    loading: "جارٍ تحميل المطعم...",
    load_failed: "فشل تحميل إعدادات المتجر",
    menu_load_failed: "فشل تحميل القوائم من لوحة المسؤول. حاول مرة أخرى.",
    no_menus: "لا توجد قوائم مُعدّة. اذهب إلى المسؤول ← القوائم لإضافة قوائم.",
    available: "متاحة",
    occupied: "مشغولة",
    bill_requested_short: "طلب فاتورة",
    bill_requested: "طُلبت الفاتورة",
    bill_out: "الفاتورة صادرة",
    table: "طاولة",
    tables: "الطاولات",
    guest_v: "ضيف",
    guests_v: "ضيوف",
    item_v: "صنف",
    items_v: "أصناف",
    menu: "القائمة",
    order: "الطلب",
    search_placeholder: "ابحث عن الأصناف في كل القوائم…",
    search_results: "{{count}} نتيجة لـ \"{{query}}\"",
    items_in_category: "{{count}} أصناف",
    no_search_results: "لا توجد أصناف لـ \"{{query}}\"",
    try_different: "جرّب كلمة بحث مختلفة",
    no_items_in_category: "لا توجد أصناف في هذه الفئة",
    order_empty: "الطلب فارغ",
    tap_to_add: "اضغط على الأصناف من القائمة لإضافتها",
    service_fee: "رسوم الخدمة",
    service_fee_on_subtotal: "+{{rate}}٪ على المجموع الفرعي",
    order_notes: "ملاحظات الطلب",
    order_notes_placeholder: "أضف ملاحظة (حساسية، طلبات)…",
    subtotal: "المجموع الفرعي",
    tax_with_rate: "الضريبة ({{rate}}٪)",
    total: "المجموع",
    print_bill: "طباعة الفاتورة",
    reprint_bill: "إعادة طباعة الفاتورة",
    checkout: "الدفع",
    place_order: "تأكيد الطلب",
    use_exact_amount: "المبلغ الكامل",
    cancel_order: "إلغاء الطلب",
    cancel_order_title: "إلغاء الطلب — {{label}}",
    cancel_order_message: "سيؤدي هذا إلى مسح جميع الأصناف وإغلاق الطلب دون أي رسوم. لا يمكن التراجع عن ذلك.",
    keep_order: "إبقاء الطلب",
    seat_guests_title: "إجلاس الضيوف — طاولة {{table}}",
    edit_guests_title: "تعديل الضيوف — طاولة {{table}}",
    how_many_guests: "كم عدد الضيوف؟",
    seat_guests_cta: "إجلاس {{count}} ضيف",
    update_guests_cta: "تحديث عدد الضيوف",
    checkout_title: "الدفع — {{label}}",
    payment_method: "طريقة الدفع",
    cash: "نقداً",
    card: "بطاقة",
    other: "أخرى",
    amount_given: "المبلغ المدفوع",
    change_due: "الباقي",
    cancel: "إلغاء",
    complete_checkout: "إتمام الدفع",
    processing: "جارٍ المعالجة...",
    checkout_complete: "اكتمل الدفع!",
    print_receipt: "طباعة الإيصال",
    close: "إغلاق",
    walk_in: "سفري",
    delivery: "توصيل",
    takeaway_delivery: "سفري وتوصيل",
    new_walkin: "سفري جديد",
    new_delivery: "توصيل جديد",
    new_walkin_title: "طلب سفري جديد",
    new_delivery_title: "طلب توصيل جديد",
    edit_customer_title: "تعديل بيانات الزبون",
    customer_name: "اسم الزبون",
    customer_name_placeholder: "ابحث عن زبون حالي أو اكتب اسمًا",
    linked_customer: "مرتبط بزبون موجود",
    optional: "اختياري",
    customer_phone: "الهاتف",
    delivery_address: "عنوان التوصيل",
    delivery_fee: "رسوم التوصيل",
    start_order: "بدء الطلب",
    save_details: "حفظ البيانات",
    delivery_details_required: "الرجاء إدخال اسم الزبون وعنوان التوصيل.",
    no_active_orders: "لا توجد طلبات سفري أو توصيل حالياً"
  },
  dashboard: {
    errors: {
      load_stats: "فشل تحميل إحصائيات لوحة التحكم"
    },
    greetings: {
      morning: "صباح الخير",
      afternoon: "مساء الخير",
      evening: "مساء الخير"
    },
    defaults: {
      user_name_fallback: "هناك"
    },
    welcome: "مرحباً بك في {{brand}}",
    signed_in_as: "تم تسجيل الدخول باسم",
    stats: {
      revenue_title: "إيرادات اليوم",
      revenue_sub: "عرض التقرير الكامل ->",
      transactions_title: "المعاملات",
      low_stock_title: "منتجات منخفضة المخزون",
      avg_order_value_title: "متوسط قيمة الطلب",
      today: "اليوم",
      low_stock_attention: "تحتاج متابعة",
      low_stock_healthy: "المخزون بحالة جيدة"
    },
    quick_access: {
      title: "الوصول السريع",
      subtitle: "انتقل لأي قسم",
      products_label: "المنتجات",
      products_desc: "إدارة كتالوج المنتجات",
      pos_sale_label: "نقاط البيع - بيع جديد",
      pos_sale_desc: "تنفيذ عملية بيع",
      purchases_label: "المشتريات",
      purchases_desc: "طلبات الشراء",
      customers_label: "العملاء",
      customers_desc: "حسابات العملاء",
      suppliers_label: "الموردون",
      suppliers_desc: "دليل الموردين",
      reports_label: "التقارير",
      reports_desc: "التحليلات والمؤشرات"
    },
    performance: {
      title: "أداء اليوم",
      revenue: "الإيراد",
      transactions: "المعاملات",
      avg_order: "متوسط الطلب"
    },
    inventory: {
      title: "حالة المخزون",
      subtitle: "ملخص صحة المخزون",
      loading: "جارٍ التحميل...",
      all_healthy: "جميع مستويات المخزون جيدة",
      no_low_items: "لا توجد منتجات أقل من حد إعادة الطلب",
      low_items_running: "{{count}} منتج منخفض المخزون",
      review_inventory: "مراجعة المخزون ->",
      stock_health: "صحة المخزون"
    }
  },
  day_closure: {
    title: "إغلاق اليوم (تقرير Z)",
    subtitle: "إغلاق الفترة الحالية وتثبيت المبيعات المضمّنة",
    banner: "تُضمّن فقط المبيعات المدفوعة غير المربوطة بإغلاق سابق. بعد الإغلاق لا يمكن تعديلها أو إلغاؤها.",
    loading: "جاري تحميل المعاينة…",
    refresh: "تحديث",
    store: "المتجر",
    total_sales: "إجمالي المبيعات",
    transactions: "عدد المعاملات",
    gross_cash: "النقد من المبيعات",
    refund_payouts: "مدفوعات الاسترداد",
    cash_expected: "النقد المتوقع في الصندوق",
    card: "بطاقة",
    voucher: "قسيمة",
    other_payments: "مدفوعات أخرى",
    other_excl_voucher: "أخرى (باستثناء القسائم)",
    cash_actual_label: "النقد المعدود (الفعلي)",
    difference: "الفرق (الفعلي − المتوقع)",
    balanced: "متطابق",
    short: "عجز",
    over: "زيادة",
    close_day: "إغلاق اليوم",
    confirm_title: "تأكيد إغلاق اليوم",
    confirm_body: "سيتم ربط جميع المبيعات المدفوعة غير المغلقة بتقرير Z التالي ومنع تعديلها. لا يمكن التراجع.",
    confirm_cancel: "إلغاء",
    confirm_submit: "إغلاق وتثبيت",
    empty_title: "لا يوجد ما يُغلق",
    empty_body: "لا توجد مبيعات مدفوعة غير مغلقة لهذا المتجر.",
    success_title: "تم إغلاق اليوم",
    z_number: "رقم Z",
    closed_at: "وقت الإغلاق",
    cash_difference: "فرق النقد",
    print: "طباعة تقرير Z",
    new_closure: "تم",
    notes_label: "ملاحظات (اختياري)",
    total_expenses: "إجمالي المصروفات",
    net_cash_after_expenses: "صافي النقد (بعد المصروفات)",
    opening_float: "الرصيد الافتتاحي",
    opening_float_carried: "مُرحّل من Z-{{z}} · أُغلق {{date}}",
    opening_float_none: "لا يوجد إغلاق سابق — بداية جديدة",
    opening_float_adjust: "تعديل الرصيد الافتتاحي",
    opening_float_reset: "إعادة التعيين إلى القيمة المرحّلة",
    leave_float_question: "هل سيُترك نقد في الدرج ليوم غد؟",
    leave_float_hint: "يبقى هذا المبلغ في الدرج كرصيد افتتاحي للإغلاق القادم بدلاً من إيداعه.",
    yes: "نعم",
    no: "لا",
    use_same_float: "استخدام نفس الرصيد الافتتاحي ({{amount}})",
    cash_left_in_drawer_label: "النقد المتروك في الدرج",
    cash_to_bank: "المبلغ المطلوب إيداعه",
    errors: {
      load_preview: "تعذر تحميل معاينة الإغلاق",
      close_failed: "تعذر إتمام إغلاق اليوم",
      invalid_cash: "أدخل مبلغ نقد صالحًا (صفر أو أكبر).",
      float_exceeds_cash: "لا يمكن أن يتجاوز النقد المتروك في الدرج المبلغ المعدود."
    }
  },
  products: {
    title: "المنتجات",
    subtitle: "إدارة كتالوج المنتجات والمخزون",
    common: {
      empty_value: "-"
    },
    columns: {
      show_hide: "إظهار/إخفاء الأعمدة",
      name: "الاسم",
      sku: "SKU",
      barcode: "الباركود",
      type: "النوع",
      unit: "الوحدة",
      list_price: "سعر القائمة",
      sale_price: "سعر البيع",
      inventory: "المخزون",
      qty_in: "الكمية الداخلة",
      qty_out: "الكمية الخارجة",
      balance: "الرصيد",
      actions: "الإجراءات"
    },
    filters: {
      search_placeholder: "ابحث بالاسم أو SKU أو الباركود...",
      type_placeholder: "تصفية حسب النوع...",
      scan_barcode_placeholder: "امسح الباركود...",
      products_count: "{{count}} منتج",
      filtered_results: "نتائج بعد التصفية: {{count}}",
      show_inactive: "إظهار المعطّلة"
    },
    badges: {
      tracked: "متتبع",
      not_tracked: "غير متتبع",
      inactive: "معطّل"
    },
    actions: {
      manage_product_types: "إدارة أنواع المنتجات",
      add_product: "إضافة منتج",
      columns: "الأعمدة",
      refresh: "تحديث",
      edit: "تعديل",
      delete_short: "حذف",
      deactivate: "تعطيل",
      cancel: "إلغاء",
      update_product: "تحديث المنتج",
      create_product: "إنشاء منتج",
      add_image: "إضافة صورة",
      uploading: "جاري الرفع..."
    },
    empty: {
      title: "لا توجد منتجات",
      filtered_description: "جرّب تعديل البحث أو الفلاتر",
      default_description: "ابدأ بإضافة أول منتج"
    },
    pagination: {
      showing: "عرض",
      to: "إلى",
      of: "من",
      products: "منتج",
      previous: "السابق",
      next: "التالي",
      page: "الصفحة"
    },
    modal: {
      edit_title: "تعديل المنتج",
      add_title: "إضافة منتج جديد"
    },
    form: {
      product_name: "اسم المنتج",
      sku: "SKU",
      sku_helper: "رمز حفظ المخزون",
      barcode: "الباركود",
      barcode_helper: "أي طول أو تنسيق",
      plu_code: "رمز PLU (الميزان)",
      plu_helper: "رمز رقمي لموازين الملصقات — يُضمَّن في باركود الملصق المطبوع",
      product_type: "نوع المنتج",
      select_type: "اختر نوعاً",
      unit_of_measure: "وحدة القياس",
      custom_unit_placeholder: "أدخل رقم أو وحدة مخصصة...",
      unit_helper: "كيفية قياس هذا المنتج عند البيع/الشراء",
      list_price: "سعر القائمة ($)",
      lbp_list_price: "سعر القائمة (ل.ل)",
      lbp_list_price_helper: "أدخل السعر بالليرة اللبنانية — سيتم احتساب سعر القائمة والهامش تلقائياً",
      margin: "الهامش (%)",
      margin_helper: "هامش الربح",
      sale_price: "سعر البيع ($)",
      lbp_price: "سعر البيع (ل.ل)",
      lbp_price_helper: "أدخل السعر بالليرة اللبنانية — سيتم احتساب سعر البيع والهامش تلقائياً",
      lbp_price_no_rate: "حدد سعر صرف الليرة اللبنانية في الإدارة > الإعدادات الإقليمية لتفعيل هذا الحقل",
      tax_rate: "نسبة الضريبة (%)",
      tax_rate_helper: "0-100",
      track_inventory: "تتبع المخزون",
      track_inventory_helper: "تفعيل تتبع المخزون لهذا المنتج",
      product_image: "صورة المنتج",
      image_helper: "موصى به: صورة مربعة (800x800 بكسل)",
      image_specs: "الحد الأقصى للحجم: 5 ميجابايت. التنسيقات: JPG, PNG, WEBP.",
      menu_section_title: "قائمة المطعم",
      menu: "القائمة",
      menu_none: "— ليس ضمن قائمة —",
      menu_category: "فئة القائمة",
      menu_category_placeholder: "مثال: مقبلات، أطباق رئيسية…",
      menu_note: "ملاحظة القائمة",
      menu_note_placeholder: "مثال: يحتوي على مكسرات، نباتي…",
      menu_helper: "أضف هذا المنتج إلى قائمة وفئة في المطعم ليصبح قابلاً للبيع من نقطة بيع المطعم. يمكن عرضه للقراءة فقط من الإدارة > القوائم."
    },
    units: {
      each: "قطعة",
      pair: "زوج",
      dozen: "دزينة",
      pack: "عبوة",
      box: "صندوق",
      carton: "كرتون",
      kg: "كغ",
      g: "غ",
      lb: "رطل",
      oz: "أونصة",
      L: "لتر",
      mL: "مل",
      m: "م",
      cm: "سم",
      custom_number: "رقم (مخصص)",
      groups: {
        count: "العدد",
        weight: "الوزن",
        volume: "الحجم",
        length: "الطول",
        other: "أخرى"
      }
    },
    types: {
      modal_title: "إدارة أنواع المنتجات",
      cancel_edit: "إلغاء التعديل",
      save_changes: "حفظ التغييرات",
      create_category: "إنشاء فئة",
      pos_visible: "ظاهر في نقاط البيع",
      edit_type: "تعديل نوع المنتج",
      add_new_category: "إضافة فئة جديدة",
      name_label: "اسم نوع المنتج",
      name_placeholder: "مثال: إلكترونيات، بقالة",
      display_on_pos: "إظهار في مبيعات نقاط البيع",
      display_on_pos_helper: "إظهار هذه الفئة في شبكة الإضافة السريعة",
      sync_missing: "مزامنة الأنواع المفقودة"
    },
    validation: {
      name_required: "اسم المنتج مطلوب",
      barcode_invalid: "الباركود يجب أن يكون من 8 إلى 13 رقم",
      list_price_positive: "سعر القائمة يجب أن يكون موجباً",
      sale_price_positive: "سعر البيع يجب أن يكون موجباً",
      tax_rate_range: "نسبة الضريبة يجب أن تكون بين 0 و100",
      menu_category_required: "اختر فئة لهذا الصنف في القائمة"
    },
    success: {
      product_created: "تم إنشاء المنتج بنجاح",
      product_updated: "تم تحديث المنتج بنجاح",
      product_deleted: "تم حذف المنتج بنجاح",
      product_deactivated: "تم تعطيل المنتج بنجاح",
      product_type_created: "تم إنشاء نوع المنتج بنجاح",
      product_type_updated: "تم تحديث نوع المنتج بنجاح",
      product_type_deleted: "تم حذف نوع المنتج",
      image_uploaded: "تم رفع الصورة بنجاح",
      types_synced: "تمت مزامنة {{count}} أنواع مفقودة"
    },
    errors: {
      load_products: "فشل تحميل المنتجات",
      timeout: "انتهت مهلة الطلب، يرجى المحاولة مرة أخرى.",
      save_product: "فشل حفظ المنتج",
      delete_product: "فشل حذف المنتج",
      deactivate_product: "فشل تعطيل المنتج",
      lookup_barcode: "فشل العثور على المنتج عبر الباركود",
      finish_action: "فشل إتمام العملية",
      delete_product_type: "فشل حذف نوع المنتج",
      upload_failed: "فشل رفع الصورة",
      image_too_large: "الصورة كبيرة جداً (الحد الأقصى 5 ميجابايت)"
    },
    confirm: {
      delete_product: "هل أنت متأكد من حذف \"{{name}}\"؟",
      deactivate_product: "تعطيل \"{{name}}\"؟ سيتم إخفاؤه من نقاط البيع والمشتريات والمخزون الافتتاحي، مع الاحتفاظ الكامل بسجل معاملاته. يمكنك إعادة تفعيله لاحقًا من لوحة المشرف > مكتب الأدوات.",
      delete_type: "هل أنت متأكد من حذف نوع المنتج هذا؟"
    }
  },
  sales_management: {
    title: "إدارة المبيعات",
    subtitle: "عرض وإدارة جميع فواتير المبيعات",
    common: {
      not_available: "غير متوفر",
      walk_in: "عميل مباشر"
    },
    filters: {
      title: "الفلاتر",
      search_label: "بحث",
      search_placeholder: "رقم الإيصال، العميل، الكاشير...",
      status_label: "الحالة",
      all_status: "كل الحالات",
      start_date: "من تاريخ",
      end_date: "إلى تاريخ",
      customer: "العميل",
      search_customer_placeholder: "ابحث عن عميل..."
    },
    table: {
      receipt_no: "رقم الإيصال",
      date: "التاريخ",
      customer: "العميل",
      items: "العناصر",
      total: "الإجمالي",
      payment: "الدفع",
      status: "الحالة",
      actions: "الإجراءات",
      items_count: "{{count}} عنصر"
    },
    status: {
      paid: "مدفوع",
      cancelled: "ملغي",
      void: "مبطل",
      open: "مفتوح"
    },
    payment: {
      cash: "نقدي",
      card: "بطاقة",
      voucher: "قسيمة",
      other: "أخرى"
    },
    actions: {
      view: "عرض",
      edit: "تعديل",
      cancel: "إلغاء",
      delete: "حذف",
      close: "إغلاق",
      back: "رجوع",
      print: "طباعة",
      print_preview: "معاينة الطباعة",
      save_changes: "حفظ التغييرات",
      add_payment: "إضافة دفعة"
    },
    empty: {
      title: "لا توجد مبيعات",
      description: "لا توجد فواتير مبيعات مطابقة للفلاتر الحالية."
    },
    pagination: {
      showing: "عرض",
      to: "إلى",
      of: "من",
      sales: "مبيعات",
      previous: "السابق",
      next: "التالي",
      page: "الصفحة"
    },
    details: {
      title: "فاتورة بيع: {{receiptNo}}",
      phone: "الهاتف",
      cashier: "الكاشير",
      product_id_fallback: "معرّف المنتج: {{id}}..."
    },
    edit: {
      title: "تعديل البيع: {{receiptNo}}",
      product: "المنتج",
      qty: "الكمية",
      price: "السعر",
      total: "الإجمالي",
      payments: "الدفعات",
      amount_placeholder: "المبلغ",
      search_products_placeholder: "ابحث عن منتجات للإضافة..."
    },
    totals: {
      subtotal: "الإجمالي الفرعي:",
      tax: "الضريبة:",
      discount: "الخصم:",
      discount_pct: "نسبة الخصم %:",
      discount_with_rate: "الخصم ({{rate}}%):",
      grand_total: "الإجمالي الكلي:",
      paid: "المدفوع:"
    },
    modals: {
      cancel_invoice_title: "إلغاء الفاتورة",
      delete_invoice_title: "حذف الفاتورة",
      no_keep: "لا، إبقاء",
      yes_cancel_invoice: "نعم، إلغاء الفاتورة",
      yes_delete_permanently: "نعم، حذف نهائي",
      cancel_invoice_question: "إلغاء الفاتورة #{{receiptNo}}؟",
      delete_invoice_question: "حذف الفاتورة #{{receiptNo}} نهائياً؟",
      cancel_invoice_description: "هل أنت متأكد من إلغاء هذه الفاتورة؟ سيؤدي ذلك إلى عكس حركات المخزون وإزالتها من التقارير المالية النشطة. لا يمكن التراجع عن هذا الإجراء.",
      delete_invoice_description: "سيتم حذف هذه الفاتورة وكل سجلاتها نهائياً من قاعدة البيانات. بخلاف الإلغاء، لا يمكن التراجع عن هذا الإجراء ولن يتم عكس المخزون."
    },
    print: {
      preview_title: "معاينة الطباعة: {{receiptNo}}"
    },
    success: {
      sale_updated: "تم تحديث الفاتورة بنجاح",
      sale_cancelled: "تم إلغاء فاتورة البيع بنجاح",
      sale_deleted: "تم حذف فاتورة البيع نهائياً"
    },
    errors: {
      load_sales: "فشل تحميل المبيعات",
      load_sale_details: "فشل تحميل تفاصيل الفاتورة",
      load_sale_edit: "فشل تحميل الفاتورة للتعديل",
      update_sale: "فشل تحديث الفاتورة",
      cancel_sale: "فشل إلغاء الفاتورة",
      delete_sale: "فشل حذف الفاتورة",
      timeout: "انتهت مهلة الطلب، يرجى المحاولة مرة أخرى.",
      payment_insufficient: "يجب أن يكون مبلغ الدفع على الأقل مساوياً للإجمالي الكلي",
      payment_less_than_total: "مبلغ الدفع أقل من الإجمالي الكلي",
      sale_needs_item: "يجب أن تحتوي الفاتورة على عنصر واحد على الأقل",
      sale_needs_payment: "يجب أن تحتوي الفاتورة على دفعة واحدة على الأقل"
    }
  },
  customers: {
    title: "العملاء",
    subtitle: "إدارة قاعدة بيانات العملاء والعلاقات",
    common: {
      this_customer: "هذا العميل",
      not_available: "غير متوفر",
      empty_value: "-"
    },
    table: {
      name: "الاسم",
      contact: "التواصل",
      email: "البريد الإلكتروني",
      created: "تاريخ الإنشاء",
      actions: "الإجراءات"
    },
    filters: {
      search_placeholder: "ابحث بالاسم أو الهاتف أو البريد الإلكتروني...",
      customers_count: "{{count}} عميل",
      filtered_results: "نتائج بعد التصفية: {{count}}"
    },
    empty: {
      title: "لا يوجد عملاء",
      filtered_description: "حاول تعديل البحث",
      default_description: "ابدأ بإضافة أول عميل"
    },
    pagination: {
      showing: "عرض",
      to: "إلى",
      of: "من",
      customers: "عملاء",
      previous: "السابق",
      next: "التالي",
      page: "الصفحة"
    },
    actions: {
      add_customer: "إضافة عميل",
      refresh: "تحديث",
      cancel: "إلغاء",
      create: "إنشاء",
      update: "تحديث",
      edit: "تعديل",
      delete: "حذف"
    },
    modal: {
      edit_title: "تعديل العميل",
      add_title: "إضافة عميل"
    },
    form: {
      full_name: "الاسم الكامل",
      full_name_placeholder: "أدخل الاسم الكامل",
      phone: "الهاتف",
      phone_placeholder: "أدخل رقم الهاتف",
      email: "البريد الإلكتروني",
      email_placeholder: "أدخل البريد الإلكتروني",
      notes: "ملاحظات",
      notes_placeholder: "ملاحظات إضافية حول هذا العميل..."
    },
    validation: {
      full_name_required: "الاسم الكامل مطلوب",
      email_invalid: "صيغة البريد الإلكتروني غير صحيحة"
    },
    success: {
      customer_created: "تم إنشاء العميل بنجاح",
      customer_updated: "تم تحديث العميل بنجاح",
      customer_deleted: "تم حذف العميل بنجاح"
    },
    errors: {
      load_customers: "فشل تحميل العملاء",
      timeout: "انتهت مهلة الطلب، يرجى المحاولة مرة أخرى.",
      save_customer: "فشل حفظ العميل",
      delete_customer: "فشل حذف العميل"
    },
    confirm: {
      delete_customer: "هل أنت متأكد من حذف {{name}}؟"
    }
  },
  suppliers: {
    title: "الموردون",
    subtitle: "إدارة قاعدة بيانات الموردين والعلاقات",
    common: {
      empty_value: "-"
    },
    table: {
      name: "الاسم",
      contact_person: "جهة الاتصال",
      phone: "الهاتف",
      email: "البريد الإلكتروني",
      created: "تاريخ الإنشاء",
      actions: "الإجراءات"
    },
    filters: {
      search_placeholder: "ابحث بالاسم أو جهة الاتصال أو الهاتف أو البريد الإلكتروني...",
      suppliers_count: "{{count}} مورد",
      filtered_results: "نتائج بعد التصفية: {{count}}"
    },
    empty: {
      title: "لا يوجد موردون",
      filtered_description: "حاول تعديل البحث",
      default_description: "ابدأ بإضافة أول مورد"
    },
    pagination: {
      showing: "عرض",
      to: "إلى",
      of: "من",
      suppliers: "موردون",
      previous: "السابق",
      next: "التالي",
      page: "الصفحة"
    },
    actions: {
      add_supplier: "إضافة مورد",
      refresh: "تحديث",
      cancel: "إلغاء",
      create: "إنشاء",
      update: "تحديث",
      edit: "تعديل",
      delete: "حذف"
    },
    modal: {
      edit_title: "تعديل المورد",
      add_title: "إضافة مورد"
    },
    form: {
      supplier_name: "اسم المورد",
      supplier_name_placeholder: "أدخل اسم المورد",
      contact_person: "جهة الاتصال",
      contact_person_placeholder: "أدخل اسم جهة الاتصال",
      phone: "الهاتف",
      phone_placeholder: "أدخل رقم الهاتف",
      email: "البريد الإلكتروني",
      email_placeholder: "أدخل البريد الإلكتروني"
    },
    validation: {
      name_required: "اسم المورد مطلوب",
      email_invalid: "صيغة البريد الإلكتروني غير صحيحة"
    },
    success: {
      supplier_created: "تم إنشاء المورد بنجاح",
      supplier_updated: "تم تحديث المورد بنجاح",
      supplier_deleted: "تم حذف المورد بنجاح"
    },
    errors: {
      load_suppliers: "فشل تحميل الموردين",
      timeout: "انتهت مهلة الطلب، يرجى المحاولة مرة أخرى.",
      save_supplier: "فشل حفظ المورد",
      delete_supplier: "فشل حذف المورد"
    },
    confirm: {
      delete_supplier: "هل أنت متأكد من حذف {{name}}؟"
    }
  },
  purchases: {
    title: "أوامر الشراء",
    subtitle: "إدارة مشتريات المخزون والموردين",
    common: {
      each: "قطعة",
      unknown: "غير معروف",
      not_available: "غير متوفر",
      deleted_product: "[منتج محذوف - المعرّف: {{id}}...]"
    },
    status: {
      open: "مفتوح",
      pending: "قيد الانتظار",
      received: "مستلم",
      cancelled: "ملغي"
    },
    actions: {
      new_order: "أمر شراء جديد",
      refresh: "تحديث",
      receive: "استلام",
      view: "عرض",
      delete: "حذف",
      print_preview: "معاينة الطباعة",
      print: "طباعة",
      back: "رجوع",
      close: "إغلاق",
      cancel: "إلغاء",
      save_changes: "حفظ التغييرات",
      create_order: "إنشاء أمر شراء",
      change: "تغيير",
      select_supplier: "اختيار المورد"
    },
    filters: {
      search_placeholder: "ابحث برقم أمر الشراء أو المورد...",
      all_statuses: "كل الحالات",
      orders_count: "{{count}} أمر",
      filtered_results: "نتائج بعد التصفية: {{count}}"
    },
    table: {
      po_number: "رقم أمر الشراء",
      invoice_no: "رقم الفاتورة",
      supplier: "المورد",
      status: "الحالة",
      items: "العناصر",
      total_cost: "إجمالي التكلفة",
      ordered_at: "تاريخ الطلب",
      actions: "الإجراءات",
      items_count: "{{count}} عنصر"
    },
    pagination: {
      showing: "عرض",
      to: "إلى",
      of: "من",
      orders: "أوامر شراء",
      previous: "السابق",
      next: "التالي",
      page: "الصفحة"
    },
    empty: {
      title: "لا توجد أوامر شراء",
      filtered_description: "حاول تعديل البحث أو الفلاتر",
      default_description: "ابدأ بإنشاء أول أمر شراء"
    },
    modal: {
      print_preview_title: "معاينة الطباعة: {{poNumber}}",
      view_title: "عرض أمر الشراء",
      new_title: "أمر شراء جديد"
    },
    form: {
      supplier: "المورد",
      invoice_no: "رقم فاتورة الشراء (اختياري)",
      expected_delivery_optional: "تاريخ التسليم المتوقع (اختياري)",
      items: "العناصر",
      scan_barcode_placeholder: "امسح الباركود...",
      search_products_placeholder: "ابحث عن منتجات...",
      no_items_title: "لم تتم إضافة عناصر",
      no_items_description: "ابحث عن منتجات وأضفها للبدء",
      product: "المنتج",
      quantity: "الكمية",
      unit_cost: "تكلفة الوحدة",
      total: "الإجمالي",
      total_label: "الإجمالي:"
    },
    supplier_modal: {
      title: "اختيار المورد",
      search_placeholder: "ابحث عن موردين...",
      no_suppliers_title: "لم يتم العثور على موردين",
      no_suppliers_description: "حاول عبارة بحث أخرى",
      search_title: "ابحث عن موردين",
      search_description: "ابدأ الكتابة للبحث"
    },
    success: {
      order_created: "تم إنشاء أمر الشراء بنجاح",
      order_updated: "تم تحديث أمر الشراء بنجاح",
      order_received: "تم استلام أمر الشراء بنجاح",
      order_deleted: "تم حذف أمر الشراء بنجاح"
    },
    errors: {
      load_orders: "فشل تحميل أوامر الشراء",
      search_suppliers: "فشل البحث عن الموردين",
      search_products: "فشل البحث عن المنتجات",
      barcode_not_found: "لم يتم العثور على منتج بالباركود {{barcode}}",
      lookup_barcode: "فشل البحث عن المنتج عبر الباركود",
      load_order_details: "فشل تحميل تفاصيل أمر الشراء",
      select_supplier: "يرجى اختيار مورد",
      add_one_item: "يرجى إضافة عنصر واحد على الأقل",
      only_open_editable: "يمكن تعديل أوامر الشراء المفتوحة فقط",
      timeout: "انتهت مهلة الطلب، يرجى المحاولة مرة أخرى.",
      save_order: "فشل حفظ أمر الشراء",
      receive_order: "فشل استلام أمر الشراء",
      delete_order: "فشل حذف أمر الشراء"
    },
    confirm: {
      receive_order: "استلام أمر الشراء {{poNumber}}؟ سيؤدي ذلك إلى تحديث مستويات المخزون.",
      delete_order: "هل أنت متأكد من حذف أمر الشراء {{poNumber}}؟"
    }
  },
  reports: {
    title: "التقارير والتحليلات",
    subtitle: "عرض رؤى المبيعات والمشتريات والربح والمخزون",
    actions: {
      refresh: "تحديث"
    },
    tabs: {
      sales: "تقارير المبيعات",
      purchases: "تقارير المشتريات",
      profit: "تقرير الربح",
      inventory: "تقارير المخزون"
    },
    profit: {
      total_sales: "إجمالي المبيعات",
      total_cogs: "تكلفة البضاعة المباعة",
      total_profit: "إجمالي الربح",
      disclaimer:
        "تُحسب تكلفة البضاعة المباعة بضرب كمية كل بند في سعر القائمة (أساس التكلفة) الحالي في المنتج وقت التقرير—وليس تكلفة تاريخية لكل بند بيع."
    },
    presets: {
      week: "آخر أسبوع",
      month: "آخر شهر",
      quarter: "آخر ربع",
      custom: "تاريخ مخصص"
    },
    common: {
      range_arrow: "->",
      unknown: "غير معروف",
      not_available: "غير متوفر",
      yes: "نعم",
      no: "لا",
      showing_page: "صفحة {{current}} من {{total}}",
      prev: "السابق",
      next: "التالي"
    },
    empty: {
      no_data_title: "لا توجد بيانات"
    },
    sales: {
      cards: {
        total_revenue: "إجمالي الإيرادات",
        transactions: "المعاملات",
        avg_order_value: "متوسط قيمة الطلب",
        vs_prior_half: "مقارنة بالنصف السابق من الفترة"
      },
      types: {
        summary: "ملخص",
        by_product: "حسب المنتج",
        by_customer: "حسب العميل",
        payment_methods: "طرق الدفع"
      },
      summary: {
        revenue_trend: "اتجاه الإيرادات",
        date: "التاريخ",
        transactions: "المعاملات",
        revenue: "الإيراد",
        tax: "الضريبة",
        no_data_description: "لا توجد بيانات مبيعات للفترة المحددة"
      },
      products: {
        top_products_by_revenue: "أفضل المنتجات حسب الإيراد",
        product: "المنتج",
        quantity_sold: "الكمية المباعة",
        sales_count: "عدد عمليات البيع",
        no_data_description: "لا توجد بيانات مبيعات المنتجات للفترة المحددة"
      },
      customers: {
        customer: "العميل",
        orders: "الطلبات",
        total_spent: "إجمالي الإنفاق",
        last_order: "آخر طلب",
        no_data_description: "لا توجد بيانات مبيعات العملاء للفترة المحددة"
      },
      payments: {
        distribution: "توزيع طرق الدفع",
        method: "طريقة الدفع",
        total_amount: "إجمالي المبلغ",
        no_data_description: "لا توجد بيانات طرق الدفع للفترة المحددة"
      }
    },
    purchases: {
      cards: {
        total_cost: "إجمالي التكلفة",
        purchase_orders: "أوامر الشراء"
      },
      types: {
        summary: "ملخص",
        by_supplier: "حسب المورد"
      },
      summary: {
        cost_trend: "اتجاه تكلفة المشتريات",
        date: "التاريخ",
        purchase_orders: "أوامر الشراء",
        total_cost: "إجمالي التكلفة",
        no_data_description: "لا توجد بيانات مشتريات للفترة المحددة"
      },
      suppliers: {
        supplier: "المورد",
        orders: "الطلبات",
        last_order: "آخر طلب",
        no_data_description: "لا توجد بيانات مشتريات الموردين للفترة المحددة"
      }
    },
    inventory: {
      types: {
        stock_levels: "مستويات المخزون",
        low_stock: "مخزون منخفض"
      },
      stock: {
        product: "المنتج",
        quantity_on_hand: "الكمية المتاحة",
        track_inventory: "تتبع المخزون",
        no_data_description: "لا توجد بيانات مخزون",
        search_placeholder: "البحث عن المنتجات بالاسم..."
      },
      low_stock: {
        restock_notice: "{{count}} عنصر بحاجة لإعادة التخزين",
        threshold: "الحد الأدنى",
        status: "الحالة",
        all_good_title: "كل العناصر مخزونها جيد",
        all_good_description: "لا توجد عناصر منخفضة المخزون",
        badge: "مخزون منخفض"
      }
    },
    errors: {
      load_report: "فشل تحميل التقرير"
    }
  }
};

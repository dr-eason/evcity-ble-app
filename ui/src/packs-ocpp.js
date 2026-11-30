/* OCPP 默认系统 / 自定义平台（3.05，ocpp-mode.js）用到的字符串，12 种语言放在一处（中文是键，不用翻）。
 * i18n.js 和 m01/i18n.js 把它们并进各语言的表里（表里已经有的句子不覆盖）。
 * test/ocpp-mode.test.mjs 核对：每种语言都齐，两款页面上用到的都有译文。 */

export const OCPP_MODE_LANGS = ["en", "fr", "ja", "de", "es", "pt", "ru", "hi", "ar", "bn", "id", "ur"];

/* 每一行：中文（键），后面依次是 OCPP_MODE_LANGS 里各语言的译文。 */
export const OCPP_MODE_ROWS = [
  ["默认系统",
    "Default system", "Système par défaut", "デフォルトシステム", "Standardsystem", "Sistema predeterminado", "Sistema padrão",
    "Система по умолчанию", "डिफ़ॉल्ट सिस्टम", "النظام الافتراضي", "ডিফল্ট সিস্টেম", "Sistem bawaan", "ڈیفالٹ سسٹم"],
  ["自定义平台",
    "Custom platform", "Plateforme personnalisée", "カスタムプラットフォーム", "Eigene Plattform", "Plataforma personalizada", "Plataforma personalizada",
    "Своя платформа", "कस्टम प्लेटफ़ॉर्म", "منصة مخصصة", "কাস্টম প্ল্যাটফর্ম", "Platform kustom", "اپنی مرضی کا پلیٹ فارم"],
  ["正在读取 OCPP 服务器类型",
    "Reading the OCPP server type", "Lecture du type de serveur OCPP", "OCPP サーバーの種類を読み込み中", "OCPP-Servertyp wird gelesen",
    "Leyendo el tipo de servidor OCPP", "Lendo o tipo de servidor OCPP", "Чтение типа сервера OCPP", "OCPP सर्वर का प्रकार पढ़ा जा रहा है",
    "جارٍ قراءة نوع خادم OCPP", "OCPP সার্ভারের ধরন পড়া হচ্ছে", "Membaca jenis server OCPP", "OCPP سرور کی قسم پڑھی جا رہی ہے"],
  ["默认系统：充电桩自动连接默认平台，不用填写地址",
    "Default system: the charger connects to the default platform by itself. No address needed",
    "Système par défaut : la borne se connecte seule à la plateforme par défaut. Aucune adresse à saisir",
    "デフォルトシステム：充電器が自動でデフォルトのプラットフォームに接続します。アドレスの入力は不要です",
    "Standardsystem: Das Ladegerät verbindet sich selbst mit der Standardplattform. Keine Adresse nötig",
    "Sistema predeterminado: el cargador se conecta solo a la plataforma predeterminada. No hace falta dirección",
    "Sistema padrão: o carregador se conecta sozinho à plataforma padrão. Não é preciso endereço",
    "Система по умолчанию: станция сама подключается к платформе по умолчанию. Адрес вводить не нужно",
    "डिफ़ॉल्ट सिस्टम: चार्जर अपने आप डिफ़ॉल्ट प्लेटफ़ॉर्म से जुड़ता है। पता भरने की ज़रूरत नहीं",
    "النظام الافتراضي: يتصل الشاحن تلقائيًا بالمنصة الافتراضية. لا حاجة لإدخال عنوان",
    "ডিফল্ট সিস্টেম: চার্জার নিজেই ডিফল্ট প্ল্যাটফর্মে যুক্ত হয়। ঠিকানা লিখতে হবে না",
    "Sistem bawaan: pengisi daya tersambung sendiri ke platform bawaan. Tidak perlu alamat",
    "ڈیفالٹ سسٹم: چارجر خود ڈیفالٹ پلیٹ فارم سے جڑتا ہے۔ ایڈریس بھرنے کی ضرورت نہیں"],
  ["自定义平台：充电桩连接下面填写的地址",
    "Custom platform: the charger connects to the address below",
    "Plateforme personnalisée : la borne se connecte à l'adresse ci-dessous",
    "カスタムプラットフォーム：充電器は下に入力したアドレスに接続します",
    "Eigene Plattform: Das Ladegerät verbindet sich mit der Adresse unten",
    "Plataforma personalizada: el cargador se conecta a la dirección de abajo",
    "Plataforma personalizada: o carregador se conecta ao endereço abaixo",
    "Своя платформа: станция подключается к адресу ниже",
    "कस्टम प्लेटफ़ॉर्म: चार्जर नीचे भरे पते से जुड़ता है",
    "منصة مخصصة: يتصل الشاحن بالعنوان أدناه",
    "কাস্টম প্ল্যাটফর্ম: চার্জার নিচের ঠিকানায় যুক্ত হয়",
    "Platform kustom: pengisi daya tersambung ke alamat di bawah",
    "اپنی مرضی کا پلیٹ فارم: چارجر نیچے لکھے ایڈریس سے جڑتا ہے"],
  ["这台充电桩的固件还没有默认系统 / 自定义平台的选择，升级固件后可以选择",
    "The charger firmware cannot choose between the default system and a custom platform. Update the firmware to choose",
    "Le micrologiciel de la borne ne permet pas de choisir entre le système par défaut et une plateforme personnalisée. Mettez-le à jour pour choisir",
    "充電器のファームウェアはデフォルトシステム／カスタムプラットフォームの選択に対応していません。アップデートすると選べます",
    "Die Firmware des Ladegeräts kann nicht zwischen Standardsystem und eigener Plattform wählen. Nach einem Update ist die Auswahl möglich",
    "El firmware del cargador no permite elegir entre el sistema predeterminado y una plataforma personalizada. Actualícelo para elegir",
    "O firmware do carregador não permite escolher entre o sistema padrão e uma plataforma personalizada. Atualize-o para escolher",
    "Прошивка станции не умеет выбирать между системой по умолчанию и своей платформой. Обновите прошивку, чтобы выбрать",
    "चार्जर का फ़र्मवेयर डिफ़ॉल्ट सिस्टम और कस्टम प्लेटफ़ॉर्म में चुनाव नहीं करता। फ़र्मवेयर अपडेट करने के बाद चुन सकते हैं",
    "برنامج الشاحن لا يتيح الاختيار بين النظام الافتراضي والمنصة المخصصة. حدّث البرنامج لتتمكن من الاختيار",
    "চার্জারের ফার্মওয়্যারে ডিফল্ট সিস্টেম / কাস্টম প্ল্যাটফর্ম বেছে নেওয়ার সুবিধা নেই। ফার্মওয়্যার আপডেট করলে বেছে নেওয়া যাবে",
    "Firmware pengisi daya belum bisa memilih antara sistem bawaan dan platform kustom. Perbarui firmware untuk memilih",
    "چارجر کے فرم ویئر میں ڈیفالٹ سسٹم / اپنی مرضی کے پلیٹ فارم کا انتخاب نہیں ہے۔ فرم ویئر اپ ڈیٹ کرنے کے بعد چن سکتے ہیں"],
  ["已切换到默认系统。断电后仍然有效",
    "Switched to the default system. Kept after power off", "Passé au système par défaut. Conservé après coupure de courant",
    "デフォルトシステムに切り替えました。電源を切っても残ります", "Auf Standardsystem umgestellt. Bleibt nach Stromausfall erhalten",
    "Cambiado al sistema predeterminado. Se conserva tras un corte de corriente", "Alterado para o sistema padrão. Mantido após falta de energia",
    "Переключено на систему по умолчанию. Сохраняется после отключения питания", "डिफ़ॉल्ट सिस्टम पर बदला गया। बिजली जाने के बाद भी बना रहता है",
    "تم التبديل إلى النظام الافتراضي. يبقى بعد انقطاع الكهرباء", "ডিফল্ট সিস্টেমে বদলানো হয়েছে। বিদ্যুৎ চলে গেলেও থাকে",
    "Beralih ke sistem bawaan. Tetap tersimpan setelah listrik padam", "ڈیفالٹ سسٹم پر بدل دیا گیا۔ بجلی جانے کے بعد بھی برقرار رہتا ہے"],
  ["已切换到自定义平台。断电后仍然有效",
    "Switched to the custom platform. Kept after power off", "Passé à la plateforme personnalisée. Conservé après coupure de courant",
    "カスタムプラットフォームに切り替えました。電源を切っても残ります", "Auf eigene Plattform umgestellt. Bleibt nach Stromausfall erhalten",
    "Cambiado a la plataforma personalizada. Se conserva tras un corte de corriente", "Alterado para a plataforma personalizada. Mantido após falta de energia",
    "Переключено на свою платформу. Сохраняется после отключения питания", "कस्टम प्लेटफ़ॉर्म पर बदला गया। बिजली जाने के बाद भी बना रहता है",
    "تم التبديل إلى المنصة المخصصة. يبقى بعد انقطاع الكهرباء", "কাস্টম প্ল্যাটফর্মে বদলানো হয়েছে। বিদ্যুৎ চলে গেলেও থাকে",
    "Beralih ke platform kustom. Tetap tersimpan setelah listrik padam", "اپنی مرضی کے پلیٹ فارم پر بدل دیا گیا۔ بجلی جانے کے بعد بھی برقرار رہتا ہے"],
  ["OCPP服务器类型",
    "OCPP server type", "Type de serveur OCPP", "OCPP サーバーの種類", "OCPP-Servertyp", "Tipo de servidor OCPP", "Tipo de servidor OCPP",
    "Тип сервера OCPP", "OCPP सर्वर का प्रकार", "نوع خادم OCPP", "OCPP সার্ভারের ধরন", "Jenis server OCPP", "OCPP سرور کی قسم"],
  ["正在保存",
    "Saving", "Enregistrement", "保存中", "Wird gespeichert", "Guardando", "Salvando",
    "Сохранение", "सहेजा जा रहा है", "جارٍ الحفظ", "সংরক্ষণ করা হচ্ছে", "Menyimpan", "محفوظ کیا جا رہا ہے"],
];

/* 页面上用到的键（测试核对两款页面都用了、都有译文）。 */
export const OCPP_MODE_KEYS = OCPP_MODE_ROWS.map((row) => row[0]);

export const ocppModePacks = {};
OCPP_MODE_LANGS.forEach((lang, i) => {
  ocppModePacks[lang] = {};
  OCPP_MODE_ROWS.forEach((row) => { ocppModePacks[lang][row[0]] = row[i + 1]; });
});

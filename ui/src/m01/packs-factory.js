const keys = ["超级管理员", "确认", "出厂配置", "确认应用并覆盖出厂配置", "一键还原出厂设置", "确认还原并重启", "未设置", "请使用内置界面的受控安装包"];
const rows = {
  en: ["Super administrator", "Confirm", "Factory profile", "Apply and replace factory profile", "Restore factory settings", "Restore and restart", "Not set", "Use the controlled app with the built-in interface"],
  fr: ["Super administrateur", "Confirmer", "Profil usine", "Appliquer et remplacer le profil usine", "Rétablir les réglages usine", "Rétablir et redémarrer", "Non défini", "Utilisez la version contrôlée avec interface intégrée"],
  ja: ["特権管理者", "確認", "出荷時設定", "適用して出荷時設定を上書き", "出荷時設定に戻す", "復元して再起動", "未設定", "内蔵画面の管理用アプリを使用してください"],
  de: ["Superadministrator", "Bestätigen", "Werksprofil", "Anwenden und Werksprofil ersetzen", "Werkseinstellungen wiederherstellen", "Wiederherstellen und neu starten", "Nicht festgelegt", "Verwenden Sie die kontrollierte App mit integrierter Oberfläche"],
  es: ["Superadministrador", "Confirmar", "Perfil de fábrica", "Aplicar y sustituir el perfil de fábrica", "Restaurar ajustes de fábrica", "Restaurar y reiniciar", "Sin definir", "Use la aplicación controlada con interfaz integrada"],
  pt: ["Superadministrador", "Confirmar", "Perfil de fábrica", "Aplicar e substituir o perfil de fábrica", "Restaurar configurações de fábrica", "Restaurar e reiniciar", "Não definido", "Use a versão controlada com interface integrada"],
  ru: ["Суперадминистратор", "Подтвердить", "Заводской профиль", "Применить и заменить заводской профиль", "Восстановить заводские настройки", "Восстановить и перезапустить", "Не задан", "Используйте контролируемую версию со встроенным интерфейсом"],
  hi: ["सुपर एडमिन", "पुष्टि करें", "फ़ैक्टरी प्रोफ़ाइल", "लागू करें और फ़ैक्टरी प्रोफ़ाइल बदलें", "फ़ैक्टरी सेटिंग बहाल करें", "बहाल कर पुनः चालू करें", "सेट नहीं", "अंतर्निर्मित इंटरफ़ेस वाला नियंत्रित ऐप उपयोग करें"],
  id: ["Admin utama", "Konfirmasi", "Profil pabrik", "Terapkan dan timpa profil pabrik", "Pulihkan pengaturan pabrik", "Pulihkan dan mulai ulang", "Belum diatur", "Gunakan aplikasi terkontrol dengan antarmuka bawaan"],
  ar: ["المشرف الأعلى", "تأكيد", "ملف المصنع", "تطبيق واستبدال ملف المصنع", "استعادة إعدادات المصنع", "استعادة وإعادة التشغيل", "غير محدد", "استخدم التطبيق المعتمد بواجهة مدمجة"],
  bn: ["সুপার অ্যাডমিন", "নিশ্চিত করুন", "ফ্যাক্টরি প্রোফাইল", "প্রয়োগ করে ফ্যাক্টরি প্রোফাইল বদলান", "ফ্যাক্টরি সেটিংস ফিরিয়ে আনুন", "ফিরিয়ে এনে পুনরায় চালু করুন", "সেট করা হয়নি", "অন্তর্নির্মিত ইন্টারফেস সহ নিয়ন্ত্রিত অ্যাপ ব্যবহার করুন"],
  ur: ["سپر ایڈمن", "تصدیق", "فیکٹری پروفائل", "لاگو کریں اور فیکٹری پروفائل بدلیں", "فیکٹری ترتیبات بحال کریں", "بحال کرکے دوبارہ شروع کریں", "متعین نہیں", "بلٹ ان انٹرفیس والی کنٹرول شدہ ایپ استعمال کریں"],
};
export const factoryPacks = Object.fromEntries(Object.entries(rows).map(([lang, values]) =>
  [lang, Object.fromEntries(keys.map((key, i) => [key, values[i]]))]));

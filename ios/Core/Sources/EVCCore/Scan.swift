import Foundation

/// 扫码添加联网充电桩（t479u）里不依赖 UIKit / AVFoundation 的那一半：桥上的值怎么收拾、回页面的那一句。
/// 和 Android 的 QrScan.java 规则一样；页面那头是 ui/src/qr-scan.js：
///   window.EVC.scanQr(id, labelsJson) / scanQrCancel(id) → 原生 → window.__evcScan.done(id, text, error)
/// error："" 扫到了 / "cancel" 用户取消 / "denied" 没给相机权限 / "nocamera" 没有相机或打不开 / "busy" 已经在扫 /
/// "failed" 别的错。相机画面只在手机上识别，不保存、不上传（App 的 QrScanner.swift）。
public enum ScanRules {
    public static let cancel = "cancel"
    public static let denied = "denied"
    public static let noCamera = "nocamera"
    public static let busy = "busy"
    public static let failed = "failed"
    static let errors = [cancel, denied, noCamera, busy, failed]
    /// 回页面的文本最多这么多个字符（页面也截一次）。
    public static let textMax = 1024
    public static let idMax = 128
    public static let labelMax = 120
    public static let labelsJsonMax = 2048
    /// t489u：一直认不出时扫码界面上多写的一句（页面翻译好的 labels.tip；老界面不传，用这句英文的）。和 Android 一样。
    public static let tipFallback = "Not scanning? Hold the phone 15-30 cm from the screen and keep the code sharp,"
        + " or cancel and enter the SN by hand"
    /// 相机开着这么多秒还没认出来：把那一句写到屏上（照常接着扫）。
    public static let slowTipSeconds = 8.0

    public static func cleanId(_ id: String) -> String {
        return id.count > idMax ? String(id.prefix(idMax)) : id
    }

    /// 扫到的文本：去掉 NUL，最多 textMax 个字符（按 Character 截，不切开表情、合成字）。首尾空白留着，页面自己去。
    public static func cleanText(_ text: String) -> String {
        let noNul = text.replacingOccurrences(of: "\u{0}", with: "")
        return noNul.count > textMax ? String(noNul.prefix(textMax)) : noNul
    }

    public static func cleanError(_ error: String) -> String {
        if error.isEmpty {
            return ""
        }
        return errors.contains(error) ? error : failed
    }

    /// 扫码界面上的字：去掉控制字符和首尾空白，最长 labelMax；空的用 fallback。
    public static func cleanLabel(_ text: String, fallback: String) -> String {
        var out = ""
        var count = 0
        for scalar in text.unicodeScalars {
            if count >= labelMax {
                break
            }
            let v = scalar.value
            if v < 0x20 || (v >= 0x7F && v <= 0x9F) || v == 0x2028 || v == 0x2029 {
                continue
            }
            out.unicodeScalars.append(scalar)
            count += 1
        }
        let trimmed = out.trimmingCharacters(in: .whitespaces)
        return trimmed.isEmpty ? fallback : trimmed
    }

    /// 回页面的那一句。扫到了 error 是 ""；没扫到 text 是 ""；两样都空按 failed。页面没注册 __evcScan（老界面）时
    /// 什么也不做。
    public static func doneScript(id: String, text: String, error: String) -> String {
        var err = cleanError(error)
        let body = err.isEmpty ? cleanText(text) : ""
        if err.isEmpty && body.isEmpty {
            err = failed
        }
        return "window.__evcScan&&window.__evcScan.done&&window.__evcScan.done.apply(null,"
            + JSONText.encode([cleanId(id), body, err] as [Any]) + ")"
    }
}

/// 扫码界面上的字（页面翻译好的）：标题、提示、取消，t489u 加一直认不出时的那一句 tip。
public struct ScanLabels: Equatable {
    public var title: String
    public var hint: String
    public var cancel: String
    public var tip: String

    public init(title: String, hint: String, cancel: String, tip: String = ScanRules.tipFallback) {
        self.title = title
        self.hint = hint
        self.cancel = cancel
        self.tip = tip
    }

    /// labelsJson = {"title","hint","cancel","tip"}。坏的、太长的、没传的用默认的字。
    public static func parse(_ json: String) -> ScanLabels {
        var raw: [String: Any] = [:]
        if json.utf8.count <= ScanRules.labelsJsonMax, let data = json.data(using: .utf8),
           let object = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any] {
            raw = object
        }
        func pick(_ key: String, _ fallback: String) -> String {
            return ScanRules.cleanLabel(raw[key] as? String ?? "", fallback: fallback)
        }
        return ScanLabels(title: pick("title", "Scan"), hint: pick("hint", ""), cancel: pick("cancel", "Cancel"),
                          tip: pick("tip", ScanRules.tipFallback))
    }
}

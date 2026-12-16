import Foundation

/// 扫描到的一台桩。iOS 拿不到蓝牙 MAC，`addr` 是系统给这台外设的 UUID 字符串。
public struct BridgeDevice: Equatable {
    public var name: String
    public var addr: String
    public var rssi: Int

    public init(name: String, addr: String, rssi: Int) {
        self.name = name
        self.addr = addr
        self.rssi = rssi
    }
}

/// 原生发给页面的事件，页面里统一由 `onBle(obj)` 接。和 Android 的七种一样（合并后多了 kind）。
public enum BridgeEvent: Equatable {
    case note(String)
    case page(String)
    case scan(Bool)
    case line(String)
    case devs([BridgeDevice])
    /// 一键配置导出（2.8.0）的结果。reason：成功是 ""，用户取消是 "cancel"，其余 "fail"。
    case export(ok: Bool, reason: String)
    /// 合并后（AC06 + M01）：连上后第一行状态认出来的类型，"ac06" 或 "m01"。
    case kind(String)

    public var object: [String: Any] {
        switch self {
        case .note(let text):
            return ["t": "note", "s": text]
        case .page(let name):
            return ["t": "page", "s": name]
        case .scan(let on):
            return ["t": "scan", "on": on]
        case .line(let text):
            return ["t": "line", "s": text]
        case .devs(let list):
            let rows: [[String: Any]] = list.map { ["name": $0.name, "addr": $0.addr, "rssi": $0.rssi] }
            return ["t": "devs", "list": rows]
        case .export(let ok, let reason):
            return ["t": "export", "ok": ok, "s": reason]
        case .kind(let which):
            return ["t": "kind", "s": which]
        }
    }

    public var json: String {
        return JSONText.encode(object)
    }

    /// 交给 evaluateJavaScript 的那一句。
    public var script: String {
        return "onBle(" + json + ")"
    }
}

public enum JSONText {
    /// 编成能直接写进 JavaScript 源码的 JSON。
    public static func encode(_ value: Any) -> String {
        guard JSONSerialization.isValidJSONObject(value),
              let data = try? JSONSerialization.data(withJSONObject: value, options: []),
              let text = String(data: data, encoding: .utf8) else {
            return "null"
        }
        // 这两个字符在旧的 JavaScript 里算换行，写在字符串里会报语法错。
        return text
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }
}

/// 页面调原生的方法。页面那头是 `window.EVC.xxx(...)`，由 evc-shim.js 转成 `{m: 名字, a: [参数]}`。
/// `loadGate` / `locale` / `mtu` / `appVersion` / `appBuild` / `h5Info` 要同步返回，在 evc-shim.js 里直接答，不到这里。
public enum BridgeCall: Equatable {
    case scan
    case stopScan
    case connect(String)
    case disconnect
    case send(String)
    case saveGate(address: String, pin: String)
    case linkFast(Bool)
    case heartbeatTime(Bool)
    case restart
    case pickFile
    /// 一键配置导出（2.8.0）：建议的文件名（已经过 ExportRules.fileName）和文件内容。
    case exportFile(name: String, text: String)
    /// 合并后：这次连的是哪种桩（选行首表）。认不出的按 AC06。
    case setProfile(ChargerKind)
    /// 界面皮肤切换时同步原生状态栏和安全区背景色（rgb 是 24 位颜色值，lightBar 为真时状态栏用深色字）。
    case setSystemBar(rgb: Int, lightBar: Bool)
    /// 云端固件（AC-33）：让原生 GET 一个地址。id 是页面自己编的，回调时原样带回；kind 是 "text" 或 "bin"。
    /// 地址合不合格在处理时用 CloudRules 查（不合格要回页面一个 "blocked"，所以这里不拦）。
    case cloudGet(id: String, url: String, kind: String)
    /// 联网充电桩（AC-69）：让原生 POST 一段 JSON 到 IOT V2 接口。地址合不合格在处理时用 IotRules 查
    /// （不合格回页面 "blocked"）。结果回 window.__evcIot.done(id, status, bodyText, error)。
    case iotPost(id: String, url: String, json: String)
    /// 扫码添加联网充电桩（t479u，ScanRules）：打开原生扫码界面。labels 是页面翻译好的字（已经过 ScanRules 收拾）。
    /// 结果回 window.__evcScan.done(id, text, error)。
    case scanQr(id: String, labels: ScanLabels)
    /// 收起还开着的扫码界面（只认正在扫的那个 id），回 cancel。
    case scanQrCancel(id: String)
    /// 界面热更新（H5Update.swift、App 的 H5Updater.swift）：查有没有新的界面包。结果回 window.__evcH5.onCheck。
    case h5Check
    /// 下载、核对、解压、切换刚查到的那个包。文件名不合规矩的在解析时就丢掉。
    case h5Download(file: String)
    case h5Cancel
    /// 重新加载页面，换成磁盘上已经切换好的那一份（会断开蓝牙）。
    case h5Apply
    /// 页面挂载好了报到一次；10 秒没报到壳会退回上一份界面。
    case h5Ready

    /// 一条命令能不能发：空的、带换行的不发。和 Java Bridge.send 一样。
    public static func sendable(_ text: String) -> Bool {
        if text.isEmpty {
            return false
        }
        for scalar in text.unicodeScalars where scalar.value == 0x0A || scalar.value == 0x0D {
            return false
        }
        return true
    }

    /// 解析 WKScriptMessage.body。不认识的、参数不对的返回 nil。
    public static func parse(_ body: Any?) -> BridgeCall? {
        guard let dict = body as? [String: Any], let name = dict["m"] as? String else {
            return nil
        }
        let args = dict["a"] as? [Any] ?? []
        func text(_ index: Int) -> String? {
            return index < args.count ? args[index] as? String : nil
        }
        func flag(_ index: Int) -> Bool {
            guard index < args.count else {
                return false
            }
            if let value = args[index] as? Bool {
                return value
            }
            if let value = args[index] as? NSNumber {
                return value.boolValue
            }
            return false
        }
        switch name {
        case "scan":
            return .scan
        case "stopScan":
            return .stopScan
        case "connect":
            guard let address = text(0) else {
                return nil
            }
            return .connect(address)
        case "disconnect":
            return .disconnect
        case "send":
            guard let command = text(0), sendable(command) else {
                return nil
            }
            return .send(command)
        case "saveGate":
            guard let address = text(0), !address.isEmpty else {
                return nil
            }
            return .saveGate(address: address, pin: text(1) ?? "")
        case "linkFast":
            return .linkFast(flag(0))
        case "heartbeatTime":
            return .heartbeatTime(flag(0))
        case "restart":
            return .restart
        case "pickFile":
            return .pickFile
        case "setProfile":
            return .setProfile(text(0) == "m01" ? .m01 : .ac06)
        case "setSystemBar":
            guard let hex = text(0), let rgb = SystemBarRules.parseHex(hex) else {
                return nil
            }
            return .setSystemBar(rgb: rgb, lightBar: flag(1))
        case "exportFile":
            guard let content = text(1), !content.isEmpty, content.utf8.count <= ExportRules.maxBytes else {
                return nil
            }
            return .exportFile(name: ExportRules.fileName(text(0) ?? ""), text: content)
        case "cloudGet":
            guard let id = text(0), let url = text(1), let kind = text(2) else {
                return nil
            }
            return .cloudGet(id: id, url: url, kind: kind)
        case "iotPost":
            guard let id = text(0), let url = text(1), let json = text(2) else {
                return nil
            }
            return .iotPost(id: id, url: url, json: json)
        case "scanQr":
            guard let id = text(0) else {
                return nil
            }
            return .scanQr(id: ScanRules.cleanId(id), labels: ScanLabels.parse(text(1) ?? ""))
        case "scanQrCancel":
            guard let id = text(0) else {
                return nil
            }
            return .scanQrCancel(id: ScanRules.cleanId(id))
        case "h5Check":
            return .h5Check
        case "h5Download":
            guard let file = text(0), H5UpdateRules.parseName(file) != nil else {
                return nil
            }
            return .h5Download(file: file)
        case "h5Cancel":
            return .h5Cancel
        case "h5Apply":
            return .h5Apply
        case "h5Ready":
            return .h5Ready
        default:
            return nil
        }
    }
}

/// 界面皮肤切换时的颜色参数校验（只认 #RRGGBB 六位十六进制，和 Android MainActivity.parseHexColor 一致）。
public enum SystemBarRules {
    public static func parseHex(_ text: String) -> Int? {
        let scalars = Array(text.unicodeScalars)
        guard scalars.count == 7, scalars[0].value == 0x23 else {
            return nil
        }
        var out = 0
        for scalar in scalars.dropFirst() {
            let v = scalar.value
            let digit: Int
            if v >= 0x30 && v <= 0x39 {
                digit = Int(v - 0x30)
            } else if v >= 0x41 && v <= 0x46 {
                digit = Int(v - 0x41) + 10
            } else if v >= 0x61 && v <= 0x66 {
                digit = Int(v - 0x61) + 10
            } else {
                return nil
            }
            out = (out << 4) | digit
        }
        return out
    }
}

/// 一键配置导出的文件名和大小。和 Android 的 MainActivity.exportName 同一套规则。
public enum ExportRules {
    public static let defaultName = "evcity-ac06-oneclick.json"
    public static let maxBytes = 2 * 1024 * 1024

    /// 去掉路径和控制字符、文件系统不收的字符，最长 80 个字符，没有就用默认名，结尾补 .json。
    public static func fileName(_ name: String) -> String {
        var base = name
        if let slash = base.lastIndex(where: { $0 == "/" || $0 == "\\" }) {
            base = String(base[base.index(after: slash)...])
        }
        let banned: Set<Character> = [":", "*", "?", "\"", "<", ">", "|"]
        var out = ""
        for ch in base where out.count < 80 {
            if banned.contains(ch) || ch.unicodeScalars.contains(where: { $0.value < 0x20 || $0.value == 0x7F }) {
                continue
            }
            out.append(ch)
        }
        var clean = out.trimmingCharacters(in: .whitespaces)
        if clean.isEmpty || clean.hasPrefix(".") {
            clean = defaultName
        }
        if !clean.lowercased().hasSuffix(".json") {
            clean += ".json"
        }
        return clean
    }
}

/// 云端固件（AC-33）的联网限制：只能 GET 固件服务器 /files/ 下面的东西，免得这个桥变成任意联网接口。
/// 和 Android 的 MainActivity.cloudUrl 同一套规则。
public enum CloudRules {
    public static let host = "ftp.evcity.cc"
    public static let port = 8088
    public static let pathPrefix = "/files/"
    /// 响应体上限（text 和 bin 一样），超过就中止，按 "too large" 回页面。
    public static let maxBytes = 1024 * 1024
    /// 没连上（没收到响应头）等多久、收数据中途停多久算超时，秒。
    public static let connectTimeout: TimeInterval = 10
    public static let readTimeout: TimeInterval = 20

    /// 合格就返回可以直接请求的 URL，否则 nil。
    /// 要求：http（小写开头，和 Android 一样）、主机和端口对得上、不带用户名密码、路径以 /files/ 开头、路径里（解码前后）都没有 ".."、没有反斜杠。
    public static func url(_ text: String) -> URL? {
        if text.isEmpty || text.utf8.count > 2048 || !text.hasPrefix("http://") || text.contains("\\") {
            return nil
        }
        for scalar in text.unicodeScalars where scalar.value <= 0x20 || scalar.value == 0x7F {
            return nil
        }
        guard let parts = URLComponents(string: text),
              parts.scheme == "http",
              parts.host == host,
              parts.port == port,
              parts.user == nil,
              parts.password == nil,
              parts.percentEncodedPath.hasPrefix(pathPrefix),
              !parts.percentEncodedPath.contains(".."),
              !parts.path.contains(".."),
              !parts.path.contains("\\") else {
            return nil
        }
        return parts.url
    }

    public static func allowed(url text: String) -> Bool {
        return url(text) != nil
    }

    /// 回页面的那两句 JavaScript。页面没注册 window.__evcCloud（旧界面）时什么也不做。
    public static func doneScript(id: String, status: Int, base64: String, error: String) -> String {
        return "window.__evcCloud&&window.__evcCloud.done&&window.__evcCloud.done.apply(null,"
            + JSONText.encode([id, status, base64, error] as [Any]) + ")"
    }

    public static func progScript(id: String, done: Int, total: Int) -> String {
        return "window.__evcCloud&&window.__evcCloud.prog&&window.__evcCloud.prog.apply(null,"
            + JSONText.encode([id, done, total] as [Any]) + ")"
    }
}

/// 联网充电桩（AC-69）和远程升级（AC-71）的联网限制：只能 POST 到远程 OCPP 的 IOT V2 接口这一个地址（和
/// ui/src/iot.js 的 IOT_API_ALLOWED、Android 的 MainActivity.IOT_ALLOWED 一致），免得这个桥变成任意联网接口。
/// 明文 HTTP：Info.plist 的 ATS 给 ocpp.evcity.cc 开了例外。
public enum IotRules {
    public static let allowed = [
        "http://ocpp.evcity.cc:8896/api",
    ]
    /// 请求体、响应体上限（字节）。
    public static let maxRequest = 4096
    public static let maxBytes = 256 * 1024
    public static let connectTimeout: TimeInterval = 10
    public static let readTimeout: TimeInterval = 15

    /// 合格就返回可以直接请求的 URL，否则 nil。要求：和 allowed 里的某一个逐字相同，http、端口 8896、路径 /api，
    /// 不带用户名、查询串、片段。
    public static func url(_ text: String) -> URL? {
        guard allowed.contains(text),
              let parts = URLComponents(string: text),
              parts.scheme == "http",
              parts.host != nil,
              parts.port == 8896,
              parts.user == nil,
              parts.password == nil,
              parts.query == nil,
              parts.fragment == nil,
              parts.percentEncodedPath == "/api" else {
            return nil
        }
        return parts.url
    }

    /// 请求体能不能发：非空、不超过 maxRequest 字节。
    public static func bodyOk(_ json: String) -> Bool {
        let size = json.utf8.count
        return size > 0 && size <= maxRequest
    }

    /// 回页面的那一句 JavaScript。页面没注册 window.__evcIot（旧界面）时什么也不做。
    public static func doneScript(id: String, status: Int, text: String, error: String) -> String {
        return "window.__evcIot&&window.__evcIot.done&&window.__evcIot.done.apply(null,"
            + JSONText.encode([id, status, text, error] as [Any]) + ")"
    }
}

/// 记住的管理员密码。对应 Android 的 SharedPreferences "evc_gate"：6 位才存，否则删掉。
public enum GateRules {
    public static let storeName = "evc_gate"

    public static func apply(_ gate: inout [String: String], address: String, pin: String) {
        if address.isEmpty {
            return
        }
        if pin.count == 6 {
            gate[address] = pin
        } else {
            gate.removeValue(forKey: address)
        }
    }
}

/// 页面一开始就要同步拿到的东西。原生把它写成 `window.__evcInit = {...};` 放在 evc-shim.js 前面。
public struct ShimInit {
    public var locale: String
    public var gate: [String: String]
    public var mock: Bool
    public var nativeFilePicker: Bool
    /// 装着的 App 版本（CFBundleShortVersionString）和构建号（CFBundleVersion），evc-shim.js 的
    /// EVC.appVersion() / appBuild() 原样返回，首页底部和设置 → 关于显示。取不到就是空串。
    public var appVersion: String
    public var appBuild: String

    public init(locale: String, gate: [String: String], mock: Bool, nativeFilePicker: Bool,
                appVersion: String = "", appBuild: String = "") {
        self.locale = locale
        self.gate = gate
        self.mock = mock
        self.nativeFilePicker = nativeFilePicker
        self.appVersion = appVersion
        self.appBuild = appBuild
    }

    public var script: String {
        let object: [String: Any] = [
            "locale": locale,
            "gate": gate,
            "mock": mock,
            "nativeFilePicker": nativeFilePicker,
            "appVersion": appVersion,
            "appBuild": appBuild,
        ]
        return "window.__evcInit = " + JSONText.encode(object) + ";\n"
    }
}

/// 界面热更新要让页面同步拿到的东西（`EVC.h5Info()`）。原生把它写成 `window.__evcInit.h5 = {...};`，接在
/// ShimInit 那一句后面、evc-shim.js 前面。编译期开关 EVCH5HotUpdate 关着（或 Mock 模式）时不写这一句：
/// evc-shim.js 看不到 `__evcInit.h5` 就不挂 h5* 那六个方法，页面没有热更新这一步，行为和以前一样。
public struct H5ShimInit {
    /// 屏幕上这一页的修订号（内置的界面就是内置的修订号，按约定是 0）。
    public var rev: Int
    /// 这一页是不是热更新出来的（Application Support 的 h5/current/）。
    public var hot: Bool
    /// 这一页是这次运行里重新加载出来的（热更新后、退回后）：页面不再自动检查更新。
    public var reloaded: Bool
    /// 这一页是把起不来的那一份退回之后加载的。
    public var rolledBack: Bool

    public init(rev: Int, hot: Bool, reloaded: Bool, rolledBack: Bool) {
        self.rev = rev
        self.hot = hot
        self.reloaded = reloaded
        self.rolledBack = rolledBack
    }

    public var script: String {
        let object: [String: Any] = [
            "rev": rev,
            "src": hot ? "hot" : "builtin",
            "reloaded": reloaded,
            "rolledBack": rolledBack,
        ]
        return "window.__evcInit.h5 = " + JSONText.encode(object) + ";\n"
    }
}

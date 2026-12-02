import XCTest
@testable import EVCCore

/// 扫码添加联网充电桩（t479u）：ScanRules / ScanLabels / BridgeCall 的 scanQr、scanQrCancel。
/// 和 Android 的 tests/QrScanTest.java、页面的 ui/test/iot-scan-edit.test.mjs 是同一套规则。
final class ScanTests: XCTestCase {
    func testDoneScript() {
        XCTAssertEqual(ScanRules.doneScript(id: "s1", text: "A1B2C3", error: ""),
                       "window.__evcScan&&window.__evcScan.done&&window.__evcScan.done.apply(null,[\"s1\",\"A1B2C3\",\"\"])")
        XCTAssertEqual(ScanRules.doneScript(id: "s1", text: "ignored", error: "cancel"),
                       "window.__evcScan&&window.__evcScan.done&&window.__evcScan.done.apply(null,[\"s1\",\"\",\"cancel\"])")
        XCTAssertTrue(ScanRules.doneScript(id: "s1", text: "", error: "").hasSuffix("[\"s1\",\"\",\"failed\"])"))
        XCTAssertTrue(ScanRules.doneScript(id: "s1", text: "", error: "weird").hasSuffix("[\"s1\",\"\",\"failed\"])"))
        // 引号、换行、U+2028 不会把那一句 JavaScript 弄坏。
        let script = ScanRules.doneScript(id: "s\"1", text: "a\"b\nc\u{2028}d", error: "")
        XCTAssertFalse(script.contains("\u{2028}"))
        XCTAssertTrue(script.contains("\\u2028"))
        XCTAssertTrue(script.contains("a\\\"b\\nc"))
        for error in ["cancel", "denied", "nocamera", "busy", "failed"] {
            XCTAssertEqual(ScanRules.cleanError(error), error)
        }
    }

    func testCleanText() {
        XCTAssertEqual(ScanRules.cleanText(" EVC_A1B2C3 "), " EVC_A1B2C3 ")
        XCTAssertEqual(ScanRules.cleanText("a\u{0}b"), "ab")
        XCTAssertEqual(ScanRules.cleanText(String(repeating: "y", count: 5000)).count, ScanRules.textMax)
        XCTAssertEqual(ScanRules.cleanId(String(repeating: "x", count: 300)).count, ScanRules.idMax)
    }

    func testLabels() {
        let got = ScanLabels.parse("{\"title\":\" 扫码\\n添加 \",\"hint\":\"把二维码放进框里\",\"cancel\":\"取消\"}")
        XCTAssertEqual(got, ScanLabels(title: "扫码添加", hint: "把二维码放进框里", cancel: "取消"))
        XCTAssertEqual(ScanLabels.parse("not json"), ScanLabels(title: "Scan", hint: "", cancel: "Cancel"))
        XCTAssertEqual(ScanLabels.parse("{\"title\":5}").title, "Scan")
        // t489u：一直认不出时的那一句。页面传了用页面的，没传（老界面）用默认的英文，不会是空的。
        XCTAssertEqual(got.tip, ScanRules.tipFallback)
        XCTAssertEqual(ScanLabels.parse("{\"tip\":\" 离远一点 \"}").tip, "离远一点")
        XCTAssertEqual(ScanLabels.parse("{\"tip\":\"\"}").tip, ScanRules.tipFallback)
        XCTAssertFalse(ScanRules.tipFallback.isEmpty)
        XCTAssertLessThanOrEqual(ScanRules.tipFallback.count, ScanRules.labelMax)
        XCTAssertGreaterThan(ScanRules.slowTipSeconds, 0)
        XCTAssertEqual(ScanLabels.parse("{\"title\":\"" + String(repeating: "z", count: 500) + "\"}").title.count, ScanRules.labelMax)
        XCTAssertEqual(ScanLabels.parse(String(repeating: " ", count: 5000)).cancel, "Cancel")
    }

    func testBridgeParse() {
        XCTAssertEqual(BridgeCall.parse(["m": "scanQr", "a": ["s1", "{\"cancel\":\"取消\"}"]]),
                       .scanQr(id: "s1", labels: ScanLabels(title: "Scan", hint: "", cancel: "取消")))
        XCTAssertEqual(BridgeCall.parse(["m": "scanQr", "a": ["s1"]]),
                       .scanQr(id: "s1", labels: ScanLabels(title: "Scan", hint: "", cancel: "Cancel")))
        XCTAssertNil(BridgeCall.parse(["m": "scanQr", "a": []]))
        XCTAssertEqual(BridgeCall.parse(["m": "scanQrCancel", "a": ["s1"]]), .scanQrCancel(id: "s1"))
        XCTAssertNil(BridgeCall.parse(["m": "scanQrCancel", "a": [5]]))
    }
}

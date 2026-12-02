import AVFoundation
import EVCCore
import UIKit

/// 扫码添加联网充电桩（t479u）：全屏相机画面、中间一个取景框、上面一行标题、框下面一句提示、底部「取消」。
/// 用系统自带的 AVCaptureMetadataOutput 识别二维码（只认 .qr），不加第三方库。相机画面只在手机上识别，
/// 不存照片、不上传。识别到第一个非空的文本就结束。对应 Android 的 QrScanActivity。
/// 相机权限由 MainViewController 在用户点「扫码添加」时先要；这里只管开相机、识别、关相机。
final class QrScanner: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    /// 结束时调一次：扫到了 (文本, "")，否则 ("", 错误码)（ScanRules.cancel / noCamera / failed）。
    var onFinish: ((String, String) -> Void)?

    private let labels: ScanLabels
    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "evc.qr.session")
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private let dimLayer = CAShapeLayer()
    private let cornerLayer = CAShapeLayer()
    private let titleLabel = UILabel()
    private let hintLabel = UILabel()
    /// t489u：一直认不出时多写的一句（金色，在提示下面）。先藏着，ScanRules.slowTipSeconds 秒后显示。
    private let tipLabel = UILabel()
    private var tipTimer: Timer?
    private let cancelButton = UIButton(type: .system)
    private var finished = false
    private var failedToOpen = false
    private static let gold = UIColor(red: 0xF5 / 255.0, green: 0xC4 / 255.0, blue: 0, alpha: 1)

    init(labels: ScanLabels) {
        self.labels = labels
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) {
        return nil
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        return .lightContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        guard let device = AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input) else {
            // 没有相机（模拟器）、相机被占用或打不开：显示出来以后马上收起，交给页面写「打不开相机」。
            // 不在这里直接 dismiss：弹出动画还没走完时 dismiss 会被系统忽略。
            failedToOpen = true
            return
        }
        session.beginConfiguration()
        session.sessionPreset = .high
        session.addInput(input)
        let output = AVCaptureMetadataOutput()
        guard session.canAddOutput(output) else {
            session.commitConfiguration()
            failedToOpen = true
            return
        }
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        guard output.availableMetadataObjectTypes.contains(.qr) else {
            // t489u：这台设备的识别器不认二维码。原来照样开相机、什么也不认、一直没反应；现在按打不开相机收起。
            session.commitConfiguration()
            failedToOpen = true
            return
        }
        output.metadataObjectTypes = [.qr]
        session.commitConfiguration()
        // t489u：桩屏上的码只有 3–4 厘米见方，放大 2 倍，离 15–35 厘米就够大、也对得上焦；近处优先对焦。
        if (try? device.lockForConfiguration()) != nil {
            device.videoZoomFactor = max(1.0, min(2.0, device.activeFormat.videoMaxZoomFactor))
            if device.isAutoFocusRangeRestrictionSupported {
                device.autoFocusRangeRestriction = .near
            }
            if device.isFocusModeSupported(.continuousAutoFocus) {
                device.focusMode = .continuousAutoFocus
            }
            device.unlockForConfiguration()
        }

        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        view.layer.addSublayer(layer)
        previewLayer = layer

        dimLayer.fillRule = .evenOdd
        dimLayer.fillColor = UIColor(white: 0, alpha: 0.65).cgColor
        view.layer.addSublayer(dimLayer)
        cornerLayer.strokeColor = Self.gold.cgColor
        cornerLayer.fillColor = UIColor.clear.cgColor
        cornerLayer.lineWidth = 4
        cornerLayer.lineCap = .round
        view.layer.addSublayer(cornerLayer)

        titleLabel.text = labels.title
        titleLabel.textColor = Self.gold
        titleLabel.font = UIFont.boldSystemFont(ofSize: 18)
        titleLabel.textAlignment = .center
        titleLabel.numberOfLines = 0
        hintLabel.text = labels.hint
        hintLabel.textColor = .white
        hintLabel.font = UIFont.systemFont(ofSize: 15)
        hintLabel.textAlignment = .center
        hintLabel.numberOfLines = 0
        tipLabel.text = labels.tip
        tipLabel.textColor = Self.gold
        tipLabel.font = UIFont.systemFont(ofSize: 14)
        tipLabel.textAlignment = .center
        tipLabel.numberOfLines = 0
        tipLabel.isHidden = true
        cancelButton.setTitle(labels.cancel, for: .normal)
        cancelButton.setTitleColor(.white, for: .normal)
        cancelButton.titleLabel?.font = UIFont.systemFont(ofSize: 16)
        cancelButton.backgroundColor = .black
        cancelButton.layer.borderColor = Self.gold.cgColor
        cancelButton.layer.borderWidth = 1
        cancelButton.layer.cornerRadius = 14
        cancelButton.contentEdgeInsets = UIEdgeInsets(top: 12, left: 24, bottom: 12, right: 24)
        cancelButton.addTarget(self, action: #selector(onCancel), for: .touchUpInside)
        for item in [titleLabel, hintLabel, tipLabel, cancelButton] as [UIView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            titleLabel.topAnchor.constraint(equalTo: safe.topAnchor, constant: 24),
            titleLabel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            titleLabel.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            cancelButton.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -32),
            cancelButton.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            cancelButton.widthAnchor.constraint(greaterThanOrEqualToConstant: 200),
            hintLabel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            hintLabel.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            tipLabel.topAnchor.constraint(equalTo: hintLabel.bottomAnchor, constant: 10),
            tipLabel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            tipLabel.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
        ])
    }

    /// 取景框：可视区（安全区）里居中、边长是短边的 68%；提示放在框下面。
    private var frameRect: CGRect {
        let area = view.bounds.inset(by: view.safeAreaInsets)
        let side = min(area.width, area.height) * 0.68
        return CGRect(x: area.midX - side / 2, y: area.midY - side / 2 - 24, width: side, height: side)
    }
    private var hintTop: NSLayoutConstraint?

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
        let box = frameRect
        let dim = UIBezierPath(rect: view.bounds)
        dim.append(UIBezierPath(rect: box))
        dimLayer.path = dim.cgPath
        let arm = box.width * 0.12
        let corners = UIBezierPath()
        corners.move(to: CGPoint(x: box.minX, y: box.minY + arm))
        corners.addLine(to: CGPoint(x: box.minX, y: box.minY))
        corners.addLine(to: CGPoint(x: box.minX + arm, y: box.minY))
        corners.move(to: CGPoint(x: box.maxX - arm, y: box.minY))
        corners.addLine(to: CGPoint(x: box.maxX, y: box.minY))
        corners.addLine(to: CGPoint(x: box.maxX, y: box.minY + arm))
        corners.move(to: CGPoint(x: box.maxX, y: box.maxY - arm))
        corners.addLine(to: CGPoint(x: box.maxX, y: box.maxY))
        corners.addLine(to: CGPoint(x: box.maxX - arm, y: box.maxY))
        corners.move(to: CGPoint(x: box.minX + arm, y: box.maxY))
        corners.addLine(to: CGPoint(x: box.minX, y: box.maxY))
        corners.addLine(to: CGPoint(x: box.minX, y: box.maxY - arm))
        cornerLayer.path = corners.cgPath
        if hintTop == nil, hintLabel.superview != nil {
            let made = hintLabel.topAnchor.constraint(equalTo: view.topAnchor, constant: box.maxY + 20)
            made.isActive = true
            hintTop = made
        } else {
            hintTop?.constant = box.maxY + 20
        }
        if let connection = previewLayer?.connection, connection.isVideoOrientationSupported {
            connection.videoOrientation = Self.orientation(of: view.window?.windowScene?.interfaceOrientation)
        }
    }

    private static func orientation(of value: UIInterfaceOrientation?) -> AVCaptureVideoOrientation {
        switch value {
        case .landscapeLeft?:
            return .landscapeLeft
        case .landscapeRight?:
            return .landscapeRight
        case .portraitUpsideDown?:
            return .portraitUpsideDown
        default:
            return .portrait
        }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        guard previewLayer != nil else {
            return
        }
        sessionQueue.async { [session] in
            if !session.isRunning {
                session.startRunning()
            }
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if failedToOpen {
            finish(text: "", error: ScanRules.noCamera)
            return
        }
        tipTimer?.invalidate()
        tipTimer = Timer.scheduledTimer(withTimeInterval: ScanRules.slowTipSeconds, repeats: false) { [weak self] _ in
            guard let self = self, !self.finished else {
                return
            }
            self.tipLabel.isHidden = false
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        tipTimer?.invalidate()
        tipTimer = nil
        stopSession()
    }

    private func stopSession() {
        sessionQueue.async { [session] in
            if session.isRunning {
                session.stopRunning()
            }
        }
    }

    @objc private func onCancel() {
        finish(text: "", error: ScanRules.cancel)
    }

    /// 页面叫收起（scanQrCancel）：和点「取消」一样。
    func cancelFromPage() {
        finish(text: "", error: ScanRules.cancel)
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput metadataObjects: [AVMetadataObject],
                        from connection: AVCaptureConnection) {
        for object in metadataObjects {
            guard let code = object as? AVMetadataMachineReadableCodeObject, code.type == .qr,
                  let text = code.stringValue, !text.isEmpty else {
                continue
            }
            UINotificationFeedbackGenerator().notificationOccurred(.success)     // t489u：认到了振一下
            finish(text: text, error: "")
            return
        }
    }

    private func finish(text: String, error: String) {
        if finished {
            return
        }
        finished = true
        tipTimer?.invalidate()
        tipTimer = nil
        stopSession()
        let done = onFinish
        onFinish = nil
        // 不是弹出来的（不会发生，兜底）：直接回调。
        guard presentingViewController != nil else {
            done?(text, error)
            return
        }
        dismiss(animated: true) {
            done?(text, error)
        }
    }
}

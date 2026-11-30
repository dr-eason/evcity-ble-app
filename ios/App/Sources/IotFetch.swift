import EVCCore
import Foundation

/// 联网充电桩（AC-69）：页面的 `EVC.iotPost(id, url, json)` 落到这里。对应 Android 的 MainActivity.iotFetch。
///
/// - 只请求 IotRules.url 放行的地址（IOT V2 的 /api），别的直接回 "blocked"；请求体超过 4 KB 回 "too large"。
/// - POST JSON；不跟随重定向（3xx 原样回页面）；连接 10 秒、整个请求 15 秒超时。
/// - 响应体边收边累计，超过 256 KB 就取消，回 "too large"。
/// - 结果：`window.__evcIot.done(id, status, bodyText, error)`，status 0 是没拿到响应。
///
/// 所有状态都只在主线程上动：`post` / `cancelAll` 由主线程调，URLSession 的回调队列也设成主队列。
final class IotFetch: NSObject, URLSessionDataDelegate {
    private final class Job {
        let id: String
        var status = 0
        var body = Data()
        var reason: String?

        init(id: String) {
            self.id = id
        }
    }

    private let run: (String) -> Void
    private var session: URLSession?
    private var running: [Int: Job] = [:]

    init(run: @escaping (String) -> Void) {
        self.run = run
        super.init()
    }

    func post(id: String, url text: String, json: String) {
        guard let url = IotRules.url(text) else {
            done(id: id, status: 0, text: "", error: "blocked")
            return
        }
        guard IotRules.bodyOk(json) else {
            done(id: id, status: 0, text: "", error: "too large")
            return
        }
        let active: URLSession
        if let existing = session {
            active = existing
        } else {
            active = makeSession()
            session = active
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData,
                                 timeoutInterval: IotRules.readTimeout)
        request.httpMethod = "POST"
        request.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpBody = Data(json.utf8)
        let task = active.dataTask(with: request)
        running[task.taskIdentifier] = Job(id: id)
        task.resume()
    }

    /// 页面要重新加载了：在跑的都丢掉，不再回调。
    func cancelAll() {
        running.removeAll()
        session?.invalidateAndCancel()
        session = nil
    }

    private func makeSession() -> URLSession {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = IotRules.connectTimeout
        configuration.timeoutIntervalForResource = IotRules.readTimeout
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.urlCache = nil
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.waitsForConnectivity = false
        return URLSession(configuration: configuration, delegate: self, delegateQueue: OperationQueue.main)
    }

    private func done(id: String, status: Int, text: String, error: String) {
        run(IotRules.doneScript(id: id, status: status, text: text, error: error))
    }

    // MARK: URLSession 回调（主队列）

    /// 不跟随重定向：把 3xx 那个响应原样当结果。
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask,
                    didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard session === self.session, let job = running[dataTask.taskIdentifier] else {
            completionHandler(.cancel)
            return
        }
        job.status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if response.expectedContentLength > Int64(IotRules.maxBytes) {
            job.reason = "too large"
            completionHandler(.cancel)
            return
        }
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard session === self.session, let job = running[dataTask.taskIdentifier], job.reason == nil else {
            return
        }
        if job.body.count + data.count > IotRules.maxBytes {
            job.reason = "too large"
            dataTask.cancel()
            return
        }
        job.body.append(data)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard session === self.session, let job = running.removeValue(forKey: task.taskIdentifier) else {
            return
        }
        if let reason = job.reason {
            done(id: job.id, status: 0, text: "", error: reason)
            return
        }
        if let error = error as NSError? {
            done(id: job.id, status: 0, text: "", error: error.code == NSURLErrorTimedOut ? "timeout" : "network")
            return
        }
        done(id: job.id, status: job.status, text: String(decoding: job.body, as: UTF8.self), error: "")
    }
}

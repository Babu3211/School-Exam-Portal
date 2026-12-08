import XCTest
import WebKit
import Foundation

// A separate simulator logic-test target; no real login, data, network or
// production app startup. All requests are simulated by Apple's WebKit API.
final class IemisRuntimeTests: XCTestCase {
    @MainActor
    private func load(_ browser: ConnectorBrowser, path:String, html:String) async throws {
        let url = try XCTUnwrap(URL(string: "https://emis.cehrd.gov.np"+path))
        let response = try XCTUnwrap(HTTPURLResponse(url:url,statusCode:200,httpVersion:"HTTP/1.1",headerFields:[
            "Content-Type":"text/html; charset=utf-8",
            "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; form-action 'none'; base-uri 'none'"
        ]))
        browser.webView.frame = CGRect(x:0,y:0,width:390,height:844)
        browser.webView.loadSimulatedRequest(URLRequest(url:url),response:response,responseData:Data(html.utf8))
        for _ in 0..<200 {
            if browser.snapshot().ready { return }
            try await Task.sleep(nanoseconds:100_000_000)
        }
        XCTFail("Simulated local IEMIS page did not become ready")
        throw NSError(domain:"SMSSRuntime",code:1)
    }
    @MainActor
    private func read(_ browser:ConnectorBrowser,_ observation:[String:Any]) async -> ([String:Any]?,String?) {
        await withCheckedContinuation { continuation in
            browser.readVerifiedForm(observation) { grid,error in continuation.resume(returning:(grid,error)) }
        }
    }
    @MainActor
    private func arm(_ browser:ConnectorBrowser) async -> String? {
        await withCheckedContinuation { continuation in
            browser.armMarkObserver { error in continuation.resume(returning:error) }
        }
    }
    @MainActor
    private func capture(_ browser:ConnectorBrowser) async -> ([String:Any]?,String?) {
        await withCheckedContinuation { continuation in
            browser.captureObservedMarks("999990001") { grid,error in continuation.resume(returning:(grid,error)) }
        }
    }
    @MainActor
    func testOfflineMarksReaderAndScopeGuards() async throws {
        let browser=ConnectorBrowser(site:.iemis,resourceBundle:Bundle(for:IemisRuntimeTests.self))
        defer { browser.invalidate(); browser.webView.stopLoading() }
        let ctx=["schoolCode":"999990001","year":"2083","className":"6","term":"First Term","section":"All"]
        let html="""
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
        <input disabled value="999990001 | Synthetic School">
        <select id="ddlYear"><option>2083</option></select>
        <select id="ddlClass"><option>6</option></select>
        <select id="ddlTerm"><option>First Term</option></select>
        <select id="ddlSections"><option>All</option></select>
        <button>Load</button><table><thead><tr><th rowspan="2">Select</th><th rowspan="2">S.N</th>
        <th rowspan="2">Student Name</th><th rowspan="2">Regd. No.</th><th rowspan="2">Symbol No.</th>
        <th>English</th></tr><tr><th>Participation(20)</th></tr></thead>
        <tbody><tr><td><input type="checkbox"></td><td>1</td><td>Synthetic Student</td><td>12345</td><td>S1</td>
        <td><input type="number" max="20" value="8"></td></tr></tbody></table></body></html>
        """
        try await load(browser,path:"/marks",html:html)
        let valid:[String:Any]=["loadConfirmed":true,"route":"/marks","context":ctx]
        let (grid,error)=await read(browser,valid)
        XCTAssertNil(error)
        let data=try XCTUnwrap(grid)
        XCTAssertEqual(data["mode"] as? String,"marks")
        let rows=try XCTUnwrap(data["rows"] as? [[Any]])
        XCTAssertEqual(rows.first?[2] as? String,"12345")
        XCTAssertEqual(rows.first?[4] as? String,"8")
        var invalid=valid;invalid["loadConfirmed"]=false
        let (rejected1,err1)=await read(browser,invalid)
        XCTAssertNil(rejected1);XCTAssertNotNil(err1)
        invalid=valid;var bad=ctx;bad["className"]="7";invalid["context"]=bad
        let (rejected2,err2)=await read(browser,invalid)
        XCTAssertNil(rejected2);XCTAssertNotNil(err2)
        let armError=await arm(browser)
        XCTAssertNil(armError)
        // No real user Load: the private observer must refuse capture.
        let (noLoad,err3)=await capture(browser)
        XCTAssertNil(noLoad);XCTAssertNotNil(err3)
        browser.invalidate()
        let (stale,err4)=await read(browser,valid)
        XCTAssertNil(stale);XCTAssertNotNil(err4)
    }
    @MainActor
    func testNavigationAllowlist() {
        XCTAssertTrue(ConnectorBrowser.allowed(.iemis,URL(string:"https://emis.cehrd.gov.np/")))
        for url in ["http://emis.cehrd.gov.np/","https://emis.cehrd.gov.np.evil.example/","https://user@emis.cehrd.gov.np/","https://emis.cehrd.gov.np:444/"] {
            XCTAssertFalse(ConnectorBrowser.allowed(.iemis,URL(string:url)))
        }
    }
}

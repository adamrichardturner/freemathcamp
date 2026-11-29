import XCTest

/// Walks the installed app through the screens the App Store listing shows and
/// saves each one at the device's native resolution. Driven by capture.sh, which
/// passes (as TEST_RUNNER_ variables):
///   SHOTS_DIR       where to write <name>.png
///   SHOTS_EMAIL     the local screenshot learner (see apps/api/scripts/seed-screenshot-learner.ts)
///   SHOTS_PASSWORD
///   SHOTS_LESSON    the lesson to show, SHOTS_PRACTICE the one to practise (lesson titles: one on the course map, one in Today's plan)
final class ShotsUITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.freemathcamp.app")
  var env: [String: String] { ProcessInfo.processInfo.environment }

  override func setUp() {
    continueAfterFailure = false
    app.launch()
    signInIfNeeded()
  }

  func testLearn() { tab("Learn"); settle(); shot("learn") }

  func testCourse() { tab("Course"); settle(); shot("course") }

  func testLeagues() { tab("Leagues"); settle(); shot("leagues") }

  func testProgress() { tab("Progress"); settle(); shot("progress") }

  func testLesson() {
    // From the course map, as a learner browsing would.
    tab("Course")
    settle(2)
    let title = env["SHOTS_LESSON"] ?? "Equivalent Fractions"
    let row = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", title)).firstMatch
    for _ in 0..<30 where !(row.exists && row.isHittable) { app.swipeUp(velocity: .slow) }
    row.tap()
    // The lesson's body is web content that loads after the screen opens (slowly on a
    // busy Mac): wait for its text, not just a fixed time.
    let deadline = Date().addingTimeInterval(40)
    while Date() < deadline && app.webViews.staticTexts.count < 6 { settle(1) }
    settle(5)
    // The top of the lesson: its title, the idea in a sentence and the first visual.
    shot("lesson")
  }

  func testPractice() {
    // A card in Today's plan starts its practice straight away.
    tab("Learn")
    settle(2)
    let title = env["SHOTS_PRACTICE"] ?? "Fractions, Decimals & Percents"
    // Each card reads as one element whose label includes the lesson's title.
    let card = app.otherElements.matching(NSPredicate(format: "label CONTAINS %@", ", \(title),")).firstMatch
    for _ in 0..<10 where !(card.exists && card.isHittable) { app.swipeUp(velocity: .slow) }
    card.tap()
    settle(5)
    // Put the keyboard away so the problem has the screen: a tap on empty space
    // below the problem does it (the scroll view keeps taps only for controls).
    if app.keyboards.count > 0 {
      app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.42)).tap()
    }
    settle(2)
    shot("practice")
  }

  func testWelcome() {
    // The welcome tour's third step, where a new learner picks Path or Audit mode.
    tab("Settings")
    settle(2)
    let replay = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Replay the welcome tour")).firstMatch
    for _ in 0..<12 where !(replay.exists && replay.isHittable) { app.swipeUp(velocity: .slow) }
    replay.tap()
    XCTAssertTrue(app.staticTexts[ShotsUITests.tourOpens].waitForExistence(timeout: 10), "The tour opens")
    settle(2)
    shot("welcome-1")
    press("Next")
    settle(2)
    press("Next")
    XCTAssertTrue(app.staticTexts["Choose your path"].waitForExistence(timeout: 5), "The third step is the mode choice")
    settle(2)
    shot("welcome")
  }

  /// Not a store screen: walks a first-time learner through the welcome tour and
  /// checks it shows once. Runs only with SHOTS_TOUR=1, after clearing the
  /// learner's onboarded_at (it saves tour-*.png along the way).
  func testTour() throws {
    try XCTSkipUnless(env["SHOTS_TOUR"] == "1", "Set SHOTS_TOUR=1 to walk the welcome tour")
    XCTAssertTrue(app.staticTexts[ShotsUITests.tourOpens].waitForExistence(timeout: 15), "The tour opens on the lesson step")
    settle(2)
    shot("tour-1")
    press("Next")
    settle(2)
    shot("tour-2")
    // A swipe turns the page too.
    app.swipeLeft()
    XCTAssertTrue(app.staticTexts["Choose your path"].waitForExistence(timeout: 5), "Swiping reaches the mode choice")
    settle(2)
    let audit = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Audit mode")).firstMatch
    XCTAssertTrue(audit.exists, "Audit mode is offered")
    audit.tap()
    settle(3)
    shot("tour-3-audit")
    let path = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Path mode")).firstMatch
    path.tap()
    settle(3)
    shot("tour-3")
    press("Back")
    settle(2)
    press("Next")
    settle(2)
    press("Next")
    XCTAssertTrue(app.staticTexts["Friendly weekly leagues"].waitForExistence(timeout: 5), "Then the leagues")
    settle(2)
    shot("tour-4")
    // While iOS hasn't been asked about notifications, a last step explains them first.
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    if app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Next")).firstMatch.exists {
      press("Next")
      XCTAssertTrue(app.staticTexts["Keep your streak going"].waitForExistence(timeout: 5), "The reminders step")
      settle(2)
      shot("tour-5")
      press("Turn on reminders")
      for _ in 0..<6 {
        settle(1)
        for label in ["Don\u{2019}t Allow", "Don't Allow", "Allow"] where springboard.buttons[label].exists { springboard.buttons[label].tap() }
      }
    } else {
      press("Start learning")
    }
    settle(5)
    XCTAssertFalse(app.staticTexts["Friendly weekly leagues"].exists, "The tour closes")
    XCTAssertFalse(app.staticTexts[ShotsUITests.tourOpens].exists, "The tour doesn't open a second time")
    shot("tour-done")
    app.terminate()
    app.launch()
    settle(8)
    XCTAssertFalse(app.staticTexts[ShotsUITests.tourOpens].exists, "Nor after a relaunch")
  }

  /// The title of the tour's first step.
  static let tourOpens = "See the idea, then practise it"

  // MARK: - Helpers

  private func signInIfNeeded() {
    let existing = app.buttons["I already have an account"]
    guard existing.waitForExistence(timeout: 20) else { return }
    existing.tap()
    let email = app.textFields.firstMatch
    XCTAssertTrue(email.waitForExistence(timeout: 5))
    // The Duo simulator's keyboard sometimes misses the first keystrokes: retype until it sticks.
    let address = env["SHOTS_EMAIL"] ?? ""
    for _ in 0..<4 where (email.value as? String) != address {
      email.tap()
      settle(1)
      let current = (email.value as? String) ?? ""
      if !current.isEmpty { email.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: current.count + 2)) }
      email.typeText(address)
    }
    let password = app.secureTextFields.firstMatch
    password.tap()
    password.typeText(env["SHOTS_PASSWORD"] ?? "")
    app.buttons["Sign in"].firstMatch.tap()
    // iOS may offer to save the password, or ask about notifications, the first
    // time: decline whatever comes up until the tabs show.
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let deadline = Date().addingTimeInterval(40)
    while Date() < deadline && !(app.tabBars.firstMatch.exists || app.buttons["Learn"].exists || app.staticTexts[ShotsUITests.tourOpens].exists) {
      for label in ["Not Now", "Don't Allow", "Not now"] {
        if app.buttons[label].exists { app.buttons[label].tap() }
        if springboard.buttons[label].exists { springboard.buttons[label].tap() }
      }
      settle(1)
    }
    XCTAssertTrue(app.tabBars.firstMatch.exists || app.buttons["Learn"].exists || app.staticTexts["Choose your path"].exists, "Signed in")
    settle(3)
  }

  /// Taps the first button whose label has `label` in it (a button's label may carry its icon's too).
  private func press(_ label: String) {
    let el = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
    XCTAssertTrue(el.waitForExistence(timeout: 5), "\(label) is there")
    el.tap()
  }

  private func tab(_ name: String) {
    let bar = app.tabBars.buttons[name]
    if bar.waitForExistence(timeout: 8) { bar.tap() } else { app.buttons[name].firstMatch.tap() }
    // Back to the top of the tab, in case an earlier run left it scrolled.
    if bar.exists { bar.tap() }
  }

  private func settle(_ seconds: TimeInterval = 3) {
    _ = XCTWaiter.wait(for: [XCTestExpectation(description: "settle")], timeout: seconds)
  }

  private func shot(_ name: String) {
    let dir = env["SHOTS_DIR"] ?? NSTemporaryDirectory()
    let png = XCUIScreen.main.screenshot().pngRepresentation
    let url = URL(fileURLWithPath: dir).appendingPathComponent("\(name).png")
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    XCTAssertNoThrow(try png.write(to: url))
  }
}

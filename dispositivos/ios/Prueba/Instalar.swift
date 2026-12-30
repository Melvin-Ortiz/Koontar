import XCTest

final class Instalar: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let inicio = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var n = 0

  func foto(_ nombre: String) {
    n += 1
    let d = XCUIScreen.main.screenshot().pngRepresentation
    let f = "/tmp/fotos/ios-\(ProcessInfo.processInfo.environment["MODELO"] ?? "x")-\(String(format: "%02d", n))-\(nombre).png"
    try? FileManager.default.createDirectory(atPath: "/tmp/fotos", withIntermediateDirectories: true)
    try? d.write(to: URL(fileURLWithPath: f))
  }
  func ver(_ a: XCUIApplication, _ que: String) { print("ARBOL \(que)\n\(a.debugDescription.prefix(9000))\nFIN \(que)") }
  func busca(_ a: XCUIApplication, _ textos: [String], _ espera: TimeInterval = 6) -> XCUIElement? {
    let p = NSPredicate(format: textos.map { _ in "label CONTAINS[c] %@ OR identifier CONTAINS[c] %@" }.joined(separator: " OR "), argumentArray: textos.flatMap { [$0, $0] })
    let limite = Date().addingTimeInterval(espera)
    while Date() < limite {
      for tipo in [XCUIElement.ElementType.button, .cell, .switch, .link, .textField, .secureTextField, .icon, .staticText, .other] {
        let q = a.descendants(matching: tipo).matching(p)
        if let e = q.allElementsBoundByIndex.first(where: { $0.exists && $0.isHittable }) { return e }
      }
      usleep(400_000)
    }
    return nil
  }
  @discardableResult func toca(_ a: XCUIApplication, _ textos: [String], _ espera: TimeInterval = 6) -> Bool {
    guard let e = busca(a, textos, espera) else { print("NO ESTA \(textos)"); return false }
    print("TOCA \(textos) -> \(e.elementType.rawValue) \(e.label)")
    e.tap(); usleep(900_000); return true
  }

  func testInstalar() throws {
    continueAfterFailure = true
    safari.launch()
    sleep(2)
    XCUIDevice.shared.system.open(URL(string: "http://localhost:5999/")!)
    sleep(9); foto("safari-inicio")
    XCUIDevice.shared.system.open(URL(string: "http://localhost:5999/instalar")!)
    sleep(5); foto("safari-instalar")
    if !toca(safari, ["ShareButton", "Compartir"], 3) {
      ver(safari, "safari")
      toca(safari, ["PageFormatMenuButton", "MoreMenuButton", "Más", "Menú"], 4); foto("menu")
      if !toca(safari, ["ShareButton", "Compartir"], 4) { ver(safari, "menu") }
    }
    sleep(2); foto("compartir")
    var hay = false
    for _ in 0..<5 {
      if toca(safari, ["Agregar a Inicio", "Agregar a la pantalla", "Añadir a pantalla"], 2) { hay = true; break }
      safari.swipeUp(); sleep(1)
    }
    if !hay { toca(safari, ["Ver más", "Más"], 2); foto("mas"); hay = toca(safari, ["Agregar a Inicio"], 3) }
    if !hay { ver(safari, "compartir") }
    sleep(2); foto("agregar"); 
    if !toca(safari, ["Agregar", "Añadir"], 4) { ver(safari, "agregar"); toca(inicio, ["Agregar"], 3) }
    sleep(3); XCUIDevice.shared.press(.home); sleep(2); foto("pantalla-inicio")
    var icono = inicio.icons["Koontar"]
    for _ in 0..<3 where !(icono.exists && icono.isHittable) { inicio.swipeLeft(); sleep(1); icono = inicio.icons["Koontar"] }
    XCTAssert(icono.exists, "no se instaló")
    guard icono.exists else { ver(inicio, "inicio"); return }
    foto("icono"); icono.tap(); usleep(350_000); foto("abriendo-1"); usleep(500_000); foto("abriendo-2")
    sleep(8); foto("instalada")
    let web = ["com.apple.webapp", "com.apple.WebKit.PushBundle"].map { XCUIApplication(bundleIdentifier: $0) }.first { $0.state == .runningForeground } ?? inicio
    print("APP WEB \(web.state.rawValue) \(web)"); ver(web, "instalada")
  }
}

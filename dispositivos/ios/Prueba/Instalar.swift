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

  /** Un botón con ese nombre exacto: la página también dice Compartir. */
  @discardableResult func boton(_ a: XCUIApplication, _ textos: [String], _ espera: TimeInterval = 5) -> Bool {
    let limite = Date().addingTimeInterval(espera)
    while Date() < limite {
      for t in textos {
        for q in [a.buttons, a.cells, a.menuItems, a.collectionViews.buttons, a.staticTexts] {
          if let e = q.matching(NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@", t, t)).allElementsBoundByIndex.last(where: { $0.exists && $0.isHittable }) {
            print("BOTON \(t) \(e.elementType.rawValue) \(e.frame)"); e.tap(); usleep(1_200_000); return true
          }
        }
      }
      usleep(400_000)
    }
    print("SIN BOTON \(textos)"); return false
  }

  func hoja() -> Bool { return self.safari.otherElements["ActivityListView"].exists || self.safari.cells.matching(NSPredicate(format: "label CONTAINS[c] 'Copiar' OR label CONTAINS[c] 'Agregar a'")).firstMatch.exists }
  func agregar(_ url: String, _ nombre: String) {
    XCUIDevice.shared.system.open(URL(string: url)!); sleep(25); foto(nombre)
    for _ in 0..<4 {
      if hoja() { break }
      if !boton(safari, ["ShareButton"], 1) { boton(safari, ["MoreMenuButton", "Más", "More"], 3); boton(safari, ["Compartir", "Share"], 3) }
      for _ in 0..<12 { if hoja() { break }; sleep(1) }
      sleep(2)
    }
    var hay = false
    for _ in 0..<4 { if boton(safari, ["Agregar a Inicio"], 2) { hay = true; break }; safari.swipeUp(); sleep(1) }
    if !hay { boton(safari, ["Ver más"], 2); safari.swipeUp(); hay = boton(safari, ["Agregar a Inicio"], 3) }
    for k in 1...4 { sleep(4); foto("\(nombre)-agregar\(k)") }
    boton(safari, ["Agregar", "Añadir"], 4); sleep(3); XCUIDevice.shared.press(.home); sleep(3); foto("\(nombre)-inicio"); inicio.swipeLeft(); sleep(2); foto("\(nombre)-inicio2")
  }
  func testIcono() throws {
    continueAfterFailure = true
    safari.launch(); sleep(2)
    agregar("https://koontar.vercel.app/entrar", "vivo")
    agregar("http://localhost:5999/instalar", "local")
    agregar("https://koontar.vercel.app/entrar", "vivo2")
  }
}

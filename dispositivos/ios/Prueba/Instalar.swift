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

  func testInstalar() throws {
    continueAfterFailure = true
    safari.launch()
    sleep(2)
    XCUIDevice.shared.system.open(URL(string: "http://localhost:5999/")!)
    sleep(20); foto("safari-inicio")
    XCUIDevice.shared.system.open(URL(string: "http://localhost:5999/instalar")!)
    sleep(5); foto("safari-instalar")
    func hoja() -> Bool { return self.safari.otherElements["ActivityListView"].exists || self.safari.cells.matching(NSPredicate(format: "label CONTAINS[c] 'Copiar' OR label CONTAINS[c] 'Agregar a'")).firstMatch.exists }
    for intento in 0..<4 {
      if hoja() { break }
      if !boton(safari, ["ShareButton"], 1) {
        boton(safari, ["MoreMenuButton", "Más", "More"], 3); foto("menu\(intento)")
        boton(safari, ["Compartir", "Share"], 3)
      }
      for _ in 0..<12 { if hoja() { break }; sleep(1) }
      sleep(2); foto("compartir\(intento)")
    }
    ver(safari, "tras-compartir")
    var hay = false
    for _ in 0..<5 {
      if boton(safari, ["Agregar a Inicio", "Agregar a pantalla de inicio", "Añadir a pantalla de inicio"], 2) { hay = true; break }
      safari.swipeUp(); sleep(1)
    }
    if !hay { boton(safari, ["Ver más"], 2); foto("mas"); safari.swipeUp(); hay = boton(safari, ["Agregar a Inicio"], 3) }
    if !hay { ver(safari, "compartir") }
    sleep(2); sleep(12); foto("agregar"); 
    if !boton(safari, ["Agregar", "Añadir"], 4) { ver(safari, "agregar"); boton(inicio, ["Agregar"], 3) }
    sleep(3); XCUIDevice.shared.press(.home); sleep(2); foto("pantalla-inicio")
    var icono = inicio.icons["Koontar"]
    for _ in 0..<3 where !(icono.exists && icono.isHittable) { inicio.swipeLeft(); sleep(1); icono = inicio.icons["Koontar"] }
    XCTAssert(icono.exists, "no se instaló")
    guard icono.exists else { ver(inicio, "inicio"); return }
    foto("icono"); icono.tap(); usleep(350_000); foto("abriendo-1"); usleep(500_000); foto("abriendo-2")
    for k in 1...6 { sleep(6); foto("abriendo-lento\(k)"); if XCUIApplication(bundleIdentifier: "com.apple.webapp").buttons["Encender notificaciones"].exists { break } }; sleep(2); foto("instalada")
    var web = inicio
    for id in ["com.apple.webapp", "com.apple.WebAppRuntime", "com.apple.mobilesafari"] {
      let a = XCUIApplication(bundleIdentifier: id)
      print("ESTADO \(id) \(a.state.rawValue)")
      if a.state == .runningForeground { web = a; break }
    }
    ver(web, "instalada")
    if !boton(web, ["Encender notificaciones"], 60) { ver(web, "sin hoja") }
    sleep(2); foto("permiso"); if !boton(inicio, ["Permitir", "Allow"], 15) { ver(inicio, "sin permiso") }; sleep(3); foto("encendidas"); sleep(5); foto("encendidas2")
    XCUIDevice.shared.press(.home); sleep(2)
    let _ = try? String(contentsOf: URL(string: "http://localhost:5999/__enviar")!)
    sleep(4); foto("llego"); sleep(8); foto("llego2")
    if !toca(inicio, ["Visa corta", "Así te avisa"], 6) {
      let c = inicio.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0)); c.press(forDuration: 0.1, thenDragTo: inicio.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.9))); sleep(2); foto("centro")
      if !toca(inicio, ["Visa corta", "Así te avisa"], 6) { ver(inicio, "centro") }
    }
    sleep(7); foto("tras-tocar")
    web.activate(); sleep(4); foto("vuelve")
    boton(web, ["Volver"], 3); boton(web, ["Inicio"], 3); sleep(3)
    if toca(web, ["500 de comida", "Anótalo", "Anotar"], 6) { sleep(3); let e = web.textViews.firstMatch; if e.exists { e.tap() } else { toca(web, ["Escribe"], 2) }; sleep(2); foto("teclado"); if web.keyboards.count > 0 { e.typeText("500 de comida y 200 de pasaje"); sleep(3); foto("teclado-escrito") } }
    XCUIDevice.shared.orientation = .landscapeLeft; sleep(3); foto("acostada"); XCUIDevice.shared.orientation = .portrait; sleep(2)
    boton(web, ["Volver"], 3); if boton(web, ["Movimientos"], 4) { sleep(3); let b = web.textFields.firstMatch; if b.exists { b.tap(); sleep(3); foto("buscar") } }
  }
}

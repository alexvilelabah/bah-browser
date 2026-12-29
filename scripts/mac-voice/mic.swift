// Só para o teste: um programa mínimo que pede o microfone. Se nem com ele a pergunta aparece, o problema é da máquina.
import AppKit
import AVFoundation
let app = NSApplication.shared
app.setActivationPolicy(.regular)
AVCaptureDevice.requestAccess(for: .audio) { ok in print("resposta: \(ok)"); exit(0) }
DispatchQueue.main.asyncAfter(deadline: .now() + 25) { print("ninguém respondeu em 25 s"); exit(0) }
app.run()

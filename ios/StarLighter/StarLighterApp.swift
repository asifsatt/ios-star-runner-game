import SwiftUI

@main @MainActor
struct StarLighterApp: App {
    @Environment(\.scenePhase) private var phase
    private let game = GameController()

    var body: some Scene {
        WindowGroup {
            GameView(controller: game)
                .ignoresSafeArea()
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
                .defersSystemGestures(on: .all)
        }
        .onChange(of: phase) { newPhase in
            if newPhase != .active { game.pause() }
        }
    }
}

struct GameView: UIViewControllerRepresentable {
    let controller: GameController
    func makeUIViewController(context: Context) -> GameController { controller }
    func updateUIViewController(_ vc: GameController, context: Context) {}
}

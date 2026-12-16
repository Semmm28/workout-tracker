import SwiftUI

struct SetWeightField: View {
    @Binding var text: String
    let identifier: String
    let focus: FocusState<String?>.Binding
    @AppStorage("weightWheelHundredths") private var step = 5
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let selection = WeightWheels(text, step: step)
        VStack(spacing: 4) {
            ViewThatFits(in: .horizontal) {
                HStack { exact; Spacer(minLength: 8); precision }
                VStack { exact; precision }
            }
            HStack(spacing: 0) {
                Picker("Hele kilo’s", selection: Binding(get: { selection.kilos }, set: { kg in
                    focus.wrappedValue = nil
                    text = WeightWheels(text, step: step).setting(kilos: kg)
                })) {
                    Text("—").tag(-1)
                    ForEach(selection.wholeRange, id: \.self) { Text(String($0)).tag($0) }
                }.accessibilityIdentifier(identifier + "-whole").frame(maxWidth: .infinity).clipped()
                Text(",").font(.title2.bold()).accessibilityHidden(true)
                Picker("Decimalen in kilogram", selection: Binding(get: { selection.fraction }, set: { digits in
                    focus.wrappedValue = nil
                    text = WeightWheels(text, step: step).setting(fraction: digits)
                })) {
                    ForEach(selection.fractions, id: \.self) { Text($0).tag($0) }
                }
                .disabled(selection.kilos == 2000)
                .accessibilityIdentifier(identifier + "-fraction").frame(maxWidth: .infinity).clipped()
            }
            .pickerStyle(.wheel).labelsHidden().monospacedDigit()
            .frame(height: size.isAccessibilitySize ? 170 : 132).clipped().contentShape(Rectangle())
        }
    }

    private var exact: some View {
        HStack(spacing: 6) {
            TextField("Gewicht", text: $text)
                .keyboardType(.decimalPad).focused(focus, equals: identifier)
                .font(.headline).monospacedDigit().multilineTextAlignment(.center)
                .frame(minWidth: 88, minHeight: 44)
                .background(Color.secondary.opacity(0.13), in: RoundedRectangle(cornerRadius: 12))
                .accessibilityLabel("Gewicht in kilogram").accessibilityIdentifier(identifier)
            Text("kg").foregroundStyle(.secondary).fixedSize()
        }
    }

    private var precision: some View {
        Picker("Stapgrootte in kilogram", selection: $step) {
            Text("0,1").tag(10)
            Text("0,05").tag(5)
        }.pickerStyle(.segmented).frame(width: 132).accessibilityIdentifier(identifier + "-step")
    }
}

struct SaveSetLabel: View {
    let title: String
    let saving: Bool
    let saved: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Capsule().fill(saved ? Color.green : WorkoutStyle.accent)
                .scaleEffect(x: saving && !saved ? 0.9 : 1, y: saving && !saved ? 0.18 : 1)
            if saved {
                Label("Bewaard", systemImage: "checkmark").transition(.opacity)
            } else if saving {
                ProgressView().progressViewStyle(.linear).tint(.white).padding(.horizontal, 12)
                    .accessibilityLabel("Bewaren")
            } else {
                Text(title).padding(.horizontal, 12).padding(.vertical, 10)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 48)
        .font(.headline).foregroundStyle(WorkoutStyle.background)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.16), value: saving)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.16), value: saved)
    }
}

struct ExpandableSearch: ViewModifier {
    @Binding var text: String
    let prompt: String
    @State private var expanded = false
    @FocusState private var focused: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { toggle() } label: {
                        Image(systemName: expanded ? "xmark" : "magnifyingglass")
                    }.accessibilityLabel(expanded ? "Sluit zoeken" : prompt)
                }
            }
            .safeAreaInset(edge: .top, spacing: 0) {
                if expanded {
                    HStack {
                        Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                        TextField(prompt, text: $text).focused($focused)
                            .autocorrectionDisabled().submitLabel(.search)
                            .onAppear { focused = true }
                        if !text.isEmpty {
                            Button { text = "" } label: { Image(systemName: "xmark.circle.fill").frame(width: 44, height: 44) }
                                .accessibilityLabel("Wis zoekterm")
                        }
                    }
                    .padding(.horizontal, 14).frame(minHeight: 46)
                    .background(WorkoutStyle.surface, in: Capsule())
                    .padding(.horizontal).padding(.vertical, 6)
                    .transition(reduceMotion ? .opacity : .scale(scale: 0.12, anchor: .topTrailing).combined(with: .opacity))
                }
            }
    }
    private func toggle() {
        if expanded { focused = false; text = "" }
        withAnimation(reduceMotion ? nil : .spring(response: 0.32, dampingFraction: 0.86)) {
            expanded.toggle()
        }
    }
}

struct ConfirmRemoval: View {
    let name: String
    let message: String
    let remove: () -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var holding = false
    @State private var alternative = false
    @State private var completed = false
    private let duration = 1.1

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Image(systemName: "trash").font(.title).foregroundStyle(.red)
                Text("\(name) verwijderen?").font(.title3.bold())
                Text(message).foregroundStyle(.secondary)
                Text("Houd ingedrukt om te verwijderen")
                    .font(.headline).frame(maxWidth: .infinity, minHeight: 52).padding(.horizontal, 10)
                    .background(alignment: .leading) {
                        Color.red.opacity(0.75).scaleEffect(x: holding ? 1 : 0, anchor: .leading)
                            .animation(reduceMotion ? nil : holding ? .linear(duration: duration) : .easeOut(duration: 0.18), value: holding)
                    }
                    .background(Color.red.opacity(0.2)).clipShape(Capsule()).contentShape(Capsule())
                    .onLongPressGesture(minimumDuration: duration, maximumDistance: 24) {
                        commit()
                    } onPressingChanged: { holding = $0 }
                    .accessibilityAddTraits(.isButton).accessibilityAction { alternative = true }
                Button("Annuleer", role: .cancel) { dismiss() }.frame(minHeight: 44)
            }
            .multilineTextAlignment(.center).padding(24)
        }
        .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
        .preferredColorScheme(.dark)
        .confirmationDialog("Verwijderen?", isPresented: $alternative, titleVisibility: .visible) {
            Button("Verwijder \(name)", role: .destructive, action: commit)
        }
    }
    private func commit() {
        guard !completed else { return }
        completed = true
        dismiss()
        remove()
    }
}

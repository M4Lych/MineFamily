// MineFamily native mod: real LeviLauncher HUD buttons that control the add-on.
#include <pl/Mod.hpp>
#include <pl/ModMenu.hpp>
#include <jni.h>
#include <atomic>
#include <chrono>
#include <string>
#include <string_view>
#include <thread>

namespace {
constexpr const char *ModuleId = "minefamily.controls";
// Order matches ACTIONS in addon/BP/scripts/main.js
constexpr const char *Labels[] = {"Pups", "Mama", "Den", "Order", "Carry", "Stay", "Sleep"};
constexpr int KeyOne = 8; // Android KEYCODE_1; KEYCODE_8 = 15, KEYCODE_9 = 16
JavaVM *gVm = nullptr;
std::atomic<bool> gEnabled{true}, gSending{false};

// Injects key presses into our own app window (needs no Android permission)
void sendKeys(int action) {
    JNIEnv *env = nullptr;
    if (gVm->AttachCurrentThread(&env, nullptr) != JNI_OK) { gSending = false; return; }
    jclass cls = env->FindClass("android/app/Instrumentation");
    if (cls) {
        jobject inst = env->NewObject(cls, env->GetMethodID(cls, "<init>", "()V"));
        jmethodID send = env->GetMethodID(cls, "sendKeyDownUpSync", "(I)V");
        for (int key : {15, 16, KeyOne + action}) {
            env->CallVoidMethod(inst, send, key);
            if (env->ExceptionCheck()) { env->ExceptionClear(); break; }
            std::this_thread::sleep_for(std::chrono::milliseconds(130));
        }
    }
    gVm->DetachCurrentThread();
    gSending = false;
}

void press(int action) {
    static std::chrono::steady_clock::time_point last;
    auto now = std::chrono::steady_clock::now();
    // One tap can report several pointer events; act once
    if (!gEnabled || !gVm || now - last < std::chrono::milliseconds(600) || gSending.exchange(true)) return;
    last = now;
    std::thread(sendKeys, action).detach();
}
} // namespace

class MineFamily {
public:
    static MineFamily &instance() { static MineFamily mod; return mod; }
    MineFamily() : mSelf(*ll::mod::NativeMod::current()) {}
    bool load() { gVm = mSelf.getJavaVM(); return true; }
    bool enable() {
        bool ok = pl::modmenu::ModuleBuilder(ModuleId, "MineFamily Controls")
                      .modId(mSelf.getId())
                      .description("HUD buttons for the MineFamily add-on.")
                      .defaultEnabled(true)
                      .onToggle([](std::string_view, bool on) { gEnabled = on; })
                      .registerModule();
        for (int i = 0; i < 7; ++i) {
            ok &= pl::modmenu::ButtonBuilder("minefamily.button" + std::to_string(i), Labels[i])
                      .modId(mSelf.getId())
                      .moduleId(ModuleId)
                      .label(Labels[i])
                      .behavior(pl::modmenu::ButtonBehavior::Click)
                      .onEvent([](std::string_view id, pl::modmenu::ButtonEvent, float) { press(id.back() - '0'); })
                      .registerButton();
        }
        if (!ok) mSelf.getLogger().info("Some MineFamily buttons could not be registered");
        return true;
    }
    bool disable() {
        for (int i = 0; i < 7; ++i) pl::modmenu::unregisterButton("minefamily.button" + std::to_string(i));
        pl::modmenu::unregisterModule(ModuleId);
        return true;
    }
private:
    ll::mod::NativeMod &mSelf;
};
PL_REGISTER_MOD(MineFamily, MineFamily::instance())

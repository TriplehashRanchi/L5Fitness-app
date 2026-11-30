package expo.modules.ringermode

import android.content.Context
import android.media.AudioManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Tells the app whether the phone is on mute, so it can stay completely quiet. Needs no permission. */
class RingerModeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RingerMode")

    // True only on mute. Vibrate and ring both return false.
    Function("isSilent") {
      val audio = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      audio?.ringerMode == AudioManager.RINGER_MODE_SILENT
    }
  }
}

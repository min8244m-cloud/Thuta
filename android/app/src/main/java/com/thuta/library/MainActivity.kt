package com.thuta.library

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(NaraTtsPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}

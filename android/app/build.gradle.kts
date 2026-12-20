plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val stableStorePath = System.getenv("WONDER_KEYSTORE_FILE").orEmpty()
val stableStorePassword = System.getenv("WONDER_KEYSTORE_PASSWORD").orEmpty()
val stableKeyAlias = System.getenv("WONDER_KEY_ALIAS").orEmpty()
val stableKeyPassword = System.getenv("WONDER_KEY_PASSWORD").orEmpty()
val stableSigningReady = stableStorePath.isNotBlank() && stableStorePassword.isNotBlank() &&
    stableKeyAlias.isNotBlank() && stableKeyPassword.isNotBlank()

android {
    namespace = "com.wonder.navigation"
    compileSdk = 35

    signingConfigs {
        if (stableSigningReady) {
            create("wonderStable") {
                storeFile = file(stableStorePath)
                storePassword = stableStorePassword
                keyAlias = stableKeyAlias
                keyPassword = stableKeyPassword
            }
        }
    }

    defaultConfig {
        applicationId = "com.wonder.navigation"
        minSdk = 26
        targetSdk = 35
        val devBuildVersion = (project.findProperty("devBuildVersion") as String?) ?: "1.5.17"
        val devBuildCode = (project.findProperty("devBuildCode") as String?)?.toIntOrNull() ?: 10
        versionCode = devBuildCode
        versionName = "DEV BUILD v$devBuildVersion"
        val serverUrl = (project.findProperty("serverUrl") as String?) ?: ""
        buildConfigField("String", "SERVER_URL", "\"" + serverUrl + "\"")
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            if (stableSigningReady) signingConfig = signingConfigs.getByName("wonderStable")
        }
        release {
            isMinifyEnabled = false
            // Never disguise a debug-key build as a release. Without the owner's stable key,
            // release outputs remain unsigned and cannot replace an installed app.
            if (stableSigningReady) signingConfig = signingConfigs.getByName("wonderStable")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        buildConfig = true
    }
    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    implementation("com.google.android.material:material:1.12.0")
}

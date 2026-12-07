plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.wonder.navigation"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.wonder.navigation"
        minSdk = 26
        targetSdk = 35
        val devBuildVersion = (project.findProperty("devBuildVersion") as String?) ?: "1.5.0"
        val devBuildCode = (project.findProperty("devBuildCode") as String?)?.toIntOrNull() ?: 10
        versionCode = devBuildCode
        versionName = "DEV BUILD v$devBuildVersion"
        val serverUrl = (project.findProperty("serverUrl") as String?) ?: ""
        buildConfigField("String", "SERVER_URL", "\"" + serverUrl + "\"")
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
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

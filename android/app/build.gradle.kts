import groovy.json.JsonSlurper

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.compose.compiler)
    alias(libs.plugins.detekt)
}

val applicationPackage = "com.example.kanshi"
val applicationNameResource = "app_name"
val initialDataUrlResource = "initial_data_url"
fun latestInitialDataUrl(repository: String) =
    "https://github.com/u-kuro/$repository/releases/latest/download/initial_data.gzip"
val releaseRecord = JsonSlurper().parse(rootProject.file("../contracts/version/release.json")) as Map<*, *>
// The Rust libraries and Kotlin bindings, generated before Gradle runs.
val generatedCoreDirectory = rootProject.layout.projectDirectory.dir("target/kanshi-generated")

android {
    namespace = applicationPackage
    // Without the installed NDK named here, native libraries are packaged unstripped.
    ndkVersion = libs.versions.android.ndk.get()
    buildToolsVersion = libs.versions.android.build.tools.get()
    // Compose 1.13 needs the 37.1 platform.
    compileSdk {
        version = release(37) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        applicationId = applicationPackage
        minSdk = 24
        targetSdk = 37
        versionCode = releaseRecord["release_number"] as Int
        versionName = releaseRecord["release_label"] as String
    }

    buildTypes {
        // The test identity installs beside the existing Kanshi.
        debug {
            applicationIdSuffix = ".next"
            resValue("string", applicationNameResource, "Kanshi Next")
            // Test data comes from this repository until the rewrite takes over the public address.
            resValue("string", initialDataUrlResource, latestInitialDataUrl("kanshi-rewrite"))
        }
        release {
            resValue("string", applicationNameResource, "Kanshi")
            resValue("string", initialDataUrlResource, latestInitialDataUrl("Kanshi-Anime-Recommender"))
        }
    }

    buildFeatures {
        compose = true
        resValues = true
        buildConfig = true
    }

    sourceSets {
        getByName("main") {
            kotlin.directories.add(generatedCoreDirectory.dir("kotlin").asFile.path)
            jniLibs.directories.add(generatedCoreDirectory.dir("jniLibs").asFile.path)
        }
    }
}

detekt {
    buildUponDefaultConfig = true
    config.setFrom(rootProject.file("detekt.yml"))
}

dependencies {
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.coil.compose)
    // Coil has no way to reach the network without one of its network artifacts.
    implementation(libs.coil.network.okhttp)
    implementation(libs.activity.compose)
    implementation(libs.browser)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.lifecycle.runtime.compose)
    // The generated UniFFI bindings call the Rust libraries through JNA.
    implementation(variantOf(libs.jna) { artifactType("aar") })
}

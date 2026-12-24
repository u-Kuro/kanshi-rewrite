#!/usr/bin/env bash
# Checks and builds the Android side on Linux. Needs rustup, a JDK 21 and an Android SDK with its command line tools.
set -uo pipefail

readonly android_platform_package='platforms;android-37.1'
readonly cargo_ndk_version='4.1.2'
readonly minimum_android_api=24
readonly facade_package='kanshi-facade'
readonly facade_library_file_name='libkanshi_facade.so'
readonly bindings_source_abi='arm64-v8a'
declare -rA android_abi_by_rust_target=(
  [aarch64-linux-android]=arm64-v8a
  [armv7-linux-androideabi]=armeabi-v7a
  [x86_64-linux-android]=x86_64
  [i686-linux-android]=x86
)

cd "$(dirname "$0")/../../android" || exit 1
# Under target/ so that generated files never mix with sources. The Gradle app reads them from here.
readonly generated_folder="$PWD/target/kanshi-generated"
readonly jni_libraries_folder="$generated_folder/jniLibs"

quoted_value_of() {
  sed -n "s/^$1 = \"\(.*\)\"$/\1/p" "$2"
}

ndk_version=$(quoted_value_of android_ndk gradle/libs.versions.toml)
build_tools_version=$(quoted_value_of android_build_tools gradle/libs.versions.toml)
toolchain_channel=$(quoted_value_of channel rust-toolchain.toml)
export JAVA_HOME="${JAVA_HOME_21_X64:-${JAVA_HOME:-}}"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/$ndk_version"

step_results=()
exit_status=0

report_step() {
  local step_title=$1
  local step_result=PASS
  shift
  echo "=== $step_title ==="
  if ! "$@"; then
    step_result=FAIL
    exit_status=1
  fi
  step_results+=("$step_result $step_title")
}

install_android_packages() {
  "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" \
    "$android_platform_package" "build-tools;$build_tools_version" "ndk;$ndk_version"
}

install_rust_tools() {
  rustup toolchain install "$toolchain_channel" --profile minimal --component clippy --component rustfmt &&
    rustup target add --toolchain "$toolchain_channel" "${!android_abi_by_rust_target[@]}" &&
    cargo install cargo-ndk --version "$cargo_ndk_version" --locked
}

build_rust_library() {
  cargo ndk --target "$1" --platform "$minimum_android_api" --output-dir "$jni_libraries_folder" \
    build --release --locked --package "$facade_package"
}

generate_kotlin_bindings() {
  cargo run --locked --package "$facade_package" --features bindgen --bin uniffi_bindgen -- \
    generate --library "$jni_libraries_folder/$bindings_source_abi/$facade_library_file_name" \
    --language kotlin --no-format --out-dir "$generated_folder/kotlin"
}

report_step 'Android packages' install_android_packages
report_step 'Rust toolchain and cargo-ndk' install_rust_tools
report_step 'Rust format' cargo fmt --all --check
report_step 'Rust lints' cargo clippy --workspace --all-targets --all-features --locked -- -D warnings
report_step 'Rust tests' cargo test --workspace --locked
for android_abi in "${android_abi_by_rust_target[@]}"; do
  report_step "Rust library for $android_abi" build_rust_library "$android_abi"
done
report_step 'Kotlin bindings' generate_kotlin_bindings
report_step 'Gradle (detekt, assembleDebug)' sh ./gradlew detekt assembleDebug

echo '=== Summary ==='
printf '%s\n' "${step_results[@]}" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
exit "$exit_status"
